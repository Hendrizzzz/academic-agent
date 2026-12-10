// The only channels the renderer may call, each mapped to ONE engine operation with a fixed
// argument shape. There is no generic request channel, no path argument and no shell access:
// the renderer names records by identifier and the trusted main process resolves everything else.

export const CHANNELS = [
  'today:list',
  'folio:get',
  'artifact:preview',
  'artifact:open',
  'model:access',
  'work:pause',
  'work:resume',
  'work:abort',
  'work:requestRevision',
  'providers:list',
  'providers:test',
  'settings:save',
  'providers:saveKey',
  'assignment:add',
  'assignment:imports',
  'sources:get',
  'sources:addFolder',
  'sources:update',
  'sources:checkNow',
  'student:get',
  'student:save',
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
    case 'providers:list':
      return { op: 'providers.list' };
    case 'providers:test':
      return { op: 'providers.test', providerId: id(record(args).providerId) };
    // The engine validates every field of the settings strictly; here only the shape is fixed.
    case 'settings:save':
      return { op: 'settings.save', settings: record(record(args).settings) };
    case 'providers:saveKey': {
      const key = record(args).key;
      if (typeof key !== 'string' || key.length < 8 || key.length > 512) throw new Error('INVALID_REQUEST');
      return { op: 'providers.saveKey', key };
    }
    case 'assignment:imports':
      return { op: 'assignment.imports' };
    case 'sources:get':
      return { op: 'sources.get' };
    case 'sources:checkNow':
      return { op: 'sources.checkNow' };
    case 'student:get':
      return { op: 'student.get' };
    // The engine validates every field; only the student's own settings screen sends this.
    case 'student:save':
      return { op: 'student.save', student: record(record(args).student) };
    // Main picks the folder with the system dialog: the window never names a path.
    case 'sources:addFolder':
      return undefined;
    // Schedule changes and removals name folders by position only; main merges them (see sourcesUpdate).
    case 'sources:update':
      sourcesUpdate(args);
      return undefined;
    // Files are written to the profile inbox by main itself (see assignmentFiles), then imported.
    case 'assignment:add':
      assignmentFiles(args);
      return undefined;
  }
}

const MAX_FILES = 20;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const optionalText = (value: unknown, max: number) => {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string' || value.length > max || /[\x00-\x1f]/.test(value)) throw new Error('INVALID_REQUEST');
  return value;
};

// Validates an "Add assignment" request from the window. File names are reduced to a plain name; a
// name that is empty, hidden, reserved or contains a path part is refused.
export function assignmentFiles(args: unknown) {
  const a = record(args);
  if (!Array.isArray(a.files) || a.files.length < 1 || a.files.length > MAX_FILES) throw new Error('INVALID_REQUEST');
  const seen = new Set<string>();
  const files = a.files.map((value) => {
    const file = record(value);
    const name = file.name;
    if (
      typeof name !== 'string' ||
      name.length < 1 ||
      name.length > 200 ||
      /[\\/:*?"<>|\x00-\x1f]/.test(name) ||
      /^[. ]|[. ]$/.test(name) ||
      /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i.test(name) ||
      seen.has(name.toLowerCase())
    )
      throw new Error('INVALID_REQUEST');
    seen.add(name.toLowerCase());
    if (!(file.bytes instanceof Uint8Array) || file.bytes.length < 1 || file.bytes.length > MAX_FILE_BYTES) throw new Error('INVALID_REQUEST');
    return { name, bytes: file.bytes };
  });
  return { title: optionalText(a.title, 200), course: optionalText(a.course, 200), due: optionalText(a.due, 40), files };
}

export function sourcesUpdate(args: unknown): { checkEvery?: string; remove?: number } {
  const a = record(args);
  const out: { checkEvery?: string; remove?: number } = {};
  if (a.checkEvery !== undefined) {
    if (!['15m', '30m', '1h', '1d'].includes(a.checkEvery as string)) throw new Error('INVALID_REQUEST');
    out.checkEvery = a.checkEvery as string;
  }
  if (a.remove !== undefined) {
    if (!Number.isSafeInteger(a.remove) || (a.remove as number) < 0 || (a.remove as number) > 20) throw new Error('INVALID_REQUEST');
    out.remove = a.remove as number;
  }
  return out;
}

export interface AcademicApi {
  todayList(): Promise<unknown>;
  folioGet(workId: string): Promise<unknown>;
  preview(artifactId: string, page: number): Promise<unknown>;
  openArtifact(artifactId: string): Promise<unknown>;
  modelAccess(): Promise<unknown>;
  pause(workId: string, expectedRecordVersion: number): Promise<unknown>;
  resume(workId: string, expectedRecordVersion: number): Promise<unknown>;
  abort(workId: string, expectedRecordVersion: number): Promise<unknown>;
  requestRevision(workId: string, expectedRecordVersion: number, notes: string): Promise<unknown>;
  providers(): Promise<unknown>;
  testProvider(providerId: string): Promise<unknown>;
  saveSettings(settings: unknown): Promise<unknown>;
  saveKey(key: string): Promise<unknown>;
  addAssignment(input: { title?: string; course?: string; due?: string; files: { name: string; bytes: Uint8Array }[] }): Promise<unknown>;
  imports(): Promise<unknown>;
  sources(): Promise<unknown>;
  addFolder(includeExisting: boolean): Promise<unknown>;
  updateSources(change: { checkEvery?: string; remove?: number }): Promise<unknown>;
  checkNow(): Promise<unknown>;
  student(): Promise<unknown>;
  saveStudent(student: unknown): Promise<unknown>;
}
