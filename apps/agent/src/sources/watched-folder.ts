import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { Store } from '../store/database.ts';
import { addAssignment, MAX_FILE_BYTES, MAX_FILES } from '../engine/assignments.ts';

// Folders the student points the agent at (M2-01). Every folder below one that holds an assignment
// file (PDF, Word, text) is one assignment; the first folder level is taken as the course, as in a
// "<course>/<term>/<activity>" school folder. Read only: nothing is ever written into a watched folder.
// A check that finds nothing new or changed uses no AI at all.

export type CheckEvery = '15m' | '30m' | '1h' | '1d';
export const CHECK_EVERY_MS: Record<CheckEvery, number> = { '15m': 15 * 60_000, '30m': 30 * 60_000, '1h': 60 * 60_000, '1d': 24 * 60 * 60_000 };

export interface WatchedFolder {
  path: string;
  // false: what is already there when the folder is added is finished work, only later arrivals count.
  includeExisting: boolean;
}
export interface AutonomySettings {
  checkEvery: CheckEvery;
  folders: WatchedFolder[];
}

const KEY = 'autonomy';
const MAX_FOLDERS = 10;
const MAX_DEPTH = 4;
const SUPPORTED = ['.pdf', '.docx', '.txt', '.md'];
// ponytail: name-based skip list for class notes and tooling; a per-folder exclude list if this misfires.
const SKIP = /^(\.|node_modules$|__pycache__$|venv$|notes$|lectures?$|slides$|readings$|resources$|materials$)/i;
export const DEFAULT_AUTONOMY: AutonomySettings = Object.freeze({ checkEvery: '30m', folders: [] }) as AutonomySettings;

function invalid(): never {
  throw new Error('INVALID_SETTINGS');
}

export function validateAutonomy(value: unknown, profileRoot?: string): AutonomySettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  const v = value as Record<string, unknown>;
  if (!Object.hasOwn(CHECK_EVERY_MS, v.checkEvery as string)) invalid();
  if (!Array.isArray(v.folders) || v.folders.length > MAX_FOLDERS) invalid();
  const folders = v.folders.map((entry) => {
    const f = entry as Record<string, unknown>;
    if (!f || typeof f.path !== 'string' || f.path.length > 400 || /[\x00-\x1f]/.test(f.path) || !isAbsolute(f.path) || f.path.startsWith('\\\\')) invalid();
    const path = resolve(f.path);
    // The engine's own private folder is never a source.
    if (profileRoot) {
      const a = path.toLowerCase(),
        b = resolve(profileRoot).toLowerCase();
      if (a === b || a.startsWith(b + sep) || b.startsWith(a + sep)) invalid();
    }
    return { path, includeExisting: f.includeExisting === true };
  });
  if (new Set(folders.map((f) => f.path.toLowerCase())).size !== folders.length) invalid();
  return { checkEvery: v.checkEvery as CheckEvery, folders };
}

export function loadAutonomy(store: Store): AutonomySettings {
  const row = store.db.prepare('SELECT value FROM settings WHERE profile_id=? AND key=?').get(store.profileId, KEY) as { value: string } | undefined;
  if (!row) return structuredClone(DEFAULT_AUTONOMY);
  try {
    return validateAutonomy(JSON.parse(row.value));
  } catch {
    return structuredClone(DEFAULT_AUTONOMY);
  }
}

export function saveAutonomy(store: Store, profileRoot: string, value: unknown): AutonomySettings {
  const settings = validateAutonomy(value, profileRoot);
  store.db
    .prepare('INSERT INTO settings(profile_id,key,value,updated_at) VALUES(?,?,?,?) ON CONFLICT(profile_id,key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at')
    .run(store.profileId, KEY, JSON.stringify(settings), new Date().toISOString());
  return settings;
}

interface Found {
  relativePath: string;
  files: { name: string; path: string; size: number }[];
}

// Real directories only: links and junctions are never followed, so a scan cannot leave the folder.
function walk(root: string): Found[] {
  const found: Found[] = [];
  const visit = (directory: string, depth: number) => {
    let names: string[];
    try {
      names = readdirSync(directory);
    } catch {
      return;
    }
    const files: Found['files'] = [];
    for (const name of names.sort()) {
      const path = join(directory, name);
      let stat;
      try {
        stat = lstatSync(path);
      } catch {
        continue;
      }
      if (stat.isSymbolicLink()) continue;
      if (stat.isDirectory()) {
        if (depth < MAX_DEPTH && !SKIP.test(name)) visit(path, depth + 1);
      } else if (stat.isFile() && SUPPORTED.includes(extname(name).toLowerCase()) && stat.size > 0 && stat.size <= MAX_FILE_BYTES) files.push({ name, path, size: stat.size });
    }
    if (files.length && directory !== root) found.push({ relativePath: relative(root, directory).split(sep).join('/'), files });
  };
  visit(root, 0);
  return found;
}

function contentHash(files: Found['files']): string {
  const hash = createHash('sha256');
  for (const file of files) hash.update(`${file.name}\0${file.size}\0`).update(createHash('sha256').update(readFileSync(file.path)).digest());
  return hash.digest('hex');
}

export interface ScanResult {
  root: string;
  found: number;
  queued: number;
  error: string | null;
}

export async function scanFolder(store: Store, profileRoot: string, folder: WatchedFolder, trigger: string): Promise<ScanResult> {
  const root = folder.path;
  const now = () => new Date().toISOString();
  const started = now();
  const firstScan = !store.db.prepare('SELECT 1 FROM source_scans WHERE profile_id=? AND root=? AND finished_at IS NOT NULL').get(store.profileId, root);
  const record = (found: number, queued: number, error: string | null) => {
    store.db
      .prepare(
        `INSERT INTO source_scans(profile_id,root,started_at,finished_at,trigger,found,queued,error) VALUES(?,?,?,?,?,?,?,?)
         ON CONFLICT(profile_id,root) DO UPDATE SET started_at=excluded.started_at, finished_at=excluded.finished_at, trigger=excluded.trigger, found=excluded.found, queued=excluded.queued, error=excluded.error`,
      )
      .run(store.profileId, root, started, error ? null : now(), trigger, found, queued, error);
    return { root, found, queued, error };
  };
  if (!existsSync(root) || !lstatSync(root).isDirectory() || lstatSync(root).isSymbolicLink()) return record(0, 0, 'FOLDER_NOT_FOUND');

  let queued = 0;
  const found = walk(root);
  for (const entry of found) {
    let hash: string;
    try {
      hash = contentHash(entry.files);
    } catch {
      continue; // being written right now; the next check sees it
    }
    const known = store.db
      .prepare('SELECT content_hash, state, project_id, work_id FROM source_observations WHERE profile_id=? AND root=? AND relative_path=?')
      .get(store.profileId, root, entry.relativePath) as { content_hash: string; state: string; project_id: string | null; work_id: string | null } | undefined;
    if (known?.content_hash === hash) continue;
    const save = (state: string, reason: string | null, projectId: string | null, workId: string | null) =>
      store.db
        .prepare(
          `INSERT INTO source_observations(profile_id,root,relative_path,content_hash,state,reason,project_id,work_id,first_seen,last_changed) VALUES(?,?,?,?,?,?,?,?,?,?)
           ON CONFLICT(profile_id,root,relative_path) DO UPDATE SET content_hash=excluded.content_hash, state=excluded.state, reason=excluded.reason,
             project_id=excluded.project_id, work_id=excluded.work_id, last_changed=excluded.last_changed`,
        )
        .run(store.profileId, root, entry.relativePath, hash, state, reason, projectId, workId, now(), now());
    // Finished work that was already there stays untouched, even when the student edits it later.
    if ((!known && firstScan && !folder.includeExisting) || known?.state === 'BASELINE') {
      save('BASELINE', null, null, null);
      continue;
    }
    const files = entry.files.slice(0, MAX_FILES).map((file) => ({ name: file.name, bytes: readFileSync(file.path) }));
    const parts = entry.relativePath.split('/');
    try {
      const added = await addAssignment(store, profileRoot, {
        title: parts.at(-1)!.slice(0, 200),
        ...(parts.length > 1 ? { course: parts[0].slice(0, 120) } : {}),
        files,
        ...(known?.project_id ? { projectId: known.project_id } : {}),
      });
      // The requirements changed: every older order of this project is out of date. Its files stay for
      // history; one still running is stopped first so it cannot publish against the old version.
      if (known?.project_id) {
        const older = store.db
          .prepare("SELECT id, current_attempt_id FROM work_orders WHERE project_id=? AND profile_id=? AND id<>? AND state NOT IN ('CANCELLED','STALE')")
          .all(known.project_id, store.profileId, added.workId) as { id: string; current_attempt_id: string | null }[];
        for (const work of older)
          try {
            if (work.current_attempt_id) store.takeOver(work.id);
            store.markStale(work.id, 'REQUIREMENTS_CHANGED');
          } catch {
            // changed meanwhile; the student can still see it
          }
      }
      save('QUEUED', entry.files.length > MAX_FILES ? 'TOO_MANY_FILES_FIRST_KEPT' : null, added.projectId, added.workId);
      queued++;
    } catch (error) {
      const code = (error as Error).message;
      save('FAILED', /^[A-Z_]{3,64}$/.test(code) ? code : 'IMPORT_FAILED', known?.project_id ?? null, known?.work_id ?? null);
    }
  }
  return record(found.length, queued, null);
}

export function scanStatus(store: Store) {
  return store.db
    .prepare('SELECT root, started_at AS startedAt, finished_at AS finishedAt, trigger, found, queued, error FROM source_scans WHERE profile_id=? ORDER BY root')
    .all(store.profileId);
}
