import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentType } from 'react';

interface SettingsValue {
  providers: string[];
  writer: string;
  reviewer: string;
  intervalMinutes: number;
  aiAllowed: boolean;
}

interface SettingsProps {
  value: SettingsValue;
  onSave: (value: SettingsValue) => Promise<void>;
  onCancel: () => void;
}

interface SettingsModule {
  Settings: ComponentType<SettingsProps>;
  normalizeSettingsValue: (value: SettingsValue) => SettingsValue;
  toggleProvider: (state: SettingsValue, providerId: string) => SettingsValue;
  moveProvider: (state: SettingsValue, providerId: string, direction: 'up' | 'down') => SettingsValue;
  setRolePreference: (state: SettingsValue, role: 'writer' | 'reviewer', providerId: string) => SettingsValue;
  setIntervalMinutes: (state: SettingsValue, minutes: number) => SettingsValue;
}

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..');
const settingsTsxPath = resolve(repoRoot, 'apps/desktop/src/Settings.tsx');
const settingsCssPath = resolve(repoRoot, 'apps/desktop/src/Settings.css');
const require = createRequire(import.meta.url);

async function loadSettingsModule(): Promise<SettingsModule> {
  const reactPackages = new Set(['react', 'react/jsx-runtime', 'react/jsx-dev-runtime']);
  const result = await build({
    entryPoints: [settingsTsxPath],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    loader: { '.css': 'empty' },
    plugins: [
      {
        name: 'resolve-local-react-urls',
        setup(pluginBuild) {
          pluginBuild.onResolve({ filter: /^react(\/.*)?$/ }, (args) => {
            if (!reactPackages.has(args.path)) return undefined;
            return { path: pathToFileURL(require.resolve(args.path)).href, external: true };
          });
        },
      },
    ],
  });
  const code = result.outputFiles[0]!.text;
  const moduleUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return (await import(moduleUrl)) as SettingsModule;
}

function defaultValue(overrides: Partial<SettingsValue> = {}): SettingsValue {
  return {
    providers: ['gemini', 'claude'],
    writer: 'gemini',
    reviewer: '',
    intervalMinutes: 30,
    aiAllowed: false,
    ...overrides,
  };
}

function renderSettings(Settings: ComponentType<SettingsProps>, value: SettingsValue): string {
  return renderToStaticMarkup(
    createElement(Settings, {
      value,
      onSave: async () => {},
      onCancel: () => {},
    }),
  );
}

test('settings-imports-dedicated-stylesheet-and-has-no-node-or-ipc-calls', () => {
  assert.equal(existsSync(settingsTsxPath), true, 'apps/desktop/src/Settings.tsx must exist');
  assert.equal(existsSync(settingsCssPath), true, 'apps/desktop/src/Settings.css must exist');

  const tsx = readFileSync(settingsTsxPath, 'utf8');
  assert.match(tsx, /import\s+['"]\.\/Settings\.css['"]\s*;/);
  assert.doesNotMatch(tsx, /from\s+['"]node:/);
  assert.doesNotMatch(tsx, /\b(?:window\.academic|ipcRenderer|electron|require\s*\()/);

  const css = readFileSync(settingsCssPath, 'utf8');
  assert.match(css, /prefers-color-scheme:\s*dark/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /@media/);
});

test('settings-renders-heading-preferences-only-notice-and-no-fake-connection-or-test', async () => {
  const { Settings } = await loadSettingsModule();
  const html = renderSettings(Settings, defaultValue());

  assert.match(html, /<h2[^>]*>Settings<\/h2>/);
  assert.match(html, /preferences only/i);
  assert.match(html, /assignments stay on this computer/i);
  assert.match(html, /cannot verify that usage is included/i);

  // Never render fake test-connection buttons or claim a provider is connected/verified.
  assert.doesNotMatch(html, /<button[^>]*>[^<]*test\s+connection[^<]*<\/button>/i);
  assert.doesNotMatch(html, /<button[^>]*>[^<]*check\s+now[^<]*<\/button>/i);
  assert.doesNotMatch(html, /\b(?:is connected|connected and ready|verified and ready)\b/i);

  assert.match(html, /<button[^>]*type="submit"[^>]*>Save settings<\/button>/);
  assert.match(html, /<button[^>]*type="button"[^>]*>Cancel<\/button>/);
});

test('settings-renders-provider-toggles-in-priority-order-with-accessible-reorder-controls', async () => {
  const { Settings } = await loadSettingsModule();
  const html = renderSettings(
    Settings,
    defaultValue({
      providers: ['opencode', 'gemini', 'other'],
      writer: 'opencode',
      reviewer: 'gemini',
    }),
  );

  // Enabled providers appear first in exact priority order, followed by disabled ones.
  const orderedIds = Array.from(html.matchAll(/data-provider-id="([^"]+)"/g)).map((m) => m[1]);
  assert.deepEqual(orderedIds, ['opencode', 'gemini', 'other', 'claude', 'codex']);

  // Checked state matches enabled list.
  assert.match(html, /<input[^>]*id="provider-opencode"[^>]*checked=""/);
  assert.match(html, /<input[^>]*id="provider-gemini"[^>]*checked=""/);
  assert.match(html, /<input[^>]*id="provider-other"[^>]*checked=""/);
  assert.doesNotMatch(html, /<input[^>]*id="provider-claude"[^>]*checked/);
  assert.doesNotMatch(html, /<input[^>]*id="provider-codex"[^>]*checked/);

  // Labels are wired to inputs.
  assert.ok(html.includes('for="provider-gemini"'));
  assert.ok(html.includes('for="provider-claude"'));
  assert.ok(html.includes('for="provider-codex"'));
  assert.ok(html.includes('for="provider-opencode"'));
  assert.ok(html.includes('for="provider-other"'));

  // First enabled provider cannot move up; last enabled provider cannot move down; disabled cannot reorder.
  assert.match(html, /<button[^>]*disabled=""[^>]*aria-label="Move OpenCode up"/);
  assert.match(html, /<button(?![^>]*disabled)[^>]*aria-label="Move OpenCode down"/);
  assert.match(html, /<button(?![^>]*disabled)[^>]*aria-label="Move Gemini up"/);
  assert.match(html, /<button(?![^>]*disabled)[^>]*aria-label="Move Gemini down"/);
  assert.match(html, /<button(?![^>]*disabled)[^>]*aria-label="Move Other AI up"/);
  assert.match(html, /<button[^>]*disabled=""[^>]*aria-label="Move Other AI down"/);
  assert.match(html, /<button[^>]*disabled=""[^>]*aria-label="Move Claude up"/);
  assert.match(html, /<button[^>]*disabled=""[^>]*aria-label="Move Claude down"/);
});

test('settings-renders-writer-and-reviewer-role-preferences-with-automatic-and-enabled-providers', async () => {
  const { Settings } = await loadSettingsModule();
  const html = renderSettings(
    Settings,
    defaultValue({
      providers: ['claude', 'codex'],
      writer: 'codex',
      reviewer: '',
    }),
  );

  const writerMatch = html.match(/<select[^>]*id="settings-writer"[^>]*>([\s\S]*?)<\/select>/);
  const reviewerMatch = html.match(/<select[^>]*id="settings-reviewer"[^>]*>([\s\S]*?)<\/select>/);
  assert.ok(writerMatch, 'Writer select must exist');
  assert.ok(reviewerMatch, 'Reviewer select must exist');

  const writerOptions = Array.from(writerMatch[1]!.matchAll(/<option[^>]*value="([^"]*)"[^>]*>/g)).map((m) => m[1]);
  const reviewerOptions = Array.from(reviewerMatch[1]!.matchAll(/<option[^>]*value="([^"]*)"[^>]*>/g)).map((m) => m[1]);
  assert.deepEqual(writerOptions, ['', 'claude', 'codex']);
  assert.deepEqual(reviewerOptions, ['', 'claude', 'codex']);

  assert.match(writerMatch[1]!, /<option value="codex" selected=""/);
  assert.match(reviewerMatch[1]!, /<option value="" selected=""/);
  assert.match(reviewerMatch[1]!, /Automatic/i);
});

test('settings-renders-ai-allowed-checkbox-interval-dropdown-local-inbox-and-u01-submission-modes', async () => {
  const { Settings } = await loadSettingsModule();

  const offHtml = renderSettings(Settings, defaultValue({ aiAllowed: false, intervalMinutes: 30 }));
  assert.ok(offHtml.includes('My school/classes allow AI'));
  assert.doesNotMatch(offHtml, /<input[^>]*id="settings-ai-allowed"[^>]*checked/);

  const onHtml = renderSettings(Settings, defaultValue({ aiAllowed: true, intervalMinutes: 1440 }));
  assert.match(onHtml, /<input[^>]*id="settings-ai-allowed"[^>]*checked=""/);

  // Interval options must be exact 15 / 30 / 60 / 1440.
  const intervalMatch = onHtml.match(/<select[^>]*id="settings-interval"[^>]*>([\s\S]*?)<\/select>/);
  assert.ok(intervalMatch, 'Interval select must exist');
  const intervalValues = Array.from(intervalMatch[1]!.matchAll(/<option[^>]*value="([^"]*)"[^>]*>/g)).map((m) => m[1]);
  assert.deepEqual(intervalValues, ['15', '30', '60', '1440']);
  assert.match(intervalMatch[1]!, /<option value="1440" selected=""/);

  assert.match(onHtml, /Assignment Inbox/i);
  assert.match(onHtml, /Classroom is not connected/i);

  // Submission modes follow exact U-01 wording: Keep private selected; future modes disabled.
  assert.ok(onHtml.includes('Keep private'));
  assert.ok(onHtml.includes('Ask me first'));
  assert.ok(onHtml.includes('Automatic, for classes you choose, when Google Classroom supports it'));

  const localOnlyInput = onHtml.match(/<input[^>]*value="LOCAL_ONLY"[^>]*>/);
  const askFirstInput = onHtml.match(/<input[^>]*value="REVIEW_THEN_SUBMIT"[^>]*>/);
  const autoSubmitInput = onHtml.match(/<input[^>]*value="AUTO_SUBMIT"[^>]*>/);
  assert.ok(localOnlyInput, 'Keep private radio must exist');
  assert.ok(askFirstInput, 'Ask me first radio must exist');
  assert.ok(autoSubmitInput, 'Automatic submission radio must exist');
  assert.match(localOnlyInput[0], /\bchecked=""/);
  assert.doesNotMatch(localOnlyInput[0], /\bdisabled/);
  assert.match(askFirstInput[0], /\bdisabled=""/);
  assert.match(autoSubmitInput[0], /\bdisabled=""/);

  // Empty providers state renders an honest note and Automatic-only role options.
  const emptyHtml = renderSettings(
    Settings,
    defaultValue({ providers: [], writer: 'gemini', reviewer: 'claude' }),
  );
  assert.ok(emptyHtml.includes('data-testid="no-providers-enabled"'));
  const emptyWriterMatch = emptyHtml.match(/<select[^>]*id="settings-writer"[^>]*>([\s\S]*?)<\/select>/);
  assert.ok(emptyWriterMatch);
  const emptyWriterOptions = Array.from(emptyWriterMatch[1]!.matchAll(/<option[^>]*value="([^"]*)"[^>]*>/g)).map(
    (m) => m[1],
  );
  assert.deepEqual(emptyWriterOptions, ['']);
});

test('settings-state-helpers-preserve-priority-and-reset-disabled-role-selections', async () => {
  const { normalizeSettingsValue, toggleProvider, moveProvider, setRolePreference, setIntervalMinutes } =
    await loadSettingsModule();

  // Normalization deduplicates, strips unknown providers, resets invalid roles, and defaults invalid intervals to 30.
  const normalized = normalizeSettingsValue({
    providers: ['claude', 'unknown-ai', 'claude', 'gemini'],
    writer: 'codex',
    reviewer: 'gemini',
    intervalMinutes: 99,
    aiAllowed: true,
  });
  assert.deepEqual(normalized, {
    providers: ['claude', 'gemini'],
    writer: '',
    reviewer: 'gemini',
    intervalMinutes: 30,
    aiAllowed: true,
  });

  // Toggling an enabled provider off removes it and clears matching writer/reviewer to automatic ('').
  const afterDisable = toggleProvider(
    { providers: ['gemini', 'claude'], writer: 'gemini', reviewer: 'claude', intervalMinutes: 60, aiAllowed: false },
    'gemini',
  );
  assert.deepEqual(afterDisable.providers, ['claude']);
  assert.equal(afterDisable.writer, '');
  assert.equal(afterDisable.reviewer, 'claude');

  // Toggling a disabled provider on appends it to the end of priority order.
  const afterEnable = toggleProvider(afterDisable, 'opencode');
  assert.deepEqual(afterEnable.providers, ['claude', 'opencode']);

  // Moving providers up and down swaps neighbors and ignores out-of-bounds or disabled moves.
  const movedUp = moveProvider(afterEnable, 'opencode', 'up');
  assert.deepEqual(movedUp.providers, ['opencode', 'claude']);
  assert.deepEqual(moveProvider(movedUp, 'opencode', 'up').providers, ['opencode', 'claude']);
  assert.deepEqual(moveProvider(movedUp, 'claude', 'down').providers, ['opencode', 'claude']);
  assert.deepEqual(moveProvider(movedUp, 'other', 'up').providers, ['opencode', 'claude']);

  // Role preference only accepts '' or an enabled provider ID.
  const validRole = setRolePreference(movedUp, 'writer', 'claude');
  assert.equal(validRole.writer, 'claude');
  const invalidRole = setRolePreference(validRole, 'reviewer', 'codex');
  assert.equal(invalidRole.reviewer, '');

  // Interval only accepts 15, 30, 60, or 1440.
  assert.equal(setIntervalMinutes(invalidRole, 15).intervalMinutes, 15);
  assert.equal(setIntervalMinutes(invalidRole, 45).intervalMinutes, invalidRole.intervalMinutes);
});
