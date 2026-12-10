# Repository and privacy policy

**Application code lives here. Research is in a separate [public repository](https://github.com/Hendrizzzz/academic-agent-research).** Agents may consult it; see the [research handoff](RESEARCH_HANDOFF.md).

Keep the following **out of this repository and all distribution bundles**: browser profiles and cookies, Classroom auth tokens, raw private reconnaissance, teacher names/private classroom URLs, student grade histories, downloaded course materials, draft homework, and generated assignment outputs. Store authorized runtime data locally in app data paths outside Git.

The only migrated research input is [sanitized findings](RECONNAISSANCE_FINDINGS.md) and curated [research handoff](RESEARCH_HANDOFF.md). The current PRD, SDD, TDD, and decisions are migrated from the approved specifications and **are now authoritative in this application repository**. Future product changes belong here, not in the historical research repository.

Don't copy Git history from the research repo: even if the visible checkout contains only safe files, ancestors may contain confidential research content. Keep this application repository private unless the owner decides otherwise.

**Runtime data-sharing scope:** The owner has granted standing authority to transfer complete task-relevant academic documents (including PDFs, rubrics, drafts and prior files) to the AI providers the student enables, when the school/provider data policy allows it. This is **not** permission to commit those files, cookies or credentials here, nor to send unrelated class/account contents. A separately configured school submission capability may send final verified deliverables to exact authorized destinations; all other external school writes remain off. Follow required platform approval prompts and preserve receipts.


No deploy keys, GitHub Actions with secrets, cloud deployment or publishing required for the initial autonomous local application.
