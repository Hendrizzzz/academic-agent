import { randomUUID } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { extname, isAbsolute, join } from 'node:path';
import type { Store } from '../store/database.ts';
import { renameWithRetry } from '../store/files.ts';
import { protectSecret, unprotectSecret } from '../secrets/dpapi.ts';
import { COMMAND_PRESETS, isLoopback } from './adapters.ts';
import type { LastCheck } from './adapters.ts';
import type { CustomProvider, CustomTerms, PayPerUse, ProviderSettings } from './types.ts';

// The student's provider choices. Only the settings screen (through the authenticated engine channel)
// changes them; nothing in an assignment, a source or model output can. Every field is validated here,
// so a hostile value is refused before it is stored, not when it is used.

export const PRESET_IDS: readonly string[] = Object.freeze(['opencode', ...COMMAND_PRESETS.map((preset) => preset.id)]);
// Gemini first: the suggested default (DECISIONS section 7). Nothing is enabled until the student says so.
export const DEFAULT_SETTINGS: ProviderSettings = Object.freeze({
  order: [],
  roles: { writing: null, checking: null },
  payPerUse: {},
  custom: [],
}) as ProviderSettings;

const idPattern = /^[a-z0-9][a-z0-9-]{0,39}$/;
const KEY = 'providers';

function invalid(): never {
  throw new Error('INVALID_SETTINGS');
}
function text(value: unknown, max: number): string {
  if (typeof value !== 'string' || value.trim().length < 1 || value.length > max || /[\x00-\x1f\x7f]/.test(value)) invalid();
  return value.trim();
}
function integer(value: unknown, min: number, max: number): number {
  if (!Number.isSafeInteger(value) || (value as number) < min || (value as number) > max) invalid();
  return value as number;
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}
function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) invalid();
  return value as T;
}

function terms(value: unknown): CustomTerms | null {
  if (value === null || value === undefined) return null;
  const t = object(value);
  const url = new URL(text(t.sourceUrl, 500));
  if (url.protocol !== 'https:') invalid();
  return { retention: oneOf(t.retention, ['none', 'limited', 'retained']), training: oneOf(t.training, ['none', 'opt-in', 'used']), sourceUrl: url.toString() };
}

function custom(value: unknown): CustomProvider {
  const c = object(value);
  const id = text(c.id, 40);
  if (!idPattern.test(id) || PRESET_IDS.includes(id)) invalid();
  const base = {
    id,
    label: text(c.label, 60),
    contextTokens: integer(c.contextTokens, 1000, 10_000_000),
    cost: oneOf(c.cost, ['FREE', 'SUBSCRIPTION', 'PAY_PER_USE']),
    terms: terms(c.terms),
  };
  if (c.kind === 'http') {
    let url: URL;
    try {
      url = new URL(text(c.baseUrl, 500));
    } catch {
      return invalid();
    }
    // Plain http only to this computer; credentials never in the address.
    if (!(url.protocol === 'https:' || (url.protocol === 'http:' && isLoopback(url))) || url.username || url.password || url.hash) invalid();
    const apiKeyRef = c.apiKeyRef === null || c.apiKeyRef === undefined ? null : text(c.apiKeyRef, 64);
    if (apiKeyRef !== null && !/^[a-f0-9-]{36}$/.test(apiKeyRef)) invalid();
    return { ...base, kind: 'http', baseUrl: url.toString().replace(/\/+$/, ''), model: text(c.model, 200), apiKeyRef };
  }
  if (c.kind === 'command') {
    const executable = text(c.executable, 400);
    if (!isAbsolute(executable) || !['.exe', '.cmd'].includes(extname(executable).toLowerCase())) invalid();
    if (!Array.isArray(c.args) || c.args.length > 24) invalid();
    const args = c.args.map((arg) => {
      if (typeof arg !== 'string' || arg.length > 300 || /[\x00-\x1f\x7f]/.test(arg)) invalid();
      return arg;
    });
    return { ...base, kind: 'command', executable, args };
  }
  return invalid();
}

function payPerUse(value: unknown): PayPerUse {
  const p = object(value);
  return {
    limitMicroUsd: integer(p.limitMicroUsd, 1, 1_000_000_000),
    inputMicroUsdPerMillionTokens: integer(p.inputMicroUsdPerMillionTokens, 0, 1_000_000_000),
    outputMicroUsdPerMillionTokens: integer(p.outputMicroUsdPerMillionTokens, 0, 1_000_000_000),
  };
}

export function validateSettings(value: unknown): ProviderSettings {
  const s = object(value);
  if (!Array.isArray(s.custom) || s.custom.length > 12) invalid();
  const customs = s.custom.map(custom);
  const known = new Set([...PRESET_IDS, ...customs.map((entry) => entry.id)]);
  if (known.size !== PRESET_IDS.length + customs.length) invalid();
  if (!Array.isArray(s.order) || s.order.length > known.size) invalid();
  const order = s.order.map((id) => {
    if (typeof id !== 'string' || !known.has(id)) invalid();
    return id;
  });
  if (new Set(order).size !== order.length) invalid();
  const roles = object(s.roles);
  const role = (id: unknown) => {
    if (id === null || id === undefined) return null;
    if (typeof id !== 'string' || !order.includes(id)) invalid();
    return id;
  };
  const paid = object(s.payPerUse ?? {});
  const payPerUses: Record<string, PayPerUse> = {};
  for (const [id, entry] of Object.entries(paid)) {
    if (!known.has(id)) invalid();
    payPerUses[id] = payPerUse(entry);
  }
  return { order, roles: { writing: role(roles.writing), checking: role(roles.checking) }, payPerUse: payPerUses, custom: customs };
}

export function loadSettings(store: Store): ProviderSettings {
  const row = store.db.prepare('SELECT value FROM settings WHERE profile_id=? AND key=?').get(store.profileId, KEY) as { value: string } | undefined;
  if (!row) return structuredClone(DEFAULT_SETTINGS);
  try {
    return validateSettings(JSON.parse(row.value));
  } catch {
    // Damaged settings fail safe: nothing enabled.
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(store: Store, value: unknown): ProviderSettings {
  const settings = validateSettings(value);
  store.db
    .prepare('INSERT INTO settings(profile_id,key,value,updated_at) VALUES(?,?,?,?) ON CONFLICT(profile_id,key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at')
    .run(store.profileId, KEY, JSON.stringify(settings), new Date().toISOString());
  return settings;
}

export function lastCheck(store: Store, providerId: string): LastCheck | undefined {
  const row = store.db
    .prepare('SELECT result, version, detail, checked_at FROM provider_checks WHERE profile_id=? AND provider_id=?')
    .get(store.profileId, providerId) as { result: LastCheck['result']; version: string | null; detail: string | null; checked_at: string } | undefined;
  return row ? { result: row.result, version: row.version, detail: row.detail, checkedAt: row.checked_at } : undefined;
}

export function recordCheck(store: Store, providerId: string, check: Omit<LastCheck, 'checkedAt'>): void {
  store.db
    .prepare(
      'INSERT INTO provider_checks(profile_id,provider_id,result,version,detail,checked_at) VALUES(?,?,?,?,?,?) ON CONFLICT(profile_id,provider_id) DO UPDATE SET result=excluded.result, version=excluded.version, detail=excluded.detail, checked_at=excluded.checked_at',
    )
    .run(store.profileId, providerId, check.result, check.version, check.detail, new Date().toISOString());
}

export function spentMicroUsd(store: Store, providerId: string): number {
  const row = store.db.prepare('SELECT COALESCE(SUM(micro_usd),0) AS spent FROM spend_ledger WHERE profile_id=? AND provider_id=?').get(store.profileId, providerId) as { spent: number };
  return Number(row.spent);
}

export function recordSpend(store: Store, providerId: string, workId: string | null, microUsd: number): void {
  store.db
    .prepare('INSERT INTO spend_ledger(id,profile_id,provider_id,work_id,micro_usd,recorded_at) VALUES(?,?,?,?,?,?)')
    .run(randomUUID(), store.profileId, providerId, workId, Math.max(0, Math.ceil(microUsd)), new Date().toISOString());
}

// API keys for "Other AI" services: entered by the student in the app, sealed with Windows DPAPI for the
// current user, never written in plain text and never logged. Separate from OpenCode's credential files.
function keyDirectory(profileRoot: string): string {
  const directory = join(profileRoot, 'secrets');
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const stat = lstatSync(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
  return directory;
}

export function saveApiKey(profileRoot: string, key: string): string {
  if (typeof key !== 'string' || key.length < 8 || key.length > 4096 || /[^\x21-\x7e]/.test(key)) throw new Error('INVALID_SETTINGS');
  const ref = randomUUID();
  const plaintext = Buffer.from(key, 'latin1');
  const sealed = protectSecret(plaintext);
  plaintext.fill(0);
  const path = join(keyDirectory(profileRoot), `apikey-${ref}.dpapi`);
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, sealed, { flag: 'wx', mode: 0o600 });
    const descriptor = openSync(temporary, 'r+');
    try {
      fsyncSync(descriptor);
    } finally {
      closeSync(descriptor);
    }
    renameWithRetry(temporary, path);
  } finally {
    sealed.fill(0);
    if (existsSync(temporary)) unlinkSync(temporary);
  }
  return ref;
}

export function readApiKey(profileRoot: string, ref: string): string | undefined {
  if (!/^[a-f0-9-]{36}$/.test(ref)) return undefined;
  const path = join(profileRoot, 'secrets', `apikey-${ref}.dpapi`);
  try {
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 64 * 1024) return undefined;
    const plaintext = unprotectSecret(readFileSync(path));
    const value = plaintext.toString('latin1');
    plaintext.fill(0);
    return value;
  } catch {
    return undefined;
  }
}
