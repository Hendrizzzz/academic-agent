CREATE TABLE school_snapshots (
  profile_id TEXT NOT NULL REFERENCES profile(id),
  identity_key TEXT NOT NULL,
  digest TEXT NOT NULL,
  observation_id TEXT NOT NULL REFERENCES observations(id),
  snapshot TEXT NOT NULL CHECK (json_valid(snapshot)),
  PRIMARY KEY(profile_id,identity_key,digest)
);
CREATE TABLE school_work (
  profile_id TEXT NOT NULL REFERENCES profile(id),
  identity_key TEXT NOT NULL,
  digest TEXT NOT NULL,
  revision_id TEXT PRIMARY KEY REFERENCES revisions(id),
  work_id TEXT NOT NULL UNIQUE REFERENCES work_orders(id),
  course TEXT NOT NULL,
  title TEXT NOT NULL,
  instructions TEXT NOT NULL,
  coverage TEXT NOT NULL,
  FOREIGN KEY(profile_id,identity_key,digest) REFERENCES school_snapshots(profile_id,identity_key,digest)
);
CREATE INDEX school_history ON school_work(profile_id,identity_key);
CREATE TABLE school_scans (
  profile_id TEXT PRIMARY KEY REFERENCES profile(id),
  account_key TEXT NOT NULL,
  scanned_at TEXT NOT NULL,
  coverage TEXT NOT NULL CHECK (json_valid(coverage))
);
UPDATE profile SET schema_version=8;
PRAGMA user_version=8;
