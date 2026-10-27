# Official obra/Superpowers — developer-only repository installation

Official source: https://github.com/obra/superpowers (MIT License). The complete, unmodified
upstream repository is pinned as a Git submodule at tools/development/obra-superpowers.
The parent application repository owns the pinned vendor revision. This is NOT
a dependency of the packaged Academic Agent or student-facing OpenCode workers.

## On the developer's Windows machine (Git and Node.js required)

Run from the repository root:

    node tools/development/bootstrap-superpowers.mjs install
    node tools/development/bootstrap-superpowers.mjs check

The first command initializes the official pinned submodule and creates developer-local
Windows directory junctions (symlinks elsewhere) for the vendor skills in .agents/skills,
including using-superpowers. Links are gitignored and never replace pre-existing skills.
Restart Codex / the coding harness, and invoke using-superpowers with the native skills tool.
The check command validates only local files, not actual harness activation.

## Official OpenCode plugin — development sessions only

    node tools/development/bootstrap-superpowers.mjs opencode

Pass OpenCode arguments after opencode if desired. The launcher detects OpenCode V1/V2
(V2 requires 2.0.4+) and gives only that developer process a temporary OPENCODE_CONFIG
with the official pinned git-backed plugin package. OpenCode itself downloads/loads the
vendor plugin on first launch. Verify activation with its native skill tool.
Do not commit a project-root opencode.json to activate this plugin; doing so risks
injecting the developer plugin into the student academic execution runtime.

## Test and update

    node --test tests/superpowers-bootstrap.test.mjs

Tests use local fixtures and cannot establish a live Windows / Codex / OpenCode installation.
To upgrade, intentionally advance the submodule SHA, review upstream changes, and commit
the gitlink. Rerun install/check in the developer checkout. Keep product workers isolated.
