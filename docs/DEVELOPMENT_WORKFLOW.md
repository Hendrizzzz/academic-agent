# Academic Agent — development workflow with Superpowers

**Purpose:** guide coding agents as they implement Academic Agent. **Superpowers is development tooling only.** It is NOT the app's future general/course-specific academic skills system, an AI model, a browser-chat operator, or a required runtime dependency.

**Official source:** [obra/superpowers](https://github.com/obra/superpowers) (coding-agent skills; install according to the current instructions for the selected harness). The app's product contracts remain in [DECISIONS.md](DECISIONS.md), [PRD.md](PRD.md), [SDD.md](SDD.md) and [TDD.md](TDD.md).

## Automatic repository entry point

**Committed native coding skill:** [`../.agents/skills/academic-agent-development/SKILL.md`](../.agents/skills/academic-agent-development/SKILL.md).

- `AGENTS.md` tells each coding orchestrator to load this project development skill at session entry. Supported Codex and OpenCode harnesses can discover `.agents/skills/<name>/SKILL.md` natively; the skill's frontmatter advertises its use for build, review, debugging and testing.
- Native **discovery does not guarantee automatic invocation by every client**. A competent orchestrator should explicitly load the skill on startup (or read the file if no skill loader exists), and check that the official **Superpowers plugin** itself is installed before claiming to use its `using-superpowers` or other vendor skills.
- The project-local skill is small and version-controlled. **Do not duplicate the upstream Superpowers skill library** in this repository. Install it in the user's actual coding harness using the maintained vendor instructions below.
- **The student's runtime is separate**: this skill governs *developers working in this repo* only. The packaged app's OpenCode workers must run with verified free-only models, independent permissions and no inherited development plugins.

Official skill discovery: [Codex/VS Code](https://code.visualstudio.com/docs/agent-customization/agent-skills) and [OpenCode](https://opencode.ai/v2/docs/skills). Adjust setup to the actual installed versions.


## Enable Superpowers in your coding harness

Install **only in the developer's harness**. Merely adding this repository document does not install a plugin on someone's Windows PC.

**Codex Desktop/App** (simplest when available): open **Plugins** in the app, find **Superpowers** in the Coding section and select **+** to install. Follow the confirmation prompts.

**Codex CLI:** open the plugin interface by entering `/plugins`, search for **superpowers** and choose **Install Plugin**. Confirm that the installed coding agent can discover its skills.

**OpenCode development sessions:** follow the **version-matched official** [OpenCode Superpowers installation](https://github.com/obra/superpowers/blob/main/.opencode/INSTALL.md). The installed OpenCode V1 and V2 configuration keys differ; current V2 (2.0.4+) uses `plugins` while V1 uses `plugin`. On Windows there may be Git/Bun plugin-install issues; the official instructions document a local npm alternative. Confirm skill availability with OpenCode's native `skill` tool and a fresh session.

**Critical isolation:** OpenCode may merge project/global configuration, discover local plugins and start helpers. Do **not** commit a project `opencode.json` just to turn on Superpowers: Academic Agent itself must launch isolated OpenCode free-only workers with independently verified effective models, permissions and tools. If coding with OpenCode, use a separate developer profile/workspace/configuration from the production-style worker environment. Do not let the development plugin silently inherit into students' academic execution sessions.

[Superpowers installation guidance](https://github.com/obra/superpowers) is maintained externally. Do not assume a specific plugin version, model version, or plugin feature until tested on the actual development machine.

## How coding agents should use it here

- **Start from the approved decisions, issue #1 and actual code.** The user has already settled the overall product vision. Apply Superpowers' relevant planning/debugging/TDD/review/verification skills **to implementation**, not as a reason to reopen the 316-report research phase or respecify the app.
- **Break engineering work into executable, independently checkable increments** while retaining the single meaningful vertical-slice goal: actual eligible OpenCode-free-only worker → editable local artifact → meaningful rubric/format checks → durable state and review. Validate browser-chat delegation and optional authorized submission as their own subsequent integrated proofs.
- **Test what exists**: failed test → smallest robust change → passing test → evidence of observed actual behavior; add integration checks where a mock alone cannot prove the contract. A design proposal, generated UI screenshot or model narrative is not proof of a running autonomous academic agent.
- **Verify at each boundary:** full actual free-model call path, source/data egress, separation of read-only school source access and configured submission executor, human-owned file edits, privacy and file/version integrity. Don't allow a testing convenience to bypass real system permissions.
- **Review and integrate changes pragmatically.** Use Superpowers skills/subagents where they improve reliability and quality. No mandatory standing swarm, fixed subagent count, prompt-length cap, continuous brainstorming loop or enormous planning document for a small bug fix.
- **Keep honest implementation state** in [BUILD_STATUS.md](BUILD_STATUS.md) and meaningful architecture changes in [DECISIONS.md](DECISIONS.md). Record actual tested commands, artifacts and known gaps.

## Separate future academic skills

Academic Agent will eventually have **general academic skills** plus **course-specific skills** derived from sourced and editable student/course/project memory (rubrics, teacher examples, feedback, working methods). Those may become reusable prompt/tool workflows after real tasks justify them. **Don't create academic SKILL.md files, a skills registry, a skill marketplace, or a second general agent framework in the first milestone.** An appropriate coding workflow is not the same as a production academic skill system.

## Setup verification checklist

**OpenCode V2 shared-service caveat (P1 review, 2026-10-28):** The developer bootstrap launcher sets OPENCODE_CONFIG, but a client attached to the shared service may use that service's configuration instead. Do not claim activation from an environment variable/link check alone. Verify in a private developer `--standalone` session using installed syntax; keep that developer profile separate from coursework. Do not use global `plugin add` as a workaround, change the shared service or copy developer credentials/config to runtime. Launcher code remediation and the Windows dir-symlink fixture fix remain separate tooling follow-ups, not claimed fixed here. Coursework uses the stricter app-owned runtime contract.

Before claiming vendor **Superpowers is installed and activated**:
1. The coding agent can load the repo's `academic-agent-development` skill (or read it as a fallback), and the selected **developer** harness separately loads the official Superpowers plugin with a visible `using-superpowers` or other vendor skill. Loading the repo skill alone does not prove the plugin is installed.
2. The app's OpenCode **runtime** test environment does not inherit the Superpowers development plugin or unexpected paid/helper tools.
3. Running code/tests—not the presence of this file—establishes implementation progress.

If Superpowers cannot be loaded on the developer's actual machine, use ordinary disciplined coding and tests while the issue is resolved. **Do not block the entire product on a developer plugin.**

## Pinned repository-level vendor integration — 2026-10-27

The official `obra/superpowers` v7.0.1 revision `2ce8aa15d05bd57213e6f746f953aafb7ded7a8b` is added as a Git submodule under `tools/development/obra-superpowers`. On a developer checkout, run `node tools/development/bootstrap-superpowers.mjs install` to initialize the vendor and link its skills for native project discovery (Windows junctions), then run `node tools/development/bootstrap-superpowers.mjs check`. For OpenCode developer sessions, use `node tools/development/bootstrap-superpowers.mjs opencode`; this loads the official pinned plugin only in that developer process with a temporary custom configuration. No root `opencode.json` or student-runtime plugin is committed. **The developer machine must still initialize/activate and verify** the vendor plugin using the actual coding harness. See [setup](../tools/development/README.md).
