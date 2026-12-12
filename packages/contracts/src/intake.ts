export interface AssignmentInput {
  title: string;
  course: string;
  due: string;
  instructions: string;
  rubric: string;
}

export interface Preferences {
  providers: string[];
  writer: string;
  reviewer: string;
  intervalMinutes: number;
  aiAllowed: boolean;
}

export interface SavedPreferences extends Preferences {
  version: number;
  confirmedAt: string | null;
}

function invalid(): never { throw new Error('INVALID_REQUEST'); }

function fields(value: unknown, keys: string[]) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) invalid();
  return value as Record<string, unknown>;
}

function text(value: unknown, max: number, multiline = false): string {
  if (typeof value !== 'string' || value.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ud800-\udfff]/u.test(value) ||
      (!multiline && /[\r\n\t]/.test(value))) invalid();
  return value.replace(/\r\n?/g, '\n').trim();
}

export function assignmentInput(value: unknown): AssignmentInput {
  const a = fields(value, ['title', 'course', 'due', 'instructions', 'rubric']);
  const title = text(a.title, 180);
  const course = text(a.course, 120);
  const due = text(a.due, 10);
  const instructions = text(a.instructions, 24000, true);
  const rubric = text(a.rubric, 8000, true);
  if (!title || !instructions) invalid();
  if (due && (!/^\d{4}-\d{2}-\d{2}$/.test(due) || !Number.isFinite(Date.parse(due)) ||
      new Date(due).toISOString().slice(0, 10) !== due)) invalid();
  return { title, course, due, instructions, rubric };
}

const providers = ['gemini', 'claude', 'codex', 'opencode', 'other'];
export function preferences(value: unknown): Preferences {
  const p = fields(value, ['providers', 'writer', 'reviewer', 'intervalMinutes', 'aiAllowed']);
  const ids = p.providers;
  if (!Array.isArray(ids) || ids.length > providers.length || new Set(ids).size !== ids.length ||
      !Array.from(ids).every(id => providers.includes(id))) invalid();
  const role = (v: unknown) => typeof v === 'string' && (!v || ids.includes(v)) ? v : invalid();
  if (typeof p.intervalMinutes !== 'number' || ![15, 30, 60, 1440].includes(p.intervalMinutes) ||
      typeof p.aiAllowed !== 'boolean') invalid();
  return { providers: [...ids], writer: role(p.writer), reviewer: role(p.reviewer),
    intervalMinutes: p.intervalMinutes, aiAllowed: p.aiAllowed };
}
