import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from '../../../apps/agent/src/store/database.ts';
import { profileLocation } from '../../../apps/agent/src/transport/profile.ts';
import { addAssignment } from '../../../apps/agent/src/engine/assignments.ts';
import { issueSyntheticPublicGrant } from '../../../apps/agent/src/documents/grants.ts';
import type { DocumentScope } from '../../../apps/agent/src/documents/grants.ts';
import { REFERENCES_MARKER } from '../../../apps/agent/src/workers/section-worker.ts';
import type { ProviderAdapter, SendResult } from '../../../apps/agent/src/providers/adapters.ts';
import type { ProviderSettings, ProviderStatus } from '../../../apps/agent/src/providers/types.ts';
import type { JobDeps } from '../../../apps/agent/src/engine/jobs.ts';

// SIMULATED providers for deterministic tests. They answer from the committed public report fixture;
// nothing here is a model, a live run or evidence about any real provider.

const fixtureRoot = fileURLToPath(new URL('../assignments/report/', import.meta.url));
const manifest = JSON.parse(readFileSync(join(fixtureRoot, 'fixture-manifest.json'), 'utf8'));
const rubric = JSON.parse(readFileSync(join(fixtureRoot, 'rubric.json'), 'utf8'));
const references = JSON.parse(readFileSync(join(fixtureRoot, 'references.json'), 'utf8')).references as { id: string; title: string; locator: string }[];
const expected = readFileSync(join(fixtureRoot, 'expected-content.md'));
export const sections: { id: string; title: string; markdown: string }[] = manifest.expectedSections.map((section: any) => ({
  id: section.id,
  title: section.title,
  markdown: expected.subarray(section.startByte, section.endByteExclusive).toString('utf8'),
}));

export const fixturePlan = {
  title: 'Format comparison',
  sections: sections.map(({ id, title }) => ({ id, title })),
  wordBand: { min: manifest.wordCount.minimum, max: manifest.wordCount.maximum },
  criteria: rubric.criteria.map((criterion: any) => ({
    id: criterion.id,
    mandatory: criterion.mandatory,
    description: criterion.description,
    check: ({ R_WORD_BAND: 'WORD_BAND', R_STRUCTURE: 'STRUCTURE', R_REFERENCES: 'REFERENCES' } as Record<string, string>)[criterion.id] ?? 'REVIEW',
  })),
};

// The answer a capable model would give, chosen by what the prompt asks for.
export function fixtureAnswer(prompt: string): string {
  if (prompt.startsWith('You are planning')) return JSON.stringify(fixturePlan);
  if (prompt.startsWith('You are reviewing')) return '[]';
  const title = /Section title: "([^"]+)"/.exec(prompt)?.[1];
  const section = sections.find((entry) => entry.title === title);
  if (!section) return 'unrecognized request';
  // Map each fixture reference to the packet document holding it (documents are labelled by file name).
  const cited = references.map((reference) => {
    const document = new RegExp(`BEGIN DOCUMENT (d\\d+) \\(REFERENCE: ${reference.id}\\.md\\)`).exec(prompt)?.[1];
    return { id: reference.id, packetReferenceId: document ?? 'missing', title: reference.title, locator: reference.locator };
  });
  return `${section.markdown.trim()}\n\n${REFERENCES_MARKER}\n${JSON.stringify(cited)}`;
}

export interface FakeOptions {
  status?: Partial<ProviderStatus>;
  // Returns the answer, or throws a provider error code. Defaults to the capable fixture answer.
  answer?: (prompt: string, call: number) => string;
  usage?: SendResult['usage'];
}

export interface FakeAdapter extends ProviderAdapter {
  calls: string[];
  setStatus(status: Partial<ProviderStatus>): void;
}

export function fakeAdapter(id: string, options: FakeOptions = {}): FakeAdapter {
  let status: ProviderStatus = {
    providerId: id,
    label: id,
    kind: 'command',
    available: true,
    connection: 'CONNECTED',
    version: '1.0.0',
    cost: 'FREE',
    dataTerms: { retention: 'none', training: 'none', summary: 'simulated', sourceUrl: 'https://example.invalid/terms', checkedAt: '2026-12-11' },
    contextTokens: 1_000_000,
    reason: null,
    ...options.status,
  };
  const calls: string[] = [];
  return {
    id,
    label: id,
    kind: 'command',
    calls,
    setStatus(next) {
      status = { ...status, ...next };
    },
    async refresh() {
      return status;
    },
    current() {
      return status;
    },
    async send(text, signal) {
      if (signal.aborted) throw new Error('WORKER_CANCELLED');
      calls.push(text);
      const answer = (options.answer ?? fixtureAnswer)(text, calls.length);
      return { text: answer, ...(options.usage ? { usage: options.usage } : {}) };
    },
  };
}

export function settings(order: string[], extra: Partial<ProviderSettings> = {}): ProviderSettings {
  return { order, roles: { writing: null, checking: null }, payPerUse: {}, custom: [], ...extra };
}

// A profile with the public fixture added as an assignment (SYNTHETIC_PUBLIC, never coursework).
export async function fixtureProfile() {
  const root = mkdtempSync(join(tmpdir(), 'academic-providers-'));
  const profileId = profileLocation(root).profileId;
  const store = new Store(root, profileId);
  const file = (name: string) => ({ name: name.replace(/^references\//, ''), bytes: readFileSync(join(fixtureRoot, name)) });
  const added = await addAssignment(
    store,
    root,
    { title: 'Format comparison', course: 'Information Studies', files: [file('assignment.md'), file('rubric.json'), ...manifest.workerInputPaths.filter((p: string) => p.startsWith('references/')).map(file)] },
    'SYNTHETIC_PUBLIC',
  );
  return {
    root,
    profileId,
    store,
    ...added,
    deps(adapters: ProviderAdapter[], current: () => ProviderSettings): JobDeps {
      return {
        store,
        profileRoot: root,
        profileId,
        adapters: () => adapters,
        settings: current,
        renderDirectory: join(root, 'render-scratch'),
        // A renderer that does not exist: these tests prove provider handling, not rendering.
        renderer: { path: join(root, 'no-renderer', 'soffice.exe'), version: 'none' },
        source: 'SANITIZED_FIXTURE',
        publicSyntheticGrant: (scope: DocumentScope) =>
          issueSyntheticPublicGrant({
            authority: 'OWNER_AUTHORIZED_SYNTHETIC_PUBLIC',
            authorizationId: 'provider-tests',
            scope,
            expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
          }),
        sectionTimeoutMs: 20_000,
        reviewTimeoutMs: 20_000,
      };
    },
    dispose() {
      store.close();
      rmSync(root, { recursive: true, force: true });
    },
  };
}
