// Named statements keep column/value order and transaction semantics visible.
export const SQL = {
  configureDatabase: `
    PRAGMA foreign_keys=ON;
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=FULL;
    PRAGMA busy_timeout=5000;
  `,
  insertProfile: `
    INSERT INTO profile
    VALUES (?, 1)
  `,
  selectProfile: `
    SELECT id
    FROM profile
  `,
  schemaVersion: `
    PRAGMA user_version
  `,
  journalMode: `
    PRAGMA journal_mode
  `,
  // Keep transaction controls byte-identical for database failure instrumentation.
  beginTransaction: 'BEGIN IMMEDIATE',
  commitTransaction: 'COMMIT',
  rollbackTransaction: 'ROLLBACK',
  insertProject: `
    INSERT INTO projects (
      id,
      profile_id,
      created_at,
      updated_at,
      payload
    )
    VALUES (?, ?, ?, ?, ?)
  `,
  insertRevision: `
    INSERT INTO revisions (
      id,
      project_id,
      created_at,
      profile_id,
      updated_at,
      payload
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `,
  insertObservation: `
    INSERT INTO observations (
      id,
      profile_id,
      identity_key,
      snapshot_hash,
      observation_hash,
      payload,
      created_at,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(profile_id, identity_key, snapshot_hash, observation_hash) DO NOTHING
  `,
  selectObservationIdentity: `
    SELECT id
    FROM observations
    WHERE profile_id=?
      AND identity_key=?
      AND snapshot_hash=?
      AND observation_hash=?
  `,
  selectEnvelope: (table: 'observations' | 'revisions' | 'projects') => `
    SELECT *
    FROM ${table}
    WHERE id=?
      AND profile_id=?
  `,
  selectCheckpoint: `
    SELECT *
    FROM checkpoints
    WHERE id=?
      AND profile_id=?
  `,
  selectProjectRevision: `
    SELECT id
    FROM revisions
    WHERE id=?
      AND project_id=?
  `,
  insertWork: `
    INSERT INTO work_orders (
      id,
      project_id,
      requirement_revision_id,
      action,
      created_at,
      profile_id,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(project_id, requirement_revision_id, action) DO NOTHING
  `,
  selectEnqueuedWork: `
    SELECT *
    FROM work_orders
    WHERE project_id=?
      AND requirement_revision_id=?
      AND action=?
  `,
  selectWork: `
    SELECT *
    FROM work_orders
    WHERE id=?
      AND profile_id=?
  `,
  selectActiveAttempt: `
    SELECT id
    FROM attempts
    WHERE profile_id=?
      AND project_id=?
      AND requirement_revision_id=?
      AND active=1
  `,
  insertAttempt: `
    INSERT INTO attempts (
      id,
      work_id,
      seq,
      created_at,
      profile_id,
      project_id,
      requirement_revision_id,
      ownership_epoch,
      active,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `,
  claimWork: `
    UPDATE work_orders
    SET current_attempt_id=?,
        attempt_seq=?,
        state='PREPARING',
        reason=NULL,
        next_action=NULL,
        updated_at=?,
        record_version=record_version+1
    WHERE id=?
      AND current_attempt_id IS NULL
      AND attempt_seq=?
  `,
  selectLatestCheckpoint: `
    SELECT id
    FROM checkpoints
    WHERE work_id=?
    ORDER BY rowid DESC
    LIMIT 1
  `,
  insertAuditEvent: `
    INSERT INTO events (
      id,
      work_id,
      attempt_id,
      payload,
      created_at,
      profile_id,
      requirement_revision_id,
      attempt_seq,
      ownership_epoch,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
  selectInterruptedWork: `
    SELECT id
    FROM work_orders
    WHERE profile_id=?
      AND (
        current_attempt_id IS NOT NULL
        OR EXISTS (
          SELECT 1
          FROM attempts
          WHERE work_id=work_orders.id AND active=1
        )
      )
  `,
  selectMaxAttemptSequence: `
    SELECT COALESCE(MAX(seq), 0) AS seq
    FROM attempts
    WHERE work_id=?
  `,
  deactivateAttempts: `
    UPDATE attempts
    SET active=0,
        updated_at=?
    WHERE work_id=?
      AND active=1
  `,
  endAttempt: `
    UPDATE work_orders
    SET ownership_epoch=ownership_epoch+?,
        attempt_seq=?,
        current_attempt_id=NULL,
        state=?,
        reason=?,
        next_action=?,
        resume_state=?,
        updated_at=?,
        record_version=record_version+1
    WHERE id=?
  `,
  insertFencedRecord: (table: 'events' | 'checkpoints') => `
    INSERT INTO ${table} (
      id,
      work_id,
      attempt_id,
      payload,
      created_at,
      profile_id,
      requirement_revision_id,
      attempt_seq,
      ownership_epoch,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
  insertStagedPublication: `
    INSERT INTO publication_journal (
      id,
      work_id,
      fence,
      sha256,
      phase,
      created_at,
      profile_id,
      updated_at
    )
    VALUES (?, ?, ?, ?, 'STAGED', ?, ?, ?)
  `,
  insertArtifact: `
    INSERT INTO artifacts (
      id,
      work_id,
      sha256,
      path,
      readiness,
      created_at,
      profile_id,
      requirement_revision_id,
      ownership_epoch,
      version_id,
      content_type,
      updated_at,
      integrity_status
    )
    VALUES (
      ?,
      ?,
      ?,
      ?,
      'DRAFT_INCOMPLETE',
      ?,
      ?,
      ?,
      ?,
      ?,
      'application/octet-stream',
      ?,
      'VERIFIED'
    )
  `,
  insertVerifiedArtifact: `
    INSERT INTO artifacts (
      id, work_id, sha256, path, readiness, created_at, profile_id,
      requirement_revision_id, ownership_epoch, version_id, parent_artifact_id,
      content_type, updated_at, integrity_status
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED')
  `,
  insertVerificationReport: `
    INSERT INTO verification_reports (
      id, artifact_id, work_id, profile_id, requirement_revision_id,
      readiness, sha256, body, brief, created_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
  selectVerificationReport: `
    SELECT * FROM verification_reports WHERE artifact_id=? AND profile_id=?
  `,
  selectLatestVerifiedArtifact: `
    SELECT * FROM artifacts
    WHERE work_id=? AND profile_id=? AND integrity_status='VERIFIED'
    ORDER BY rowid DESC LIMIT 1
  `,
  selectArtifactById: `
    SELECT * FROM artifacts WHERE id=? AND profile_id=?
  `,
  beginVerification: `
    UPDATE work_orders
    SET state='VERIFYING',
        updated_at=?,
        record_version=record_version+1
    WHERE id=?
      AND current_attempt_id=?
      AND attempt_seq=?
      AND ownership_epoch=?
      AND state='PREPARING'
  `,
  selectTodayRows: `
    SELECT w.id, w.project_id, w.requirement_revision_id, w.action, w.state, w.reason, w.next_action,
           w.attempt_seq, w.ownership_epoch, w.updated_at,
           a.id AS artifact_id, a.readiness AS readiness, a.sha256 AS artifact_sha256
    FROM work_orders w
    LEFT JOIN artifacts a ON a.id = (
      SELECT id FROM artifacts
      WHERE work_id=w.id AND profile_id=w.profile_id AND integrity_status='VERIFIED'
      ORDER BY rowid DESC LIMIT 1)
    WHERE w.profile_id=?
    ORDER BY w.created_at, w.rowid
  `,
  resumePaused: `
    UPDATE work_orders
    SET state='RETRYING', retry_at=NULL, reason='USER_RESUME', next_action='REVALIDATE_AND_RETRY',
        updated_at=?, record_version=record_version+1
    WHERE id=? AND state='PAUSED' AND current_attempt_id IS NULL
  `,
  insertRevisionRequest: `
    INSERT INTO revision_requests (id, work_id, source_work_id, parent_artifact_id, notes, profile_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `,
  selectRevisionRequest: `
    SELECT * FROM revision_requests WHERE work_id=? AND profile_id=?
  `,
  parkWork: `
    UPDATE work_orders
    SET state=?,
        current_attempt_id=NULL,
        reason=?,
        next_action=?,
        updated_at=?,
        record_version=record_version+1
    WHERE id=?
      AND current_attempt_id=?
      AND attempt_seq=?
      AND ownership_epoch=?
      AND state IN ('PREPARING','VERIFYING')
  `,
  completeVerification: `
    UPDATE work_orders
    SET state=?,
        current_attempt_id=NULL,
        reason=?,
        next_action=?,
        updated_at=?,
        record_version=record_version+1
    WHERE id=?
      AND current_attempt_id=?
      AND attempt_seq=?
      AND ownership_epoch=?
      AND state='VERIFYING'
  `,
  commitPublication: `
    UPDATE publication_journal
    SET phase='COMMITTED',
        updated_at=?
    WHERE id=?
  `,
  selectVerifiedArtifacts: `
    SELECT *
    FROM artifacts
    WHERE work_id=?
      AND profile_id=?
      AND integrity_status='VERIFIED'
  `,
  updateRetentionPhase: `
    UPDATE retained_files
    SET phase=?,
        updated_at=?
    WHERE id=?
  `,
  insertRetentionPlan: `
    INSERT INTO retained_files (
      id,
      journal_id,
      source_path,
      retained_path,
      phase,
      created_at,
      updated_at
    )
    VALUES (?, ?, ?, ?, 'PLANNED', ?, ?)
  `,
  selectRetentionPlans: `
    SELECT *
    FROM retained_files
    WHERE phase='PLANNED'
  `,
  selectStagedPublications: `
    SELECT id
    FROM publication_journal
    WHERE phase='STAGED'
  `,
  selectRetainedPublication: `
    SELECT retained_path
    FROM retained_files
    WHERE journal_id=?
      AND phase='RETAINED'
    ORDER BY rowid
    LIMIT 1
  `,
  quarantinePublication: `
    UPDATE publication_journal
    SET phase='QUARANTINED',
        quarantine_path=?,
        updated_at=?
    WHERE id=?
  `,
  selectArtifactIntegrity: `
    SELECT id, path, sha256, content_type
    FROM artifacts
  `,
  updateArtifactIntegrity: `
    UPDATE artifacts
    SET integrity_status=?,
        updated_at=?
    WHERE id=?
  `,
  selectRetainedPaths: `
    SELECT retained_path
    FROM retained_files
  `,
  selectQuarantineJournal: `
    SELECT id
    FROM publication_journal
    WHERE quarantine_path=?
  `,
  insertLegacyRetention: `
    INSERT INTO retained_files (
      id,
      journal_id,
      source_path,
      retained_path,
      phase,
      created_at,
      updated_at
    )
    VALUES (?, ?, NULL, ?, 'RETAINED', ?, ?)
  `,
} as const;
