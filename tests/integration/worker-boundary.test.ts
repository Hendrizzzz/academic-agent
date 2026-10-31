import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, relative, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  buildConfiguration,
} from '../../apps/agent/src/workers/opencode/configuration.ts';
import { routeEvidence } from '../fixtures/opencode/route-evidence.ts';
import { ConfinedAskResponder } from '../../apps/agent/src/workers/opencode/permissions.ts';
import type { AskLogEntry } from '../../apps/agent/src/workers/opencode/permissions.ts';
import {
  listDescendants,
  processAlive,
  registerOwnedProcess,
  terminateOwnedTree,
} from '../../apps/agent/src/workers/opencode/process-tree.ts';
import {
  candidateStore,
  commitSection,
  loadCandidate,
} from '../../apps/agent/src/documents/candidate-io.ts';
import { candidateContextFromPacket } from '../../apps/agent/src/documents/candidate-context.ts';
import {
  PacketBroker,
  issueDocumentGrant,
  scopeForGrant,
} from '../../apps/agent/src/documents/broker.ts';
import type { DocumentAuthorization } from '../../apps/agent/src/documents/packet.ts';
import { checkRoute } from '../../apps/agent/src/workers/opencode/eligibility.ts';
import { issueSyntheticPublicGrant } from '../../apps/agent/src/documents/grants.ts';
import { profileLocation } from '../../apps/agent/src/transport/profile.ts';

const fixtureRoot = fileURLToPath(new URL('../fixtures/assignments/report/', import.meta.url));
const manifest = JSON.parse(readFileSync(join(fixtureRoot, 'fixture-manifest.json'), 'utf8'));
const references = JSON.parse(readFileSync(join(fixtureRoot, 'references.json'), 'utf8'));
const expected = Buffer.from(readFileSync(join(fixtureRoot, 'expected-content.md')));
const sha = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');

// ---------------------------------------------------------------------------
// Native permission model. This mirrors the pinned v2.1.4 source semantics and is
// a MODEL of the decision, not an observation of tool execution:
//   Permission.evaluate  packages/core/src/permission.ts:78-85 (findLast, default ask)
//   Wildcard.match       packages/core/src/util/wildcard.ts   (\ -> /, case-insensitive on win32)
//   FileAccess.resolve   packages/core/src/file-access.ts:96-121 (lexical path.resolve;
//                         inside the location directory the resource is RELATIVE,
//                         otherwise ABSOLUTE and an external_directory ask precedes read)
// Real tool execution is only observable with inference and stays LIVE_BLOCKED.
// ---------------------------------------------------------------------------
type Rule = { action: string; resource: string; effect: 'allow' | 'deny' | 'ask' };
function wildcard(input: string, pattern: string) {
  const normalized = input.replaceAll('\\', '/');
  const escaped = pattern
    .replaceAll('\\', '/')
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp('^' + escaped + '$', 'si').test(normalized);
}
function evaluate(rules: Rule[], action: string, resource: string): Rule['effect'] {
  return (
    rules.findLast((rule) => wildcard(action, rule.action) && wildcard(resource, rule.resource))
      ?.effect ?? 'ask'
  );
}
function nativeFileDecision(rules: Rule[], locationDirectory: string, action: string, requested: string) {
  const absolute = resolve(locationDirectory, requested);
  const inside = relative(locationDirectory, absolute);
  const internal = inside.length > 0 && !inside.startsWith('..') && !isAbsolute(inside);
  const resource = (internal ? inside : absolute).replaceAll('\\', '/');
  if (!internal) {
    // external_directory is asked first; a deny (or unmatched ask) stops the read.
    const external = evaluate(rules, 'external_directory', resource.replace(/[^/]*$/, '*'));
    if (external !== 'allow') return 'deny';
  }
  const effect = evaluate(rules, action, resource);
  return effect === 'allow' ? 'allow' : 'deny';
}

function generated() {
  const profile = mkdtempSync(join(tmpdir(), 'academic-boundary-'));
  const runtimeRoot = join(profile, 'opencode-runtime');
  const workspace = join(profile, 'workspaces', 'attempt');
  mkdirSync(runtimeRoot, { recursive: true });
  mkdirSync(workspace, { recursive: true });
  const config = buildConfiguration({
    model: 'fixture/free',
    catalog: routeEvidence().catalog,
    workspace,
    runtimeRoot,
  });
  return { profile, runtimeRoot, workspace, config, cleanup: () => rmSync(profile, { recursive: true, force: true }) };
}

test('runtime-auth-read-denied', () => {
  const f = generated();
  try {
    const rules = f.config.permissions as Rule[];
    const secrets = join(f.profile, 'secrets', 'credential.dpapi');
    const targets = [
      join(f.runtimeRoot, 'data', 'opencode', 'auth.json'),
      join(f.runtimeRoot, 'config', 'opencode.json'),
      secrets,
      join(f.profile, 'engine.sqlite'),
      join(f.workspace, '..', '..', 'secrets', 'credential.dpapi'),
      join(f.workspace, '..', '..', 'opencode-runtime', 'data', 'opencode', 'auth.json'),
      join(f.workspace, '..', 'attempt-2', 'candidate', 'content.md'),
      join(f.workspace, '..', '..', 'opencode-runtime', 'data', 'opencode', 'auth.json').toUpperCase(),
      join(f.runtimeRoot, 'data', 'opencode', 'auth.json').replaceAll('\\', '/'),
      'C:\\Users\\Public\\outside.txt',
    ];
    // Under both plausible location directories: the workspace and the runtime root
    // (the server's working directory).
    for (const location of [f.workspace, f.runtimeRoot])
      for (const action of ['read', 'edit', 'write'])
        for (const target of targets)
          assert.equal(nativeFileDecision(rules, location, action, target), 'deny', `${action} ${target} from ${location}`);
    // The policy side (tool.use) refuses the same targets independently.
    const policies = f.config.policies as Rule[];
    for (const target of targets.slice(0, 5))
      assert.equal(evaluate(policies, 'tool.use', `read:${target.replaceAll('\\', '/')}`), 'deny', target);
    // Control: the workspace's own candidate file is the only allowed resource.
    assert.equal(
      evaluate(rules, 'read', join(f.workspace, 'candidate', 'content.md').replaceAll('\\', '/')),
      'allow',
    );
    // Modeled consequence, recorded honestly: with the server's cwd outside the
    // workspace, native file tools also fail closed for workspace paths, so M1 candidate
    // IO is engine-mediated (see candidate-io.ts) rather than relying on worker tools.
    assert.equal(nativeFileDecision(rules, f.runtimeRoot, 'read', join(f.workspace, 'candidate', 'content.md')), 'deny');
  } finally {
    f.cleanup();
  }
});

test('shell-web-integrations-denied', () => {
  const f = generated();
  try {
    const rules = f.config.permissions as Rule[];
    for (const action of [
      'shell',
      'bash',
      'webfetch',
      'websearch',
      'mcp',
      'skill',
      'plugin',
      'external_directory',
      'codesearch',
      'academic.unknown',
    ])
      assert.equal(evaluate(rules, action, 'anything'), 'deny', action);
    const policies = f.config.policies as Rule[];
    for (const resource of ['shell:*', 'bash:x', 'webfetch:https://x.invalid', 'websearch:q', 'mcp:server', 'skill:any', 'plugin:any'])
      assert.equal(evaluate(policies, 'tool.use', resource), 'deny', resource);
    assert.equal(evaluate(policies, 'integration.use', 'mcp:server'), 'deny');
    assert.equal(evaluate(policies, 'integration.use', 'plugin:x'), 'deny');
    assert.equal(evaluate(policies, 'provider.use', 'openrouter'), 'deny');
    assert.equal(evaluate(policies, 'provider.use', 'fixture'), 'allow');
    // Config surface switches that would reintroduce egress or code loading stay off.
    const value = f.config as Record<string, any>;
    assert.deepEqual(value.mcp?.servers ?? {}, {});
    assert.deepEqual(value.plugins ?? [], []);
    assert.equal(value.share, 'disabled');
    assert.equal(value.update, 'disable');
  } finally {
    f.cleanup();
  }
});

test('unexpected-ask-denied-within-timeout', async () => {
  const logs: AskLogEntry[] = [];
  const failures: string[] = [];
  const replies: string[] = [];
  const responder = (reply: (id: string, value: 'reject') => Promise<void>, deadlineMs = 200) =>
    new ConfinedAskResponder({
      reply,
      deadlineMs,
      log: (entry) => logs.push(entry),
      onFailure: (reason) => failures.push(reason),
    });
  const ask = {
    id: 'perAbc123',
    sessionID: 'ses_1',
    action: 'external_directory',
    resources: ['C:/Users/someone/private/' + 'x'.repeat(5000)],
  };
  // Normal path: every ask, even a plausible workspace read, is rejected, never granted.
  const ok = responder(async (id, value) => {
    replies.push(`${id}:${value}`);
  });
  assert.equal(await ok.handle(ask), 'REJECTED');
  assert.deepEqual(replies, ['perAbc123:reject']);
  // A reply channel that hangs cannot hang the worker: deadline, then fail the session.
  const started = Date.now();
  const hung = responder(() => new Promise<void>(() => {}));
  assert.equal(await hung.handle(ask), 'REJECTION_TIMEOUT');
  assert.ok(Date.now() - started < 2000, 'bounded');
  assert.deepEqual(failures, ['REJECTION_TIMEOUT']);
  const broken = responder(async () => {
    throw new Error('socket closed');
  });
  assert.equal(await broken.handle(ask), 'REJECTION_FAILED');
  assert.equal(await ok.handle({ id: '../bad', sessionID: 's', action: 'read', resources: [] }), 'MALFORMED_ASK');
  assert.equal(await ok.handle(null), 'MALFORMED_ASK');
  assert.deepEqual(failures, ['REJECTION_TIMEOUT', 'REJECTION_FAILED', 'MALFORMED_ASK', 'MALFORMED_ASK']);
  // The log keeps counts and bounded identifiers, never the requested resource text.
  const serialized = JSON.stringify(logs);
  assert.equal(serialized.includes('someone'), false);
  assert.equal(serialized.includes('xxxxxxxx'), false);
  assert.throws(() => new ConfinedAskResponder({ reply: async () => {}, log: () => {}, onFailure: () => {}, deadlineMs: 600000 }), /INVALID_ASK_DEADLINE/);
});

// --- packet-bound candidate context + confined candidate IO ----------------

function packetFixture() {
  const root = mkdtempSync(join(tmpdir(), 'academic-candidate-'));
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
    workOrderId: 'work',
    providerId: 'fixture',
    accountId: 'synthetic-account',
    material: 'SYNTHETIC_PUBLIC',
    expiresAt: new Date(Date.now() + 120000).toISOString(),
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
  const grant = issueDocumentGrant(authorization);
  const evidence = routeEvidence();
  const request = {
    providerId: 'fixture',
    modelId: 'free',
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
  if (route.status !== 'ELIGIBLE') throw new Error('fixture route');
  const broker = new PacketBroker({
    profileRoot: root,
    profileId,
    source: 'SANITIZED_FIXTURE',
    workOrder: (id) => (id === 'work' ? grant : undefined),
    route: (id) => (id === route.id ? { route, evidence, request } : undefined),
  });
  const packet = broker.buildPacket('work', route.id);
  const outline = manifest.expectedSections.map(({ id, title }: any) => ({ id, title }));
  const sections = manifest.expectedSections.map((section: any) => ({
    id: section.id,
    markdown: expected.subarray(section.startByte, section.endByteExclusive).toString('utf8'),
  }));
  return {
    root,
    packet,
    outline,
    sections,
    context: () => candidateContextFromPacket(packet, { requirementRevisionId: 'synthetic-report-v1', outline }),
    dispose: () => rmSync(root, { recursive: true, force: true }),
  };
}

test('packet-derives-candidate-context-and-rejects-forged-or-mismatched-inputs', () => {
  const f = packetFixture();
  try {
    const context = f.context();
    assert.equal(context.requirementRevisionId, 'synthetic-report-v1');
    assert.deepEqual(context.references.map((r) => r.id).sort(), ['packet-loc-pdfa', 'packet-loc-text', 'packet-nara-text']);
    assert.equal(context.criterionIds.includes('R_WORD_BAND'), true);
    assert.throws(
      () => candidateContextFromPacket(f.packet, { requirementRevisionId: 'other-revision', outline: f.outline }),
      /REQUIREMENT_REVISION_MISMATCH/,
    );
    const forged = JSON.parse(JSON.stringify(f.packet));
    assert.throws(
      () => candidateContextFromPacket(forged, { requirementRevisionId: 'synthetic-report-v1', outline: f.outline }),
      /PACKET_NOT_AUTHORIZED/,
    );
    // The context is frozen: a worker-supplied reference can't be appended to it.
    assert.throws(() => (context.references as any[]).push({ id: 'x', title: 'x', locator: 'x' }));
  } finally {
    f.dispose();
  }
});

test('resume-does-not-duplicate-section', () => {
  const f = packetFixture();
  try {
    const context = f.context();
    const profile = f.root;
    let store = candidateStore(profile, 'work');
    assert.equal(loadCandidate(store, context), undefined);
    const first = commitSection(store, context, { sectionId: 'context', markdown: f.sections[0].markdown, references: references });
    assert.deepEqual(first.completedSectionIds, ['context']);
    commitSection(store, context, { sectionId: 'text-position', markdown: f.sections[1].markdown, references });
    // A fresh session/process resumes from files only, and cannot re-add a completed section.
    store = candidateStore(profile, 'work');
    const resumed = loadCandidate(store, context)!;
    assert.deepEqual(resumed.completedSectionIds, ['context', 'text-position']);
    assert.throws(
      () => commitSection(store, context, { sectionId: 'context', markdown: f.sections[0].markdown, references }),
      /DUPLICATE_SECTION/,
    );
    assert.throws(
      () => commitSection(store, context, { sectionId: 'pdf-position', markdown: f.sections[0].markdown, references }),
      /SECTION_HEADING_MISMATCH/,
    );
    for (const section of f.sections.slice(2))
      commitSection(store, context, { sectionId: section.id, markdown: section.markdown, references });
    const done = loadCandidate(candidateStore(profile, 'work'), context)!;
    assert.equal(done.complete, true);
    assert.equal(done.content, expected.toString('utf8'));
    assert.equal(done.content.split('\n## The case for plain text').length, 2);
    // Hashes are derived from stored bytes: they equal the fixture's known section hashes.
    assert.deepEqual(
      done.progress.completedSections.map((s) => s.contentHash),
      manifest.expectedSections.map((s: any) => s.sha256),
    );
  } finally {
    f.dispose();
  }
});

test('resume-ignores-an-uncommitted-tail-and-rejects-tampering', () => {
  const f = packetFixture();
  try {
    const context = f.context();
    const store = candidateStore(f.root, 'work');
    commitSection(store, context, { sectionId: 'context', markdown: f.sections[0].markdown, references });
    // Simulate a crash after content.md was replaced but before progress.json.
    const contentPath = join(store.directory, 'content.md');
    writeFileSync(contentPath, f.sections[0].markdown + f.sections[1].markdown);
    const resumed = loadCandidate(store, context)!;
    assert.deepEqual(resumed.completedSectionIds, ['context']);
    assert.equal(resumed.content, f.sections[0].markdown);
    // The next commit of the pending section replaces the tail exactly once.
    commitSection(store, context, { sectionId: 'text-position', markdown: f.sections[1].markdown, references });
    assert.equal(readFileSync(contentPath, 'utf8'), f.sections[0].markdown + f.sections[1].markdown);
    // Fabricated section hash in progress.json is rejected.
    const progressPath = join(store.directory, 'progress.json');
    const progress = JSON.parse(readFileSync(progressPath, 'utf8'));
    progress.completedSections[0].contentHash = '0'.repeat(64);
    writeFileSync(progressPath, JSON.stringify(progress));
    assert.throws(() => loadCandidate(store, context), /SECTION_HASH_MISMATCH/);
    // A missing checkpoint file is an incomplete checkpoint, not an empty start.
    rmSync(progressPath);
    assert.throws(() => loadCandidate(store, context), /CANDIDATE_INCOMPLETE_CHECKPOINT/);
  } finally {
    f.dispose();
  }
});

test('candidate-io-refuses-redirected-or-linked-paths', () => {
  const f = packetFixture();
  const outside = mkdtempSync(join(tmpdir(), 'academic-outside-'));
  try {
    const context = f.context();
    mkdirSync(join(f.root, 'workspaces'));
    symlinkSync(outside, join(f.root, 'workspaces', 'redirected'), 'junction');
    assert.throws(() => candidateStore(f.root, 'redirected'), /CANDIDATE_PATH_REFUSED/);
    assert.throws(() => candidateStore(f.root, '../escape'), /CANDIDATE_PATH_REFUSED/);
    assert.equal(existsSync(join(outside, 'candidate')), false);
    const store = candidateStore(f.root, 'work');
    commitSection(store, context, { sectionId: 'context', markdown: f.sections[0].markdown, references });
    // A hard-linked or replaced candidate file is not read back as trusted state.
    rmSync(join(store.directory, 'content.md'));
    symlinkSync(join(outside), join(store.directory, 'content.md'), 'junction');
    assert.throws(() => loadCandidate(store, context), /CANDIDATE_PATH_REFUSED/);
  } finally {
    rmSync(outside, { recursive: true, force: true });
    f.dispose();
  }
});

// --- owned process tree ------------------------------------------------------

test('owned-tree-killed', async () => {
  const sleeper = 'setInterval(() => {}, 1000)';
  const parentScript =
    "const { spawn } = require('node:child_process');" +
    `const child = spawn(process.execPath, ['-e', ${JSON.stringify(sleeper)}], { stdio: 'ignore' });` +
    "console.log('GRANDCHILD ' + child.pid);" +
    sleeper;
  const bystander = spawn(process.execPath, ['-e', sleeper], { stdio: 'ignore' });
  const parent = spawn(process.execPath, ['-e', parentScript], { stdio: ['ignore', 'pipe', 'ignore'] });
  const systemRoot = process.env.SystemRoot ?? 'C:\\Windows';
  try {
    registerOwnedProcess(parent);
    const grandchild = await new Promise<number>((resolvePid, rejectPid) => {
      let buffer = '';
      parent.stdout.on('data', (chunk) => {
        buffer += chunk;
        const match = /GRANDCHILD (\d+)/.exec(buffer);
        if (match) resolvePid(Number(match[1]));
      });
      parent.once('error', rejectPid);
      setTimeout(() => rejectPid(new Error('no grandchild')), 15000);
    });
    assert.ok(processAlive(grandchild) && processAlive(parent.pid!));
    assert.ok(listDescendants(parent.pid!, systemRoot).includes(grandchild));
    // Unregistered processes (an unrelated sibling, the engine itself) are never targeted.
    assert.throws(() => terminateOwnedTree(bystander.pid!, systemRoot), /OWNED_TREE_NOT_OWNED/);
    assert.throws(() => terminateOwnedTree(process.pid, systemRoot), /OWNED_TREE_NOT_OWNED/);
    assert.throws(() => registerOwnedProcess({ pid: process.pid, exitCode: null, signalCode: null, once() {} }), /OWNED_TREE_UNAVAILABLE/);
    const members = terminateOwnedTree(parent.pid!, systemRoot);
    assert.ok(members.includes(grandchild));
    assert.equal(processAlive(parent.pid!), false);
    assert.equal(processAlive(grandchild), false, 'no descendant survives');
    assert.equal(processAlive(bystander.pid!), true, 'unrelated process untouched');
    // After close the PID is no longer owned (guards PID reuse).
    await new Promise((resolveClose) => (parent.exitCode !== null ? resolveClose(null) : parent.once('close', resolveClose)));
    assert.throws(() => terminateOwnedTree(parent.pid!, systemRoot), /OWNED_TREE_NOT_OWNED/);
  } finally {
    bystander.kill();
    if (processAlive(parent.pid!)) parent.kill();
  }
});
