import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Store } from '../store/database.ts';

// Read models and user commands served over the authenticated pipe (M1-06). The renderer asks
// by identifier only: every path is derived here from store records, no request field is ever
// treated as a path, and every command carries the record version it was issued against.

const idPattern = /^[A-Za-z0-9_-]{1,96}$/;
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const MAX_PREVIEW_BYTES = 8_000_000;

function id(value: unknown): string {
  if (typeof value !== 'string' || !idPattern.test(value)) throw new Error('INVALID_REQUEST');
  return value;
}
function artifactId(value: unknown): string {
  if (typeof value !== 'string' || !uuidPattern.test(value)) throw new Error('INVALID_REQUEST');
  return value;
}

type Row = Record<string, unknown>;

function reportSummary(store: Store, artifact: string, descriptions: Record<string, string> = {}) {
  const stored = store.verificationReport(artifact);
  if (!stored) return null;
  const body = stored.body as Row;
  const criteria = (body.criteria as Row[] | undefined) ?? [];
  const checks = [
    ...((body.structural as Row[] | undefined) ?? []),
    ...((body.citations as Row[] | undefined) ?? []),
    ...((body.render as Row[] | undefined) ?? []),
  ];
  const count = (status: string) => checks.filter((check) => check.status === status).length;
  return {
    sha256: stored.sha256,
    readiness: stored.readiness,
    mandatory: body.mandatory,
    unresolved: body.unresolved,
    limitations: body.limitations,
    visual: body.visual,
    criteria: criteria.map((criterion) => ({
      id: criterion.id,
      // The checklist item in the student's terms, when the plan recorded it.
      description: descriptions[criterion.id as string] ?? null,
      mandatory: criterion.mandatory,
      status: criterion.status,
      reason: criterion.reason,
      located: Array.isArray(criterion.evidence) ? criterion.evidence.length : 0,
    })),
    checks: { pass: count('PASS'), fail: count('FAIL'), unknown: count('UNKNOWN') },
    brief: stored.brief,
  };
}

function fileChanged(path: string, sha256: string): boolean {
  try {
    return createHash('sha256').update(readFileSync(path)).digest('hex') !== sha256;
  } catch {
    return false; // open in an editor or missing: say nothing rather than guess
  }
}

function planDescriptions(store: Store, revisionId: string): Record<string, string> {
  const row = store.db.prepare('SELECT plan FROM assignments WHERE revision_id=? AND profile_id=?').get(revisionId, store.profileId) as { plan: string | null } | undefined;
  if (!row?.plan) return {};
  try {
    const plan = JSON.parse(row.plan) as { criteria?: { id: string; description: string }[] };
    return Object.fromEntries((plan.criteria ?? []).map((criterion) => [criterion.id, criterion.description]));
  } catch {
    return {};
  }
}

function previewManifest(profileRoot: string, artifact: string, artifactSha: string) {
  const directory = join(profileRoot, 'previews', artifact);
  const path = join(directory, 'manifest.json');
  if (!existsSync(path)) return undefined;
  const manifest = JSON.parse(readFileSync(path, 'utf8')) as {
    artifactId: string;
    artifactSha256: string;
    pages: { number: number; sha256: string; bytes: number }[];
  };
  // A preview of any other version never counts.
  if (manifest.artifactId !== artifact || manifest.artifactSha256 !== artifactSha) return undefined;
  return { directory, manifest };
}

// Connection state is read from engine-owned credential references only; it never reads a secret
// and never claims free-route, billing or data-term verification the engine has not performed.
export function modelAccess(profileRoot: string) {
  let references = 0;
  const directory = join(profileRoot, 'secrets');
  try {
    if (existsSync(directory) && !lstatSync(directory).isSymbolicLink())
      for (const name of readdirSync(directory)) {
        if (!/^[a-f0-9-]{36}\.json$/.test(name)) continue;
        try {
          if ((JSON.parse(readFileSync(join(directory, name), 'utf8')) as Row).providerId === 'opencode') references++;
        } catch {
          // an unreadable reference is not a connection
        }
      }
  } catch {
    references = 0;
  }
  return {
    connection: references > 0 ? 'CREDENTIAL_PRESENT_UNVERIFIED' : 'UNCONNECTED',
    freeRoute: 'NOT_VERIFIED',
    billing: 'UNKNOWN',
    dataTerms: 'UNKNOWN',
    detail:
      references > 0
        ? 'A credential is stored but no free route, billing state or data terms were verified yet.'
        : 'No model provider is connected, so no model work can run. Work waits; nothing is faked.',
  };
}

function command(store: Store, request: Row, run: (workId: string) => unknown) {
  const workId = id(request.workId);
  const version = request.expectedRecordVersion;
  if (!Number.isSafeInteger(version) || (version as number) < 0) throw new Error('INVALID_REQUEST');
  const work = store.getWork(workId) as unknown as (Row & { record_version?: number }) | undefined;
  if (!work) throw new Error('NOT_FOUND');
  if (Number(work.record_version) !== version) throw new Error('STALE_COMMAND');
  return run(workId);
}

export function handleQuery(store: Store, profileRoot: string, request: Row): unknown {
  switch (request.op) {
    case 'today.list': {
      const assignment = store.db.prepare('SELECT title, course, due FROM assignments WHERE revision_id=? AND profile_id=?');
      return {
        items: store.todayRows().map((row) => ({
          assignment: (assignment.get(row.requirement_revision_id, store.profileId) as { title: string; course: string | null; due: string | null } | undefined) ?? null,
          workId: row.id,
          projectId: row.project_id,
          requirementRevisionId: row.requirement_revision_id,
          action: row.action,
          state: row.state,
          reason: row.reason,
          nextAction: row.next_action,
          updatedAt: row.updated_at,
          recordVersion: (store.getWork(row.id) as unknown as Row).record_version,
          artifact: row.artifact_id
            ? { artifactId: row.artifact_id, readiness: row.readiness, sha256: row.artifact_sha256 }
            : null,
        })),
      };
    }
    case 'folio.get': {
      const workId = id(request.workId);
      const work = store.getWork(workId) as unknown as (Row & { record_version?: number }) | undefined;
      if (!work) throw new Error('NOT_FOUND');
      const artifact = store.latestArtifact(workId);
      const preview = artifact ? previewManifest(profileRoot, artifact.id, artifact.sha256) : undefined;
      return {
        work: {
          workId,
          state: work.state,
          reason: work.reason,
          nextAction: work.next_action,
          requirementRevisionId: work.requirement_revision_id,
          recordVersion: work.record_version,
        },
        assignment:
          (store.db.prepare('SELECT title, course, due FROM assignments WHERE revision_id=? AND profile_id=?').get(work.requirement_revision_id as string, store.profileId) as
            | { title: string; course: string | null; due: string | null }
            | undefined) ?? null,
        revision: store.revisionNotes(workId) ?? null,
        findings: (() => {
          const row = store.db.prepare('SELECT plan FROM assignments WHERE revision_id=? AND profile_id=?').get(work.requirement_revision_id as string, store.profileId) as
            | { plan: string | null }
            | undefined;
          const plan = row?.plan ? (JSON.parse(row.plan) as { aiPolicy?: unknown; plantedInstructions?: unknown }) : {};
          return { aiPolicy: plan.aiPolicy ?? null, plantedInstructions: plan.plantedInstructions ?? [] };
        })(),
        artifact: artifact
          ? {
              artifactId: artifact.id,
              readiness: artifact.readiness,
              sha256: artifact.sha256,
              parentArtifactId: artifact.parent_artifact_id,
              editedByYou: fileChanged(artifact.path, artifact.sha256),
              report: reportSummary(store, artifact.id, planDescriptions(store, work.requirement_revision_id as string)),
              previewPages: preview ? preview.manifest.pages.length : 0,
            }
          : null,
      };
    }
    case 'artifact.preview': {
      const artifact = artifactId(request.artifactId);
      const page = request.page;
      if (!Number.isSafeInteger(page) || (page as number) < 1 || (page as number) > 500) throw new Error('INVALID_REQUEST');
      const row = store.db.prepare('SELECT sha256 FROM artifacts WHERE id=? AND profile_id=? AND integrity_status=\'VERIFIED\'').get(artifact, store.profileId) as
        | { sha256: string }
        | undefined;
      if (!row) throw new Error('NOT_FOUND');
      const found = previewManifest(profileRoot, artifact, row.sha256);
      const entry = found?.manifest.pages.find((candidate) => candidate.number === page);
      if (!found || !entry) throw new Error('PREVIEW_UNAVAILABLE');
      const path = join(found.directory, `page-${entry.number}.png`);
      const stat = lstatSync(path);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_PREVIEW_BYTES) throw new Error('PREVIEW_UNAVAILABLE');
      const bytes = readFileSync(path);
      if (createHash('sha256').update(bytes).digest('hex') !== entry.sha256) throw new Error('PREVIEW_UNAVAILABLE');
      return { contentType: 'image/png', page, pages: found.manifest.pages.length, sourceSha256: row.sha256, base64: bytes.toString('base64') };
    }
    // The trusted main process resolves a location only from an artifact identifier.
    case 'artifact.location': {
      const artifact = artifactId(request.artifactId);
      const row = store.db.prepare('SELECT path, sha256 FROM artifacts WHERE id=? AND profile_id=? AND integrity_status=\'VERIFIED\'').get(artifact, store.profileId) as
        | { path: string; sha256: string }
        | undefined;
      if (!row) throw new Error('NOT_FOUND');
      return { path: row.path, sha256: row.sha256, contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
    }
    case 'model.access':
      return modelAccess(profileRoot);
    case 'work.pause':
      return command(store, request, (workId) => (store.pause(workId), { state: store.getWork(workId)?.state }));
    case 'work.resume':
      return command(store, request, (workId) => (store.resume(workId), { state: store.getWork(workId)?.state }));
    case 'work.abort':
      return command(store, request, (workId) => (store.abort(workId), { state: store.getWork(workId)?.state }));
    case 'work.requestRevision':
      return command(store, request, (workId) => {
        const created = store.requestRevision(workId, request.notes);
        return { workId: created.id, state: created.state, action: created.action };
      });
    default:
      return undefined;
  }
}
