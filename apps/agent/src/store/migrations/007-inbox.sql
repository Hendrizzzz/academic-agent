ALTER TABLE local_assignments RENAME TO local_assignments_v6;
CREATE TABLE local_assignments (
  digest TEXT NOT NULL,
  revision_id TEXT PRIMARY KEY REFERENCES revisions(id),
  work_id TEXT NOT NULL UNIQUE REFERENCES work_orders(id),
  profile_id TEXT NOT NULL REFERENCES profile(id),
  snapshot TEXT NOT NULL,
  source_key TEXT
);
INSERT INTO local_assignments SELECT *, NULL FROM local_assignments_v6;
DROP TABLE local_assignments_v6;
CREATE UNIQUE INDEX manual_assignment ON local_assignments(profile_id,digest) WHERE source_key IS NULL;
CREATE INDEX inbox_history ON local_assignments(profile_id,source_key);
CREATE TABLE inbox_checks (
  profile_id TEXT PRIMARY KEY REFERENCES profile(id),
  checked_at TEXT NOT NULL,
  skipped INTEGER NOT NULL,
  added INTEGER NOT NULL
);
UPDATE profile SET schema_version=7;
PRAGMA user_version=7;
