# Specification change requests

PRD, SDD, TDD, DECISIONS and AGENTS.md are frozen and owner-only (see AGENTS.md, "Frozen specifications").

When implementation shows one of them is wrong, ambiguous or in conflict, add `<YYYY-MM-DD>-<short-slug>.md` here containing:

- **File and section:** exact path and heading or quote.
- **Problem:** what is wrong, with evidence (test, command output, commit).
- **Proposed wording:** the exact replacement text.
- **Impact:** affected tasks, contracts and acceptance; what is blocked meanwhile.
- **Status:** PROPOSED. It becomes ACCEPTED or REJECTED only on the owner's decision.

Then raise it through BLOCKER_PROTOCOL and continue unaffected work. The owner applies accepted changes and re-records the freeze manifest:

```sh
# owner only
node tools/governance/spec-freeze.mjs record
git add docs/SPEC_FREEZE.json <changed spec files>
SPEC_CHANGE_APPROVED_BY_OWNER=1 git commit -m "docs(spec): apply <request>"
```
