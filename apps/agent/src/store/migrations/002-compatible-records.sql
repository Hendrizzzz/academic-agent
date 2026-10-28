-- Preserve v1 IDs and bytes. Unknown historical fence values remain NULL.
ALTER TABLE projects ADD COLUMN updated_at TEXT;
ALTER TABLE projects ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 2;
ALTER TABLE projects ADD COLUMN payload TEXT;
UPDATE projects SET updated_at=created_at;
ALTER TABLE revisions ADD COLUMN profile_id TEXT REFERENCES profile(id);
ALTER TABLE revisions ADD COLUMN updated_at TEXT;
ALTER TABLE revisions ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 2;
ALTER TABLE revisions ADD COLUMN payload TEXT;
UPDATE revisions SET profile_id=(SELECT profile_id FROM projects WHERE projects.id=revisions.project_id), updated_at=created_at;
CREATE TRIGGER immutable_revision BEFORE UPDATE ON revisions BEGIN SELECT RAISE(ABORT,'IMMUTABLE_REVISION'); END;
CREATE TRIGGER immutable_revision_delete BEFORE DELETE ON revisions BEGIN SELECT RAISE(ABORT,'IMMUTABLE_REVISION'); END;
CREATE TABLE observations (
 id TEXT PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profile(id), identity_key TEXT NOT NULL,
 snapshot_hash TEXT NOT NULL, observation_hash TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)),
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, schema_version INTEGER NOT NULL DEFAULT 2,
 UNIQUE(profile_id,identity_key,snapshot_hash,observation_hash)
);
ALTER TABLE work_orders ADD COLUMN profile_id TEXT REFERENCES profile(id);
ALTER TABLE work_orders ADD COLUMN updated_at TEXT;
ALTER TABLE work_orders ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 2;
ALTER TABLE work_orders ADD COLUMN record_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE work_orders ADD COLUMN route_id TEXT;
ALTER TABLE work_orders ADD COLUMN retry_at TEXT;
ALTER TABLE work_orders ADD COLUMN reason TEXT;
ALTER TABLE work_orders ADD COLUMN next_action TEXT;
ALTER TABLE work_orders ADD COLUMN resume_state TEXT;
UPDATE work_orders SET profile_id=(SELECT profile_id FROM projects WHERE projects.id=work_orders.project_id), updated_at=created_at;
CREATE TRIGGER valid_work_insert BEFORE INSERT ON work_orders
 WHEN NEW.state NOT IN ('DISCOVERED','UNDERSTANDING','READY_TO_PREPARE','PREPARING','VERIFYING','PREPARED_PRIVATE','DRAFT_INCOMPLETE','WAITING_SOURCE','WAITING_MODEL','WAITING_BROWSER','NEEDS_YOU','PAUSED','CANCELLED','RETRYING','FAILED','STALE')
 BEGIN SELECT RAISE(ABORT,'INVALID_STATE'); END;
CREATE TRIGGER valid_work_update BEFORE UPDATE OF state ON work_orders
 WHEN NEW.state NOT IN ('DISCOVERED','UNDERSTANDING','READY_TO_PREPARE','PREPARING','VERIFYING','PREPARED_PRIVATE','DRAFT_INCOMPLETE','WAITING_SOURCE','WAITING_MODEL','WAITING_BROWSER','NEEDS_YOU','PAUSED','CANCELLED','RETRYING','FAILED','STALE')
 BEGIN SELECT RAISE(ABORT,'INVALID_STATE'); END;
ALTER TABLE attempts ADD COLUMN profile_id TEXT REFERENCES profile(id);
ALTER TABLE attempts ADD COLUMN project_id TEXT REFERENCES projects(id);
ALTER TABLE attempts ADD COLUMN requirement_revision_id TEXT REFERENCES revisions(id);
ALTER TABLE attempts ADD COLUMN ownership_epoch INTEGER;
ALTER TABLE attempts ADD COLUMN active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1));
ALTER TABLE attempts ADD COLUMN updated_at TEXT;
ALTER TABLE attempts ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 2;
UPDATE attempts SET profile_id=(SELECT profile_id FROM work_orders WHERE work_orders.id=attempts.work_id),
 project_id=(SELECT project_id FROM work_orders WHERE work_orders.id=attempts.work_id),
 requirement_revision_id=(SELECT requirement_revision_id FROM work_orders WHERE work_orders.id=attempts.work_id),
 active=EXISTS(SELECT 1 FROM work_orders WHERE current_attempt_id=attempts.id), updated_at=created_at;
CREATE UNIQUE INDEX one_active_revision ON attempts(profile_id,project_id,requirement_revision_id) WHERE active=1;
CREATE UNIQUE INDEX one_attempt_sequence ON attempts(work_id,seq);
ALTER TABLE checkpoints ADD COLUMN profile_id TEXT REFERENCES profile(id);
ALTER TABLE checkpoints ADD COLUMN requirement_revision_id TEXT REFERENCES revisions(id);
ALTER TABLE checkpoints ADD COLUMN attempt_seq INTEGER;
ALTER TABLE checkpoints ADD COLUMN ownership_epoch INTEGER;
ALTER TABLE checkpoints ADD COLUMN updated_at TEXT;
ALTER TABLE checkpoints ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 2;
UPDATE checkpoints SET profile_id=(SELECT profile_id FROM work_orders WHERE work_orders.id=checkpoints.work_id),
 requirement_revision_id=(SELECT requirement_revision_id FROM work_orders WHERE work_orders.id=checkpoints.work_id),
 attempt_seq=(SELECT seq FROM attempts WHERE attempts.id=checkpoints.attempt_id), updated_at=created_at;
ALTER TABLE events ADD COLUMN profile_id TEXT REFERENCES profile(id);
ALTER TABLE events ADD COLUMN requirement_revision_id TEXT REFERENCES revisions(id);
ALTER TABLE events ADD COLUMN attempt_seq INTEGER;
ALTER TABLE events ADD COLUMN ownership_epoch INTEGER;
ALTER TABLE events ADD COLUMN updated_at TEXT;
ALTER TABLE events ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 2;
UPDATE events SET profile_id=(SELECT profile_id FROM work_orders WHERE work_orders.id=events.work_id),
 requirement_revision_id=(SELECT requirement_revision_id FROM work_orders WHERE work_orders.id=events.work_id),
 attempt_seq=(SELECT seq FROM attempts WHERE attempts.id=events.attempt_id), updated_at=created_at;
ALTER TABLE publication_journal ADD COLUMN profile_id TEXT REFERENCES profile(id);
ALTER TABLE publication_journal ADD COLUMN updated_at TEXT;
ALTER TABLE publication_journal ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 2;
ALTER TABLE publication_journal ADD COLUMN quarantine_path TEXT;
UPDATE publication_journal SET profile_id=(SELECT profile_id FROM work_orders WHERE work_orders.id=publication_journal.work_id), updated_at=created_at;
ALTER TABLE artifacts ADD COLUMN profile_id TEXT REFERENCES profile(id);
ALTER TABLE artifacts ADD COLUMN requirement_revision_id TEXT REFERENCES revisions(id);
ALTER TABLE artifacts ADD COLUMN ownership_epoch INTEGER;
ALTER TABLE artifacts ADD COLUMN version_id TEXT;
ALTER TABLE artifacts ADD COLUMN parent_artifact_id TEXT REFERENCES artifacts(id);
ALTER TABLE artifacts ADD COLUMN content_type TEXT;
ALTER TABLE artifacts ADD COLUMN updated_at TEXT;
ALTER TABLE artifacts ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 2;
ALTER TABLE artifacts ADD COLUMN integrity_status TEXT NOT NULL DEFAULT 'UNCHECKED';
UPDATE artifacts SET profile_id=(SELECT profile_id FROM work_orders WHERE work_orders.id=artifacts.work_id),
 requirement_revision_id=(SELECT requirement_revision_id FROM work_orders WHERE work_orders.id=artifacts.work_id),
 version_id=id, updated_at=created_at;
UPDATE profile SET schema_version=2;
PRAGMA user_version=2;
