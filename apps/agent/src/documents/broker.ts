import {
  constants,
  closeSync,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
  realpathSync,
} from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { TextDecoder } from 'node:util';
import { profileLocation } from '../transport/profile.ts';
import { assertCurrentRoute, digest } from '../workers/opencode/eligibility.ts';
import type { EligibleRoute, RouteEvidence } from '../workers/opencode/eligibility.ts';
import { assertCurrentProviderRoute } from '../providers/route.ts';
import type { DocumentScope } from './grants.ts';
import type {
  DocumentAuthorization,
  DocumentGrant,
  PacketBrokerDependencies,
  PacketDocument,
  PacketManifest,
  SelectedDocument,
  SnapshotFile,
} from './packet.ts';

const grants = new WeakMap<DocumentGrant, Readonly<DocumentAuthorization>>();
const packets = new WeakMap<
  PacketManifest,
  { documents: PacketDocument[]; validate: () => void }
>();
const id = /^[A-Za-z0-9_-]{1,96}$/;
const hash = /^[a-f0-9]{64}$/;

function requireDocument(condition: unknown): asserts condition {
  if (!condition) throw new Error('DOCUMENT_NOT_AUTHORIZED');
}

function exactKeys(value: object, keys: string[]): boolean {
  return (
    Object.keys(value).length === keys.length &&
    Object.keys(value).every((key) => keys.includes(key))
  );
}

function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function validPath(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    !value ||
    isAbsolute(value) ||
    /[\\<>:"|?*\x00-\x1f]/.test(value)
  )
    return false;
  return value
    .split('/')
    .every(
      (part) =>
        part &&
        part !== '.' &&
        part !== '..' &&
        !part.startsWith('.') &&
        !/[. ]$/.test(part) &&
        !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part) &&
        !/^(auth(?:\..*)?|credentials?(?:\..*)?|tokens?(?:\..*)?|opencode(?:\..*)?|academic-agent(?:\..*)?)$/i.test(
          part,
        ),
    );
}

function validateFile(file: SnapshotFile, maximumBytes: number): void {
  requireDocument(
    file &&
      exactKeys(file, ['path', 'sha256', 'bytes']) &&
      validPath(file.path) &&
      typeof file.sha256 === 'string' &&
      hash.test(file.sha256) &&
      Number.isSafeInteger(file.bytes) &&
      file.bytes >= 0 &&
      file.bytes <= maximumBytes,
  );
}

function authorizationFor(grant: DocumentGrant): Readonly<DocumentAuthorization> {
  const authorization = grants.get(grant);
  requireDocument(authorization && Date.parse(authorization.expiresAt) > Date.now());
  return authorization;
}

// An opaque grant is deliberately separate from a serializable packet manifest.
// Only the trusted importer/controller calls this after relevance and school/
// provider rules have been decided. No source text can invoke this function.
export function issueDocumentGrant(input: DocumentAuthorization): DocumentGrant {
  // Reject getters, undefined and non-JSON objects before cloning/freezing.
  digest(input);
  const value = structuredClone(input);
  requireDocument(
    value.authority === 'STANDING_RELEVANT_DOCUMENTS' &&
      exactKeys(value, [
        'authority',
        'authorizationId',
        'profileId',
        'projectId',
        'requirementRevisionId',
        'workOrderId',
        'providerId',
        'accountId',
        'material',
        'expiresAt',
        'destination',
        'exclusions',
        'limits',
        'documents',
      ]),
  );
  requireDocument(
    [
      value.authorizationId,
      value.profileId,
      value.projectId,
      value.requirementRevisionId,
      value.workOrderId,
      value.providerId,
      value.accountId,
    ].every((value) => typeof value === 'string' && id.test(value)),
  );
  const expiry = Date.parse(value.expiresAt),
    now = Date.now();
  requireDocument(Number.isFinite(expiry) && expiry > now && expiry - now <= 86400000);
  requireDocument(['COURSEWORK', 'SYNTHETIC_PUBLIC'].includes(value.material));
  requireDocument(
    value.destination?.mode === 'LOCAL_ONLY' &&
      value.destination.projectId === value.projectId &&
      Object.keys(value.destination).length === 2,
  );
  requireDocument(
    value.limits &&
      exactKeys(value.limits, ['maxFileBytes', 'maxPacketBytes', 'reservedContextTokens']) &&
      Number.isSafeInteger(value.limits.reservedContextTokens) &&
      value.limits.reservedContextTokens > 0 &&
      Number.isSafeInteger(value.limits.maxFileBytes) &&
      value.limits.maxFileBytes > 0 &&
      Number.isSafeInteger(value.limits.maxPacketBytes) &&
      value.limits.maxPacketBytes > 0,
  );
  requireDocument(Array.isArray(value.exclusions) && value.exclusions.every(validPath));
  requireDocument(
    new Set(value.exclusions.map((path) => path.toLowerCase())).size === value.exclusions.length,
  );
  requireDocument(Array.isArray(value.documents) && value.documents.length > 0);
  const ids = new Set<string>();
  let packetBytes = 0;
  for (const document of value.documents) {
    requireDocument(
      document &&
        exactKeys(document, [
          'id',
          'role',
          'classification',
          'title',
          'locator',
          'original',
          'extracted',
          'includeOriginal',
        ]) &&
        typeof document.id === 'string' &&
        id.test(document.id) &&
        !ids.has(document.id),
    );
    ids.add(document.id);
    requireDocument(
      document.classification === 'RELEVANT' &&
        ['ASSIGNMENT', 'RUBRIC', 'REFERENCE', 'PRIOR_WORK', 'CONTEXT'].includes(document.role) &&
        typeof document.title === 'string' &&
        document.title.length > 0 &&
        document.title.length <= 4096 &&
        typeof document.locator === 'string' &&
        document.locator.length > 0 &&
        document.locator.length <= 4096 &&
        typeof document.includeOriginal === 'boolean',
    );
    validateFile(document.original, value.limits.maxFileBytes);
    validateFile(document.extracted, value.limits.maxFileBytes);
    if (document.role === 'ASSIGNMENT' || document.role === 'RUBRIC')
      requireDocument(document.extracted.bytes > 0);
    for (const file of [document.original, document.extracted]) {
      const candidate = file.path.toLowerCase();
      requireDocument(
        !value.exclusions.some(
          (path) =>
            candidate === path.toLowerCase() || candidate.startsWith(path.toLowerCase() + '/'),
        ),
      );
    }
    packetBytes +=
      document.extracted.bytes + (document.includeOriginal ? document.original.bytes : 0);
    requireDocument(
      Number.isSafeInteger(packetBytes) && packetBytes <= value.limits.maxPacketBytes,
    );
  }
  requireDocument(
    value.documents.filter((document) => document.role === 'ASSIGNMENT').length === 1 &&
      value.documents.some((document) => document.role === 'RUBRIC'),
  );
  const grant = Object.freeze({ id: randomUUID(), digest: digest(value) });
  grants.set(grant, freeze(value));
  return grant;
}

export function scopeForGrant(grant: DocumentGrant): Readonly<DocumentScope> {
  const value = authorizationFor(grant);
  return Object.freeze({
    profileId: value.profileId,
    projectId: value.projectId,
    requirementRevisionId: value.requirementRevisionId,
    documentDigest: grant.digest,
  });
}

function inside(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep));
}

function samePath(left: string, right: string): boolean {
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right;
}

function safePath(profileRoot: string, sourceRoot: string, file: SnapshotFile): string {
  // Walk from the private profile to the file, rejecting every reparse/symlink
  // hop. Canonical equality also refuses junction redirection on Windows.
  const target = resolve(sourceRoot, file.path);
  if (!inside(sourceRoot, target) || !inside(profileRoot, sourceRoot))
    throw new Error('DOCUMENT_SNAPSHOT_CHANGED');
  const rel = relative(profileRoot, target);
  let current = profileRoot;
  for (const part of ['', ...rel.split(sep)]) {
    if (part) current = join(current, part);
    const stat = lstatSync(current);
    if (stat.isSymbolicLink() || !samePath(resolve(realpathSync.native(current)), resolve(current)))
      throw new Error('DOCUMENT_SNAPSHOT_CHANGED');
    if (current !== target && !stat.isDirectory()) throw new Error('DOCUMENT_SNAPSHOT_CHANGED');
  }
  return target;
}

function readSnapshot(profileRoot: string, sourceRoot: string, file: SnapshotFile): Buffer {
  let descriptor: number | undefined;
  try {
    const path = safePath(profileRoot, sourceRoot, file);
    const before = lstatSync(path);
    if (!before.isFile() || before.nlink !== 1 || before.size !== file.bytes) throw new Error();
    descriptor = openSync(path, constants.O_RDONLY);
    const opened = fstatSync(descriptor);
    if (
      opened.dev !== before.dev ||
      opened.ino !== before.ino ||
      opened.nlink !== 1 ||
      opened.size !== file.bytes
    )
      throw new Error();
    // Read no more than the authorized length, even if a source grows between
    // stat and read. One extra byte detects extension without allocating it.
    const bytes = Buffer.alloc(file.bytes);
    let count = 0;
    while (count < bytes.length) {
      const read = readSync(descriptor, bytes, count, bytes.length - count, count);
      if (!read) throw new Error();
      count += read;
    }
    if (readSync(descriptor, Buffer.alloc(1), 0, 1, count) !== 0) throw new Error();
    const after = lstatSync(safePath(profileRoot, sourceRoot, file));
    if (
      bytes.length !== file.bytes ||
      after.dev !== opened.dev ||
      after.ino !== opened.ino ||
      after.nlink !== 1 ||
      after.size !== file.bytes ||
      createHash('sha256').update(bytes).digest('hex') !== file.sha256
    )
      throw new Error();
    return bytes;
  } catch {
    throw new Error('DOCUMENT_SNAPSHOT_CHANGED');
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

export class PacketBroker {
  private readonly dependencies: Readonly<PacketBrokerDependencies>;

  constructor(dependencies: PacketBrokerDependencies) {
    requireDocument(
      typeof dependencies.profileId === 'string' &&
        id.test(dependencies.profileId) &&
        typeof dependencies.profileRoot === 'string' &&
        isAbsolute(dependencies.profileRoot) &&
        ['LIVE_METADATA', 'SANITIZED_FIXTURE'].includes(dependencies.source ?? 'LIVE_METADATA'),
    );
    requireDocument(!lstatSync(dependencies.profileRoot).isSymbolicLink());
    // Resolve a legitimate Windows 8.3 spelling once at the trusted root;
    // canonical equality is still required for every descendant snapshot hop.
    const location = profileLocation(dependencies.profileRoot);
    requireDocument(location.profileId === dependencies.profileId);
    this.dependencies = Object.freeze({
      ...dependencies,
      profileRoot: location.root,
      source: dependencies.source ?? 'LIVE_METADATA',
    });
  }

  buildPacket(workOrderId: string, routeId: string): PacketManifest {
    const dependencies = this.dependencies;
    const grant = dependencies.workOrder(workOrderId);
    requireDocument(grant);
    const authorization = authorizationFor(grant);
    if (
      dependencies.source === 'SANITIZED_FIXTURE' &&
      authorization.material !== 'SYNTHETIC_PUBLIC'
    )
      throw new Error('FIXTURE_COURSEWORK');
    requireDocument(
      authorization.workOrderId === workOrderId &&
        authorization.profileId === dependencies.profileId,
    );
    const scope = scopeForGrant(grant);
    const validate = () => {
      authorizationFor(grant);
      requireDocument(dependencies.workOrder(workOrderId) === grant);
      const current = dependencies.route(routeId);
      requireDocument(
        current &&
          current.route.id === routeId &&
          current.route.accountId === authorization.accountId &&
          current.route.providerId === authorization.providerId &&
          current.route.material === authorization.material &&
          current.route.requiredInput.includes('text') &&
          digest(current.route.documentScope) === digest(scope),
      );
      // Each route kind is checked by the gate that issued it; neither accepts the other's handles.
      if ('evidence' in current)
        assertCurrentRoute(current.route as EligibleRoute, current.evidence, current.request, dependencies.source);
      else assertCurrentProviderRoute(current.route, current.request, dependencies.source);
      return current;
    };
    validate();
    const sourceRoot = join(
      dependencies.profileRoot,
      'projects',
      authorization.projectId,
      'sources',
    );
    const documents = authorization.documents.map((document) => {
      const original = readSnapshot(dependencies.profileRoot, sourceRoot, document.original);
      const extracted = readSnapshot(dependencies.profileRoot, sourceRoot, document.extracted);
      // This first supplied-reference adapter transfers UTF-8 originals only.
      // Binary originals require a future verified modality adapter; extraction
      // is preserved in full now, rather than guessing a native attachment type.
      try {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(extracted);
        if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text)) throw new Error();
        if (document.includeOriginal) {
          const source = new TextDecoder('utf-8', { fatal: true }).decode(original);
          if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(source)) throw new Error();
        }
      } catch {
        throw new Error('DOCUMENT_EXTRACTION_INVALID');
      }
      return {
        id: document.id,
        extracted,
        ...(document.includeOriginal ? { original } : {}),
      };
    });
    const current = validate();
    const body = {
      schemaVersion: 1 as const,
      id: randomUUID(),
      source: dependencies.source!,
      workOrderId,
      routeId,
      routeDigest: digest({
        request: current.route.requestDigest,
        evidence: current.route.evidenceDigest,
      }),
      grantDigest: grant.digest,
      documentScope: scope,
      destination: authorization.destination,
      documents: authorization.documents,
      exclusions: authorization.exclusions,
      transfer: 'CAPTURED_PRIVATE_NOT_DISPATCHED' as const,
    };
    const packet: PacketManifest = freeze({ ...body, digest: digest(body) });
    // UTF-8 serialized bytes conservatively bound text tokens. Reserve space for
    // engine instructions, native framing and output from the task's actual
    // context budget; the runner must honor that reserve before dispatch.
    const payload = documents.map((document) => ({
      id: document.id,
      extracted: document.extracted.toString('utf8'),
      ...(document.original ? { original: document.original.toString('utf8') } : {}),
    }));
    const contextUpperBound =
      Buffer.byteLength(JSON.stringify(packet)) +
      Buffer.byteLength(JSON.stringify(payload)) +
      authorization.limits.reservedContextTokens;
    if (
      !Number.isSafeInteger(contextUpperBound) ||
      contextUpperBound > current.route.requiredContext
    )
      throw new Error('PACKET_CONTEXT_EXCEEDED');
    packets.set(packet, { documents, validate });
    return packet;
  }
}

// Worker integration consumes captured buffers, never source paths. A public
// manifest or serialized clone is not permission to re-read arbitrary files.
export function readPacket(
  packet: PacketManifest,
  source: RouteEvidence['source'] = 'LIVE_METADATA',
): PacketDocument[] {
  const captured = packets.get(packet);
  if (!captured) throw new Error('PACKET_NOT_AUTHORIZED');
  if (packet.source !== source) throw new Error('FIXTURE_PACKET');
  captured.validate();
  return captured.documents.map((document) => ({
    id: document.id,
    extracted: Buffer.from(document.extracted),
    ...(document.original ? { original: Buffer.from(document.original) } : {}),
  }));
}
