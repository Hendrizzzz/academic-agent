import { useState } from 'react';
import { AddAssignment } from './AddAssignment.tsx';
import type { NewAssignment } from './AddAssignment.tsx';
import { ProviderSummary } from './Settings.tsx';
import type { ProvidersView, Settings } from './model.ts';

const MAIN = ['gemini', 'claude', 'codex', 'opencode'];

// First run: pick a main AI (or skip), see whether it is ready, then add a first assignment (or skip).
export function FirstRun({
  view,
  onSave,
  onTest,
  onAdd,
  onDone,
  onOtherAi,
}: {
  view: ProvidersView | undefined;
  onSave: (settings: Settings) => Promise<boolean>;
  onTest: (providerId: string) => void;
  onAdd: (input: NewAssignment) => Promise<string | undefined>;
  onDone: () => void;
  onOtherAi: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const chosen = view?.settings.order[0];
  const choices = MAIN.map((id) => view?.providers.find((provider) => provider.providerId === id)).filter((p) => p !== undefined);
  return (
    <div className="first-run" data-testid="first-run">
      <header className="page-head">
        <p className="eyebrow">Step {step} of 2</p>
        <h1>{step === 1 ? 'Which AI should do your work?' : 'Add your first assignment'}</h1>
        <p className="lead">
          {step === 1
            ? 'Pick the AI you already use. You can add more, or change this, in Settings at any time.'
            : 'Add the brief and any rubric or readings. Your AI starts on it right away.'}
        </p>
      </header>
      {step === 1 ? (
        <>
          {!view ? <p className="muted">Looking for AI tools on this computer…</p> : null}
          <ul className="choice-grid" aria-label="AI choices">
            {choices.map((provider) => {
              const selected = chosen === provider.providerId;
              return (
                <li key={provider.providerId} className={selected ? 'choice selected' : 'choice'}>
                  <ProviderSummary provider={provider} suggested={provider.providerId === 'gemini'} />
                  <div className="actions">
                    {selected ? (
                      <>
                        <span className="chip tone-ok">Chosen</span>
                        <button type="button" onClick={() => onTest(provider.providerId)} disabled={!provider.available || provider.testing}>
                          {provider.testing ? 'Testing…' : 'Test connection'}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          void onSave({ ...view!.settings, order: [provider.providerId, ...view!.settings.order.filter((id) => id !== provider.providerId)] })
                        }
                      >
                        Use {provider.label}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
            <li className="choice">
              <div className="provider-summary">
                <div className="provider-name">
                  <strong>Other AI</strong>
                </div>
                <p className="muted small">Any service with an OpenAI-compatible address, a model running on this computer, or another AI program.</p>
              </div>
              <div className="actions">
                <button type="button" onClick={onOtherAi}>
                  Set up in Settings
                </button>
              </div>
            </li>
          </ul>
          <div className="actions footer">
            <button type="button" className="primary" onClick={() => setStep(2)}>
              {chosen ? 'Continue' : 'Skip for now'}
            </button>
          </div>
        </>
      ) : (
        <AddAssignment
          inline
          onSubmit={async (input) => {
            const failure = await onAdd(input);
            if (!failure) onDone();
            return failure;
          }}
          onClose={onDone}
        />
      )}
    </div>
  );
}
