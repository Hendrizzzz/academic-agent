# Desktop app

The Electron and React window for Academic Agent. It shows saved work (**Today**) and one assignment with its document preview and checks
(**Folio**). The engine runs separately, so work continues when the window is closed.

| Folder | Contents |
|---|---|
| `electron/` | Main process, the limited bridge to the window, and the engine connection |
| `src/` | React screens and styles |

Build the engine and the app from the repository root:

```powershell
npm run build
npm run build:desktop
```

The output is in `dist/desktop`. The app uses `%LOCALAPPDATA%\AcademicAgent\profile` unless `ACADEMIC_AGENT_PROFILE_ROOT` is set.

**Keep it secure:** the window has no direct file, Node or general command access. Add each new action as its own named operation.

The redesign, settings and assignment import are planned in [U-01](../../docs/implementation/tasks/U-01-app-experience.md).
