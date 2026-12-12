CREATE TABLE local_assignments (
  digest TEXT PRIMARY KEY,
  revision_id TEXT NOT NULL UNIQUE REFERENCES revisions(id),
  work_id TEXT NOT NULL UNIQUE REFERENCES work_orders(id),
  profile_id TEXT NOT NULL REFERENCES profile(id),
  snapshot TEXT NOT NULL
);
CREATE TABLE preferences (
  profile_id TEXT PRIMARY KEY REFERENCES profile(id),
  version INTEGER NOT NULL,
  confirmed_at TEXT,
  payload TEXT NOT NULL
);
UPDATE profile SET schema_version=6;
PRAGMA user_version=6;
