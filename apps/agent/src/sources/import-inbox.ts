import { closeSync, fstatSync, lstatSync, mkdirSync, openSync, opendirSync, readSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, basename, extname } from 'node:path';
import type { Store } from '../store/database.ts';
import { importAssignment } from '../transport/intake.ts';

export function inboxPath(root: string): string {
  const path = join(realpathSync.native(root), 'Assignment Inbox');
  mkdirSync(path, { recursive: true });
  const stat = lstatSync(path);
  if (!stat.isDirectory() || stat.isSymbolicLink() || realpathSync.native(path) !== path)
    throw new Error('UNSAFE_INBOX');
  return path;
}

function readText(directory: string, name: string) {
  const file = join(directory, name);
  const before = lstatSync(file);
  if (!before.isFile() || before.nlink !== 1 || before.size > 32768 || realpathSync.native(file) !== file)
    throw new Error('UNSAFE_SOURCE');
  const fd = openSync(file, 'r');
  try {
    const opened = fstatSync(fd);
    if (!opened.isFile() || opened.nlink !== 1 || before.dev !== opened.dev || before.ino !== opened.ino)
      throw new Error('UNSAFE_SOURCE');
    const bytes = Buffer.alloc(before.size + 1);
    const count = readSync(fd, bytes);
    const after = fstatSync(fd);
    if (count !== before.size || after.size !== before.size || before.mtimeMs !== after.mtimeMs ||
        after.nlink !== 1 || realpathSync.native(file) !== file) throw new Error('SOURCE_CHANGED');
    return new TextDecoder('utf8', { fatal: true }).decode(bytes.subarray(0, count));
  } finally { closeSync(fd); }
}

export function inboxStatus(store: Store) {
  const row = store.db.prepare('SELECT * FROM inbox_checks WHERE profile_id=?').get(store.profileId);
  return { checkedAt: row ? String(row.checked_at) : null, added: Number(row?.added ?? 0), skipped: Number(row?.skipped ?? 0) };
}

// Only files intentionally placed in the private, app-owned inbox are eligible.
// No recursion, filesystem paths from IPC, deletion, or implied school access.
export function scanInbox(store: Store) {
  let skipped = 0, added = 0;
  try {
    const directory = inboxPath(store.root);
    const dir = opendirSync(directory);
    try {
      let entry;
      while ((entry = dir.readSync()) !== null) {
        const name = entry.name;
        if (!/\.(txt|md)$/i.test(name) || /^[.~]/.test(name)) continue;
        try {
          if (!entry.isFile()) throw new Error('UNSAFE_SOURCE');
          const instructions = readText(directory, name);
          const source = createHash('sha256').update(name.toLowerCase()).digest('hex');
          const result = importAssignment(store, {
            title: basename(name, extname(name)), course: '', due: '', instructions, rubric: '',
          }, source);
          if (!result.duplicate) added++;
        } catch (error) {
          if (store.closed) throw error;
          skipped++;
        }
      }
    } finally { dir.closeSync(); }
  } catch (error) {
    if (store.closed) throw error;
    skipped++;
  }
  store.db.prepare('INSERT OR REPLACE INTO inbox_checks(profile_id, checked_at, added, skipped) VALUES (?,?,?,?)')
    .run(store.profileId, new Date().toISOString(), added, skipped);
  return inboxStatus(store);
}
