import { test, expect } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launchApp, startEngine, stopEngine } from './desktop.ts';

test('first-run-to-queued-assignment and settings-persist-after-restart', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-intake-'));
  try {
    await startEngine(root);
    const { app, page } = await launchApp(root);
    try {
      await expect(page.getByTestId('inbox-status')).toContainText('Last checked');
      await page.getByRole('button', { name: 'Settings', exact: true }).click({ timeout: 6000 });
      await page.getByRole('checkbox', { name: /Gemini/ }).check();
      await page.getByLabel('Writer preference').selectOption('gemini');
      await page.getByLabel('Check for new work').selectOption('60');
      await page.getByRole('button', { name: 'Save settings' }).click();
      await page.getByRole('button', { name: 'Add assignment', exact: true }).click();
      await page.getByLabel(/^Title/).fill('Research outline');
      await page.getByLabel(/^Course/).fill('Geography');
      await page.locator('input[type=file]').setInputFiles({
        name: 'brief.md', mimeType: 'text/markdown', buffer: Buffer.from('Compare two river systems.'),
      });
      await expect(page.getByRole('textbox', { name: /^Instructions/ })).toHaveValue('Compare two river systems.');
      await page.getByLabel(/^Rubric/).fill('Explain the differences.');
      await page.getByRole('button', { name: 'Save assignment' }).click();
      await expect(page.getByTestId('work-item')).toContainText('Research outline');
      await expect(page.getByTestId('work-item')).toContainText('Geography');
      await expect(page.getByTestId('state-chip')).toHaveText('Waiting for a model');
    } finally { await app.close(); }
    await stopEngine(root);
    await startEngine(root);
    const again = await launchApp(root);
    try {
      writeFileSync(join(root, 'Assignment Inbox', 'Field notes.txt'), 'Describe the valley.');
      await again.page.getByRole('button', { name: 'Check now' }).click();
      await expect(again.page.getByTestId('work-item')).toHaveCount(2);
      await again.page.getByTestId('work-item').filter({ hasText: 'Field notes' }).getByRole('button').click();
      await expect(again.page.getByTestId('folio')).toContainText('Describe the valley.');
      writeFileSync(join(root, 'Assignment Inbox', 'Field notes.txt'), 'Describe the plateau.');
      await expect(again.page.getByTestId('folio-state')).toHaveText('Out of date', { timeout: 12000 });
      await again.page.getByRole('button', { name: 'Today', exact: true }).click();
      await again.page.getByTestId('work-item').filter({ hasText: 'Research outline' }).getByRole('button').click();
      await expect(again.page.getByTestId('folio')).toContainText('Compare two river systems.');
      await expect(again.page.getByTestId('folio')).toContainText('Explain the differences.');
      await again.page.getByRole('button', { name: 'Settings', exact: true }).click();
      await expect(again.page.getByLabel('Writer preference')).toHaveValue('gemini');
      await expect(again.page.getByLabel('Check for new work')).toHaveValue('60');
      await expect(again.page.getByRole('checkbox', { name: /My school/ })).not.toBeChecked();
    } finally { await again.app.close(); }
  } finally {
    await stopEngine(root);
    rmSync(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
  }
});

test('long-running desktop rotates authenticated connections without losing reads', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-poll-'));
  try {
    await startEngine(root);
    const { app, page } = await launchApp(root);
    try {
      await expect(page.getByTestId('inbox-status')).toContainText('Last checked');
      const count = await page.evaluate(async () => {
        const api = (window as unknown as { academic: { inboxStatus(): Promise<unknown> } }).academic;
        let completed = 0;
        for (let i = 0; i < 25; i++) {
          await Promise.all([api.inboxStatus(), api.inboxStatus(), api.inboxStatus()]);
          completed += 3;
        }
        return completed;
      });
      expect(count).toBe(75);
    } finally { await app.close(); }
  } finally {
    await stopEngine(root);
    rmSync(root, { recursive: true, force: true });
  }
});

test('keyboard-only-core-flow, no-internal-ids-on-main-screens and narrow-window-no-clipped-actions', async () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-keyboard-'));
  try {
    await startEngine(root);
    const { app, page } = await launchApp(root);
    try {
      await page.setViewportSize({ width: 360, height: 780 });
      const tabTo = async (target: ReturnType<typeof page.locator>) => {
        await expect(target).toBeVisible();
        for (let step = 0; step < 30; step++) {
          if (await target.evaluate(node => node === document.activeElement)) return;
          await page.keyboard.press('Tab');
        }
        await expect(target).toBeFocused();
      };
      const inspect = async (screen: string) => {
        const text = await page.locator('body').innerText();
        expect(text).not.toMatch(/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}|[a-f0-9]{64}/i);
        for (const colorScheme of ['light', 'dark'] as const) {
          await page.emulateMedia({ colorScheme });
          const overflow = await page.evaluate(() => {
            const width = document.documentElement.clientWidth;
            return [...document.querySelectorAll('button, input, textarea, select, summary')]
              .filter(el => {
                const rect = el.getBoundingClientRect();
                return rect.width > 1 && (rect.left < 0 || rect.right > width);
              }).map(el => el.outerHTML.slice(0, 100));
          });
          expect(overflow).toEqual([]);
          await page.screenshot({ animations: 'disabled', path: join(process.cwd(), 'test-results', screen + '-' + colorScheme + '.png'), fullPage: true });
        }
      };
      await expect(page.getByTestId('today-empty')).toBeVisible();
      await tabTo(page.getByRole('button', { name: 'Add assignment', exact: true }));
      await page.keyboard.press('Enter');
      await tabTo(page.getByLabel(/^Title/));
      await page.keyboard.type('Water cycle');
      await tabTo(page.getByRole('textbox', { name: /^Instructions/ }));
      await page.keyboard.type('Describe evaporation and condensation.');
      await inspect('add');
      await tabTo(page.getByRole('button', { name: 'Save assignment' }));
      await page.keyboard.press('Enter');
      await tabTo(page.getByTestId('work-item').getByRole('button'));
      await expect(page.getByTestId('model-access')).toContainText('AI drafting is unavailable');
      await inspect('today');
      const clearance = await page.getByTestId('work-item').evaluate(item => {
        const button = item.querySelector('button')!;
        const style = getComputedStyle(button);
        return item.querySelector('.next')!.getBoundingClientRect().top - button.getBoundingClientRect().bottom
          - parseFloat(style.outlineWidth) - parseFloat(style.outlineOffset);
      });
      expect(clearance).toBeGreaterThanOrEqual(0);
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('folio')).toContainText('Water cycle');
      await inspect('folio');
      await tabTo(page.getByRole('button', { name: 'Settings', exact: true }));
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('settings')).toBeVisible();
      await inspect('settings');
    } finally { await app.close(); }
  } finally {
    await stopEngine(root);
    rmSync(root, { recursive: true, force: true });
  }
});
