import { existsSync, lstatSync, readFileSync, readdirSync, rmSync, watch } from 'node:fs';
import type { FSWatcher } from 'node:fs';
import { join } from 'node:path';
import type { Store } from '../store/database.ts';
import { discoverRenderer } from '../artifacts/render.ts';
import type { Renderer } from '../artifacts/render.ts';
import { buildAdapters, providerStatuses, testConnection } from '../providers/registry.ts';
import type { ListedStatus, RegistryOptions } from '../providers/registry.ts';
import { loadSettings, saveApiKey, saveSettings } from '../providers/settings.ts';
import { addAssignment } from './assignments.ts';
import { nextRunnable, runWork } from './jobs.ts';
import type { JobDeps } from './jobs.ts';
import { aiConfirmed, loadStudent, saveStudent } from '../context/student.ts';
import { CHECK_EVERY_MS,loadAutonomy, saveAutonomy, scanFolder, scanStatus } from '../sources/watched-folder.ts';

// The engine's own background work. The pipe handler stays synchronous and quick (the channel closes a
// connection after 5 seconds of silence), so anything slow (connection tests, reading PDFs, checking
// installed tools, the work itself) runs here and the app polls for the result.

const TICK_MS = 2_000;
const RETRY_WAITING_MS = 60_000;
const STATUS_FRESH_MS = 15_000;
const INBOX_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const MAX_INBOX_FILES = 20;
const MAX_INBOX_BYTES = 20 * 1024 * 1024;
// A tick arriving this late means the computer slept: check sources again on wake.
const WAKE_GAP_MS = 60_000;
const CHANGE_DEBOUNCE_MS = 10_000;
// An AI run that has not checkpointed for this long is stopped and given a fresh attempt, at most 3 times.
const HEARTBEAT_MS = 30 * 60_000;
const MAX_HEARTBEAT_RETRIES = 3;

export interface ImportState {
  inboxId: string;
  state: 'IMPORTING' | 'ADDED' | 'FAILED';
  reason: string | null;
  workId: string | null;
}

export interface ServiceOptions extends RegistryOptions {
  renderer?: Renderer | null;
  heartbeatMs?: number;
  changeDebounceMs?: number;
  // Tests only: simulated providers and a controllable clock.
  jobOverrides?: Partial<JobDeps>;
  now?: () => number;
}

export function startEngineService(store: Store, profileRoot: string, options: ServiceOptions = {}) {
  const clock = options.now ?? Date.now;
  let statuses: ListedStatus[] = [];
  let statusAt = 0;
  let refreshing: Promise<void> | undefined;
  const testing = new Set<string>();
  const imports = new Map<string, ImportState>();
  const tried = new Map<string, number>();
  let running: { workId: string; attemptId: string | null; controller: AbortController; done: Promise<unknown>; version: string; progressAt: number; stalled: boolean } | undefined;
  const stalls = new Map<string, number>();
  const stalledOut = new Set<string>();
  let stopped = false;
  let lastTick = clock();
  let lastCheck = 0;
  let checking: Promise<void> | undefined;
  let checkAgain: string | undefined;
  let watchers: FSWatcher[] = [];
  let changeTimer: NodeJS.Timeout | undefined;
  // Looked up when work first needs it, so engine start stays quick.
  let renderer: Renderer | undefined | null = options.renderer;
  const findRenderer = () => {
    if (renderer === undefined)
      try {
        renderer = discoverRenderer();
      } catch {
        renderer = null; // the work is then honestly reported as not render-checked
      }
    return renderer ?? undefined;
  };

  const refresh = () => {
    if (refreshing || stopped) return;
    refreshing = providerStatuses(store, profileRoot, options)
      .then((list) => {
        statuses = list;
        statusAt = clock();
      })
      .catch(() => undefined)
      .finally(() => (refreshing = undefined));
  };
  // Something changed that may let waiting work start: look at it again now.
  const wake = () => {
    tried.clear();
    statusAt = 0;
    refresh();
  };

  // Looks through every watched folder. Overlapping requests fold into one follow-up check.
  const checkSources = (trigger: string) => {
    if (stopped) return;
    if (checking) {
      checkAgain = trigger;
      return;
    }
    lastCheck = clock();
    checking = (async () => {
      let queued = 0;
      for (const folder of loadAutonomy(store).folders) {
        if (stopped) return;
        queued += (await scanFolder(store, profileRoot, folder, trigger).catch(() => ({ queued: 0 }))).queued;
      }
      if (queued) wake();
    })().finally(() => {
      checking = undefined;
      if (checkAgain) {
        const next = checkAgain;
        checkAgain = undefined;
        checkSources(next);
      }
    });
  };
  // File changes are hints only: wait for the folder to settle, then run a normal check.
  const watchFolders = () => {
    for (const watcher of watchers) watcher.close();
    watchers = [];
    for (const folder of loadAutonomy(store).folders) {
      try {
        const watcher = watch(folder.path, { recursive: true, persistent: false }, () => {
          clearTimeout(changeTimer);
          changeTimer = setTimeout(() => checkSources('CHANGE'), options.changeDebounceMs ?? CHANGE_DEBOUNCE_MS);
        });
        watcher.on('error', () => undefined);
        watchers.push(watcher);
      } catch {
        // missing folder: the scheduled check reports it
      }
    }
  };

  // Heartbeat: any checkpoint, event or state change of the work counts as progress.
  const progress = (workId: string) =>
    String(
      (store.db
        .prepare(`SELECT (SELECT COUNT(*) FROM checkpoints WHERE work_id=?) || '/' || (SELECT COUNT(*) FROM events WHERE work_id=?) || '/' || (SELECT updated_at FROM work_orders WHERE id=?) AS p`)
        .get(workId, workId, workId) as { p: string | null }).p,
    );

  const tick = () => {
    if (stopped) return;
    const now = clock();
    const slept = now - lastTick > WAKE_GAP_MS;
    lastTick = now;
    if (slept) checkSources('WAKE');
    else if (now - lastCheck >= CHECK_EVERY_MS[loadAutonomy(store).checkEvery]) checkSources('SCHEDULE');
    if (running) {
      // Paused, cancelled or taken over by the student: stop the AI now rather than at the next check.
      const work = store.getWork(running.workId);
      if (running.attemptId === null) running.attemptId = work?.current_attempt_id ?? null;
      if (!work || ['PAUSED', 'CANCELLED'].includes(work.state) || (running.attemptId && work.current_attempt_id !== running.attemptId))
        running.controller.abort();
      else if (progress(running.workId) !== running.version) {
        running.version = progress(running.workId);
        running.progressAt = now;
      } else if (!slept && now - running.progressAt > (options.heartbeatMs ?? HEARTBEAT_MS)) {
        running.stalled = true;
        running.controller.abort();
      }
      return;
    }
    for (const [id, at] of tried) if (now - at > RETRY_WAITING_MS) tried.delete(id);
    const workId = nextRunnable(store, new Set([...tried.keys(), ...stalledOut]));
    if (!workId) return;
    tried.set(workId, now);
    const controller = new AbortController();
    const found = findRenderer();
    const done = runWork(
      {
        store,
        profileRoot,
        profileId: store.profileId,
        adapters: () => buildAdapters(store, profileRoot, loadSettings(store), options),
        settings: () => loadSettings(store),
        renderDirectory: join(profileRoot, 'render-scratch'),
        ...(found ? { renderer: found } : {}),
        ...options.jobOverrides,
      },
      workId,
      controller.signal,
    )
      .catch(() => undefined)
      .finally(() => {
        const ended = running;
        running = undefined;
        if (ended?.stalled) {
          // Stopped for not progressing: end the attempt so a fresh one can start, with a limit.
          const count = (stalls.get(workId) ?? 0) + 1;
          stalls.set(workId, count);
          try {
            if (store.getWork(workId)?.current_attempt_id) store.fenceInterrupted('HEARTBEAT_TIMEOUT');
            else store.wait(workId, 'HEARTBEAT_TIMEOUT', 'RETRY_AUTOMATICALLY');
          } catch {
            // paused or cancelled meanwhile
          }
          // ponytail: in-memory limit, an engine restart allows 3 more tries.
          if (count < MAX_HEARTBEAT_RETRIES) tried.delete(workId);
          else stalledOut.add(workId);
        }
        refresh();
      });
    running = { workId, attemptId: null, controller, done, version: progress(workId), progressAt: clock(), stalled: false };
  };
  const timer = setInterval(tick, TICK_MS);
  refresh();
  watchFolders();
  checkSources('START');

  function importInbox(request: { inboxId: unknown; title?: unknown; course?: unknown; due?: unknown }): ImportState {
    if (typeof request.inboxId !== 'string' || !INBOX_ID.test(request.inboxId)) throw new Error('INVALID_REQUEST');
    const inboxId = request.inboxId;
    if (imports.has(inboxId)) throw new Error('INVALID_REQUEST');
    const text = (value: unknown, max: number) => {
      if (value === undefined || value === null || value === '') return undefined;
      if (typeof value !== 'string' || value.length > max || /[\x00-\x1f]/.test(value)) throw new Error('INVALID_REQUEST');
      return value.trim() || undefined;
    };
    const title = text(request.title, 200);
    const course = text(request.course, 200);
    const due = text(request.due, 40);
    if (due !== undefined && !Number.isFinite(Date.parse(due))) throw new Error('INVALID_REQUEST');
    const directory = join(profileRoot, 'inbox', inboxId);
    if (!existsSync(directory) || !lstatSync(directory).isDirectory() || lstatSync(directory).isSymbolicLink()) throw new Error('NOT_FOUND');
    const state: ImportState = { inboxId, state: 'IMPORTING', reason: null, workId: null };
    imports.set(inboxId, state);
    (async () => {
      try {
        const names = readdirSync(directory);
        if (names.length < 1 || names.length > MAX_INBOX_FILES) throw new Error('INVALID_REQUEST');
        const files = names.map((name) => {
          const path = join(directory, name);
          const stat = lstatSync(path);
          if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_INBOX_BYTES) throw new Error('UNSUPPORTED_FILE');
          return { name, bytes: readFileSync(path) };
        });
        const added = await addAssignment(store, profileRoot, { ...(title ? { title } : {}), ...(course ? { course } : {}), ...(due ? { due } : {}), files });
        Object.assign(state, { state: 'ADDED', workId: added.workId });
        wake();
      } catch (error) {
        const code = (error as Error).message;
        Object.assign(state, { state: 'FAILED', reason: /^[A-Z_]{3,64}$/.test(code) ? code : 'IMPORT_FAILED' });
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    })();
    return { ...state };
  }

  return {
    providers() {
      if (clock() - statusAt > STATUS_FRESH_MS) refresh();
      return {
        checked: statusAt > 0,
        settings: loadSettings(store),
        providers: statuses.map((status) => ({ ...status, testing: testing.has(status.providerId) })),
      };
    },
    test(providerId: unknown) {
      if (typeof providerId !== 'string') throw new Error('INVALID_REQUEST');
      const adapter = buildAdapters(store, profileRoot, loadSettings(store), options).find((entry) => entry.id === providerId);
      if (!adapter) throw new Error('NOT_FOUND');
      if (!testing.has(providerId)) {
        testing.add(providerId);
        void testConnection(store, adapter)
          .catch(() => undefined)
          .finally(() => {
            testing.delete(providerId);
            wake();
          });
      }
      return { testing: true };
    },
    saveSettings(value: unknown) {
      const saved = saveSettings(store, value);
      wake();
      return saved;
    },
    saveKey(key: unknown) {
      if (typeof key !== 'string' || key.length < 8 || key.length > 512 || /[\s\x00-\x1f]/.test(key)) throw new Error('INVALID_REQUEST');
      return { apiKeyRef: saveApiKey(profileRoot, key) };
    },
    importInbox,
    sources: () => ({ settings: loadAutonomy(store), scans: scanStatus(store), checking: checking !== undefined }),
    saveSources(value: unknown) {
      const saved = saveAutonomy(store, profileRoot, value);
      watchFolders();
      checkSources('SETTINGS');
      return saved;
    },
    student: () => loadStudent(store),
    saveStudent(value: unknown) {
      const saved = saveStudent(store, value);
      // Work held back only by a written AI ban can go ahead once the student allows AI for its class.
      const held = store.db
        .prepare("SELECT w.id, a.course FROM work_orders w JOIN assignments a ON a.revision_id=w.requirement_revision_id WHERE w.profile_id=? AND w.state='NEEDS_YOU' AND w.reason='AI_NOT_ALLOWED'")
        .all(store.profileId) as { id: string; course: string | null }[];
      for (const work of held)
        if (aiConfirmed(saved, work.course))
          try {
            store.wait(work.id, 'AI_RULE_CONFIRMED', 'PREPARE');
          } catch {
            // changed meanwhile
          }
      wake();
      return saved;
    },
    checkNow() {
      checkSources('CHECK_NOW');
      return { checking: true };
    },
    imports: () => [...imports.values()].map((entry) => ({ ...entry })),
    activity: () => ({ runningWorkId: running?.workId ?? null }),
    wake,
    async stop() {
      stopped = true;
      clearInterval(timer);
      clearTimeout(changeTimer);
      for (const watcher of watchers) watcher.close();
      await checking;
      running?.controller.abort();
      await running?.done;
    },
  };
}

export type EngineService = ReturnType<typeof startEngineService>;
