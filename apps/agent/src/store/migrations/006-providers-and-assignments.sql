-- P-01: the student's AI provider choices, the last connection test of each provider, the pay-per-use
-- spending ledger, and assignments the student added (title, course, due date, captured documents, plan).
CREATE TABLE settings (
 profile_id TEXT NOT NULL REFERENCES profile(id),
 key TEXT NOT NULL,
 value TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 PRIMARY KEY(profile_id, key)
);
CREATE TABLE provider_checks (
 profile_id TEXT NOT NULL REFERENCES profile(id),
 provider_id TEXT NOT NULL,
 result TEXT NOT NULL CHECK(result IN ('CONNECTED','NOT_SIGNED_IN','LIMIT_REACHED','FAILED')),
 version TEXT,
 detail TEXT,
 checked_at TEXT NOT NULL,
 PRIMARY KEY(profile_id, provider_id)
);
CREATE TABLE spend_ledger (
 id TEXT PRIMARY KEY,
 profile_id TEXT NOT NULL REFERENCES profile(id),
 provider_id TEXT NOT NULL,
 work_id TEXT,
 micro_usd INTEGER NOT NULL CHECK(micro_usd >= 0),
 recorded_at TEXT NOT NULL
);
CREATE TABLE assignments (
 revision_id TEXT PRIMARY KEY REFERENCES revisions(id),
 project_id TEXT NOT NULL REFERENCES projects(id),
 profile_id TEXT NOT NULL REFERENCES profile(id),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),
 course TEXT,
 due TEXT,
 material TEXT NOT NULL CHECK(material IN ('COURSEWORK','SYNTHETIC_PUBLIC')),
 documents TEXT NOT NULL,
 plan TEXT,
 created_at TEXT NOT NULL
);
UPDATE profile SET schema_version=6;
PRAGMA user_version=6;
