import { useCallback, useEffect, useRef, useState } from 'react';
import { AddAssignment } from './AddAssignment.tsx';
import { Settings } from './Settings.tsx';
import type { SavedPreferences } from '../../../packages/contracts/src/intake.ts';
import { Folio } from './Folio.tsx';
import { ModelAccess, Today } from './Today.tsx';
import type { FolioView, ModelAccessView, TodayItem } from './model.ts';
import type { AcademicApi, InboxStatus } from '../electron/ipc.ts';

declare global {
  interface Window {
    academic: AcademicApi;
  }
}

export function App() {
  const [screen, setScreen] = useState<'work' | 'add' | 'settings'>('work');
  const [settings, setSettings] = useState<SavedPreferences>();
  const [inbox, setInbox] = useState<InboxStatus>();
  const [checking, setChecking] = useState(false);
  const [items, setItems] = useState<TodayItem[] | undefined>();
  const [access, setAccess] = useState<ModelAccessView | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [selected, setSelected] = useState<string | undefined>();
  const [folio, setFolio] = useState<FolioView | undefined>();
  const [previews, setPreviews] = useState<(string | undefined)[]>([]);
  const [notice, setNotice] = useState<string | undefined>();
  const generation = useRef(0);
  const activeWork = useRef<string | undefined>(undefined);

  function navigate(workId?: string) {
    setScreen('work');
    generation.current++;
    activeWork.current = workId;
    setFolio(undefined);
    setNotice(undefined);
    setPreviews([]);
    setSelected(workId);
  }

  function openSettings() {
    navigate();
    setSettings(undefined);
    setScreen('settings');
    const current = generation.current;
    void window.academic.settingsGet().then(value => {
      if (current === generation.current) setSettings(value);
    }).catch(() => {
      if (current === generation.current) {
        navigate();
        setNotice('Settings could not be loaded. Reopen Settings to retry.');
      }
    });
  }

  const refresh = useCallback(async () => {
    try {
      const today = (await window.academic.todayList()) as { items: TodayItem[] };
      setItems(today.items);
      setAccess((await window.academic.modelAccess()) as ModelAccessView);
      setInbox(await window.academic.inboxStatus());
      setError(undefined);
    } catch {
      setError('The engine is unavailable. Work continues in the engine; this window will reconnect.');
    }
  }, []);

  const load = useCallback(async (workId: string) => {
    if (activeWork.current !== workId) return;
    const request = ++generation.current;
    const view = (await window.academic.folioGet(workId)) as FolioView;
    if (request !== generation.current) return;
    setFolio(view);
    const count = view.artifact?.previewPages ?? 0;
    setPreviews(Array.from({ length: count }, () => undefined));
    if (view.artifact)
      for (let page = 1; page <= count; page++) {
        const response = (await window.academic.preview(view.artifact.artifactId, page)) as { base64: string };
        if (request !== generation.current) return;
        setPreviews((current) => current.map((src, index) => (index === page - 1 ? `data:image/png;base64,${response.base64}` : src)));
      }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 4000);
    return () => clearInterval(timer);
  }, [refresh]);

  const selectedVersion = items?.find(item => item.workId === selected)?.recordVersion;
  useEffect(() => {
    if (selected && (!folio || (selectedVersion !== undefined && selectedVersion > folio.work.recordVersion)))
      void load(selected).catch(() => {
        if (activeWork.current === selected) setError('Could not reload this assignment. Return to Today and try again.');
      });
  }, [selected, selectedVersion, folio, load]);

  const command = async (run: () => Promise<unknown>, done: string) => {
    try {
      await run();
      if (activeWork.current === selected) setNotice(done);
    } catch (reason) {
      if (activeWork.current !== selected) return;
      setNotice((reason as Error).message.includes('STALE_COMMAND') ? 'This item changed in the meantime; it was refreshed. Try again.' : 'That action was refused.');
    }
    await refresh();
    if (selected) await load(selected).catch(() => undefined);
  };

  return (
    <main>
      <header className="top">
        <h1>Academic Agent</h1>
        <nav aria-label="Sections">
          <button type="button" aria-current={selected || screen !== 'work' ? undefined : 'page'} onClick={() => navigate()}>
            Today
          </button>
          <button type="button" aria-current={screen === 'add' ? 'page' : undefined}
            onClick={() => { navigate(); setScreen('add'); }}>Add assignment</button>
          <button type="button" aria-current={screen === 'settings' ? 'page' : undefined}
            onClick={openSettings}>Settings</button>
        </nav>
      </header>
      {error ? (
        <p role="alert" className="error" data-testid="engine-error">
          {error}
        </p>
      ) : null}
      {screen === 'add' ? (
        <AddAssignment onCancel={() => navigate()} onSubmit={async input => {
          const current = generation.current;
          const result = await window.academic.importAssignment(input);
          await refresh();
          if (current === generation.current) {
            navigate();
            setNotice(result.duplicate ? 'This assignment is already saved.' : 'Assignment saved privately.');
          }
        }} />
      ) : screen === 'settings' ? settings ? (
        <Settings value={settings} onCheck={window.academic.checkProvider} onCancel={() => navigate()} onSave={async input => {
          const current = generation.current;
          await window.academic.settingsSave(input, settings.version);
          if (current === generation.current) {
            navigate();
            setNotice('Settings saved. Your work stays private.');
          }
        }} />
      ) : <p role="status">Loading settings…</p> : selected && !folio ? (
        <p role="status">Opening assignment…</p>
      ) : selected && folio ? (
        <Folio
          folio={folio}
          previewSrc={previews}
          notice={notice}
          onOpenFile={(artifactId) => void window.academic.openArtifact(artifactId).catch(() => setNotice('The file could not be opened.'))}
          onPause={() => void command(() => window.academic.pause(folio.work.workId, folio.work.recordVersion), 'Paused.')}
          onResume={() => void command(() => window.academic.resume(folio.work.workId, folio.work.recordVersion), 'Resumed; it will run when a model is available.')}
          onAbort={() => void command(() => window.academic.abort(folio.work.workId, folio.work.recordVersion), 'Aborted. Files and records are kept.')}
          onRevision={(notes) => void command(() => window.academic.requestRevision(folio.work.workId, folio.work.recordVersion, notes), 'A revision order was created next to the original.')}
        />
      ) : (
        <>
          {notice && <p role="status" className="notice">{notice}</p>}
          {items ? <Today items={items} onOpen={navigate} /> : <p role="status">Loading assignments…</p>}
          <section className="inbox-panel" aria-label="Local assignment inbox">
            <div>
              <h2>Assignment Inbox</h2>
              <p>Place a UTF-8 .txt or .md file in this folder to queue it privately. Limit 32 KiB and 24,000 characters.</p>
              <p data-testid="inbox-status" role="status">
                {inbox?.checkedAt ? 'Last checked ' + new Date(inbox.checkedAt).toLocaleString() : 'Waiting for the first check'}
                {inbox?.skipped ? ' · ' + inbox.skipped + ' skipped. Check file format, size and permissions.' : ''}
              </p>
            </div>
            <div className="inbox-actions">
              <button type="button" onClick={async () => {
                if (!await window.academic.openInbox().catch(() => false))
                  setNotice('Could not open the inbox. Check the private folder permissions.');
              }}>Open inbox folder</button>
              <button type="button" disabled={checking} onClick={async () => {
                setChecking(true);
                try {
                  setInbox(await window.academic.checkInbox());
                  await refresh();
                } catch { setNotice('The inbox check failed. Reconnect to the engine and retry.'); }
                finally { setChecking(false); }
              }}>{checking ? 'Checking…' : 'Check now'}</button>
            </div>
          </section>
          <ModelAccess access={access} />
        </>
      )}
    </main>
  );
}
