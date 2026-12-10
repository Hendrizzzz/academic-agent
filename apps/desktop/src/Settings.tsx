import { useEffect, useRef, useState } from 'react';
import { connectionText, costText, trainingText } from './model.ts';
import type { CustomProvider, ProviderView, ProvidersView, Settings as SettingsShape } from './model.ts';

export type Theme = 'system' | 'light' | 'dark';

interface Props {
  view: ProvidersView | undefined;
  theme: Theme;
  onTheme: (theme: Theme) => void;
  onSave: (settings: SettingsShape) => Promise<boolean>;
  onTest: (providerId: string) => void;
  onSaveKey: (key: string) => Promise<string | undefined>;
}

const SUGGESTED = 'gemini';

export function Settings({ view, theme, onTheme, onSave, onTest, onSaveKey }: Props) {
  if (!view) return <p className="muted">Loading your settings…</p>;
  const { settings, providers } = view;
  const enabled = settings.order.map((id) => providers.find((provider) => provider.providerId === id)).filter((p): p is ProviderView => Boolean(p));
  const others = providers.filter((provider) => !provider.enabled).sort((a, b) => Number(b.providerId === SUGGESTED) - Number(a.providerId === SUGGESTED));
  const save = (next: Partial<SettingsShape>) => onSave({ ...settings, ...next });
  const setOrder = (order: string[]) => {
    const keep = (id: string | null) => (id && order.includes(id) ? id : null);
    return save({ order, roles: { writing: keep(settings.roles.writing), checking: keep(settings.roles.checking) } });
  };
  const move = (index: number, by: number) => {
    const order = [...settings.order];
    const [entry] = order.splice(index, 1);
    order.splice(index + by, 0, entry);
    void setOrder(order);
  };
  return (
    <div className="settings" data-testid="settings">
      <header className="page-head">
        <h1>Settings</h1>
        <p className="lead">Choose which AI does your work. One is enough; add more as backups, in the order you prefer.</p>
      </header>

      <section className="panel" aria-labelledby="ai-heading">
        <h2 id="ai-heading">Your AIs</h2>
        {enabled.length === 0 ? <p className="muted">No AI is turned on yet, so no work can start.</p> : null}
        <ol className="provider-list" data-testid="enabled-providers">
          {enabled.map((provider, index) => (
            <li key={provider.providerId} className="provider" data-testid={`provider-${provider.providerId}`}>
              <ProviderSummary provider={provider} rank={index + 1} />
              <div className="actions">
                <button type="button" onClick={() => onTest(provider.providerId)} disabled={!provider.available || provider.testing}>
                  {provider.testing ? 'Testing…' : 'Test connection'}
                </button>
                <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label={`Move ${provider.label} up`}>
                  ↑
                </button>
                <button type="button" onClick={() => move(index, 1)} disabled={index === enabled.length - 1} aria-label={`Move ${provider.label} down`}>
                  ↓
                </button>
                <button type="button" className="ghost" onClick={() => void setOrder(settings.order.filter((id) => id !== provider.providerId))}>
                  Turn off
                </button>
              </div>
              {provider.cost === 'PAY_PER_USE' ? <SpendingLimit provider={provider} settings={settings} onSave={save} /> : null}
            </li>
          ))}
        </ol>
        {enabled.length > 1 ? (
          <div className="roles">
            <RoleSelect label="Writes the work" value={settings.roles.writing} options={enabled} onChange={(writing) => void save({ roles: { ...settings.roles, writing } })} />
            <RoleSelect label="Checks the work" value={settings.roles.checking} options={enabled} onChange={(checking) => void save({ roles: { ...settings.roles, checking } })} />
          </div>
        ) : null}
        <h3>Add an AI</h3>
        <ul className="provider-list compact">
          {others.map((provider) => (
            <li key={provider.providerId} className="provider" data-testid={`provider-${provider.providerId}`}>
              <ProviderSummary provider={provider} suggested={provider.providerId === SUGGESTED} />
              <div className="actions">
                <button type="button" onClick={() => void setOrder([...settings.order, provider.providerId])}>
                  Turn on
                </button>
              </div>
            </li>
          ))}
        </ul>
        <OtherAi settings={settings} onSave={save} onSaveKey={onSaveKey} />
        <p className="muted small">
          Only the AIs you turn on are ever used. Paid use stays off unless you turn it on for one AI and set a limit. Testing a connection sends one short
          message.
        </p>
      </section>

      <AboutYou />

      <WatchedFolders />

      <section className="panel" aria-labelledby="submit-heading">
        <h2 id="submit-heading">Turning work in</h2>
        <fieldset className="choices">
          <legend className="sr-only">Turning work in</legend>
          <label className="check">
            <input type="radio" name="submission" defaultChecked /> Keep private
            <span className="muted small"> Finished work stays on this computer. You turn it in yourself.</span>
          </label>
          <label className="check disabled">
            <input type="radio" name="submission" disabled /> Ask me first <span className="muted small">(later version)</span>
          </label>
          <label className="check disabled">
            <input type="radio" name="submission" disabled /> Automatic, for classes you choose, when Google Classroom supports it{' '}
            <span className="muted small">(later version)</span>
          </label>
        </fieldset>
      </section>

      <section className="panel" aria-labelledby="look-heading">
        <h2 id="look-heading">Appearance</h2>
        <fieldset className="choices row">
          <legend className="sr-only">Theme</legend>
          {(['system', 'light', 'dark'] as const).map((value) => (
            <label key={value} className="check">
              <input type="radio" name="theme" checked={theme === value} onChange={() => onTheme(value)} /> {value === 'system' ? 'Match Windows' : value === 'light' ? 'Light' : 'Dark'}
            </label>
          ))}
        </fieldset>
      </section>
    </div>
  );
}

export function ProviderSummary({ provider, rank, suggested }: { provider: ProviderView; rank?: number; suggested?: boolean }) {
  const tone = provider.connection === 'CONNECTED' ? 'ok' : provider.available ? 'warn' : 'idle';
  return (
    <div className="provider-summary">
      <div className="provider-name">
        {rank ? <span className="rank">{rank}</span> : null}
        <strong>{provider.label}</strong>
        {suggested ? <span className="chip">Suggested</span> : null}
        <span className={`chip tone-${tone}`} data-testid="provider-status">
          {connectionText(provider)}
        </span>
      </div>
      <p className="muted small">
        {costText(provider.cost)} · {trainingText(provider.dataTerms)}
      </p>
      {provider.reason ? <p className="small">{provider.reason}</p> : null}
    </div>
  );
}

function RoleSelect({ label, value, options, onChange }: { label: string; value: string | null; options: ProviderView[]; onChange: (id: string | null) => void }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value ?? ''} onChange={(event) => onChange(event.target.value || null)}>
        <option value="">First available, in your order</option>
        {options.map((option) => (
          <option key={option.providerId} value={option.providerId}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function SpendingLimit({ provider, settings, onSave }: { provider: ProviderView; settings: SettingsShape; onSave: (next: Partial<SettingsShape>) => Promise<boolean> }) {
  const current = settings.payPerUse[provider.providerId];
  const [limit, setLimit] = useState(current ? String(current.limitMicroUsd / 1_000_000) : '');
  const [input, setInput] = useState(current ? String(current.inputMicroUsdPerMillionTokens / 1_000_000) : '');
  const [output, setOutput] = useState(current ? String(current.outputMicroUsdPerMillionTokens / 1_000_000) : '');
  const dollars = (value: string) => Math.round(Number(value) * 1_000_000);
  const valid = Number(limit) > 0 && Number(input) >= 0 && Number(output) >= 0 && input !== '' && output !== '';
  return (
    <form
      className="paid"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid)
          void onSave({
            payPerUse: { ...settings.payPerUse, [provider.providerId]: { limitMicroUsd: dollars(limit), inputMicroUsdPerMillionTokens: dollars(input), outputMicroUsdPerMillionTokens: dollars(output) } },
          });
      }}
    >
      <p className="small">{current ? 'Paid use is on with a spending limit.' : 'Paid use is off. To allow it, set a limit and the prices from your plan.'}</p>
      <div className="fields">
        <label className="field">
          <span>Spending limit (US$)</span>
          <input inputMode="decimal" value={limit} onChange={(event) => setLimit(event.target.value)} />
        </label>
        <label className="field">
          <span>Price per million input tokens (US$)</span>
          <input inputMode="decimal" value={input} onChange={(event) => setInput(event.target.value)} />
        </label>
        <label className="field">
          <span>Price per million output tokens (US$)</span>
          <input inputMode="decimal" value={output} onChange={(event) => setOutput(event.target.value)} />
        </label>
      </div>
      <div className="actions">
        <button type="submit" disabled={!valid}>
          {current ? 'Update limit' : 'Allow paid use'}
        </button>
        {current ? (
          <button
            type="button"
            className="ghost"
            onClick={() => {
              const rest = { ...settings.payPerUse };
              delete rest[provider.providerId];
              void onSave({ payPerUse: rest });
            }}
          >
            Turn paid use off
          </button>
        ) : null}
      </div>
    </form>
  );
}

function OtherAi({ settings, onSave, onSaveKey }: { settings: SettingsShape; onSave: (next: Partial<SettingsShape>) => Promise<boolean>; onSaveKey: (key: string) => Promise<string | undefined> }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<'http' | 'command'>('http');
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState('http://127.0.0.1:11434/v1');
  const [model, setModel] = useState('');
  const [key, setKey] = useState('');
  const [executable, setExecutable] = useState('');
  const [args, setArgs] = useState('');
  const [context, setContext] = useState('32000');
  const [cost, setCost] = useState<CustomProvider['cost']>('FREE');
  const [termsUrl, setTermsUrl] = useState('');
  const [training, setTraining] = useState('none');
  const [error, setError] = useState<string | undefined>();
  if (!open)
    return (
      <div className="actions">
        <button type="button" onClick={() => setOpen(true)}>
          Add another AI…
        </button>
      </div>
    );
  const id = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
  return (
    <form
      className="other-ai"
      aria-label="Add another AI"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(undefined);
        let apiKeyRef: string | null = null;
        if (kind === 'http' && key.trim()) {
          apiKeyRef = (await onSaveKey(key.trim())) ?? null;
          if (!apiKeyRef) return setError('The key could not be stored. Check it and try again.');
        }
        const entry: CustomProvider = {
          id: `other-${id || 'ai'}`,
          label: label.trim(),
          kind,
          contextTokens: Number(context),
          cost,
          terms: termsUrl.trim() ? { retention: 'retained', training, sourceUrl: termsUrl.trim() } : null,
          ...(kind === 'http' ? { baseUrl: address.trim(), model: model.trim(), apiKeyRef } : { executable: executable.trim(), args: args.split(' ').filter(Boolean) }),
        };
        const saved = await onSave({ custom: [...settings.custom, entry], order: [...settings.order, entry.id] });
        if (saved) setOpen(false);
        else setError('That AI could not be added. Check the address or program and try again. Plain http works only for this computer.');
      }}
    >
      <h3>Another AI</h3>
      <fieldset className="choices row">
        <legend className="sr-only">Connection type</legend>
        <label className="check">
          <input type="radio" name="kind" checked={kind === 'http'} onChange={() => setKind('http')} /> Web address (OpenAI-compatible, or a model on this computer)
        </label>
        <label className="check">
          <input type="radio" name="kind" checked={kind === 'command'} onChange={() => setKind('command')} /> Program on this computer
        </label>
      </fieldset>
      <div className="fields">
        <label className="field">
          <span>Name</span>
          <input required value={label} onChange={(event) => setLabel(event.target.value)} placeholder="My local model" />
        </label>
        {kind === 'http' ? (
          <>
            <label className="field">
              <span>Address</span>
              <input required value={address} onChange={(event) => setAddress(event.target.value)} />
            </label>
            <label className="field">
              <span>Model name</span>
              <input required value={model} onChange={(event) => setModel(event.target.value)} placeholder="llama3.2" />
            </label>
            <label className="field">
              <span>API key (if needed; stored encrypted)</span>
              <input type="password" value={key} onChange={(event) => setKey(event.target.value)} autoComplete="off" />
            </label>
          </>
        ) : (
          <>
            <label className="field">
              <span>Program (full path to .exe or .cmd)</span>
              <input required value={executable} onChange={(event) => setExecutable(event.target.value)} placeholder="C:\Tools\ai.exe" />
            </label>
            <label className="field">
              <span>Arguments</span>
              <input value={args} onChange={(event) => setArgs(event.target.value)} />
            </label>
          </>
        )}
        <label className="field">
          <span>How much text it can read (tokens)</span>
          <input inputMode="numeric" value={context} onChange={(event) => setContext(event.target.value)} />
        </label>
        <label className="field">
          <span>Cost</span>
          <select value={cost} onChange={(event) => setCost(event.target.value as CustomProvider['cost'])}>
            <option value="FREE">Free</option>
            <option value="SUBSCRIPTION">Part of a plan I pay for</option>
            <option value="PAY_PER_USE">Paid per use</option>
          </select>
        </label>
        <label className="field">
          <span>Link to its data terms (https)</span>
          <input value={termsUrl} onChange={(event) => setTermsUrl(event.target.value)} placeholder="Leave empty if unknown" />
        </label>
        <label className="field">
          <span>Does it train on your work?</span>
          <select value={training} onChange={(event) => setTraining(event.target.value)}>
            <option value="none">No</option>
            <option value="opt-in">Only if I turn that on</option>
            <option value="used">Yes, unless I turn it off</option>
          </select>
        </label>
      </div>
      <p className="muted small">Without data terms this AI is used only for practice material, never real coursework. A model on this computer needs none.</p>
      {error ? (
        <p role="alert" className="banner bad">
          {error}
        </p>
      ) : null}
      <div className="actions">
        <button type="submit" className="primary">
          Add this AI
        </button>
        <button type="button" className="ghost" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

interface SourcesView {
  settings: { checkEvery: '15m' | '30m' | '1h' | '1d'; folders: { path: string; includeExisting: boolean }[] };
  scans: { root: string; finishedAt: string | null; found: number; queued: number; error: string | null }[];
  checking: boolean;
}

const EVERY: [SourcesView['settings']['checkEvery'], string][] = [
  ['15m', 'Every 15 minutes'],
  ['30m', 'Every 30 minutes'],
  ['1h', 'Every hour'],
  ['1d', 'Once a day'],
];

function WatchedFolders() {
  const [view, setView] = useState<SourcesView>();
  const [includeExisting, setIncludeExisting] = useState(false);
  const [error, setError] = useState<string>();
  const load = () =>
    window.academic
      .sources()
      .then((value) => setView(value as SourcesView))
      .catch(() => setError('Could not reach the agent.'));
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 3000);
    return () => clearInterval(timer);
  }, []);
  const act = async (call: () => Promise<unknown>) => {
    setError(undefined);
    try {
      await call();
    } catch {
      setError('That did not work. Check the folder still exists and try again.');
    }
    await load();
  };
  const scanFor = (root: string) => view?.scans.find((scan) => scan.root === root);
  return (
    <section className="panel" aria-labelledby="checking-heading" data-testid="watched-folders">
      <h2 id="checking-heading">Checking for new work</h2>
      <p className="muted small">
        Point the agent at the folders where your class files land, for example one folder per course. Each folder with an activity sheet (PDF, Word or text) inside
        becomes an assignment, and the agent starts on it by itself. It only reads these folders and never changes anything in them.
      </p>
      {view && view.settings.folders.length === 0 ? <p className="muted">No folders yet.</p> : null}
      <ul className="folder-list">
        {view?.settings.folders.map((folder, index) => {
          const scan = scanFor(folder.path);
          return (
            <li key={folder.path} className="provider">
              <div>
                <strong>{folder.path}</strong>
                <p className="muted small">
                  {scan?.error === 'FOLDER_NOT_FOUND'
                    ? 'This folder is missing. Reconnect the drive or remove it.'
                    : scan?.finishedAt
                      ? `Last checked ${new Date(scan.finishedAt).toLocaleString()}: ${scan.found} activity folder${scan.found === 1 ? '' : 's'}, ${scan.queued} new.`
                      : 'Not checked yet.'}
                  {folder.includeExisting ? '' : ' Work that was already there when you added it is left alone.'}
                </p>
              </div>
              <div className="actions">
                <button type="button" className="ghost" onClick={() => void act(() => window.academic.updateSources({ remove: index }))}>
                  Remove
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="actions">
        <button type="button" onClick={() => void act(() => window.academic.addFolder(includeExisting))}>
          Add a folder…
        </button>
        <label className="check">
          <input type="checkbox" checked={includeExisting} onChange={(event) => setIncludeExisting(event.target.checked)} /> Also do work that is already in it
        </label>
      </div>
      <div className="actions">
        <label className="field">
          <span>Check</span>
          <select
            value={view?.settings.checkEvery ?? '30m'}
            disabled={!view}
            onChange={(event) => void act(() => window.academic.updateSources({ checkEvery: event.target.value }))}
          >
            {EVERY.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => void act(() => window.academic.checkNow())} disabled={!view || view.checking}>
          {view?.checking ? 'Checking…' : 'Check now'}
        </button>
      </div>
      <p className="muted small">The agent also checks when it starts and when your computer wakes up. A check that finds nothing new uses no AI.</p>
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : null}
      <p className="muted small">Google Classroom can be connected in a later version.</p>
    </section>
  );
}

interface StudentView {
  name: string;
  studentId: string;
  school: string;
  writingRules: string;
  aiAllowed: { confirmedAt: string | null; courses: Record<string, boolean> };
}

function AboutYou() {
  const [form, setForm] = useState<StudentView>();
  const [saved, setSaved] = useState<string>();
  const latest = useRef(0);
  useEffect(() => {
    void window.academic.student().then((value) => setForm(value as StudentView));
  }, []);
  if (!form) return null;
  const save = async (next: StudentView) => {
    setForm(next);
    // Only the newest save's answer is shown; an older reply must not undo a later change.
    const mine = ++latest.current;
    try {
      const stored = (await window.academic.saveStudent({ ...next, aiAllowed: { confirmed: next.aiAllowed.confirmedAt !== null, courses: next.aiAllowed.courses } })) as StudentView;
      // Keep what is being typed; only the engine-set confirmation date comes back from the save.
      if (mine === latest.current) setForm((current) => current && { ...current, aiAllowed: stored.aiAllowed });
      setSaved('Saved.');
    } catch {
      setSaved('Could not save. Check for unusual characters and try again.');
    }
  };
  const field = (key: 'name' | 'studentId' | 'school', label: string) => (
    <label className="field">
      <span>{label}</span>
      <input value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} onBlur={() => void save(form)} />
    </label>
  );
  return (
    <section className="panel" aria-labelledby="you-heading" data-testid="about-you">
      <h2 id="you-heading">About you</h2>
      <p className="muted small">Used only where an assignment asks for your name or a header block. Nothing here is ever taken from an activity sheet.</p>
      {field('name', 'Your name')}
      {field('studentId', 'Student number')}
      {field('school', 'School')}
      <label className="field">
        <span>How you like your work written</span>
        <textarea
          rows={5}
          value={form.writingRules}
          placeholder={'For example: Never use em dashes. Write in first person, in plain language. One font for the whole document.'}
          onChange={(event) => setForm({ ...form, writingRules: event.target.value })}
          onBlur={() => void save(form)}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={form.aiAllowed.confirmedAt !== null}
          onChange={(event) => void save({ ...form, aiAllowed: { ...form.aiAllowed, confirmedAt: event.target.checked ? new Date().toISOString() : null } })}
        />{' '}
        My school and classes allow AI for coursework
      </label>
      <p className="muted small">
        {form.aiAllowed.confirmedAt
          ? `Confirmed ${new Date(form.aiAllowed.confirmedAt).toLocaleDateString()}. Activity sheets that say otherwise will not pause your work. Untick this any time.`
          : 'Not confirmed. When an activity sheet forbids AI, the agent leaves that work to you.'}
      </p>
      {saved ? <p role="status" className="muted small">{saved}</p> : null}
    </section>
  );
}
