-- Immutable verification report per published artifact version (M1-05). The report body is
-- stored verbatim with its hash; it can never be updated or deleted, so a published version's
-- readiness evidence cannot be rewritten after the fact.
CREATE TABLE verification_reports (
 id TEXT PRIMARY KEY,
 artifact_id TEXT NOT NULL UNIQUE REFERENCES artifacts(id),
 work_id TEXT NOT NULL REFERENCES work_orders(id),
 profile_id TEXT NOT NULL REFERENCES profile(id),
 requirement_revision_id TEXT NOT NULL REFERENCES revisions(id),
 readiness TEXT NOT NULL CHECK(readiness IN ('PREPARED_PRIVATE','DRAFT_INCOMPLETE')),
 sha256 TEXT NOT NULL,
 body TEXT NOT NULL,
 brief TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE INDEX verification_reports_work ON verification_reports(work_id);
CREATE TRIGGER verification_reports_no_update BEFORE UPDATE ON verification_reports
BEGIN SELECT RAISE(ABORT, 'IMMUTABLE_REPORT'); END;
CREATE TRIGGER verification_reports_no_delete BEFORE DELETE ON verification_reports
BEGIN SELECT RAISE(ABORT, 'IMMUTABLE_REPORT'); END;
UPDATE profile SET schema_version=4;
PRAGMA user_version=4;
