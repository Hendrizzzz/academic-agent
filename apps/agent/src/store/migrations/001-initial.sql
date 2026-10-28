CREATE TABLE profile (id TEXT PRIMARY KEY, schema_version INTEGER NOT NULL);
CREATE TABLE projects (id TEXT PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profile(id), created_at TEXT NOT NULL);
CREATE TABLE revisions (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), created_at TEXT NOT NULL);
CREATE TABLE work_orders (
 id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
 requirement_revision_id TEXT NOT NULL REFERENCES revisions(id), action TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'READY_TO_PREPARE', current_attempt_id TEXT,
 attempt_seq INTEGER NOT NULL DEFAULT 0, ownership_epoch INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL, UNIQUE(project_id, requirement_revision_id, action)
);
CREATE TABLE attempts (id TEXT PRIMARY KEY, work_id TEXT NOT NULL REFERENCES work_orders(id), seq INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE checkpoints (id TEXT PRIMARY KEY, work_id TEXT NOT NULL REFERENCES work_orders(id), attempt_id TEXT NOT NULL REFERENCES attempts(id), payload TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE events (id TEXT PRIMARY KEY, work_id TEXT NOT NULL REFERENCES work_orders(id), attempt_id TEXT NOT NULL REFERENCES attempts(id), payload TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE publication_journal (id TEXT PRIMARY KEY, work_id TEXT NOT NULL REFERENCES work_orders(id), fence TEXT NOT NULL, sha256 TEXT NOT NULL, phase TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE artifacts (id TEXT PRIMARY KEY REFERENCES publication_journal(id), work_id TEXT NOT NULL REFERENCES work_orders(id), sha256 TEXT NOT NULL, path TEXT NOT NULL, readiness TEXT NOT NULL, created_at TEXT NOT NULL);
PRAGMA user_version = 1;
