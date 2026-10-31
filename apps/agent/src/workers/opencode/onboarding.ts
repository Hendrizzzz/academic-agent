import { randomUUID, createHash } from 'node:crypto';
import {
  closeSync,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { protectSecret, unprotectSecret } from '../../secrets/dpapi.ts';
import { renameWithRetry } from '../../store/files.ts';
import { assertNoRuntimeAuthentication, assertOwnedRuntime } from './private-server.ts';
import type { PrivateRuntime } from './private-server.ts';

// Runtime-profile provider onboarding. The credential never comes from the
// developer's or user's global OpenCode auth store: it is supplied by the owner
// during an explicit authorization step, sealed with Windows DPAPI (CurrentUser)
// under the private profile (outside opencode-runtime/), and later injected only
// into the environment of the owned private server. No billing fact is fetched
// or inferred here: the authorization records what the owner declared.

// Provider -> credential environment variable, verified against the pinned
// upstream source (packages/ai/src/providers/opencode.ts, bearer "OPENCODE_API_KEY").
const providerEnvironment: Readonly<Record<string, string>> = Object.freeze({
  opencode: 'OPENCODE_API_KEY',
});

const AUTHORIZATION_MAX_LIFETIME_MS = 60 * 60 * 1000;
const SECRET_MAX_BYTES = 4096;

export interface ProviderAuthorization {
  readonly id: string;
  readonly providerId: string;
}

export interface ProviderAuthorizationInput {
  authority: 'OWNER_AUTHORIZED_PROVIDER_ONBOARDING';
  authorizationId: string;
  providerId: string;
  accountLabel: string;
  termsAcknowledged: true;
  termsSourceUrl: string;
  billing: {
    exposure: 'NO_CHARGE_CAPABILITY' | 'EXPOSED' | 'UNKNOWN';
    evidenceSource: string;
    observedAt: string;
  };
  expiresAt: string;
}

export interface ProviderCredentialRef {
  readonly ref: string;
  readonly providerId: string;
  readonly accountLabel: string;
  readonly authorizationId: string;
  readonly billingExposure: 'NO_CHARGE_CAPABILITY' | 'EXPOSED' | 'UNKNOWN';
  readonly billingEvidenceSource: string;
  readonly billingObservedAt: string;
  readonly termsSourceUrl: string;
  readonly createdAt: string;
}

// Opaque and empty by design: the value is held only in a module-private map.
export interface ProviderInjection {
  readonly opaque?: never;
}

interface AuthorizationState {
  input: Readonly<ProviderAuthorizationInput>;
  expiresAt: number;
  used: boolean;
}

const authorizations = new WeakMap<ProviderAuthorization, AuthorizationState>();
const injections = new WeakMap<
  ProviderInjection,
  { runtime: PrivateRuntime; name: string; value: string; consumed: boolean }
>();

const inputKeys = [
  'authority',
  'authorizationId',
  'providerId',
  'accountLabel',
  'termsAcknowledged',
  'termsSourceUrl',
  'billing',
  'expiresAt',
];
const idPattern = /^[A-Za-z0-9_-]{1,96}$/;
const refPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

function refuse(): never {
  throw new Error('ONBOARDING_NOT_AUTHORIZED');
}

function timestamp(value: unknown): number {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? Date.parse(value) : NaN;
}

// Called only by the trusted engine after the owner's explicit confirmation of
// provider, account, terms and billing declaration. No IPC accepts a serialized
// authorization, and model output or source text can never mint one.
export function issueProviderAuthorization(input: ProviderAuthorizationInput): ProviderAuthorization {
  if (!input || typeof input !== 'object' || Array.isArray(input)) refuse();
  const keys = Object.keys(input);
  if (keys.length !== inputKeys.length || keys.some((key) => !inputKeys.includes(key))) refuse();
  const billing = input.billing;
  const expiresAt = timestamp(input.expiresAt);
  if (
    input.authority !== 'OWNER_AUTHORIZED_PROVIDER_ONBOARDING' ||
    input.termsAcknowledged !== true ||
    typeof input.authorizationId !== 'string' ||
    !idPattern.test(input.authorizationId) ||
    typeof input.providerId !== 'string' ||
    !Object.hasOwn(providerEnvironment, input.providerId) ||
    typeof input.accountLabel !== 'string' ||
    input.accountLabel.length < 1 ||
    input.accountLabel.length > 200 ||
    typeof input.termsSourceUrl !== 'string' ||
    !/^https:\/\/[^\s]{1,2000}$/.test(input.termsSourceUrl) ||
    !billing ||
    typeof billing !== 'object' ||
    Object.keys(billing).length !== 3 ||
    !['NO_CHARGE_CAPABILITY', 'EXPOSED', 'UNKNOWN'].includes(billing.exposure) ||
    typeof billing.evidenceSource !== 'string' ||
    billing.evidenceSource.length < 1 ||
    billing.evidenceSource.length > 500 ||
    Number.isNaN(timestamp(billing.observedAt)) ||
    timestamp(billing.observedAt) > Date.now() + 1000 ||
    !(expiresAt > Date.now()) ||
    expiresAt > Date.now() + AUTHORIZATION_MAX_LIFETIME_MS
  )
    refuse();
  const issued: ProviderAuthorization = Object.freeze({
    id: input.authorizationId,
    providerId: input.providerId,
  });
  authorizations.set(issued, {
    input: Object.freeze({ ...input, billing: Object.freeze({ ...billing }) }),
    expiresAt,
    used: false,
  });
  return issued;
}

function secretsDirectory(runtime: PrivateRuntime): string {
  return join(runtime.profileRoot, 'secrets');
}

function validateSecret(secret: Uint8Array): void {
  if (
    !(secret instanceof Uint8Array) ||
    secret.byteLength < 1 ||
    secret.byteLength > SECRET_MAX_BYTES ||
    secret.some((byte) => byte < 0x21 || byte > 0x7e)
  )
    throw new Error('CREDENTIAL_VALUE_INVALID');
}

function writeAtomic(path: string, bytes: Uint8Array): void {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, bytes, { flag: 'wx', mode: 0o600 });
    const descriptor = openSync(temporary, 'r+');
    try {
      fsyncSync(descriptor);
    } finally {
      closeSync(descriptor);
    }
    renameWithRetry(temporary, path);
  } finally {
    if (existsSync(temporary)) unlinkSync(temporary);
  }
}

// Seals the supplied secret with DPAPI and records a non-secret reference. The
// reference file is written last: a blob without a reference is never usable.
export function connectProviderCredential(
  runtime: PrivateRuntime,
  authorization: ProviderAuthorization,
  secret: Uint8Array,
): ProviderCredentialRef {
  assertOwnedRuntime(runtime);
  const state = authorizations.get(authorization);
  if (!state || state.used || !(state.expiresAt > Date.now())) refuse();
  validateSecret(secret);
  assertNoRuntimeAuthentication(runtime);
  const plaintext = Buffer.from(secret);
  let sealed: Buffer | undefined;
  try {
    sealed = protectSecret(plaintext);
    const check = unprotectSecret(sealed);
    const matches = check.equals(plaintext);
    check.fill(0);
    if (!matches) throw new Error('SECRET_STORE_UNAVAILABLE');
    const directory = secretsDirectory(runtime);
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const stat = lstatSync(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
    state.used = true;
    const ref = randomUUID();
    const record: ProviderCredentialRef & { blobSha256: string; schemaVersion: 1 } = {
      schemaVersion: 1,
      ref,
      providerId: state.input.providerId,
      accountLabel: state.input.accountLabel,
      authorizationId: state.input.authorizationId,
      billingExposure: state.input.billing.exposure,
      billingEvidenceSource: state.input.billing.evidenceSource,
      billingObservedAt: state.input.billing.observedAt,
      termsSourceUrl: state.input.termsSourceUrl,
      createdAt: new Date().toISOString(),
      blobSha256: createHash('sha256').update(sealed).digest('hex'),
    };
    writeAtomic(join(directory, `${ref}.dpapi`), sealed);
    writeAtomic(join(directory, `${ref}.json`), Buffer.from(JSON.stringify(record) + '\n'));
    const { blobSha256: _blob, schemaVersion: _version, ...reference } = record;
    return Object.freeze(reference);
  } finally {
    plaintext.fill(0);
    sealed?.fill(0);
  }
}

function invalidReference(): never {
  throw new Error('CREDENTIAL_REFERENCE_INVALID');
}

const recordKeys = [
  'schemaVersion',
  'ref',
  'providerId',
  'accountLabel',
  'authorizationId',
  'billingExposure',
  'billingEvidenceSource',
  'billingObservedAt',
  'termsSourceUrl',
  'createdAt',
  'blobSha256',
];

// Unseals a stored credential for exactly one consumer: the owned runtime's
// private-server launch. The returned handle exposes no secret and is not
// serializable; injectionEnvironment() hands the value to its one consumer.
export function prepareProviderInjection(runtime: PrivateRuntime, ref: string): ProviderInjection {
  assertOwnedRuntime(runtime);
  assertNoRuntimeAuthentication(runtime);
  if (typeof ref !== 'string' || !refPattern.test(ref)) invalidReference();
  const directory = secretsDirectory(runtime);
  let sealed: Buffer | undefined;
  let plaintext: Buffer | undefined;
  try {
    for (const name of [`${ref}.json`, `${ref}.dpapi`]) {
      const stat = lstatSync(join(directory, name));
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 64 * 1024) invalidReference();
    }
    const record = JSON.parse(readFileSync(join(directory, `${ref}.json`), 'utf8'));
    if (
      !record ||
      typeof record !== 'object' ||
      Object.keys(record).length !== recordKeys.length ||
      recordKeys.some((key) => !Object.hasOwn(record, key)) ||
      record.schemaVersion !== 1 ||
      record.ref !== ref ||
      !Object.hasOwn(providerEnvironment, record.providerId)
    )
      invalidReference();
    sealed = readFileSync(join(directory, `${ref}.dpapi`));
    if (createHash('sha256').update(sealed).digest('hex') !== record.blobSha256) invalidReference();
    plaintext = unprotectSecret(sealed);
    validateSecret(plaintext);
    const handle: ProviderInjection = Object.freeze({});
    injections.set(handle, {
      runtime,
      name: providerEnvironment[record.providerId],
      value: plaintext.toString('latin1'),
      consumed: false,
    });
    return handle;
  } catch (error) {
    const code = (error as Error).message;
    if (['UNVERIFIED_RUNTIME_AUTH', 'SECRET_STORE_UNAVAILABLE'].includes(code)) throw error;
    return invalidReference();
  } finally {
    sealed?.fill(0);
    plaintext?.fill(0);
  }
}

// Single consumer: the owned private-server launch. A handle prepared for one
// runtime cannot be used by another and cannot be replayed.
export function injectionEnvironment(
  injection: ProviderInjection,
  runtime: PrivateRuntime,
): Record<string, string> {
  const state = injections.get(injection);
  if (!state || state.consumed || state.runtime !== runtime) {
    throw new Error('CREDENTIAL_INJECTION_REFUSED');
  }
  assertOwnedRuntime(runtime);
  state.consumed = true;
  const value = state.value;
  state.value = '';
  return { [state.name]: value };
}
