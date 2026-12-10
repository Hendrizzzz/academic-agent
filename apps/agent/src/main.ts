import { randomBytes, randomUUID } from 'node:crypto';
import { closeSync, fsyncSync, openSync, writeFileSync, lstatSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './store/database.ts';
import { profileLocation, secureProfile, privacyFailureReason } from './transport/profile.ts';
import { renameWithRetry } from './store/files.ts';
import { listenPipe } from './transport/pipe-server.ts';
import { handleQuery } from './transport/queries.ts';
import { startEngineService } from './engine/service.ts';
import type { EngineService } from './engine/service.ts';
import type { EndpointRecord } from './transport/handshake.ts';
import type { AttemptFence } from '../../../packages/contracts/src/index.ts';

function string(value: unknown): string {
  if (typeof value !== 'string' || value.length < 1 || value.length > 256 || /[\x00-\x1f]/.test(value)) throw new Error('INVALID_REQUEST');
  return value;
}
function fence(value: unknown): AttemptFence {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('INVALID_REQUEST');
  const f = value as Record<string, unknown>;
  for (const key of ['attemptSeq', 'ownershipEpoch']) if (!Number.isSafeInteger(f[key]) || Number(f[key]) < 0) throw new Error('INVALID_REQUEST');
  return { workId: string(f.workId), attemptId: string(f.attemptId), requirementRevisionId: string(f.requirementRevisionId), attemptSeq: Number(f.attemptSeq), ownershipEpoch: Number(f.ownershipEpoch) };
}
function dispatch(store: Store, profileRoot: string, service: EngineService, value: unknown) {
  let id = '';
  try {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('INVALID_REQUEST');
    const r = value as Record<string, unknown>; id = string(r.id);
    let result: unknown;
    switch (r.op) {
      case 'ping': result = { schemaVersion: store.schemaVersion(), journalMode: store.journalMode() }; break;
      case 'project.create': store.createProject(string(r.projectId)); result = { id: r.projectId }; break;
      case 'revision.create': store.createRevision(string(r.projectId), string(r.revisionId)); result = { id: r.revisionId }; break;
      case 'work.enqueue': result = store.enqueueWork(string(r.projectId), string(r.revisionId)); break;
      case 'work.get': result = store.getWork(string(r.workId)) ?? null; break;
      case 'attempt.claim': result = store.beginAttempt(string(r.workId)); break;
      case 'checkpoint.write':
        if (!r.payload || typeof r.payload !== 'object' || Array.isArray(r.payload)) throw new Error('INVALID_REQUEST');
        result = { id: store.checkpoint(fence(r.fence), r.payload) }; break;
      case 'checkpoint.get': result = store.getCheckpoint(string(r.checkpointId)) ?? null; break;
      case 'providers.list': result = service.providers(); break;
      case 'providers.test': result = service.test(r.providerId); break;
      case 'settings.save': result = service.saveSettings(r.settings); break;
      case 'providers.saveKey': result = service.saveKey(r.key); break;
      case 'assignment.import': result = service.importInbox(r as { inboxId: unknown }); break;
      case 'assignment.imports': result = service.imports(); break;
      case 'engine.activity': result = service.activity(); break;
      case 'sources.get': result = service.sources(); break;
      case 'sources.save': result = service.saveSources(r.settings); break;
      case 'sources.checkNow': result = service.checkNow(); break;
      case 'student.get': result = service.student(); break;
      case 'student.save': result = service.saveStudent(r.student); break;
      default: {
        const answer = handleQuery(store, profileRoot, r);
        if (answer === undefined) throw new Error('INVALID_REQUEST');
        // A student command (resume, revise) may make work runnable: look again now.
        if (typeof r.op === 'string' && r.op.startsWith('work.')) service.wake();
        result = answer;
      }
    }
    return { id, ok: true, result };
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    return { id, ok: false, error: ['INVALID_REQUEST', 'STALE_ATTEMPT', 'ACTIVE_ATTEMPT', 'INVALID_TRANSITION', 'NOT_FOUND', 'REVISION_SCOPE', 'STALE_COMMAND', 'PREVIEW_UNAVAILABLE', 'INVALID_SETTINGS'].includes(code) ? code : 'STORE_OPERATION_FAILED' };
  }
}

async function main() {
  if (process.versions.node !== '24.19.0') throw new Error('ENGINE_NODE_VERSION_MISMATCH');
  if (process.argv.length !== 4 || process.argv[2] !== '--profile-root') throw new Error('USAGE_PROFILE_ROOT_REQUIRED');
  const location = profileLocation(process.argv[3]);
  const installRoot = fileURLToPath(new URL('../../../', import.meta.url)).replace(/[\\/]+$/, '').toLowerCase();
  const profileRoot = location.root.toLowerCase();
  if (profileRoot === installRoot || profileRoot.startsWith(installRoot + '\\') || installRoot.startsWith(profileRoot + '\\')) throw new Error('PROFILE_OVERLAPS_INSTALLATION');
  const pipe = await listenPipe(location.endpoint); // Own singleton before token or DB access.
  let store: Store | undefined;
  let service: EngineService | undefined;
  try {
    secureProfile(location.root);
    // Fail closed on links in private state, including inherited preexisting state.
    for (const name of ['engine.sqlite', 'engine.sqlite-wal', 'engine.sqlite-shm', 'endpoint.json']) {
      try { if (lstatSync(join(location.root, name)).isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT'); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    }
    store = new Store(location.root, location.profileId);
    store.fenceInterrupted(); store.reconcile();
    // Singleton ownership and read-only privacy checks precede secret cleanup.
    // These are engine-owned temporary credentials, never retained drafts.
    for (const name of readdirSync(location.root)) {
      if (/^endpoint-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.tmp$/.test(name)) unlinkSync(join(location.root, name));
    }
    const record: EndpointRecord = { version: 1, profileId: location.profileId, endpoint: location.endpoint, launchId: randomUUID(), token: randomBytes(32).toString('hex'), issuedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86400000).toISOString(), pid: process.pid };
    const temporary = join(location.root, 'endpoint-' + record.launchId + '.tmp');
    writeFileSync(temporary, JSON.stringify(record), { flag: 'wx', mode: 0o600 });
    const fd = openSync(temporary, 'r+'); try { fsyncSync(fd); } finally { closeSync(fd); }
    renameWithRetry(temporary, join(location.root, 'endpoint.json'));
    // Background work starts only once this engine owns the profile and its endpoint.
    service = startEngineService(store, location.root);
    let stopping = false;
    const stop = async (reason = 'ENGINE_STOP') => {
      if (stopping) return; stopping = true;
      await service!.stop().catch(() => undefined);
      try { store!.fenceInterrupted(reason); process.exitCode = 0; }
      catch { process.exitCode = 1; }
      finally { store!.close(); await pipe.close(); }
    };
    pipe.activate(record, request => {
      const r = request as Record<string, unknown>;
      if (r.op === 'engine.stop' && typeof r.id === 'string' && r.id.length > 0 && r.id.length <= 256) {
        setImmediate(() => { void stop(); }); return { id: r.id, ok: true, result: { stopping: true } };
      }
      const response = dispatch(store!, location.root, service!, request);
      if (store!.closed) setImmediate(() => { void stop('STORE_UNAVAILABLE'); });
      return response;
    }, () => { void stop('IPC_CREDENTIAL_RETIRED'); });
    process.on('SIGINT', () => { void stop(); }); process.on('SIGTERM', () => { void stop(); });
    console.log(JSON.stringify({ event: 'ready', profileId: location.profileId, launchId: record.launchId }));
  } catch (error) { await service?.stop().catch(() => undefined); store?.close(); await pipe.close(); throw error; }
}
main().catch(error => {
  const code = (error as NodeJS.ErrnoException).code ?? (error instanceof Error ? error.message : 'ENGINE_START_FAILED');
  console.error(JSON.stringify({ event: 'engine-error', code, reason: privacyFailureReason(error) })); process.exitCode = 1;
});
