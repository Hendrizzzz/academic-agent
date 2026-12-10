// Shapes of the engine read models the UI renders, and the plain-language wording for them.
// Presentational components take these as props.

export interface AssignmentInfo {
  title: string;
  course: string | null;
  due: string | null;
}

export interface TodayItem {
  workId: string;
  projectId: string;
  requirementRevisionId: string;
  action: string;
  state: string;
  reason: string | null;
  nextAction: string | null;
  updatedAt: string;
  recordVersion: number;
  assignment: AssignmentInfo | null;
  artifact: { artifactId: string; readiness: string; sha256: string } | null;
}

export interface CriterionView {
  id: string;
  description: string | null;
  mandatory: boolean;
  status: 'PASS' | 'FAIL' | 'UNKNOWN';
  reason: string;
  located: number;
}

export interface FolioView {
  work: {
    workId: string;
    state: string;
    reason: string | null;
    nextAction: string | null;
    requirementRevisionId: string;
    recordVersion: number;
  };
  assignment: AssignmentInfo | null;
  revision: { notes: string; source_work_id: string; parent_artifact_id: string | null } | null;
  findings?: {
    aiPolicy: { rule: 'ALLOWED' | 'FORBIDDEN' | 'DISCLOSE' | 'UNSTATED'; quote: string | null } | null;
    plantedInstructions: string[];
  };
  artifact: {
    artifactId: string;
    readiness: 'PREPARED_PRIVATE' | 'DRAFT_INCOMPLETE';
    sha256: string;
    parentArtifactId: string | null;
    previewPages: number;
    // The student changed the file since the agent saved it.
    editedByYou?: boolean;
    report: {
      mandatory: string;
      unresolved: string[];
      limitations: string[];
      visual: { status: string; reason: string };
      criteria: CriterionView[];
      checks: { pass: number; fail: number; unknown: number };
      brief: string;
    } | null;
  } | null;
}

export interface DataTerms {
  retention: string;
  training: 'none' | 'opt-in' | 'used';
  summary: string;
  sourceUrl: string;
  checkedAt: string;
}

export interface ProviderView {
  providerId: string;
  label: string;
  kind: 'command' | 'http' | 'opencode';
  available: boolean;
  connection: 'CONNECTED' | 'NOT_TESTED' | 'NOT_SIGNED_IN' | 'LIMIT_REACHED' | 'UNAVAILABLE';
  version: string | null;
  cost: 'FREE' | 'SUBSCRIPTION' | 'PAY_PER_USE' | 'UNKNOWN';
  dataTerms: DataTerms | null;
  contextTokens: number | null;
  reason: string | null;
  enabled: boolean;
  position: number | null;
  lastTested: string | null;
  testing: boolean;
}

export interface CustomProvider {
  id: string;
  label: string;
  kind: 'http' | 'command';
  baseUrl?: string;
  model?: string;
  apiKeyRef?: string | null;
  executable?: string;
  args?: string[];
  contextTokens: number;
  cost: 'FREE' | 'SUBSCRIPTION' | 'PAY_PER_USE';
  terms: { retention: string; training: string; sourceUrl: string } | null;
}

export interface Settings {
  order: string[];
  roles: { writing: string | null; checking: string | null };
  payPerUse: Record<string, { limitMicroUsd: number; inputMicroUsdPerMillionTokens: number; outputMicroUsdPerMillionTokens: number }>;
  custom: CustomProvider[];
}

export interface ProvidersView {
  checked: boolean;
  settings: Settings;
  providers: ProviderView[];
}

export interface ImportView {
  inboxId: string;
  state: 'IMPORTING' | 'ADDED' | 'FAILED';
  reason: string | null;
  workId: string | null;
}

// Plain-language state labels. DRAFT_INCOMPLETE is never worded like prepared work.
export const STATE_LABEL: Record<string, string> = {
  READY_TO_PREPARE: 'Queued',
  PREPARING: 'Writing',
  VERIFYING: 'Checking',
  PREPARED_PRIVATE: 'Prepared (private)',
  DRAFT_INCOMPLETE: 'Draft, not ready',
  WAITING_MODEL: 'Waiting for an AI',
  PAUSED: 'Paused',
  RETRYING: 'Will retry',
  CANCELLED: 'Cancelled',
  FAILED: 'Failed',
  STALE: 'Out of date',
  NEEDS_YOU: 'Needs you',
};

// What a waiting or stopped item needs, said plainly. Unknown codes fall back to a general sentence.
const REASON: Record<string, string> = {
  NO_PROVIDER_ENABLED: 'No AI is turned on. Choose one in Settings to start.',
  NO_PROVIDER_AVAILABLE: 'None of your AIs can take this right now. Settings shows why for each one.',
  PROVIDER_NOT_SIGNED_IN: 'Your AI is signed out. Sign in again, then test it in Settings.',
  PROVIDER_LIMIT_REACHED: 'Your AI reached its usage limit. Work continues with your next AI, or when the limit resets.',
  SPENDING_LIMIT_REACHED: 'Your spending limit is reached. Raise it in Settings or wait.',
  TOOL_VERSION_CHANGED: 'Your AI tool was updated. Test it again in Settings.',
  WORKER_CANCELLED: 'Stopped. It continues on its own.',
  USER_PAUSE: 'You paused this.',
  USER_TAKEOVER: 'You paused this.',
  USER_CANCEL: 'You cancelled this. Files and records are kept.',
  AI_NOT_ALLOWED: 'The activity sheet says AI may not be used. If your class does allow it, tick it in Settings and the work starts. Otherwise this one is yours to do.',
  AI_RULE_CONFIRMED: 'You confirmed AI is allowed for this class. Work starts on its own.',
  HEARTBEAT_TIMEOUT: 'Your AI stopped responding. It is tried again on its own.',
  REQUIREMENTS_CHANGED: 'The assignment changed. A new version is being prepared; this one is kept for reference.',
  HUMAN_EDIT_DURING_RUN: 'You edited the file while it was being revised. The revision starts again from your latest edits.',
};

export function reasonText(state: string, reason: string | null): string | null {
  if (state === 'PAUSED') return 'You paused this. Resume it whenever you like.';
  if (state === 'CANCELLED') return REASON.USER_CANCEL;
  if (!reason) return null;
  if (REASON[reason]) return REASON[reason];
  if (state === 'WAITING_MODEL' || state === 'RETRYING') return 'Waiting to try again. Nothing is needed from you.';
  return null;
}

// Needs you: work the student must act on before it can move.
export function needsYou(item: TodayItem): boolean {
  return item.state === 'PAUSED' || item.state === 'NEEDS_YOU' || (item.state === 'WAITING_MODEL' && ['NO_PROVIDER_ENABLED', 'NO_PROVIDER_AVAILABLE', 'PROVIDER_NOT_SIGNED_IN', 'TOOL_VERSION_CHANGED', 'SPENDING_LIMIT_REACHED'].includes(item.reason ?? ''));
}

export function itemTitle(item: { assignment: AssignmentInfo | null; action: string }): string {
  const base = item.assignment?.title ?? 'Untitled assignment';
  return item.action.startsWith('revise') ? `${base} (revision)` : base;
}

export function dueText(due: string | null, now = new Date()): string | null {
  if (!due) return null;
  const date = new Date(due.length === 10 ? `${due}T23:59:00` : due);
  if (Number.isNaN(date.getTime())) return null;
  const days = Math.round((startOfDay(date).getTime() - startOfDay(now).getTime()) / 86_400_000);
  const label = date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  if (days < 0) return `Was due ${label}`;
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  return `Due ${label}`;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function connectionText(provider: ProviderView): string {
  if (provider.testing) return 'Testing the connection…';
  switch (provider.connection) {
    case 'CONNECTED':
      return 'Connected';
    case 'NOT_SIGNED_IN':
      return 'Not signed in';
    case 'LIMIT_REACHED':
      return 'Usage limit reached';
    case 'NOT_TESTED':
      return 'Not tested yet';
    default:
      return 'Not available';
  }
}

export function costText(cost: ProviderView['cost']): string {
  return { FREE: 'Free', SUBSCRIPTION: 'Uses your own plan', PAY_PER_USE: 'Paid per use', UNKNOWN: 'Cost unknown' }[cost];
}

export function trainingText(terms: DataTerms | null): string {
  if (!terms) return 'Data terms unknown: not used for real coursework.';
  return { none: 'Your work is not used for training.', 'opt-in': 'Used for training only if you turned that on.', used: 'May be used for training unless you turn it off.' }[terms.training];
}

// The one status line for the whole app.
export function overallStatus(view: ProvidersView | undefined): { tone: 'ok' | 'warn' | 'idle'; text: string } {
  if (!view) return { tone: 'idle', text: 'Starting…' };
  const enabled = view.providers.filter((provider) => provider.enabled).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  if (enabled.length === 0) return { tone: 'warn', text: 'Connect an AI to begin' };
  const ready = enabled.find((provider) => provider.connection === 'CONNECTED');
  if (ready) return { tone: 'ok', text: `${ready.label} is connected` };
  if (!view.checked) return { tone: 'idle', text: 'Checking your AI…' };
  return { tone: 'warn', text: `${enabled[0].label}: ${connectionText(enabled[0]).toLowerCase()}` };
}
