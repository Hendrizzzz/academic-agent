import { _electron as electron, expect, test } from '@playwright/test';
import type { ElectronApplication, Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EngineClient, ensureEngine } from '../../apps/desktop/electron/engine-client.ts';
import { needsRenderer, seeded } from '../fixtures/desktop/seed.ts';

// Desktop acceptance against a REAL persisted artifact: mock section-worker text (synthetic
// fixture), real LibreOffice render and page images, production store/verifier/publisher, a real
// detached engine process and the built Electron app. Not live-model evidence.

type Seed = Awaited<ReturnType<typeof seeded>>;
const repository = process.cwd();

async function launchApp(profileRoot: string): Promise<{ app: ElectronApplication; page: Page }> {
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
async function startEngine(profileRoot: string) {
  const stage = join(repository, 'dist', 'engine');
  const { client } = await ensureEngine({ node: join(stage, 'runtime', 'node.exe'), entry: join(stage, 'apps', 'agent', 'src', 'main.ts'), profileRoot });
  client.close();
}

async function stopEngine(profileRoot: string) {
  try {
    const client = await EngineClient.attach(profileRoot);
    await client.request({ op: 'engine.stop' }).catch(() => undefined);
    client.close();
  } catch {
    // already gone
  }
}

test.skip(!!needsRenderer.skip, String(needsRenderer.skip ?? ''));

let shared: Seed;
test.beforeAll(async () => {
  shared = await seeded();
  shared.store.close();
  await startEngine(shared.root);
});
test.afterAll(async () => {
  await stopEngine(shared.root);
  shared.cleanup();
});

test('real-persisted-preview', async () => {
  const { app, page } = await launchApp(shared.root);
  try {
    const item = page.getByTestId('work-item');
    await expect(item).toHaveCount(1);
    await expect(item).not.toContainText('synthetic-report-v1');
    await expect(page.getByRole('complementary', { name: 'Upcoming' })).toContainText('No due date');
    await expect(page.getByTestId('state-chip')).toHaveText('Prepared (private)');
    await item.getByRole('button').click();
    await expect(page.getByTestId('folio')).toBeVisible();
    await expect(page.getByTestId('folio').getByRole('heading').first()).not.toContainText('synthetic-report-v1');
    await expect(page.getByTestId('technical-details')).not.toHaveAttribute('open', '');
    // The UI shows the same artifact identity and hash the store published.
    await expect(page.getByTestId('artifact-id')).toHaveText(shared.outcome.artifact.artifactId);
    await expect(page.getByTestId('artifact-hash')).toHaveText(shared.outcome.artifact.sha256);
    // Genuine render: every page image decoded, sized like a page, one per rendered page.
    const pages = page.getByTestId('preview-page');
    await expect(pages).toHaveCount(shared.outcome.previews!.pages.length);
    for (const image of await pages.all()) {
      await expect(image).toBeVisible();
      const size = await image.evaluate((element) => ({ w: (element as HTMLImageElement).naturalWidth, h: (element as HTMLImageElement).naturalHeight }));
      expect(size.w).toBeGreaterThan(500);
      expect(size.h).toBeGreaterThan(size.w);
    }
    // Real checks and the disclosed visual limitation.
    await expect(page.getByTestId('checks-summary')).toContainText('0 failed');
    await expect(page.getByTestId('limitations')).toContainText('Visual confidence: UNKNOWN');
    await expect(page.getByTestId('criteria').locator('li[data-status="PASS"]')).toHaveCount(8);
    await expect(page.getByRole('button', { name: 'Open the editable file' })).toBeVisible();
    await page.screenshot({ path: join(repository, 'test-results', 'folio.png'), fullPage: true });
  } finally {
    await app.close();
  }
});

test('narrow-window-no-clipped-actions', async () => {
  const { app, page } = await launchApp(shared.root);
  try {
    await page.setViewportSize({ width: 360, height: 780 });
    const work = page.getByTestId('work-item').getByRole('button');
    await expect(work).toBeVisible();
    for (const screen of ['today', 'folio']) {
      if (screen === 'folio') {
        await work.click();
        await expect(page.getByTestId('preview-page').first()).toBeVisible();
      }
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme });
        const clipped = await page.evaluate(() =>
          Array.from(document.querySelectorAll('button, textarea, summary'))
            .filter(element => {
              const box = element.getBoundingClientRect();
              return box.left < 0 || box.right > document.documentElement.clientWidth;
            }).map(element => element.textContent));
        expect(clipped).toEqual([]);
        await page.screenshot({ path: join(repository, 'test-results', screen + '-' + colorScheme + '.png'), fullPage: true });
      }
    }
  } finally {
    await app.close();
  }
});

test('review-is-optional', async () => {
  const { app, page } = await launchApp(shared.root);
  try {
    await page.getByTestId('work-item').getByRole('button').click();
    await expect(page.getByTestId('readiness')).toHaveAttribute('data-readiness', 'PREPARED_PRIVATE');
    await expect(page.getByTestId('readiness')).toContainText('Review is optional');
    await expect(page.getByTestId('readiness')).toContainText('nothing has been submitted');
    // No approval gate or submission control exists for ordinary local work.
    await expect(page.getByRole('button', { name: /approve|submit|send/i })).toHaveCount(0);
    await expect(page.getByText(/needs you/i)).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test('model-access-unconnected-visible', async () => {
  const { app, page } = await launchApp(shared.root);
  try {
    await expect(page.getByTestId('model-access')).toBeVisible();
    await expect(page.getByTestId('model-connection')).toHaveText('Not connected');
    await expect(page.getByTestId('model-access')).toContainText('Not verified');
    await expect(page.getByTestId('model-access')).toContainText('no model work can run');
  } finally {
    await app.close();
  }
});

test('keyboard-navigation-and-narrow-renderer-surface', async () => {
  const { app, page } = await launchApp(shared.root);
  try {
    // DOMContentLoaded precedes the first asynchronous today.list response.
    await expect(page.getByTestId('work-item').getByRole('button')).toBeVisible();
    // Keyboard only: Tab reaches the work item, Enter opens its folio.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Today', exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('work-item').getByRole('button')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('folio')).toBeVisible();
    // The renderer sees a fixed API only: no Node, no require, no generic request, no path argument.
    const surface = await page.evaluate(() => ({
      keys: Object.keys((window as unknown as { academic: object }).academic).sort(),
      hasRequire: typeof (window as unknown as { require?: unknown }).require,
      hasProcess: typeof (window as unknown as { process?: unknown }).process,
    }));
    expect(surface.keys).toEqual(['abort', 'folioGet', 'modelAccess', 'openArtifact', 'pause', 'preview', 'requestRevision', 'resume', 'todayList']);
    expect(surface.hasRequire).toBe('undefined');
    expect(surface.hasProcess).toBe('undefined');
    // Arbitrary paths and hostile identifiers are refused before anything is opened.
    const refused = await page.evaluate(async () => {
      const api = (window as unknown as { academic: { openArtifact(id: string): Promise<unknown>; preview(id: string, page: number): Promise<unknown> } }).academic;
      const results: string[] = [];
      for (const value of ['C:\\Windows\\win.ini', '..\\..\\x', 'file:///C:/x', '00000000-0000-4000-8000-000000000000']) {
        for (const call of [() => api.openArtifact(value), () => api.preview(value, 1)])
          try {
            await call();
            results.push('ALLOWED');
          } catch (error) {
            results.push(String((error as Error).message).includes('INVALID_REQUEST') || String((error as Error).message).includes('NOT_FOUND') ? 'REFUSED' : 'OTHER:' + (error as Error).message);
          }
      }
      return results;
    });
    expect(refused.every((result) => result === 'REFUSED')).toBe(true);
  } finally {
    await app.close();
  }
});

test('window-close-engine-continues', async () => {
  const first = await launchApp(shared.root);
  const record = JSON.parse(readFileSync(join(shared.root, 'endpoint.json'), 'utf8')) as { pid: number };
  try {
    await expect(first.page.getByTestId('work-item')).toHaveCount(1);
  } finally {
    await first.app.close();
  }
  // The window and main process are gone; the independent engine is still alive.
  await new Promise((resolve) => setTimeout(resolve, 500));
  expect(() => process.kill(record.pid, 0)).not.toThrow();
  const second = await launchApp(shared.root);
  try {
    await expect(second.page.getByTestId('work-item')).toHaveCount(1);
    await second.page.getByTestId('work-item').getByRole('button').click();
    await expect(second.page.getByTestId('artifact-hash')).toHaveText(shared.outcome.artifact.sha256);
    expect(JSON.parse(readFileSync(join(shared.root, 'endpoint.json'), 'utf8')).pid).toBe(record.pid);
  } finally {
    await second.app.close();
  }
});

test('revision-sibling-order', async () => {
  const own = await seeded();
  own.store.close();
  await startEngine(own.root);
  const { app, page } = await launchApp(own.root);
  try {
    await page.getByTestId('work-item').getByRole('button').click();
    await page.getByLabel('Request a revision (optional)').fill('Shorten the introduction and keep the table.');
    await page.getByRole('button', { name: 'Create revision order' }).click();
    await expect(page.getByTestId('notice')).toContainText('revision order was created');
    await page.getByRole('button', { name: 'Today' }).click();
    await expect(page.getByTestId('work-item')).toHaveCount(2);
    // The sibling carries the notes and the parent artifact; the original stays prepared.
    const sibling = page.getByTestId('work-item').filter({ hasText: '· Revision' });
    await sibling.getByRole('button').click();
    await expect(page.getByTestId('revision-note')).toContainText('Shorten the introduction');
    await expect(page.getByTestId('no-artifact')).toBeVisible();
    await expect(page.getByTestId('preview-page')).toHaveCount(0);
    await page.getByRole('button', { name: 'Today' }).click();
    await expect(page.getByTestId('work-item').filter({ hasNotText: '· Revision' })).toHaveAttribute('data-state', 'PREPARED_PRIVATE');
    expect(existsSync(own.outcome.artifact.path)).toBe(true);
  } finally {
    await app.close();
    await stopEngine(own.root);
    own.cleanup();
  }
});

test('engine-crash-is-supervised-and-recovers', async () => {
  const own = await seeded();
  own.store.close();
  await startEngine(own.root);
  const { app, page } = await launchApp(own.root);
  const oldPid = (JSON.parse(readFileSync(join(own.root, 'endpoint.json'), 'utf8')) as { pid: number }).pid;
  let newPid: number | undefined;
  try {
    await expect(page.getByTestId('work-item')).toHaveCount(1);
    // The engine dies underneath the running app (hard kill, no graceful stop).
    process.kill(oldPid);
    // Main re-attaches or restarts it on the next request; the window recovers on its own with the same persisted artifact.
    await expect(async () => {
      const pid = (JSON.parse(readFileSync(join(own.root, 'endpoint.json'), 'utf8')) as { pid: number }).pid;
      expect(pid).not.toBe(oldPid);
      newPid = pid;
      await expect(page.getByTestId('work-item')).toHaveCount(1);
      await expect(page.getByTestId('engine-error')).toHaveCount(0);
    }).toPass({ timeout: 60_000, intervals: [1000, 2000, 3000] });
    await page.getByTestId('work-item').getByRole('button').click();
    await expect(page.getByTestId('artifact-hash')).toHaveText(own.outcome.artifact.sha256);
  } finally {
    app.process().kill();
    for (const pid of [oldPid, newPid]) {
      try {
        if (pid) process.kill(pid);
      } catch {
        // already gone
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 800));
    own.cleanup();
  }
});
