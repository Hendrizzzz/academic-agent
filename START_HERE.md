# Start here

Read this first if you were asked to **"continue this project"**, whichever coding agent you are
(Claude Code, Gemini, Codex, OpenCode or another). It tells you what to build, what to do next and when to ask.

## The product

Academic Agent is a Windows desktop app that completes schoolwork on its own. It finds assignments in Google
Classroom, plans and prepares them as real editable files, checks them against the rubric, and keeps working
across restarts. Nothing is submitted to a school unless the student turns that on.

**Finished means:** a student installs the app, picks any AI model they already use, connects Classroom, and
receives checked, editable work without prompting for each task. The full release criteria are in
[MASTER_PLAN.md](docs/implementation/MASTER_PLAN.md#first-coherent-release-acceptance).

## What to do when told to continue

1. **Check the repository.** Run `git status`, `git log -5` and `git pull`. Preserve any uncommitted work.
2. **Read, in this order:** [AGENTS.md](AGENTS.md) (rules), [BUILD_STATUS.md](docs/BUILD_STATUS.md) (what works, and
   the task queue), then [IMPLEMENTER_HANDOFF.md](docs/implementation/IMPLEMENTER_HANDOFF.md) (how to work).
3. **Set up** the project using the section below, and confirm the tests match BUILD_STATUS.
4. **Take the first unblocked task** in the BUILD_STATUS queue and open its brief, if it has one. Do not ask which task to do.
5. **Build, test, commit, update the status,** then take the next task. Keep going until a stop condition applies.

Read the PRD, SDD, TDD, milestone and contract sections only when the current task cites them. Where they differ from
[DECISIONS](docs/DECISIONS.md) sections 7 and 8, those two sections apply. Earlier research is available as optional background; see the
[research handoff](docs/RESEARCH_HANDOFF.md).

## The documentation is the source of truth

The documents define what the app must do. **Existing code is not proof of what is correct.** If the code is wrong, weak or does not match
the documents, you may revise, replace or redo it, including work marked as done. You do not need permission for this. See
[changing existing code](docs/implementation/IMPLEMENTER_HANDOFF.md#changing-existing-code).

## Set up

Requirements: Windows 10 or 11, Git, Node.js **24.19.0** exactly, and LibreOffice (tests that render documents are
skipped without it). An AI provider is needed only for live runs, not for building or testing.

```powershell
npm ci
git config core.hooksPath tools/governance
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
```

The second command enables the check that protects the locked specifications. The last command also builds the app and
opens its window while it runs.

## Use helper agents sensibly

- One lead agent owns the plan, the commits and the status file.
- Use helpers for independent, bounded work such as lookups, fixtures and isolated UI components. Do small tasks yourself.
- Use the cheapest capable model for helpers. **In Claude Code, helpers are Haiku only.**
- The lead writes and reviews anything involving security, cost, credentials, storage or submission.

Details: [IMPLEMENTER_HANDOFF.md](docs/implementation/IMPLEMENTER_HANDOFF.md#working-with-helper-agents).

## Stop and ask only for these

| Situation | Ask for |
|---|---|
| A live AI run | Which provider to use, and confirmation that they have signed in themselves |
| Any account, payment, sign-in or consent screen | The user to do it; never do it for them |
| Classroom access or a school write | Explicit permission and a test course |
| A conflict or hard problem you investigated but cannot safely resolve | One clear decision, with your recommended answer |
| A change to a locked specification | Owner approval, through a [change request](docs/implementation/spec-change-requests/README.md) |

Ask once, record it in BUILD_STATUS, and continue with any task that does not depend on the answer. Ordinary
engineering and design choices are yours. Solve and test hard problems instead of working around them; see
[when something blocks you](docs/implementation/IMPLEMENTER_HANDOFF.md#when-something-blocks-you).

## Who decides

**Hendrizzzz** owns the product and the locked specifications. Anyone else running an agent here can direct the work
and connect their own accounts, but cannot approve specification changes.
