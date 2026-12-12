import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import './Settings.css';

export interface SettingsValue {
  providers: string[];
  writer: string;
  reviewer: string;
  intervalMinutes: number;
  aiAllowed: boolean;
}

export interface SettingsProps {
  onCheck?: (service: string) => Promise<string>;
  value: SettingsValue;
  onSave: (value: SettingsValue) => Promise<void>;
  onCancel: () => void;
}

export interface ProviderOption {
  readonly id: 'gemini' | 'claude' | 'codex' | 'opencode' | 'other';
  readonly label: string;
}

export const PROVIDER_CATALOG: readonly ProviderOption[] = [
  { id: 'gemini', label: 'Gemini' },
  { id: 'claude', label: 'Claude' },
  { id: 'codex', label: 'ChatGPT (Codex)' },
  { id: 'opencode', label: 'OpenCode' },
  { id: 'other', label: 'Other AI' },
];

export const INTERVAL_OPTIONS = [
  { value: 15, label: 'Every 15 minutes' },
  { value: 30, label: 'Every 30 minutes' },
  { value: 60, label: 'Every 1 hour' },
  { value: 1440, label: 'Every 1 day' },
] as const;

const KNOWN_PROVIDER_IDS = new Set<string>(PROVIDER_CATALOG.map((provider) => provider.id));
const PROVIDER_BY_ID = new Map<string, ProviderOption>(PROVIDER_CATALOG.map((provider) => [provider.id, provider]));
const VALID_INTERVALS = new Set<number>(INTERVAL_OPTIONS.map((option) => option.value));
const DEFAULT_INTERVAL_MINUTES = 30;

export function normalizeSettingsValue(value: SettingsValue): SettingsValue {
  const providers: string[] = [];
  const seen = new Set<string>();
  for (const id of value.providers) {
    if (KNOWN_PROVIDER_IDS.has(id) && !seen.has(id)) {
      seen.add(id);
      providers.push(id);
    }
  }
  const writer = seen.has(value.writer) ? value.writer : '';
  const reviewer = seen.has(value.reviewer) ? value.reviewer : '';
  const intervalMinutes = VALID_INTERVALS.has(value.intervalMinutes)
    ? value.intervalMinutes
    : DEFAULT_INTERVAL_MINUTES;

  return {
    providers,
    writer,
    reviewer,
    intervalMinutes,
    aiAllowed: Boolean(value.aiAllowed),
  };
}

export function toggleProvider(state: SettingsValue, providerId: string): SettingsValue {
  if (!KNOWN_PROVIDER_IDS.has(providerId)) return state;
  const enabled = state.providers.includes(providerId);
  if (enabled) {
    const providers = state.providers.filter((id) => id !== providerId);
    return {
      ...state,
      providers,
      writer: state.writer === providerId ? '' : state.writer,
      reviewer: state.reviewer === providerId ? '' : state.reviewer,
    };
  }
  return {
    ...state,
    providers: [...state.providers, providerId],
  };
}

export function moveProvider(state: SettingsValue, providerId: string, direction: 'up' | 'down'): SettingsValue {
  const index = state.providers.indexOf(providerId);
  if (index === -1) return state;
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= state.providers.length) return state;
  const providers = [...state.providers];
  const moved = providers[index]!;
  providers[index] = providers[target]!;
  providers[target] = moved;
  return {
    ...state,
    providers,
  };
}

export function setRolePreference(
  state: SettingsValue,
  role: 'writer' | 'reviewer',
  providerId: string,
): SettingsValue {
  const nextId = providerId && state.providers.includes(providerId) ? providerId : '';
  return {
    ...state,
    [role]: nextId,
  };
}

export function setIntervalMinutes(state: SettingsValue, minutes: number): SettingsValue {
  if (!VALID_INTERVALS.has(minutes)) return state;
  return {
    ...state,
    intervalMinutes: minutes,
  };
}

function orderedProvidersForDisplay(enabledIds: readonly string[]): ProviderOption[] {
  const enabledSet = new Set(enabledIds);
  const enabled = enabledIds
    .map((id) => PROVIDER_BY_ID.get(id))
    .filter((provider): provider is ProviderOption => provider !== undefined);
  const disabled = PROVIDER_CATALOG.filter((provider) => !enabledSet.has(provider.id));
  return [...enabled, ...disabled];
}

export function Settings({ value, onSave, onCancel, onCheck }: SettingsProps) {
  const [checks, setChecks] = useState<Record<string, string>>({});
  async function check(id: string) {
    if (!onCheck) return;
    setChecks(prev => ({ ...prev, [id]: 'Checking…' }));
    const status = await onCheck(id).catch(() => 'UNVERIFIED');
    const message = status === 'SIGNED_IN' ? 'Signed in. Included usage is unverified.'
      : status === 'PLAN_UNVERIFIED' ? 'Signed in. The app cannot rule out extra charges on this plan. Drafting is off.'
      : status === 'CREDITS_PRESENT' ? 'Signed in. Codex could use paid credits, so drafting is off.'
      : status === 'LIMIT_REACHED' ? 'Signed in. The usage limit has been reached. Check again after it resets.'
      : status === 'INSTALLED' ? 'Antigravity CLI installed. Sign-in and usage are unverified.'
      : status === 'NOT_FOUND' ? 'CLI missing from the default Windows location.'
      : 'Could not verify sign-in. Check the provider app.';
    setChecks(prev => ({ ...prev, [id]: message }));
  }
  const normalizedProp = normalizeSettingsValue(value);
  const valueKey = JSON.stringify(normalizedProp);
  const [draft, setDraft] = useState<SettingsValue>(() => normalizedProp);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setDraft(JSON.parse(valueKey) as SettingsValue);
    setSaveError(null);
  }, [valueKey]);

  const orderedProviders = orderedProvidersForDisplay(draft.providers);
  const enabledOptions = draft.providers
    .map((id) => PROVIDER_BY_ID.get(id))
    .filter((provider): provider is ProviderOption => provider !== undefined);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await onSave(normalizeSettingsValue(draft));
    } catch {
      if (mountedRef.current) {
        setSaveError('Could not save settings. Your choices are still here; try saving again.');
      }
    } finally {
      if (mountedRef.current) {
        setSaving(false);
      }
    }
  }

  return (
    <section className="settings" aria-labelledby="settings-heading" data-testid="settings">
      <header className="settings-header">
        <h2 id="settings-heading">Settings</h2>
        <p className="settings-lead">
          Manage your AI provider preferences, checking schedule, class AI rule, and submission mode.
        </p>
      </header>

      <form className="settings-form" onSubmit={handleSubmit}>
        <section className="settings-card" aria-labelledby="settings-providers-heading">
          <div className="settings-section-head">
            <h3 id="settings-providers-heading">AI providers</h3>
            <span className="settings-status-pill" data-testid="providers-availability-pill">
              Preferences only
            </span>
          </div>

          <p className="settings-banner settings-warn" data-testid="provider-status-notice">
            Assignments stay on this computer. The app cannot verify that usage is included in your plan.
            Checking sign-in does not send an assignment.
          </p>

          <p className="settings-hint">
            Turn providers on or off and set their priority order. Enabled providers appear first.
          </p>

          <ol className="settings-provider-list" data-testid="provider-list">
            {orderedProviders.map((provider) => {
              const priorityIndex = draft.providers.indexOf(provider.id);
              const enabled = priorityIndex !== -1;
              const isFirst = priorityIndex === 0;
              const isLast = priorityIndex === draft.providers.length - 1;
              const inputId = `provider-${provider.id}`;

              return (
                <li
                  key={provider.id}
                  className={`settings-provider-row ${enabled ? 'is-enabled' : 'is-disabled'}`}
                  data-provider-id={provider.id}
                  data-enabled={enabled ? 'true' : 'false'}
                >
                  <div className="settings-provider-main">
                    <label htmlFor={inputId} className="settings-toggle-label">
                      <input
                        id={inputId}
                        type="checkbox"
                        checked={enabled}
                        onChange={() => setDraft((current) => toggleProvider(current, provider.id))}
                      />
                      <span className="settings-provider-name">{provider.label}</span>
                    </label>
                    <div className="settings-provider-meta">
                      <span className={`settings-rank ${enabled ? 'is-active' : 'is-off'}`}>
                        {enabled ? `Priority ${priorityIndex + 1}` : 'Off'}
                      </span>
                      <span className="settings-provider-note">Drafting unavailable</span>
                    </div>
                    {onCheck && ['gemini', 'codex', 'claude'].includes(provider.id) && (
                      <div className="provider-check">
                        <button type="button" disabled={checks[provider.id] === 'Checking…'}
                          onClick={() => void check(provider.id)}>
                          {provider.id === 'gemini' ? 'Check installation' : 'Check sign-in'}
                        </button>
                        <span role="status">{checks[provider.id]}</span>
                      </div>
                    )}
                  </div>

                  <div className="settings-reorder" role="group" aria-label={`Reorder ${provider.label}`}>
                    <button
                      type="button"
                      className="settings-move-btn"
                      disabled={!enabled || isFirst}
                      aria-label={`Move ${provider.label} up`}
                      onClick={() => setDraft((current) => moveProvider(current, provider.id, 'up'))}
                    >
                      Up
                    </button>
                    <button
                      type="button"
                      className="settings-move-btn"
                      disabled={!enabled || isLast}
                      aria-label={`Move ${provider.label} down`}
                      onClick={() => setDraft((current) => moveProvider(current, provider.id, 'down'))}
                    >
                      Down
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>

          {draft.providers.length === 0 ? (
            <p className="settings-empty-note" data-testid="no-providers-enabled">
              No providers are enabled in your preferences yet.
            </p>
          ) : null}

          <fieldset className="settings-roles">
            <legend>Role preferences</legend>
            <p className="settings-hint">
              Optionally prefer a specific enabled provider for writing or reviewing. Leave on Automatic to follow your
              priority order when drafting becomes available.
            </p>

            <div className="settings-role-grid">
              <div className="settings-field">
                <label htmlFor="settings-writer">Writer preference</label>
                <select
                  id="settings-writer"
                  data-testid="settings-writer"
                  value={draft.writer}
                  onChange={(event) =>
                    setDraft((current) => setRolePreference(current, 'writer', event.target.value))
                  }
                >
                  <option value="">Automatic (priority order)</option>
                  {enabledOptions.map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="settings-field">
                <label htmlFor="settings-reviewer">Reviewer preference</label>
                <select
                  id="settings-reviewer"
                  data-testid="settings-reviewer"
                  value={draft.reviewer}
                  onChange={(event) =>
                    setDraft((current) => setRolePreference(current, 'reviewer', event.target.value))
                  }
                >
                  <option value="">Automatic (priority order)</option>
                  {enabledOptions.map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </fieldset>
        </section>

        <section className="settings-card" aria-labelledby="settings-schedule-heading">
          <h3 id="settings-schedule-heading">Checking schedule</h3>
          <p className="settings-banner settings-info" data-testid="sources-status">
            The local Assignment Inbox is checked on startup, when files change, and at this interval.
            Google Classroom is not connected. Nothing is checked while your computer is off or asleep.
          </p>

          <div className="settings-field settings-interval-field">
            <label htmlFor="settings-interval">Check for new work</label>
            <select
              id="settings-interval"
              data-testid="settings-interval"
              value={String(draft.intervalMinutes)}
              onChange={(event) =>
                setDraft((current) => setIntervalMinutes(current, Number(event.target.value)))
              }
            >
              {INTERVAL_OPTIONS.map((option) => (
                <option key={option.value} value={String(option.value)}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </section>

        <section className="settings-card" aria-labelledby="settings-rules-heading">
          <h3 id="settings-rules-heading">Class AI rules</h3>
          <label htmlFor="settings-ai-allowed" className="settings-checkbox-card">
            <input
              id="settings-ai-allowed"
              data-testid="settings-ai-allowed"
              type="checkbox"
              checked={draft.aiAllowed}
              onChange={(event) => setDraft((current) => ({ ...current, aiAllowed: event.target.checked }))}
            />
            <span className="settings-checkbox-copy">
              <strong>My school/classes allow AI</strong>
              <span className="settings-hint">
                When unchecked, written AI restrictions on assignments are followed. You can turn this on or off at any
                time.
              </span>
            </span>
          </label>
        </section>

        <fieldset className="settings-card settings-submission" data-testid="submission-modes">
          <legend>Submission</legend>
          <p className="settings-hint">
            Only Keep private is available right now. Other submission modes will unlock in a future update.
          </p>

          <div className="settings-radio-list">
            <label className="settings-radio-option is-selected">
              <input type="radio" name="submissionMode" value="LOCAL_ONLY" checked readOnly />
              <span className="settings-radio-copy">
                <span className="settings-radio-title">Keep private</span>
                <span className="settings-hint">
                  Work stays on this computer. Nothing is submitted automatically.
                </span>
              </span>
            </label>

            <label className="settings-radio-option is-unavailable">
              <input type="radio" name="submissionMode" value="REVIEW_THEN_SUBMIT" checked={false} readOnly disabled />
              <span className="settings-radio-copy">
                <span className="settings-radio-title">
                  Ask me first <span className="settings-unavailable-tag">Unavailable</span>
                </span>
                <span className="settings-hint">Planned for a future update.</span>
              </span>
            </label>

            <label className="settings-radio-option is-unavailable">
              <input type="radio" name="submissionMode" value="AUTO_SUBMIT" checked={false} readOnly disabled />
              <span className="settings-radio-copy">
                <span className="settings-radio-title">
                  Automatic, for classes you choose, when Google Classroom supports it{' '}
                  <span className="settings-unavailable-tag">Unavailable</span>
                </span>
                <span className="settings-hint">Planned for a future update.</span>
              </span>
            </label>
          </div>
        </fieldset>

        {saveError ? (
          <p role="alert" className="settings-banner settings-error" data-testid="settings-error">
            {saveError}
          </p>
        ) : null}

        <div className="settings-actions">
          <button type="submit" className="settings-btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save settings'}
          </button>
          <button type="button" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
