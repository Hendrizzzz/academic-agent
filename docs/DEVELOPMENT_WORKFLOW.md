# Academic Agent — development workflow with Superpowers

**Purpose:** guide coding agents as they implement Academic Agent. **Superpowers is development tooling only.** It is NOT the app's future general/course-specific academic skills system, an AI model, a browser-chat operator, or a required runtime dependency.

**Official source:** [obra/superpowers](https://github.com/obra/superpowers) (coding-agent skills; install according to the current instructions for the selected harness). The app's product contracts remain in [DECISIONS.md](DECISIONS.md), [PRD.md](PRD.md), [SDD.md](SDD.md) and [TDD.md](TDD.md).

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

Before claiming Superpowers is **installed**:
1. The selected **developer** harness actually loads Superpowers and can list/invoke a skill.
2. The app's OpenCode **runtime** test environment does not inherit the Superpowers development plugin or unexpected paid/helper tools.
3. Running code/tests—not the presence of this file—establishes implementation progress.

If Superpowers cannot be loaded on the developer's actual machine, use ordinary disciplined coding and tests while the issue is resolved. **Do not block the entire product on a developer plugin.**
