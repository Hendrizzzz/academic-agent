# Specification change: align older text with the current decisions

**Status:** ACCEPTED by the owner on 2026-12-10 and applied as written. It changes no product decision. It removes text that DECISIONS sections 7 and 8 already override.

## Problem

A full review on 2026-12-10 found that the locked specifications still contain the earlier rules. An agent that opens only the PRD, SDD or TDD
would not know they were replaced. Examples:

| Where | Old text | Current decision |
|---|---|---|
| PRD P-03, P-09A; SDD §§1, 2, 4, 5, 8, 9; TDD §§1, 3, 5; DECISIONS §§2–4, 6 | Prefers ChatGPT web chat; requires OpenCode free models | Student chooses any provider (section 7) |
| DECISIONS §1; PRD P-08 | No paid API in any case | Off by default; opt-in with a limit (section 7) |
| PRD P-07; DECISIONS §4; TDD POLICY-01 | Written AI restrictions always limit the work | Not after the student confirms AI is allowed (section 8) |
| PRD P-07; TDD HUMAN-01, SUBMIT-04 | Ask for personal evidence first; human-only tasks are always manual | Draft first with labeled samples; submit when the real parts are in (section 8) |
| AGENTS, DECISIONS §4, PRD §4, SDD §6 | Research repository is private | It is public |

## Proposed wording

**1. `docs/PRD.md`, `docs/SDD.md` and `docs/TDD.md`.** Add below the title of each:

> **Current decisions apply first (2026-12-10).** [DECISIONS](DECISIONS.md) sections 7 and 8 override this document on AI providers, cost, AI
> restrictions, personal work, the checking schedule and automatic submission. Where this document prefers ChatGPT web chat or requires
> OpenCode, read "any AI provider the student enables". The research repository is now public, but its raw Classroom report must not be used.

**2. `docs/DECISIONS.md`.**

- Title: "Current Product Decisions — revised 2026-12-10".
- Add below the Status paragraph:

> **Sections 7 and 8 are the newest decisions.** They override any earlier text in sections 1 to 6 that prefers ChatGPT web chat, requires
> OpenCode, forbids all paid use, always follows written AI restrictions or always keeps personal work manual.

- Section 1, "₱0 additional spend" row. Replace its meaning with:

> No paid API, credits, hosting or automatic recharge by default. Pay-per-use is allowed only when the student enables it for a named provider
> and sets a spending limit. If no enabled provider is available, wait and preserve work

- Section 4, last item. Replace with:

> - The research repository is public. Do not open, copy or quote its raw Classroom report; use [the sanitized findings](RECONNAISSANCE_FINDINGS.md).

- Section 8. Rewrap the long line under "Personal work", with no change in wording. In its first sentence, replace "TDD (POLICY-01)" with
  "TDD (POLICY-01, HUMAN-01 and SUBMIT-04)".

**3. `AGENTS.md`.**

- In "Standing document authority", replace "permitted ChatGPT/browser, OpenCode or Codex workers" with "the AI providers the student enables".
- In "Quality-first", replace "ChatGPT browser workforce when supported, plus OpenCode native agents/subagents" with "the student's chosen AI
  providers".
- In "First meaningful implementation milestone", replace the sentence about the private research repository with:

> The public research repository is optional background for concrete technical questions; follow
> [docs/RESEARCH_HANDOFF.md](docs/RESEARCH_HANDOFF.md) and do not use its raw Classroom report.

## Impact

No task, test or code changes. START_HERE also tells agents that sections 7 and 8 apply first.
