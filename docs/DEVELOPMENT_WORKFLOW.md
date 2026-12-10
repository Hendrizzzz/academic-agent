# Development workflow and optional Superpowers plugin

This page covers tools for **people and agents building the app**. They are never part of the app itself.

## The two development skills

| Skill | What it is | Required |
|---|---|---|
| [`academic-agent-development`](../.agents/skills/academic-agent-development/SKILL.md) | This project's own workflow, stored in the repository | Yes. If your tool cannot load skills, read the file |
| [Superpowers](https://github.com/obra/superpowers) | An external set of planning, testing and debugging skills | No. Never delay work because it is missing |

## Install Superpowers

The repository pins version 7.0.1 as a Git submodule. From the repository root:

```powershell
node tools/development/bootstrap-superpowers.mjs install
node tools/development/bootstrap-superpowers.mjs check
```

Restart your coding tool, then load `using-superpowers`. The `check` command confirms only that the files are linked. Report
Superpowers as active only if your tool actually loads that skill. More detail is in the
[developer tools guide](../tools/development/README.md).

For an OpenCode development session, use:

```powershell
node tools/development/bootstrap-superpowers.mjs opencode
```

OpenCode's shared background service can ignore this launcher's settings. Confirm the plugin in a private `--standalone`
session, and do not change the shared service or install the plugin globally as a workaround.

## Keep development tools out of the app

- Do not commit a root `opencode.json` to enable a plugin. The app's workers could inherit it.
- Do not copy developer credentials, plugins or settings into the app's runtime.
- Do not build a library of academic skills yet. It is a later product feature, based on real coursework.

## How to apply the workflow

Product decisions are already made, so use planning skills for new engineering questions, not to reopen settled ones. Keep
changes small, test real behavior, and match the amount of process to the size of the task.
