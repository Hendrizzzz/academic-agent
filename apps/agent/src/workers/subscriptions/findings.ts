// Official-source findings for subscription CLI routes, checked 2026-12-12.
// A finding is not an authorization. Only a CANDIDATE route may produce evidence,
// and only through its adapter's live status checks.

export type SubscriptionService = 'codex' | 'claude' | 'gemini';
export type SubscriptionVerdict = 'CANDIDATE' | 'NOT_PERMITTED' | 'UNSUPPORTED';

export interface SubscriptionFinding {
  readonly service: SubscriptionService;
  readonly verdict: SubscriptionVerdict;
  readonly reason: string;
  readonly checkedOn: '2026-12-12';
  readonly sources: readonly string[];
}

export const SUBSCRIPTION_FINDINGS: readonly SubscriptionFinding[] = Object.freeze([
  Object.freeze({
    service: 'codex',
    verdict: 'CANDIDATE',
    reason:
      'codex exec is documented for scripted use with saved ChatGPT sign-in, and app-server exposes a read-only ' +
      'credit and spend-control status. Credits are spent automatically with no off switch, so calls are allowed ' +
      'only while that status shows zero credits. App-server sign-in is not permitted for commercial or hosted ' +
      'services, so the route is limited to personal, non-commercial use confirmed by the student.',
    checkedOn: '2026-12-12',
    sources: Object.freeze([
      'https://learn.chatgpt.com/docs/non-interactive-mode',
      'https://help.openai.com/en/articles/12642688-using-credits-for-flexible-usage-in-chatgpt-personal-plans',
      'https://developers.openai.com/siwc/token-sharing-open-source/codex-app-server',
      'https://help.openai.com/en/articles/20001542',
    ]),
  }),
  Object.freeze({
    service: 'claude',
    verdict: 'NOT_PERMITTED',
    reason:
      'Anthropic does not permit third-party developers to route requests through Free, Pro, Max or Ultra plan ' +
      'credentials on behalf of users. The status probe cannot verify included-only usage.',
    checkedOn: '2026-12-12',
    sources: Object.freeze([
      'https://code.claude.com/docs/en/legal-and-compliance',
      'https://code.claude.com/docs/en/cli-reference',
      'https://support.claude.com/en/articles/12429409-extra-usage-for-paid-claude-plans',
    ]),
  }),
  Object.freeze({
    service: 'gemini',
    verdict: 'UNSUPPORTED',
    reason:
      'Login with Google for Gemini CLI stopped serving individual, Google AI Pro and Ultra tiers on 2026-06-18. ' +
      'Third-party software using the services behind it violates its terms. The app cannot verify effective Antigravity credit and tool settings for a call.',
    checkedOn: '2026-12-12',
    sources: Object.freeze([
      'https://developers.google.com/gemini-code-assist/docs/deprecations/code-assist-individuals',
      'https://geminicli.com/docs/resources/tos-privacy',
      'https://antigravity.google/docs/cli/gcli-migration/',
    ]),
  }),
] as const);
