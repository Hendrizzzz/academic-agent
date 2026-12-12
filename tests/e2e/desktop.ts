import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { EngineClient, ensureEngine } from '../../apps/desktop/electron/engine-client.ts';

const repository = process.cwd();

export async function launchApp(profileRoot: string): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({
    args: [join(repository, 'dist', 'desktop', 'main.js')],
    env: {
      ...process.env,
      ACADEMIC_AGENT_PROFILE_ROOT: profileRoot,
      ACADEMIC_AGENT_ENGINE_ROOT: join(repository, 'dist', 'engine'),
    },
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  return { app, page };
}

// Playwright gives the Electron process inheritable stdio pipes that a child engine would inherit,
// making app.close() wait on them; the harness therefore starts the independent engine itself and the
// app attaches (the app's own start path is covered by the ensureEngine node:test case).
export async function startEngine(profileRoot: string) {
  const stage = join(repository, 'dist', 'engine');
  const { client } = await ensureEngine({ node: join(stage, 'runtime', 'node.exe'), entry: join(stage, 'apps', 'agent', 'src', 'main.ts'), profileRoot });
  client.close();
}

export async function stopEngine(profileRoot: string) {
  try {
    const client = await EngineClient.attach(profileRoot);
    await client.request({ op: 'engine.stop' }).catch(() => undefined);
    client.close();
    for (let i = 0; i < 80; i++) {
      try { process.kill(client.pid, 0); } catch { return; }
      await new Promise(resolve => setTimeout(resolve, 75));
    }
  } catch {
    // already gone
  }
}
