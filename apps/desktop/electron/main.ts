import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { EngineClient, ensureEngine } from './engine-client.ts';
import type { EngineLaunch } from './engine-client.ts';
import { CHANNELS, assignmentFiles, engineRequest, sourcesUpdate } from './ipc.ts';
import type { Channel } from './ipc.ts';

// Trusted main process: attaches to (or starts) the independent engine, exposes only the
// fixed channel set, and is the only place an artifact path is ever opened.

const profileRoot = resolve(
  process.env.ACADEMIC_AGENT_PROFILE_ROOT ?? join(process.env.LOCALAPPDATA ?? app.getPath('userData'), 'AcademicAgent', 'profile'),
);
// The window's own preferences (theme, first-run done) live next to the profile, never inside the
// engine's private folder, and never shared between profiles.
app.setPath('userData', `${profileRoot}-window`);
const stageRoot = resolve(process.env.ACADEMIC_AGENT_ENGINE_ROOT ?? join(__dirname, '..', 'engine'));
const launch: EngineLaunch = {
  node: join(stageRoot, 'runtime', 'node.exe'),
  entry: join(stageRoot, 'apps', 'agent', 'src', 'main.ts'),
  profileRoot,
};
const rendererDirectory = join(__dirname, 'renderer');
const rendererUrl = new URL('file:///' + join(rendererDirectory, 'index.html').replaceAll('\\', '/')).href;

let client: EngineClient | undefined;
async function engine(): Promise<EngineClient> {
  if (client && !client.closed) return client;
  // Re-attach (or restart the engine with backoff) after the engine went away.
  client = (await ensureEngine(launch)).client;
  return client;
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
      if (channel === 'artifact:open') {
        const request = { op: 'artifact.location', artifactId: (args as { artifactId?: unknown }).artifactId };
        engineRequest(channel as Channel, args); // validates the identifier shape
        const location = (await (await engine()).request(request)) as { path: string };
        if (!insideArtifacts(location.path)) throw new Error('ARTIFACT_PATH_REFUSED');
        const failure = await shell.openPath(location.path);
        return { opened: failure === '' };
      }
      if (channel === 'assignment:add') {
        // Main writes the student's chosen files into the engine's private inbox; the engine imports
        // them by inbox identifier. The window never names a path.
        const input = assignmentFiles(args);
        const inboxId = randomUUID();
        const inbox = join(profileRoot, 'inbox', inboxId);
        mkdirSync(inbox, { recursive: true });
        try {
          for (const file of input.files) writeFileSync(join(inbox, file.name), file.bytes, { flag: 'wx' });
          return await (await engine()).request({ op: 'assignment.import', inboxId, title: input.title, course: input.course, due: input.due });
        } catch (error) {
          rmSync(inbox, { recursive: true, force: true });
          throw error;
        }
      }
      if (channel === 'sources:addFolder' || channel === 'sources:update') {
        const current = ((await (await engine()).request({ op: 'sources.get' })) as { settings: { checkEvery: string; folders: { path: string; includeExisting: boolean }[] } }).settings;
        const next = { checkEvery: current.checkEvery, folders: [...current.folders] };
        if (channel === 'sources:update') {
          const change = sourcesUpdate(args);
          if (change.checkEvery) next.checkEvery = change.checkEvery;
          if (change.remove !== undefined) next.folders.splice(change.remove, 1);
        } else {
          // Tests set the folder directly; a person always picks it in the system dialog.
          const picked = process.env.ACADEMIC_AGENT_TEST_PICK_FOLDER
            ? [process.env.ACADEMIC_AGENT_TEST_PICK_FOLDER]
            : (await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender)!, { title: 'Choose a folder the agent should watch', properties: ['openDirectory'] })).filePaths;
          if (!picked[0]) return { cancelled: true };
          next.folders.push({ path: picked[0], includeExisting: (args as { includeExisting?: unknown })?.includeExisting === true });
        }
        return (await engine()).request({ op: 'sources.save', settings: next });
      }
      return (await engine()).request(engineRequest(channel as Channel, args)!);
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
