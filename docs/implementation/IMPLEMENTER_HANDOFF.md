# Implementer handoff

How to carry out, verify and hand over work on this project. Begin at [START_HERE.md](../../START_HERE.md); the next task
is always in [BUILD_STATUS.md](../BUILD_STATUS.md).

## Authorization

The owner released the plan for implementation on **2026-10-29**, at commit
`99b47e95621f98d9e3ce52b066585701441babd7`. **Implementation is authorized; no further release is needed.**

The release does not authorize account access, spending, AI runs beyond the plan's safety checks, or school writes. The
plan's final edits (P3) were self-checked by their author, not independently reviewed. See the
[review record](REVIEW_PACKET.md).

## Task cycle

1. **Read the task brief** and only the specification sections it cites.
2. **Update the task note** in `docs/implementation/tasks/<task-id>.md`: current state, next steps, "done when" checks and
   the last verified commit.
3. **Write a failing test** for the required behavior.
4. **Make the smallest change** that passes, then run the related test suites.
5. **Commit** that change alone. Check the diff for credentials, private data and unrelated edits.
6. **Update BUILD_STATUS** for behavior you have verified, then take the next task.

A task is done when its named tests pass, its evidence is recorded and no required safety check is open. A milestone is
done only when its combined check passes, including any required live run.

## Changing existing code

The documentation is the source of truth. When sources disagree, use this order: the locked specifications (DECISIONS first), the master
plan and contracts, the task brief, then the code.

- **Fix or replace code that is wrong.** Prefer a focused fix, and rewrite a part when its design prevents the required behavior.
- **Correct tests that check the wrong behavior**, and cite the document that shows why. Never change a test only to make it pass.
- **Protect what matters:** keep the safety rules, existing user data and behavior that other parts rely on. Add a migration when stored
  data changes.
- **Record it.** Explain the reason in the task note, rerun the affected tests and correct BUILD_STATUS if it claimed too much.
- **If a document seems wrong,** do not quietly follow the code instead. Correct ordinary documents, and
  [escalate](#when-something-blocks-you) changes to locked specifications or acceptance criteria.

BUILD_STATUS describes results, not requirements. If it disagrees with what you observe, trust the test you ran and update it.

## Git

- `main` is the only long-lived branch, and it must stay working.
- Use a short-lived branch for each task, merge it when its checks pass, then delete it.
- Never rewrite shared history, bypass the commit hook or discard someone else's uncommitted work.

## Technical rules

- **Tests:** engine tests use `node --test` directly on `.ts` files. Desktop tests use Playwright.
- **TypeScript:** use only syntax that can be erased (no `enum`, `namespace` or parameter properties), and include `.ts`
  in import paths.
- **Interfaces:** follow [CONTRACTS.md](CONTRACTS.md). It also defines the OpenCode runtime and cost checks.
- **Evidence:** label every result as simulated, deterministic or live. A simulated result never proves a live feature.
- **Generated code:** static checks alone do not prove that generated code runs. Execute it only in an approved sandbox.

## Safety rules

- **Cost:** block any AI route whose cost is unknown. Never switch to a paid route automatically. Pay-per-use needs the student's
  opt-in for that provider and a spending limit.
- **Student data:** do not send real coursework to a provider until its retention and training terms are verified. The
  public sample packet in `tests/fixtures` is not coursework.
- **Credentials:** users sign in themselves. Never copy global credentials into the app, and never log or commit them.
- **School access:** finding work is read-only. General AI workers never receive permission to submit.
- **Provider access:** use supported interfaces only. Do not scrape consumer chat websites.
- **Separation:** developer tools, plugins and settings must not reach the app's own AI workers.

## Working with helper agents

One lead owns the plan, commits, merges and BUILD_STATUS. Use a helper only when its work is independent and bounded.

| Work | Who writes it | Check before merging |
|---|---|---|
| Storage, recovery, security, cost, credentials, publishing, submission | Lead, on the strongest available model | Reviewer from a different model family |
| Fixtures, test scaffolding, UI components, documentation, lookups | Helper, on the cheapest capable model | Lead |

- **In Claude Code, helpers are Haiku only.**
- Each writing helper gets its own worktree and branch. Two helpers never edit the same files at once.
- Every brief states the goal, the files it may change, the checks that must pass and the limits below.
- Helpers never sign in, run live AI for the product, access Classroom or handle private data.
- The lead reads each diff and reruns its tests before merging.
- For OpenCode as a development helper, use `--standalone` with an explicit `--model` whose every listed cost is zero. Its
  default model was a paid one when last checked.

## When something blocks you

Expect conflicts and hard problems. **Take them on directly:** reproduce the problem, find the cause, fix it and add a test that would
catch it again. Never hide a problem by weakening a test, faking a result, removing a requirement or marking unfinished work as done.

**Escalate** when:

- a central assumption fails, or two requirements conflict;
- the fix would change security, cost, architecture or acceptance criteria;
- it needs an account, a permission or an owner decision; or
- focused investigation is no longer making progress.

**How to escalate:**

1. Save and commit your working state, and stop only the affected work.
2. Record the problem in `docs/implementation/blockers/<task-id>-<short-name>.md`, following the [blocker protocol](BLOCKER_PROTOCOL.md):
   what happened, how to reproduce it, what you tried, the options and your recommendation.
3. Add it to BUILD_STATUS under "Decisions and access needed".
4. Tell the person running the project in plain language, and ask **one clear question** with your recommended answer. If it changes a
   locked specification, the question is for the owner.
5. Continue with unaffected work. Close the blocker only after the solution has been tested.

Helpers report problems to the lead. The lead investigates and decides whether to escalate.

Two owner decisions are in force:

- **Unknown data terms** block real coursework (F-14).
- **Browser chat control** is not required and does not block the release (F-13, decided 2026-12-10). Use it only if the provider
  explicitly permits it.

## Ending a session

Stop when no unblocked task remains, or when your context is too full to work reliably. Before stopping:

1. Commit all work.
2. Update the task note with the last verified commit, the exact next step and any open question.
3. Update BUILD_STATUS, then push your work.
4. Report what changed, what was verified, what is blocked and what you need from the user.

The next agent needs only "continue this project". It must rerun the last task's checks before building on them, and
resolve any interrupted publication or uncertain school submission first.
