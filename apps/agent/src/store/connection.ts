import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SQL } from './sql.ts';

export class StoreConnection {
  db: DatabaseSync;
  root: string;
  profileId: string;
  closed = false;
  constructor(root: string, profileId: string) {
    this.root = root;
    this.profileId = profileId;
    mkdirSync(root, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(join(root, 'engine.sqlite'));
    try {
      this.db.exec(SQL.configureDatabase);
      if (this.journalMode() !== 'wal') throw new Error('WAL_UNAVAILABLE');
      const version = this.schemaVersion();
      if (version === 0)
        this.transaction(() => {
          this.db.exec(
            readFileSync(new URL('./migrations/001-initial.sql', import.meta.url), 'utf8'),
          );
          this.db.prepare(SQL.insertProfile).run(profileId);
        });
      if (this.db.prepare(SQL.selectProfile).get()?.id !== profileId)
        throw new Error('PROFILE_MISMATCH');
      if (this.schemaVersion() === 1)
        this.transaction(() =>
          this.db.exec(
            readFileSync(
              new URL('./migrations/002-compatible-records.sql', import.meta.url),
              'utf8',
            ),
          ),
        );
      if (this.schemaVersion() === 2)
        this.transaction(() =>
          this.db.exec(
            readFileSync(new URL('./migrations/003-work-audit.sql', import.meta.url), 'utf8'),
          ),
        );
      if (this.schemaVersion() === 3)
        this.transaction(() =>
          this.db.exec(
            readFileSync(
              new URL('./migrations/004-verification-reports.sql', import.meta.url),
              'utf8',
            ),
          ),
        );
      if (this.schemaVersion() === 4)
        this.transaction(() =>
          this.db.exec(
            readFileSync(new URL('./migrations/005-revision-requests.sql', import.meta.url), 'utf8'),
          ),
        );
      if (this.schemaVersion() === 5)
        this.transaction(() =>
          this.db.exec(readFileSync(new URL('./migrations/006-local-intake.sql', import.meta.url), 'utf8')),
        );
      if (this.schemaVersion() === 6)
        this.transaction(() =>
          this.db.exec(readFileSync(new URL('./migrations/007-inbox.sql', import.meta.url), 'utf8')),
        );
      if (this.schemaVersion() === 7)
        this.transaction(() =>
          this.db.exec(readFileSync(new URL('./migrations/008-school.sql', import.meta.url), 'utf8')),
        );
      if (this.schemaVersion() !== 8) throw new Error('UNSUPPORTED_SCHEMA');
    } catch (error) {
      this.close();
      throw error;
    }
  }

  close() {
    if (!this.closed) {
      this.db.close();
      this.closed = true;
    }
  }

  schemaVersion() {
    return Number(this.db.prepare(SQL.schemaVersion).get()?.user_version);
  }

  journalMode() {
    return this.db.prepare(SQL.journalMode).get()?.journal_mode;
  }

  transaction<T>(fn: () => T): T {
    this.db.exec(SQL.beginTransaction);
    try {
      const result = fn();
      this.db.exec(SQL.commitTransaction);
      return result;
    } catch (error) {
      try {
        if (this.db.isTransaction) this.db.exec(SQL.rollbackTransaction);
      } catch {
        try {
          this.close();
        } catch {
          /* Preserve the primary failure; no further writes. */
        }
      }
      throw error;
    }
  }
}
