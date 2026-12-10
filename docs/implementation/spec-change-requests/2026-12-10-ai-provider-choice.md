# Specification change: student-selected AI providers

**Status:** PROPOSED. Only the owner changes this to ACCEPTED or REJECTED.
**Source:** owner direction on 2026-12-10. The exact wording below was drafted by an agent and needs the owner's approval.

## Problem

The locked specifications prefer ChatGPT web chat and require OpenCode's free models to complete all work. The owner no
longer uses OpenCode, finds ChatGPT web chat unhelpful, prefers Gemini for now, and wants each student to choose freely: one
provider, or any mix. The owner later clarified that this means any model; the named providers are only the main ones.

## Files and sections

- `docs/DECISIONS.md`: three rows of the section 1 table, and a new section 7.
- `AGENTS.md`: the "Default routing" item under "Locked outcomes", and the "First meaningful implementation milestone".
- `docs/PRD.md` (P-03, P-09A), `docs/SDD.md` (sections 3, 4, 8 and 9) and `docs/TDD.md` (section 1 and the OC and WEB cases)
  contain the same older preference. The new section 7 overrides them, so they need no immediate edit.

## Proposed wording

**1. `docs/DECISIONS.md`, section 1.** Replace the rows "Preferred ChatGPT web workforce", "OpenCode free models fully
functional from first slice" and "Codex optional additional worker" with:

> | **Student-selected AI providers** | The student can use any AI model they have access to, alone or combined, in the order they choose. Claude, Gemini, ChatGPT through Codex and OpenCode have ready-made support; other hosted and local models connect through a general option. One provider must be enough for complete work. See section 7 |

**2. `docs/DECISIONS.md`, new section 7:**

> ## 7. AI provider choice (2026-12-10)
>
> This section overrides conflicting provider preferences in this document, AGENTS.md, the PRD, SDD and TDD.
>
> - **Any model.** Claude, Gemini, ChatGPT through Codex and OpenCode are the main providers, not the limit. Other hosted services and
>   models on the student's own computer connect through a general option, under the same cost, data and safety rules.
> - **No provider is required.** Any connected provider that is capable enough can do complete work alone. Students can change providers in the app
>   without losing progress.
> - **Suggested default:** Gemini, when it is available and permitted. The student's choice always takes priority.
> - **Supported access only.** Use official interfaces and the provider's own sign-in. Do not automate consumer chat websites
>   unless the provider explicitly permits it. ChatGPT web chat is no longer a preferred or release-blocking route.
> - **Cost.** Free access and subscriptions the student already has may be used within their limits. Pay-per-use access stays off
>   unless the student enables it for a named provider and sets a spending limit. Never switch to it automatically.
> - **Data.** Show each provider's retention and training terms. Unknown terms block real coursework.
> - **First live proof.** Any enabled provider may be used for it. OpenCode's full-route cost checks apply when OpenCode is used.

**3. `AGENTS.md`.** Replace the "Default routing" item with:

> - **Students choose their AI providers.** Support any model behind one interface, alone or combined. Claude, Gemini, ChatGPT through Codex and
>   OpenCode are the main ones. Follow DECISIONS section 7. No silent paid calls.

In "First meaningful implementation milestone", replace "an **actual current free OpenCode model**" with "a **real model from any
enabled provider**".

## Impact

- **Affected work:** P-01, U-01, M1-07, M4-02 and milestone 5. After approval, update CONTRACTS, MASTER_PLAN, milestones 1 and 5 and
  TRACEABILITY to match.
- **Resolved decision:** F-13 (browser chat control) would no longer block the release.
- **Until approved:** build the shared interface, adapters and settings with simulated tests. Keep the current defaults, cost rules
  and OpenCode requirement for the first live proof.

## Choices for the owner

1. **Pay-per-use access.** The draft allows it only as a per-provider opt-in with a spending limit. The alternative is to prohibit it.
2. **Default provider.** The draft suggests Gemini. The alternative is no default, asking during first run.
