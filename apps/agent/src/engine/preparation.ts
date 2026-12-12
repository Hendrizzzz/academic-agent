import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { freezeCriteria } from '../artifacts/verify.ts';
import { issueDocumentGrant, scopeForGrant, PacketBroker } from '../documents/broker.ts';
import type { SelectedDocument } from '../documents/packet.ts';
import type { DocumentScope } from '../documents/grants.ts';
import { getSettings, localAssignment } from '../transport/intake.ts';
import { checkRoute, assertCurrentRoute, type RouteRequest } from '../workers/opencode/eligibility.ts';
import { dispatchWork, type BoundProvider } from '../workers/shared/dispatch.ts';
import type { Provider } from '../workers/shared/providers.ts';
import type { RouteSource } from '../workers/shared/routes.ts';
import type { Store } from '../store/database.ts';

// Adapters are supplied by trusted engine code only. No IPC request, source
// document or preference may supply evidence, grant authority or an executable.
export interface LocalAdapter extends Provider {
  providerId: string;
  modelId: string;
  accountId: string;
  authorize(scope: Readonly<DocumentScope>, expiresAt: string): Pick<RouteRequest, 'evidence' | 'publicSyntheticGrant'>;
}

function privateDirectory(root: string, ...parts: string[]) {
  let dir = realpathSync.native(root);
  for (const part of parts) {
    if (!/^[a-zA-Z0-9_-]{1,96}$/.test(part)) throw new Error('INVALID_DIRECTORY');
    dir = join(dir, part);
    if (!existsSync(dir)) mkdirSync(dir);
    const info = lstatSync(dir);
    if (info.isSymbolicLink() || !info.isDirectory() || realpathSync.native(dir) !== dir)
      throw new Error('INVALID_DIRECTORY');
  }
  return dir;
}

function capture(directory: string, role: SelectedDocument['role'], id: string, title: string, text: string): SelectedDocument {
  const sha256 = createHash('sha256').update(text).digest('hex');
  const path = sha256 + '.txt';
  const file = join(directory, path);
  if (!existsSync(file)) writeFileSync(file, text, { flag: 'wx', mode: 0o600 });
  // PacketBroker checks the bytes, link count, location and identity before use.
  const snapshot = { path, sha256, bytes: Buffer.byteLength(text) };
  return { id, role, title, classification: 'RELEVANT', locator: 'source:' + id,
    original: snapshot, extracted: snapshot, includeOriginal: false };
}

export async function prepareLocal(store: Store, workId: string, adapters: readonly LocalAdapter[] = [],
  source: RouteSource = 'LIVE_METADATA') {
  const work = store.getWork(workId);
  if (!work || !['READY_TO_PREPARE', 'RETRYING', 'WAITING_MODEL'].includes(work.state)) return;
  const preferences = getSettings(store);
  const enabled = adapters.filter(a => preferences.providers.includes(a.id));
  if (!enabled.length) return;
  const revision = work.requirement_revision_id;
  const brief = localAssignment(store, revision);
  if (!brief) return;
  const notes = store.revisionNotes(workId);
  // A revision with a prior artifact needs its own authorized prior-work
  // extraction. Never quietly start over without that material.
  if (notes?.parent_artifact_id) return;
  const [instructions, ...sources] = brief.instructions.split(/^## Reference: +(?=\S)/m);
  if (!instructions.trim() || sources.length > 24) throw new Error('INVALID_SOURCE');
  const criteria = freezeCriteria(revision, [
    { id: 'instructions', mandatory: true, description: instructions.trim() },
    ...(brief.rubric ? [{ id: 'rubric', mandatory: true, description: brief.rubric }] : []),
    ...(notes ? [{ id: 'revision', mandatory: true, description: notes.notes }] : []),
  ]);
  const directory = privateDirectory(store.root, 'projects', work.project_id, 'sources');
  const documents = [
    capture(directory, 'ASSIGNMENT', 'assignment', brief.title, instructions.trim()),
    capture(directory, 'RUBRIC', 'rubric', 'Requirements', JSON.stringify(criteria)),
    ...sources.map((value, i) => {
      const [title, ...body] = value.split('\n');
      if (!title.trim() || !body.join('').trim()) throw new Error('INVALID_SOURCE');
      return capture(directory, 'REFERENCE', 'source-' + (i + 1), title.trim(), body.join('\n').trim());
    }),
  ];
  const material = source === 'LIVE_METADATA' ? 'COURSEWORK' : 'SYNTHETIC_PUBLIC';
  const bindings: BoundProvider[] = [];
  for (const adapter of enabled) {
    try {
      const { providerId, modelId, accountId } = adapter;
      const expiresAt = new Date(Date.now() + 3600000).toISOString();
      const grant = issueDocumentGrant({
        authority: 'STANDING_RELEVANT_DOCUMENTS', authorizationId: randomUUID(),
        profileId: store.profileId, projectId: work.project_id, requirementRevisionId: revision,
        workOrderId: workId, providerId, accountId, material, expiresAt,
        destination: { mode: 'LOCAL_ONLY', projectId: work.project_id }, exclusions: [],
        limits: { maxFileBytes: 200000, maxPacketBytes: 500000, reservedContextTokens: 4096 }, documents,
      });
      const documentScope = scopeForGrant(grant);
      const { evidence, publicSyntheticGrant } = adapter.authorize(documentScope, expiresAt);
      if (evidence.source !== source) continue;
      const request: RouteRequest = { providerId, modelId, material, documentScope, evidence,
        ...(publicSyntheticGrant ? { publicSyntheticGrant } : {}),
        requiredInput: ['text'], requiredContext: adapter.inspect().context };
      const route = checkRoute(request);
      if (route.status !== 'ELIGIBLE') continue;
      const valid = () => !store.closed && getSettings(store).version === preferences.version &&
        ['WAITING_MODEL','READY_TO_PREPARE','PREPARING','VERIFYING','RETRYING'].includes(store.getWork(workId)?.state ?? '');
      const broker = new PacketBroker({
        profileRoot: store.root, profileId: store.profileId, source,
        workOrder: id => id === workId && valid() ? grant : undefined,
        route: id => id === route.id && valid() ? { route, evidence, request } : undefined,
      });
      const packet = broker.buildPacket(workId, route.id);
      bindings.push({ id: adapter.id, inspect: () => adapter.inspect(), route, packet,
        recheckRoute: () => assertCurrentRoute(route, evidence, request, source),
        prompt: (text, signal) => adapter.prompt(text, signal) });
    } catch { /* A failed binding does not authorize an alternate account. */ }
  }
  return dispatchWork({ store, profileRoot: store.root, workId, title: brief.title, criteria,
    plan: { requirementRevisionId: revision, outline: [{ id: 'response', title: 'Response' }] },
    renderDirectory: privateDirectory(store.root, 'scratch'), packetSource: source,
  }, bindings, () => getSettings(store));
}
