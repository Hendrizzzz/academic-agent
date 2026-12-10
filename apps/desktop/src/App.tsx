import { useCallback, useEffect, useState } from 'react';
import { AddAssignment } from './AddAssignment.tsx';
import type { NewAssignment } from './AddAssignment.tsx';
import { FirstRun } from './FirstRun.tsx';
import { Folio } from './Folio.tsx';
import { Settings } from './Settings.tsx';
import type { Theme } from './Settings.tsx';
import { Today } from './Today.tsx';
import { Upcoming } from './Upcoming.tsx';
import { overallStatus } from './model.ts';
import type { FolioView, ImportView, ProvidersView, Settings as SettingsShape, TodayItem } from './model.ts';
import type { AcademicApi } from '../electron/ipc.ts';

declare global {
  interface Window {
    academic: AcademicApi;
  }
}

type Screen = 'today' | 'upcoming' | 'settings';

const IMPORT_REASON: Record<string, string> = {
  UNSUPPORTED_FILE: 'One of the files could not be read. Use PDF, Word (.docx) or text files.',
  INVALID_REQUEST: 'Those files could not be added. Check their names and sizes and try again.',
};

function readTheme(): Theme {
  const stored = localStorage.getItem('theme');
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

export function App() {
  const [items, setItems] = useState<TodayItem[] | undefined>();
  const [providers, setProviders] = useState<ProvidersView | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [screen, setScreen] = useState<Screen>('today');
  const [selected, setSelected] = useState<string | undefined>();
  const [folio, setFolio] = useState<FolioView | undefined>();
  const [previews, setPreviews] = useState<(string | undefined)[]>([]);
  const [notice, setNotice] = useState<string | undefined>();
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<string | undefined>();
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [setupDone, setSetupDone] = useState(() => localStorage.getItem('setupDone') === '1');

  useEffect(() => {
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);

  const refresh = useCallback(async () => {
    try {
      const today = (await window.academic.todayList()) as { items: TodayItem[] };
      setItems(today.items);
      setProviders((await window.academic.providers()) as ProvidersView);
      setError(undefined);
    } catch {
      setError('The background engine is not answering. Your work is safe; this window reconnects by itself.');
    }
  }, []);

  const load = useCallback(async (workId: string) => {
    const view = (await window.academic.folioGet(workId)) as FolioView;
    setFolio(view);
    const count = view.artifact?.previewPages ?? 0;
    setPreviews(Array.from({ length: count }, () => undefined));
    if (view.artifact)
      for (let page = 1; page <= count; page++) {
        const response = (await window.academic.preview(view.artifact.artifactId, page)) as { base64: string };
        setPreviews((current) => current.map((src, index) => (index === page - 1 ? `data:image/png;base64,${response.base64}` : src)));
      }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 3000);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    setNotice(undefined);
    if (selected) void load(selected).catch(() => setError('This item could not be opened. Go back to Today and try again.'));
  }, [selected, load]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(undefined), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const command = async (run: () => Promise<unknown>, done: string) => {
    try {
      await run();
      setNotice(done);
    } catch (reason) {
      setNotice((reason as Error).message.includes('STALE_COMMAND') ? 'This item changed in the meantime and was refreshed. Try again.' : 'That did not work. Try again in a moment.');
    }
    await refresh();
    if (selected) await load(selected).catch(() => undefined);
  };

  const saveSettings = async (settings: SettingsShape) => {
    // Show the change at once, so a second click builds on it rather than on the old settings.
    setProviders((previous) =>
      previous && {
        ...previous,
        settings,
        providers: previous.providers.map((provider) => {
          const position = settings.order.indexOf(provider.providerId);
          return { ...provider, enabled: position >= 0, position: position >= 0 ? position : null };
        }),
      },
    );
    try {
      await window.academic.saveSettings(settings);
      await refresh();
      return true;
    } catch {
      setToast('That setting could not be saved. Check it and try again.');
      return false;
    }
  };

  const testProvider = (providerId: string) => {
    void window.academic
      .testProvider(providerId)
      .then(refresh)
      .catch(() => setToast('The test could not start.'));
  };

  const saveKey = async (key: string) => {
    try {
      return ((await window.academic.saveKey(key)) as { apiKeyRef: string }).apiKeyRef;
    } catch {
      return undefined;
    }
  };

  const addAssignment = async (input: NewAssignment): Promise<string | undefined> => {
    let started: ImportView;
    try {
      started = (await window.academic.addAssignment(input)) as ImportView;
    } catch {
      return 'Those files could not be added. Check their names and sizes and try again.';
    }
    for (let tries = 0; tries < 120; tries++) {
      const all = (await window.academic.imports().catch(() => [])) as ImportView[];
      const found = all.find((entry) => entry.inboxId === started.inboxId);
      if (found?.state === 'ADDED') {
        setAdding(false);
        setToast('Assignment added. Your AI starts on it as soon as one is ready.');
        await refresh();
        return undefined;
      }
      if (found?.state === 'FAILED') return IMPORT_REASON[found.reason ?? ''] ?? 'Those files could not be read. Try PDF, Word or text files.';
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return 'Adding is taking longer than expected. It will appear on Today when it is done.';
  };

  const open = (workId: string) => {
    setSelected(workId);
  };
  const go = (next: Screen) => {
    setSelected(undefined);
    setFolio(undefined);
    setScreen(next);
  };

  const status = overallStatus(providers);
  // Decided once, when the first data arrives: choosing an AI during setup must not end the setup.
  const [setupStarted, setSetupStarted] = useState<boolean | undefined>();
  useEffect(() => {
    if (setupStarted === undefined && items !== undefined && providers !== undefined)
      setSetupStarted(!setupDone && items.length === 0 && providers.settings.order.length === 0);
  }, [setupStarted, setupDone, items, providers]);
  const firstRun = setupStarted === true && !setupDone;
  const finishSetup = () => {
    localStorage.setItem('setupDone', '1');
    setSetupDone(true);
  };

  let body;
  if (firstRun)
    body = (
      <FirstRun
        view={providers}
        onSave={saveSettings}
        onTest={testProvider}
        onAdd={addAssignment}
        onDone={finishSetup}
        onOtherAi={() => {
          finishSetup();
          go('settings');
        }}
      />
    );
  else if (selected && folio)
    body = (
      <Folio
        folio={folio}
        previewSrc={previews}
        notice={notice}
        onBack={() => go('today')}
        onOpenFile={(artifactId) => void window.academic.openArtifact(artifactId).catch(() => setNotice('The file could not be opened. It may have been moved.'))}
        onPause={() => void command(() => window.academic.pause(folio.work.workId, folio.work.recordVersion), 'Paused. Nothing more happens until you resume.')}
        onResume={() => void command(() => window.academic.resume(folio.work.workId, folio.work.recordVersion), 'Resumed. It continues as soon as an AI is ready.')}
        onAbort={() => void command(() => window.academic.abort(folio.work.workId, folio.work.recordVersion), 'Cancelled. Files and records are kept.')}
        onRevision={(notes) => void command(() => window.academic.requestRevision(folio.work.workId, folio.work.recordVersion, notes), 'Your change request was added next to the original.')}
      />
    );
  else if (selected) body = <p className="muted">Opening…</p>;
  else if (screen === 'upcoming') body = <Upcoming items={items ?? []} onOpen={open} />;
  else if (screen === 'settings')
    body = <Settings view={providers} theme={theme} onTheme={setTheme} onSave={saveSettings} onTest={testProvider} onSaveKey={saveKey} />;
  else body = <Today items={items ?? []} onOpen={open} onAdd={() => setAdding(true)} />;

  const current = selected ? 'today' : screen;
  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Sections">
        <div className="brand">Academic Agent</div>
        <button type="button" className="primary add" onClick={() => setAdding(true)} disabled={firstRun}>
          + Add assignment
        </button>
        <ul>
          {(
            [
              ['today', 'Today'],
              ['upcoming', 'Upcoming'],
              ['settings', 'Settings'],
            ] as const
          ).map(([key, label]) => (
            <li key={key}>
              <button type="button" className="nav" aria-current={!firstRun && current === key ? 'page' : undefined} onClick={() => go(key)} disabled={firstRun}>
                {label}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className={`status-pill tone-${status.tone}`} data-testid="ai-status" onClick={() => go('settings')} disabled={firstRun}>
          <span className="dot" aria-hidden="true" />
          {status.text}
        </button>
      </nav>
      <main className="content">
        {error ? (
          <p role="alert" className="banner bad" data-testid="engine-error">
            {error}
          </p>
        ) : null}
        {toast ? (
          <p role="status" className="banner info" data-testid="toast">
            {toast}
          </p>
        ) : null}
        {body}
      </main>
      {adding ? <AddAssignment onSubmit={addAssignment} onClose={() => setAdding(false)} /> : null}
    </div>
  );
}
