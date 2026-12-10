import { _electron as electron, expect, test } from '@playwright/test';
import type { ElectronApplication, Page } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EngineClient, ensureEngine } from '../../apps/desktop/electron/engine-client.ts';
import { needsRenderer, seeded } from '../fixtures/desktop/seed.ts';

// U-01 acceptance against the built app and a real detached engine. Profiles are fresh or seeded with
// SAMPLE data only. No AI is ever tested or prompted here: providers are turned on but never tested,
// so nothing is sent to any real service.

const repository = process.cwd();
const shots = join(repository, 'test-results', 'screens');

async function launchApp(profileRoot: string, extraEnv: Record<string, string> = {}): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({
    args: [join(repository, 'dist', 'desktop', 'main.js')],
    env: { ...process.env, ACADEMIC_AGENT_PROFILE_ROOT: profileRoot, ACADEMIC_AGENT_ENGINE_ROOT: join(repository, 'dist', 'engine'), ...extraEnv },
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  return { app, page };
}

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

function freshProfile() {
  const root = mkdtempSync(join(tmpdir(), 'academic-ui-'));
  return {
    root,
    cleanup() {
      for (const path of [root, `${root}-window`])
        for (let attempt = 0; attempt < 8; attempt++)
          try {
            rmSync(path, { recursive: true, force: true });
            break;
          } catch {
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400);
          }
    },
  };
}

function brief(directory: string, name = 'history-essay-brief.md') {
  mkdirSync(directory, { recursive: true });
  const path = join(directory, name);
  writeFileSync(path, '# Essay: causes of the 1929 crash\n\nWrite 1200 words on three causes, with at least two sources.\n');
  return path;
}

// Adds sample assignments through the engine (as the window does), so screens have more than one state.
async function addSample(profileRoot: string, title: string, course: string, due: string | undefined) {
  const client = await EngineClient.attach(profileRoot);
  try {
    const inboxId = crypto.randomUUID();
    brief(join(profileRoot, 'inbox', inboxId), 'brief.md');
    await client.request({ op: 'assignment.import', inboxId, title, course, ...(due ? { due } : {}) });
    for (let i = 0; i < 100; i++) {
      const all = (await client.request({ op: 'assignment.imports' })) as { inboxId: string; state: string }[];
      if (all.find((entry) => entry.inboxId === inboxId)?.state === 'ADDED') return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('SAMPLE_IMPORT_TIMEOUT');
  } finally {
    client.close();
  }
}

const day = (offset: number) => {
  const date = new Date(Date.now() + offset * 86_400_000);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

test('first-run-to-queued-assignment', async () => {
  const profile = freshProfile();
  await startEngine(profile.root);
  const { app, page } = await launchApp(profile.root);
  try {
    await expect(page.getByTestId('first-run')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Which AI should do your work?' })).toBeVisible();
    // Choosing an AI only turns it on; it is not tested, so nothing is sent anywhere.
    await page.getByRole('button', { name: 'Use Gemini' }).click();
    await expect(page.getByText('Chosen')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'Add your first assignment' })).toBeVisible();
    await page.getByTestId('file-input').setInputFiles(brief(join(profile.root + '-files')));
    await page.getByLabel('Course (optional)').fill('History 101');
    await page.getByLabel('Due date (optional)').fill(day(2));
    await page.getByRole('button', { name: 'Add assignment', exact: true }).click();
    // Today now shows it by name, course and date, waiting with a plain reason.
    const item = page.getByTestId('work-item');
    await expect(item).toHaveCount(1);
    await expect(item).toContainText('history essay brief');
    await expect(item).toContainText('History 101');
    await expect(item).toContainText(/Due /);
    await expect(item).toHaveAttribute('data-state', /READY_TO_PREPARE|WAITING_MODEL/);
    await expect(page.getByTestId('ai-status')).toContainText('Gemini');
  } finally {
    await app.close();
    await stopEngine(profile.root);
    rmSync(profile.root + '-files', { recursive: true, force: true });
    profile.cleanup();
  }
});

test('settings-persist-after-restart', async () => {
  const profile = freshProfile();
  await startEngine(profile.root);
  let session = await launchApp(profile.root);
  try {
    await session.page.getByRole('button', { name: 'Set up in Settings' }).click();
    await expect(session.page.getByTestId('settings')).toBeVisible();
    for (const id of ['gemini', 'codex']) await session.page.getByTestId(`provider-${id}`).getByRole('button', { name: 'Turn on' }).click();
    await expect(session.page.getByTestId('enabled-providers').locator('li')).toHaveCount(2);
    await session.page.getByRole('button', { name: 'Move ChatGPT (Codex) up' }).click();
    await session.page.getByLabel('Dark').check();
    await expect(session.page.locator('html')).toHaveAttribute('data-theme', 'dark');
  } finally {
    await session.app.close();
    await stopEngine(profile.root);
  }
  // Engine and window both restarted.
  await startEngine(profile.root);
  session = await launchApp(profile.root);
  try {
    await expect(session.page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await session.page.getByRole('button', { name: 'Settings', exact: true }).click();
    const enabled = session.page.getByTestId('enabled-providers').locator('li');
    await expect(enabled).toHaveCount(2);
    await expect(enabled.nth(0)).toContainText('ChatGPT (Codex)');
    await expect(enabled.nth(1)).toContainText('Gemini');
  } finally {
    await session.app.close();
    await stopEngine(profile.root);
    profile.cleanup();
  }
});

test('watched-folder-picks-up-new-work', async () => {
  const profile = freshProfile();
  const school = profile.root + '-school';
  brief(join(school, 'CS 413', 'Final', 'Old Activity'));
  await startEngine(profile.root);
  const { app, page } = await launchApp(profile.root, { ACADEMIC_AGENT_TEST_PICK_FOLDER: school });
  try {
    await page.getByRole('button', { name: 'Set up in Settings' }).click();
    const panel = page.getByTestId('watched-folders');
    await panel.getByRole('button', { name: 'Add a folder…' }).click();
    await expect(panel).toContainText(school);
    await expect(panel).toContainText('1 activity folder, 0 new');
    await panel.getByLabel('Check').selectOption('1h');
    // A new activity sheet lands; no AI is on, so it waits instead of running.
    brief(join(school, 'CS 413', 'Final', 'New Activity'));
    await panel.getByRole('button', { name: 'Check now' }).click();
    await expect(panel).toContainText('2 activity folders');
    await page.screenshot({ path: join(shots, 'settings-watched-folders.png'), fullPage: true });
    await page.getByRole('button', { name: 'Today', exact: true }).click();
    const item = page.getByTestId('work-item');
    await expect(item).toHaveCount(1);
    await expect(item).toContainText('New Activity');
    await expect(item).toContainText('CS 413');
  } finally {
    await app.close();
    await stopEngine(profile.root);
    rmSync(school, { recursive: true, force: true });
    profile.cleanup();
  }
});

test('about-you-persists', async () => {
  const profile = freshProfile();
  await startEngine(profile.root);
  let session = await launchApp(profile.root);
  try {
    await session.page.getByRole('button', { name: 'Set up in Settings' }).click();
    const panel = session.page.getByTestId('about-you');
    await panel.getByLabel('Your name').fill('Sample Student');
    await panel.getByLabel('How you like your work written').fill('Never use em dashes.');
    await panel.getByLabel('Your name').click(); // leaving the text box saves it
    await panel.getByLabel('My school and classes allow AI for coursework').check();
    await expect(panel).toContainText('Confirmed');
    await session.page.screenshot({ path: join(shots, 'settings-about-you.png'), fullPage: true });
  } finally {
    await session.app.close();
    await stopEngine(profile.root);
  }
  await startEngine(profile.root);
  session = await launchApp(profile.root);
  try {
    await session.page.getByRole('button', { name: 'Settings', exact: true }).click();
    const panel = session.page.getByTestId('about-you');
    await expect(panel.getByLabel('Your name')).toHaveValue('Sample Student');
    await expect(panel.getByLabel('How you like your work written')).toHaveValue('Never use em dashes.');
    await expect(panel.getByLabel('My school and classes allow AI for coursework')).toBeChecked();
  } finally {
    await session.app.close();
    await stopEngine(profile.root);
    profile.cleanup();
  }
});

test.describe('with a prepared sample assignment', () => {
  test.skip(!!needsRenderer.skip, String(needsRenderer.skip ?? ''));
  let seed: Awaited<ReturnType<typeof seeded>>;
  test.beforeAll(async () => {
    seed = await seeded();
    seed.store.close();
    await startEngine(seed.root);
    await addSample(seed.root, 'Lab report: enzyme activity', 'Biology 120', day(1));
    await addSample(seed.root, 'Reading reflection', 'Philosophy 101', undefined);
  });
  test.afterAll(async () => {
    await stopEngine(seed.root);
    seed.cleanup();
  });

  const pattern = /[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|[a-f0-9]{40,}|synthetic-|\br-[a-f0-9]{8}|\b[A-Z]+_[A-Z_]+\b/;

  test('no-internal-ids-on-main-screens', async () => {
    const { app, page } = await launchApp(seed.root);
    try {
      await expect(page.getByTestId('work-item')).toHaveCount(3);
      const text = async () => page.locator('body').innerText();
      expect(await text()).not.toMatch(pattern);
      await expect(page.getByText('Plain text or PDF? A format comparison').first()).toBeVisible();
      await page.getByRole('button', { name: 'Upcoming', exact: true }).click();
      await expect(page.getByTestId('upcoming')).toBeVisible();
      expect(await text()).not.toMatch(pattern);
      await page.getByRole('button', { name: 'Today', exact: true }).click();
      await page.getByRole('button', { name: 'Open Plain text or PDF? A format comparison' }).click();
      await expect(page.getByTestId('preview-page').first()).toBeVisible();
      // Technical details stay folded away until asked for.
      expect(await text()).not.toMatch(pattern);
    } finally {
      await app.close();
    }
  });

  test('keyboard-only-core-flow', async () => {
    const { app, page } = await launchApp(seed.root);
    const files = join(seed.root + '-files');
    try {
      await expect(page.getByTestId('work-item')).toHaveCount(3);
      const focusOn = async (name: string | RegExp) => {
        const target = page.getByRole('button', { name, exact: typeof name === 'string' }).first();
        for (let presses = 0; presses < 40 && !(await target.evaluate((node) => node === document.activeElement)); presses++) await page.keyboard.press('Tab');
        await expect(target).toBeFocused();
      };
      // Add an assignment with the keyboard only.
      await focusOn('+ Add assignment');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Choose files' })).toBeFocused();
      const chooser = page.waitForEvent('filechooser');
      await page.keyboard.press('Enter');
      await (await chooser).setFiles(brief(files, 'keyboard-brief.md'));
      await page.keyboard.press('Tab');
      await expect(page.getByRole('button', { name: 'Remove keyboard-brief.md' })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(page.getByLabel('Assignment name')).toBeFocused();
      await page.keyboard.press('Control+A');
      await page.keyboard.type('Keyboard essay');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByTestId('work-item')).toHaveCount(4);
      // Open a document and come back.
      await focusOn('Open Plain text or PDF? A format comparison');
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('folio')).toBeVisible();
      await focusOn('Request changes');
      await page.keyboard.press('Enter');
      await expect(page.getByLabel('What should change?')).toBeVisible();
      await page.keyboard.press('Escape');
      await focusOn('Settings');
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('settings')).toBeVisible();
      // Escape closes the add dialog too.
      await focusOn('+ Add assignment');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    } finally {
      await app.close();
      rmSync(files, { recursive: true, force: true });
    }
  });

  test('narrow-window-no-clipped-actions', async () => {
    const { app, page } = await launchApp(seed.root);
    try {
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(560, 820));
      await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(560);
      const check = async () => {
        const result = await page.evaluate(() => {
          const width = document.documentElement.clientWidth;
          const clipped = [...document.querySelectorAll('button, a, input, select, textarea')]
            .filter((element) => (element as HTMLElement).offsetParent !== null)
            .map((element) => ({ text: (element as HTMLElement).innerText || element.getAttribute('aria-label') || element.tagName, box: element.getBoundingClientRect() }))
            .filter(({ box }) => box.left < -1 || box.right > width + 1)
            .map(({ text }) => text);
          return { overflow: document.documentElement.scrollWidth > width + 1, clipped };
        });
        expect(result.clipped).toEqual([]);
        expect(result.overflow).toBe(false);
      };
      await expect(page.getByTestId('work-item').first()).toBeVisible();
      await check();
      await page.getByRole('button', { name: 'Open Plain text or PDF? A format comparison' }).click();
      await expect(page.getByTestId('preview-page').first()).toBeVisible();
      await check();
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await expect(page.getByTestId('settings')).toBeVisible();
      await check();
      await page.getByRole('button', { name: 'Upcoming', exact: true }).click();
      await check();
      await page.getByRole('button', { name: '+ Add assignment' }).click();
      await check();
    } finally {
      await app.close();
    }
  });

  test('screens-in-both-themes', async () => {
    mkdirSync(shots, { recursive: true });
    const { app, page } = await launchApp(seed.root);
    try {
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1280, 860));
      for (const theme of ['light', 'dark'] as const) {
        await page.evaluate((value) => {
          localStorage.setItem('theme', value);
          document.documentElement.dataset.theme = value;
        }, theme);
        await page.getByRole('button', { name: 'Today', exact: true }).click();
        await expect(page.getByTestId('work-item').first()).toBeVisible();
        await page.screenshot({ path: join(shots, `${theme}-today.png`) });
        await page.getByRole('button', { name: 'Open Plain text or PDF? A format comparison' }).click();
        await expect(page.getByTestId('preview-page').first()).toBeVisible();
        await page.screenshot({ path: join(shots, `${theme}-folio.png`) });
        await page.getByRole('button', { name: 'Upcoming', exact: true }).click();
        await page.screenshot({ path: join(shots, `${theme}-upcoming.png`) });
        await page.getByRole('button', { name: 'Settings', exact: true }).click();
        await expect(page.getByTestId('provider-gemini')).toBeVisible();
        await page.screenshot({ path: join(shots, `${theme}-settings.png`), fullPage: true });
        await page.getByRole('button', { name: '+ Add assignment' }).click();
        await page.screenshot({ path: join(shots, `${theme}-add.png`) });
        await page.keyboard.press('Escape');
      }
    } finally {
      await app.close();
    }
    // First run, on a fresh profile.
    const profile = freshProfile();
    await startEngine(profile.root);
    const fresh = await launchApp(profile.root);
    try {
      await fresh.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1280, 860));
      await expect(fresh.page.getByTestId('first-run')).toBeVisible();
      await expect(fresh.page.getByRole('button', { name: 'Use Gemini' })).toBeVisible();
      for (const theme of ['light', 'dark'] as const) {
        await fresh.page.evaluate((value) => (document.documentElement.dataset.theme = value), theme);
        await fresh.page.screenshot({ path: join(shots, `${theme}-first-run.png`) });
      }
    } finally {
      await fresh.app.close();
      await stopEngine(profile.root);
      profile.cleanup();
    }
  });
});
