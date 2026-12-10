import { existsSync, lstatSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Store } from '../store/database.ts';
import { discoverRenderer } from '../artifacts/render.ts';
import type { Renderer } from '../artifacts/render.ts';
import { buildAdapters, providerStatuses, testConnection } from '../providers/registry.ts';
import type { ListedStatus, RegistryOptions } from '../providers/registry.ts';
import { loadSettings, saveApiKey, saveSettings } from '../providers/settings.ts';
import { addAssignment } from './assignments.ts';
import { nextRunnable, runWork } from './jobs.ts';

// The engine's own background work. The pipe handler stays synchronous and quick (the channel closes a
// connection after 5 seconds of silence), so anything slow (connection tests, reading PDFs, checking
// installed tools, the work itself) runs here and the app polls for the result.

const TICK_MS = 2_000;
const RETRY_WAITING_MS = 60_000;
const STATUS_FRESH_MS = 15_000;
const INBOX_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const MAX_INBOX_FILES = 20;
const MAX_INBOX_BYTES = 20 * 1024 * 1024;

export interface ImportState {
  inboxId: string;
  state: 'IMPORTING' | 'ADDED' | 'FAILED';
  reason: string | null;
  workId: string | null;
}

export function startEngineService(store: Store, profileRoot: string, options: RegistryOptions & { renderer?: Renderer | null } = {}) {
  let statuses: ListedStatus[] = [];
  let statusAt = 0;
  let refreshing: Promise<void> | undefined;
  const testing = new Set<string>();
  const imports = new Map<string, ImportState>();
  const tried = new Map<string, number>();
  let running: { workId: string; attemptId: string | null; controller: AbortController; done: Promise<unknown> } | undefined;
  let stopped = false;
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
        statusAt = Date.now();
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

  const tick = () => {
    if (stopped) return;
    if (running) {
      // Paused, cancelled or taken over by the student: stop the AI now rather than at the next check.
      const work = store.getWork(running.workId);
      if (running.attemptId === null) running.attemptId = work?.current_attempt_id ?? null;
      if (!work || ['PAUSED', 'CANCELLED'].includes(work.state) || (running.attemptId && work.current_attempt_id !== running.attemptId))
        running.controller.abort();
      return;
    }
    const now = Date.now();
    for (const [id, at] of tried) if (now - at > RETRY_WAITING_MS) tried.delete(id);
    const workId = nextRunnable(store, new Set(tried.keys()));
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
      },
      workId,
      controller.signal,
    )
      .catch(() => undefined)
      .finally(() => {
        running = undefined;
        refresh();
      });
    running = { workId, attemptId: null, controller, done };
  };
  const timer = setInterval(tick, TICK_MS);
  refresh();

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
      if (Date.now() - statusAt > STATUS_FRESH_MS) refresh();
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
    imports: () => [...imports.values()].map((entry) => ({ ...entry })),
    activity: () => ({ runningWorkId: running?.workId ?? null }),
    wake,
    async stop() {
      stopped = true;
      clearInterval(timer);
      running?.controller.abort();
      await running?.done;
    },
  };
}

export type EngineService = ReturnType<typeof startEngineService>;
