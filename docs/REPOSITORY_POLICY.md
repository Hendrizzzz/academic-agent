# Repository and privacy policy

**Application code lives here. Research remains in a separate private repository.**

Keep the following **out of this repository and all distribution bundles**: browser profiles and cookies, Classroom auth tokens, raw private reconnaissance, teacher names/private classroom URLs, student grade histories, downloaded course materials, draft homework, and generated assignment outputs. Store authorized runtime data locally in app data paths outside Git.

The only migrated research input is [sanitized findings](RECONNAISSANCE_FINDINGS.md) and curated [research handoff](RESEARCH_HANDOFF.md). The current PRD, SDD, TDD, and decisions are migrated from the approved specifications and **are now authoritative in this application repository**. Future product changes belong here, not in the historical research repository.

Don't copy Git history from the research repo: even if the visible checkout contains only safe files, ancestors may contain confidential research content. Initialize a **fresh repository history** for the application. Keep both repositories private.

No deploy keys, GitHub Actions with secrets, cloud deployment or publishing required for the initial autonomous local application.
