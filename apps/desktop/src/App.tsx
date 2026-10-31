import { useCallback, useEffect, useState } from 'react';
import { Folio } from './Folio.tsx';
import { ModelAccess, Today } from './Today.tsx';
import type { FolioView, ModelAccessView, TodayItem } from './model.ts';
import type { AcademicApi } from '../electron/ipc.ts';

declare global {
  interface Window {
    academic: AcademicApi;
  }
}

export function App() {
  const [items, setItems] = useState<TodayItem[] | undefined>();
  const [access, setAccess] = useState<ModelAccessView | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [selected, setSelected] = useState<string | undefined>();
  const [folio, setFolio] = useState<FolioView | undefined>();
  const [previews, setPreviews] = useState<(string | undefined)[]>([]);
  const [notice, setNotice] = useState<string | undefined>();

  const refresh = useCallback(async () => {
    try {
      const today = (await window.academic.todayList()) as { items: TodayItem[] };
      setItems(today.items);
      setAccess((await window.academic.modelAccess()) as ModelAccessView);
      setError(undefined);
    } catch {
      setError('The engine is unavailable. Work continues in the engine; this window will reconnect.');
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
    const timer = setInterval(() => void refresh(), 4000);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (selected) void load(selected).catch(() => setError('Could not load this item.'));
  }, [selected, load]);

  const command = async (run: () => Promise<unknown>, done: string) => {
    try {
      await run();
      setNotice(done);
    } catch (reason) {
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
          <button type="button" aria-current={selected ? undefined : 'page'} onClick={() => setSelected(undefined)}>
            Today
          </button>
        </nav>
      </header>
      {error ? (
        <p role="alert" className="error" data-testid="engine-error">
          {error}
        </p>
      ) : null}
      {selected && folio ? (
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
          <Today items={items ?? []} onOpen={setSelected} />
          <ModelAccess access={access} />
        </>
      )}
    </main>
  );
}
