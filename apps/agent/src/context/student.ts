import type { Store } from '../store/database.ts';

// What the student tells the agent about themself (M2-04): their details for header blocks, their own
// writing preferences, and whether their school allows AI. Only the settings screen changes this; no
// assignment text and no model output can, and it is never inferred.

export interface StudentProfile {
  name: string;
  studentId: string;
  school: string;
  // Free text in the student's own words, e.g. "Never use em dashes. Write in first person."
  writingRules: string;
  aiAllowed: {
    // null: not confirmed. Otherwise when the student confirmed it.
    confirmedAt: string | null;
    // Per-course exceptions, by course name as it appears on the work: true allows, false forbids.
    courses: Record<string, boolean>;
  };
}

const KEY = 'student';
export const EMPTY_STUDENT: StudentProfile = Object.freeze({ name: '', studentId: '', school: '', writingRules: '', aiAllowed: { confirmedAt: null, courses: {} } }) as StudentProfile;

function invalid(): never {
  throw new Error('INVALID_SETTINGS');
}
const text = (value: unknown, max: number, lines = false) => {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.length > max || (lines ? /[\x00-\x09\x0b-\x1f]/ : /[\x00-\x1f]/).test(value.replace(/\r\n/g, '\n'))) invalid();
  return value.replace(/\r\n/g, '\n').trim();
};

export function validateStudent(value: unknown, previous: StudentProfile = EMPTY_STUDENT): StudentProfile {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  const v = value as Record<string, unknown>;
  const ai = (v.aiAllowed ?? {}) as Record<string, unknown>;
  if (typeof ai !== 'object' || Array.isArray(ai)) invalid();
  const courses = (ai.courses ?? {}) as Record<string, unknown>;
  if (typeof courses !== 'object' || Array.isArray(courses) || Object.keys(courses).length > 40) invalid();
  const courseRules: Record<string, boolean> = {};
  for (const [course, allowed] of Object.entries(courses)) {
    if (typeof allowed !== 'boolean') invalid();
    courseRules[text(course, 120) || invalid()] = allowed;
  }
  // The confirmation date is set here, at the moment the student ticks it, never taken from the caller.
  const confirmed = ai.confirmed === true;
  return {
    name: text(v.name, 120),
    studentId: text(v.studentId, 40),
    school: text(v.school, 160),
    writingRules: text(v.writingRules, 4000, true),
    aiAllowed: { confirmedAt: confirmed ? (previous.aiAllowed.confirmedAt ?? new Date().toISOString()) : null, courses: courseRules },
  };
}

export function loadStudent(store: Store): StudentProfile {
  const row = store.db.prepare('SELECT value FROM settings WHERE profile_id=? AND key=?').get(store.profileId, KEY) as { value: string } | undefined;
  if (!row) return structuredClone(EMPTY_STUDENT);
  try {
    const stored = JSON.parse(row.value) as StudentProfile;
    return { ...validateStudent({ ...stored, aiAllowed: { ...stored.aiAllowed, confirmed: stored.aiAllowed.confirmedAt !== null } }), aiAllowed: stored.aiAllowed };
  } catch {
    return structuredClone(EMPTY_STUDENT);
  }
}

export function saveStudent(store: Store, value: unknown): StudentProfile {
  const profile = validateStudent(value, loadStudent(store));
  const now = new Date().toISOString();
  store.db
    .prepare('INSERT INTO settings(profile_id,key,value,updated_at) VALUES(?,?,?,?) ON CONFLICT(profile_id,key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at')
    .run(store.profileId, KEY, JSON.stringify(profile), now);
  store.db.prepare('INSERT INTO ai_rule_history(profile_id,changed_at,value) VALUES(?,?,?)').run(store.profileId, now, JSON.stringify(profile.aiAllowed));
  return profile;
}

// Does the student allow AI for this course? A course rule wins over the overall confirmation.
export function aiConfirmed(profile: StudentProfile, course: string | null): boolean {
  if (course && Object.hasOwn(profile.aiAllowed.courses, course)) return profile.aiAllowed.courses[course];
  return profile.aiAllowed.confirmedAt !== null;
}

// The part of every writing prompt that comes from the student. Trusted, unlike the documents.
export function studentPromptBlock(profile: StudentProfile): string {
  const details = [
    profile.name && `Name: ${profile.name}`,
    profile.studentId && `Student ID: ${profile.studentId}`,
    profile.school && `School: ${profile.school}`,
  ].filter(Boolean);
  const parts: string[] = [];
  if (details.length) parts.push(`STUDENT DETAILS (use only where the assignment asks for a name or header block):\n${details.join('\n')}`);
  if (profile.writingRules) parts.push(`STUDENT WRITING PREFERENCES (written by the student; follow them unless the assignment itself requires otherwise):\n${profile.writingRules}`);
  return parts.join('\n\n');
}
