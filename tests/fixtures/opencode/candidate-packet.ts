import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { routeEvidence } from './route-evidence.ts';
import type { RouteEvidence } from '../../../apps/agent/src/workers/opencode/eligibility.ts';
import { candidateContextFromPacket } from '../../../apps/agent/src/documents/candidate-context.ts';
import { PacketBroker, issueDocumentGrant, scopeForGrant } from '../../../apps/agent/src/documents/broker.ts';
import type { DocumentAuthorization } from '../../../apps/agent/src/documents/packet.ts';
import { checkRoute } from '../../../apps/agent/src/workers/opencode/eligibility.ts';
import { issueSyntheticPublicGrant } from '../../../apps/agent/src/documents/grants.ts';
import { profileLocation } from '../../../apps/agent/src/transport/profile.ts';

const fixtureRoot = fileURLToPath(new URL('../assignments/report/', import.meta.url));
export const manifest = JSON.parse(readFileSync(join(fixtureRoot, 'fixture-manifest.json'), 'utf8'));
export const references = JSON.parse(readFileSync(join(fixtureRoot, 'references.json'), 'utf8'));
export const expected = Buffer.from(readFileSync(join(fixtureRoot, 'expected-content.md')));
const sha = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');

// Synthetic public packet built from the committed report fixture (not coursework).
// `live` builds the SAME packet through the SAME gates from engine-observed LIVE_METADATA evidence (used by
// the authorized smoke tool); without it everything is synthetic and SANITIZED_FIXTURE.
export function reportAuthorization(root: string, workOrderId: string, providerId: string, accountId: string, live: boolean) {
  const profileId = profileLocation(root).profileId;
  const sourceRoot = join(root, 'projects', 'project', 'sources');
  mkdirSync(join(sourceRoot, 'references'), { recursive: true });
  const entries: { id: string; role: any; title: string; locator: string; file: string }[] = [
    { id: 'assignment', role: 'ASSIGNMENT', title: 'Assignment', locator: 'source:assignment', file: 'assignment.md' },
    { id: 'rubric', role: 'RUBRIC', title: 'Rubric', locator: 'source:rubric', file: 'rubric.json' },
    ...manifest.referenceProvenance.map((reference: any) => ({
      id: reference.packetReferenceId,
      role: 'REFERENCE',
      title: references.references.find((r: any) => r.packetReferenceId === reference.packetReferenceId).title,
      locator: reference.url,
      file: reference.path,
    })),
  ];
  for (const entry of entries) cpSync(join(fixtureRoot, entry.file), join(sourceRoot, entry.file));
  const snapshot = (file: string) => {
    const bytes = readFileSync(join(sourceRoot, file));
    return { path: file, sha256: sha(bytes), bytes: bytes.length };
  };
  const authorization: DocumentAuthorization = {
    authority: 'STANDING_RELEVANT_DOCUMENTS',
    authorizationId: 'standing-grant',
    profileId,
    projectId: 'project',
    requirementRevisionId: 'synthetic-report-v1',
    workOrderId,
    providerId: providerId,
    accountId: accountId,
    material: 'SYNTHETIC_PUBLIC',
    expiresAt: new Date(Date.now() + (live ? 3_000_000 : 120000)).toISOString(),
    destination: { mode: 'LOCAL_ONLY', projectId: 'project' },
    exclusions: ['expected-content.md', 'references.json', 'fixture-manifest.json'],
    limits: { maxFileBytes: 1000000, maxPacketBytes: 3000000, reservedContextTokens: 2000 },
    documents: entries.map((entry) => ({
      id: entry.id,
      role: entry.role,
      classification: 'RELEVANT' as const,
      title: entry.title,
      locator: entry.locator,
      original: snapshot(entry.file),
      extracted: snapshot(entry.file),
      includeOriginal: false,
    })),
  };
  return authorization;
}

export function packetFixture(
  workOrderId = 'work',
  live?: { root: string; evidence: RouteEvidence; providerId: string; modelId: string },
  syntheticRoot?: string,
) {
  const root = live?.root ?? syntheticRoot ?? mkdtempSync(join(tmpdir(), 'academic-candidate-'));
  const authorization = reportAuthorization(root, workOrderId, live?.providerId ?? 'fixture',
    live?.evidence.account.accountId ?? 'synthetic-account', !!live);
  const { profileId } = authorization;
  function issue(authorization: DocumentAuthorization) {
    const grant = issueDocumentGrant(authorization);
    const evidence = live?.evidence ?? routeEvidence();
    const request = {
      providerId: live?.providerId ?? 'fixture',
      modelId: live?.modelId ?? 'free',
      material: 'SYNTHETIC_PUBLIC' as const,
      publicSyntheticGrant: issueSyntheticPublicGrant({
        authority: 'OWNER_AUTHORIZED_SYNTHETIC_PUBLIC',
        authorizationId: 'public-candidate-fixture',
        scope: scopeForGrant(grant),
        expiresAt: authorization.expiresAt,
      }),
      documentScope: scopeForGrant(grant),
      requiredInput: ['text'],
      requiredContext: 100000,
      evidence,
    };
    const route = checkRoute(request);
    if (route.status !== 'ELIGIBLE') throw new Error('fixture route: ' + route.reason);
    const broker = new PacketBroker({
      profileRoot: root,
      profileId,
      source: live ? 'LIVE_METADATA' : 'SANITIZED_FIXTURE',
      workOrder: (id) => (id === workOrderId ? grant : undefined),
      route: (id) => (id === route.id ? { route, evidence, request } : undefined),
    });
    const packet = broker.buildPacket(workOrderId, route.id);
    return { route, request, packet };
  }
  const { route, request, packet } = issue(authorization);
  const outline = manifest.expectedSections.map(({ id, title }: any) => ({ id, title }));
  const sections = manifest.expectedSections.map((section: any) => ({
    id: section.id,
    markdown: expected.subarray(section.startByte, section.endByteExclusive).toString('utf8'),
  }));
  return {
    root,
    profileId,
    route,
    request,
    packet,
    outline,
    sections,
    context: () => candidateContextFromPacket(packet, { requirementRevisionId: 'synthetic-report-v1', outline }, live ? 'LIVE_METADATA' : 'SANITIZED_FIXTURE'),
    renewFixture() {
      if (live) throw new Error('LIVE_EVIDENCE_REQUIRED');
      return issue({ ...authorization, expiresAt: new Date(Date.now() + 120000).toISOString() });
    },
    dispose: () => {
      if (!live && !syntheticRoot) rmSync(root, { recursive: true, force: true });
    },
  };
}
