-- Work-level transitions do not invent an execution attempt. Preserve all v2 events.
CREATE TABLE events_v3 (
 id TEXT PRIMARY KEY, work_id TEXT NOT NULL REFERENCES work_orders(id),
 attempt_id TEXT REFERENCES attempts(id), payload TEXT NOT NULL, created_at TEXT NOT NULL,
 profile_id TEXT REFERENCES profile(id), requirement_revision_id TEXT REFERENCES revisions(id),
 attempt_seq INTEGER, ownership_epoch INTEGER, updated_at TEXT,
 schema_version INTEGER NOT NULL DEFAULT 3
);
INSERT INTO events_v3 SELECT * FROM events ORDER BY rowid;
DROP TABLE events;
ALTER TABLE events_v3 RENAME TO events;
-- Plan retention before moving bytes so restart can recover their association.
CREATE TABLE retained_files (
 id TEXT PRIMARY KEY, journal_id TEXT REFERENCES publication_journal(id),
 source_path TEXT, retained_path TEXT NOT NULL UNIQUE,
 phase TEXT NOT NULL CHECK(phase IN ('PLANNED','RETAINED','MISSING')),
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX retained_journal ON retained_files(journal_id);
UPDATE profile SET schema_version=3;
PRAGMA user_version=3;
