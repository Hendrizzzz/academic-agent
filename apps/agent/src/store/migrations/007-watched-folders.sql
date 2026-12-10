-- M2-01: assignment folders the engine found in the student's watched folders. One row per folder; the
-- content hash makes an unchanged check free, and the work it led to is kept for tracing.
CREATE TABLE source_observations (
 profile_id TEXT NOT NULL REFERENCES profile(id),
 root TEXT NOT NULL,
 relative_path TEXT NOT NULL,
 content_hash TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('BASELINE','QUEUED','FAILED','EMPTY')),
 reason TEXT,
 project_id TEXT REFERENCES projects(id),
 work_id TEXT,
 first_seen TEXT NOT NULL,
 last_changed TEXT NOT NULL,
 PRIMARY KEY(profile_id, root, relative_path)
);
CREATE TABLE source_scans (
 profile_id TEXT NOT NULL REFERENCES profile(id),
 root TEXT NOT NULL,
 started_at TEXT NOT NULL,
 finished_at TEXT,
 trigger TEXT NOT NULL,
 found INTEGER NOT NULL DEFAULT 0,
 queued INTEGER NOT NULL DEFAULT 0,
 error TEXT,
 PRIMARY KEY(profile_id, root)
);
-- M2-04: every change to the student's "my school allows AI" answer, with its date.
CREATE TABLE ai_rule_history (
 profile_id TEXT NOT NULL REFERENCES profile(id),
 changed_at TEXT NOT NULL,
 value TEXT NOT NULL
);
UPDATE profile SET schema_version=7;
PRAGMA user_version=7;
