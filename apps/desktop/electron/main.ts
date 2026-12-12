import { app, BrowserWindow, ipcMain, powerMonitor, shell } from 'electron';
import { existsSync, realpathSync, lstatSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { EngineClient, ensureEngine } from './engine-client.ts';
import type { EngineLaunch } from './engine-client.ts';
import { checkSubscription } from './subscription-status.ts';
import { CHANNELS, engineRequest } from './ipc.ts';
import type { Channel } from './ipc.ts';

// Trusted main process: attaches to (or starts) the independent engine, exposes only the
// fixed channel set, and is the only place an artifact path is ever opened.

const profileRoot = resolve(
  process.env.ACADEMIC_AGENT_PROFILE_ROOT ?? join(process.env.LOCALAPPDATA ?? app.getPath('userData'), 'AcademicAgent', 'profile'),
);
const stageRoot = resolve(process.env.ACADEMIC_AGENT_ENGINE_ROOT ?? join(__dirname, '..', 'engine'));
const launch: EngineLaunch = {
  node: join(stageRoot, 'runtime', 'node.exe'),
  entry: join(stageRoot, 'apps', 'agent', 'src', 'main.ts'),
  profileRoot,
};
const rendererDirectory = join(__dirname, 'renderer');
const rendererUrl = new URL('file:///' + join(rendererDirectory, 'index.html').replaceAll('\\', '/')).href;

let client: EngineClient | undefined;
let opening: Promise<EngineClient> | undefined;
async function engine(): Promise<EngineClient> {
  if (client && !client.closed) return client;
  // Re-attach (or restart the engine with backoff) after the engine went away.
  opening ??= ensureEngine(launch)
    .then(started => (client = started.client))
    .finally(() => { opening = undefined; });
  return opening;
}

// Two handshake frames count toward the server's 64-frame limit. Reserve
// synchronously after awaiting the connection, then drain in-flight requests
// before closing. Never replay a write after a lost reply.
const usage = new WeakMap<EngineClient, { sent: number; pending: number }>();
async function request(payload: Record<string, unknown>): Promise<unknown> {
  for (;;) {
    const connection = await engine();
    const state = usage.get(connection) ?? { sent: 0, pending: 0 };
    if (state.sent >= 62) continue;
    usage.set(connection, state);
    state.pending++;
    if (++state.sent === 62 && client === connection) client = undefined;
    try { return await connection.request(payload); }
    finally {
      if (--state.pending === 0 && state.sent === 62) connection.close();
    }
  }
}

function insideArtifacts(path: string): boolean {
  if (!existsSync(path)) return false;
  const real = realpathSync.native(path).toLowerCase();
  const base = realpathSync.native(join(profileRoot, 'artifacts')).toLowerCase();
  const rel = relative(base, real);
  return rel !== '' && !rel.startsWith('..') && !rel.includes(':') && dirname(real) === base && !rel.includes(sep);
}

function register() {
  for (const channel of CHANNELS) {
    ipcMain.handle(channel, async (event, args: unknown) => {
      // Only the app's own page may call; anything else (a navigated or embedded frame) is refused.
      if (event.senderFrame?.url !== rendererUrl) throw new Error('UNTRUSTED_SENDER');
      if (channel === 'inbox:open') {
        await engine();
        const dir = join(realpathSync.native(profileRoot), 'Assignment Inbox');
        const info = lstatSync(dir);
        if (!info.isDirectory() || info.isSymbolicLink() || realpathSync.native(dir) !== dir)
          throw new Error('UNSAFE_INBOX');
        return (await shell.openPath(dir)) === '';
      }
      if (channel === 'provider:check') return checkSubscription(args);
      if (channel === 'assignment:import') {
        const request = engineRequest(channel, args)!;
        await engine();
        const transfer = await EngineClient.attach(profileRoot);
        try { return await transfer.importAssignment(request.input); }
        finally { transfer.close(); }
      }
      if (channel === 'artifact:open') {
        const locationQuery = { op: 'artifact.location', artifactId: (args as { artifactId?: unknown }).artifactId };
        engineRequest(channel as Channel, args); // validates the identifier shape
        const location = (await request(locationQuery)) as { path: string };
        if (!insideArtifacts(location.path)) throw new Error('ARTIFACT_PATH_REFUSED');
        const failure = await shell.openPath(location.path);
        return { opened: failure === '' };
      }
      return request(engineRequest(channel as Channel, args)!);
    });
  }
}

async function createWindow() {
  const window = new BrowserWindow({
    width: 1180,
    height: 820,
    show: process.env.ACADEMIC_AGENT_HEADLESS !== '1',
    title: 'Academic Agent',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (url !== rendererUrl) event.preventDefault();
  });
  await window.loadURL(rendererUrl);
}

app.whenReady().then(async () => {
  register();
  powerMonitor.on('resume', () => {
    void request({ op: 'inbox.check' }).catch(() => undefined);
  });
  try {
    await engine();
  } catch {
    // The UI shows "engine unavailable" and retries; the window still opens.
  }
  await createWindow();
});

// Closing the last window ends this process only. The engine is detached and keeps running.
app.on('window-all-closed', () => {
  client?.close();
  // Exit immediately: nothing else is pending here and the engine is independent.
  app.exit(0);
});
