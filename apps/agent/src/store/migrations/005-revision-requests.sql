-- A student revision request becomes a new sibling work order on the same requirement revision,
-- carrying the notes and the parent artifact it revises (M1-06).
CREATE TABLE revision_requests (
 id TEXT PRIMARY KEY,
 work_id TEXT NOT NULL UNIQUE REFERENCES work_orders(id),
 source_work_id TEXT NOT NULL REFERENCES work_orders(id),
 parent_artifact_id TEXT REFERENCES artifacts(id),
 notes TEXT NOT NULL CHECK(length(notes) BETWEEN 1 AND 5000),
 profile_id TEXT NOT NULL REFERENCES profile(id),
 created_at TEXT NOT NULL
);
UPDATE profile SET schema_version=5;
PRAGMA user_version=5;
