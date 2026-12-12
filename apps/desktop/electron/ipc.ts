// The only channels the renderer may call, each mapped to ONE engine operation with a fixed
// argument shape. There is no generic request channel, no path argument and no shell access:
// the renderer names records by identifier and the trusted main process resolves everything else.

import { assignmentInput, preferences, type AssignmentInput, type Preferences, type SavedPreferences } from '../../../packages/contracts/src/intake.ts';

export const CHANNELS = [
  'today:list',
  'folio:get',
  'artifact:preview',
  'artifact:open',
  'model:access',
  'assignment:import',
  'inbox:open',
  'inbox:check',
  'inbox:status',
  'settings:get',
  'provider:check',
  'settings:save',
  'work:pause',
  'work:resume',
  'work:abort',
  'work:requestRevision',
] as const;
export type Channel = (typeof CHANNELS)[number];

const idPattern = /^[A-Za-z0-9_-]{1,96}$/;
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('INVALID_REQUEST');
  return value as Record<string, unknown>;
}
const id = (value: unknown) => {
  if (typeof value !== 'string' || !idPattern.test(value)) throw new Error('INVALID_REQUEST');
  return value;
};
const artifactId = (value: unknown) => {
  if (typeof value !== 'string' || !uuidPattern.test(value)) throw new Error('INVALID_REQUEST');
  return value;
};
const version = (value: unknown) => {
  if (!Number.isSafeInteger(value) || (value as number) < 0) throw new Error('INVALID_REQUEST');
  return value as number;
};

// Returns the engine request for a channel, or throws INVALID_REQUEST. `artifact:open` is
// handled by main itself (it resolves the location through the engine, then opens it).
export function engineRequest(channel: Channel, args: unknown): Record<string, unknown> | undefined {
  switch (channel) {
    case 'today:list':
      return { op: 'today.list' };
    case 'folio:get':
      return { op: 'folio.get', workId: id(record(args).workId) };
    case 'artifact:preview': {
      const a = record(args);
      if (!Number.isSafeInteger(a.page) || (a.page as number) < 1 || (a.page as number) > 500) throw new Error('INVALID_REQUEST');
      return { op: 'artifact.preview', artifactId: artifactId(a.artifactId), page: a.page };
    }
    case 'assignment:import': return { op: 'assignment.import', input: assignmentInput(args) };
    case 'inbox:open': return undefined;
    case 'inbox:check': return { op: 'inbox.check' };
    case 'inbox:status': return { op: 'inbox.status' };
    case 'provider:check': return undefined; // main process only
    case 'settings:get': return { op: 'settings.get' };
    case 'settings:save': return { op: 'settings.save', input: preferences(record(args).input), version: version(record(args).version) };
    case 'model:access':
      return { op: 'model.access' };
    case 'work:pause':
    case 'work:resume':
    case 'work:abort': {
      const a = record(args);
      return { op: 'work.' + channel.slice(5), workId: id(a.workId), expectedRecordVersion: version(a.expectedRecordVersion) };
    }
    case 'work:requestRevision': {
      const a = record(args);
      if (typeof a.notes !== 'string' || a.notes.trim().length < 1 || a.notes.length > 5000) throw new Error('INVALID_REQUEST');
      return { op: 'work.requestRevision', workId: id(a.workId), expectedRecordVersion: version(a.expectedRecordVersion), notes: a.notes };
    }
    case 'artifact:open':
      artifactId(record(args).artifactId);
      return undefined;
  }
}

export interface InboxStatus { checkedAt: string | null; added: number; skipped: number }
export interface AcademicApi {
  openInbox(): Promise<boolean>;
  checkInbox(): Promise<InboxStatus>;
  inboxStatus(): Promise<InboxStatus>;
  importAssignment(input: AssignmentInput): Promise<{ workId: string; duplicate: boolean }>;
  checkProvider(service: string): Promise<string>;
  settingsGet(): Promise<SavedPreferences>;
  settingsSave(input: Preferences, version: number): Promise<SavedPreferences>;
  todayList(): Promise<unknown>;
  folioGet(workId: string): Promise<unknown>;
  preview(artifactId: string, page: number): Promise<unknown>;
  openArtifact(artifactId: string): Promise<unknown>;
  modelAccess(): Promise<unknown>;
  pause(workId: string, expectedRecordVersion: number): Promise<unknown>;
  resume(workId: string, expectedRecordVersion: number): Promise<unknown>;
  abort(workId: string, expectedRecordVersion: number): Promise<unknown>;
  requestRevision(workId: string, expectedRecordVersion: number, notes: string): Promise<unknown>;
}
