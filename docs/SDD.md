# SDD — System/Software Design and Implementation Contracts v1.1

> **Current decisions apply first (2026-12-10).** [DECISIONS](DECISIONS.md) sections 7 and 8 override this document on AI providers, cost, AI
> restrictions, personal work, the checking schedule and automatic submission. Where this document prefers ChatGPT web chat or requires
> OpenCode, read "any AI provider the student enables". The research repository is now public, but its raw Classroom report must not be used.

**Date:** 2026-10-26. **Purpose:** make `PRD.md` implementable *without prescribing every internal algorithm*. **Status:** approved product behavior + preferred starting architecture, revisable engineering internals. The app is a **proactive, autonomous academic agent**, not a reactive assistant, task tracker or submission bot. It independently discovers, plans, delegates, creates, checks and revises academic work when sources and execution capabilities are authorized. **Private local preparation is the default**, with a separately configurable first-release school-submission capability where authorized and supported; submission settings must never shut down or unnecessarily gate academic autonomy.

## 1. Architectural decision boundary

**Preferred starting product shape:** Windows-first Electron shell (tray/window/notifications) hosting a React + TypeScript interface; a **separate local Node.js/TypeScript background agent process**; SQLite and organized local project files; **browser-chat-preferred agent workforce** (supported Chrome/Brave or native browser harness where available), with OpenCode CLI as an **independently functional free-only executor**; optional Codex CLI adapter; authorized Classroom/Drive sources through official read APIs when available and constrained browser access when needed; specialist document/rendering tools. **This is a pragmatic default, not a permanent dependency list.** First reuse OpenCode's native primary agents, subagents, permissions and context handling; the app adds academic evidence, semester state, execution boundaries, artifact checks and UI instead of building another general agent framework.

Responsibilities and durable data boundaries matter more than the exact implementation. An equivalent better design may consolidate processes or use different frameworks if it still survives window closure, resumes after restart, delivers a premium UI, keeps source reads isolated from authorized submission writes, supports standing document handoff and independently functional OpenCode free models. Do not create separate services/microservices/agent frameworks only to match a diagram.

```text
 Student UI (Today / Folio / projects / settings)
          │ local authenticated IPC or loopback
          ▼
 Background engine (jobs, sources, orchestration, recovery)
     ├─ Classroom/source reader (READ ONLY)
     ├─ Academic document broker → scoped worker packets
     ├─ Intelligent lead → supported ChatGPT browser-chat workforce
     ├─ OpenCode free-only worker │ optional enabled Codex worker
     ├─ Free-cost / account / permission gates
     ├─ Specialized local tools + artifact validation
     ├─ Trusted opt-in school submission executor (separate authority)
     └─ SQLite job/observation state + student project folders
                         │
         Local outputs by default; configured verified submission only
```

## 2. Simple module responsibilities

| Boundary | Does | Must not assume |
|---|---|---|
| Source reader | Read authorized Classroom work, Stream, comments, Drive links, PDFs and changes; capture scoped source identity, time, coverage/blocked state | Never use school write capabilities merely to discover work; empty feed is not complete coverage |
| Requirement interpreter | Convert observations into versioned source-linked obligations, criteria, dates, teacher revisions and confidence | Generated inference is not an official Classroom assignment |
| Agent-led work coordinator | Let a capable reasoning lead choose work strategy, task context, ChatGPT web/OpenCode/Codex workers and verification effort; durable app persists decisions | A fixed Sol/Luna model ID, always-one-chat rule or backend model-to-task table |
| Browser-chat dispatch adapter | With supported user-authorized browser/work tools, assign prepared task packets/docs to ChatGPT web chats, track outputs/status, verify saved artifacts; optional lightweight operator for tabs | Browser control automatically makes consumer chat an unrestricted programmable API or guarantees extraction/file return |
| Academic document broker | Give eligible workers sufficiently complete relevant rubrics/PDFs/drafts/references without routine approvals after standing grant; enforce scoped egress/purpose, provider and school rules | Blanket permission to expose unrelated records, cookies, school secrets or use a disallowed provider |
| Trusted submission executor | Own narrowly configured school-write capability; preflight exact account/assignment/artifact/policy, perform permitted attach/turn-in, reconcile and save destination receipt | Source readers or arbitrary AI browser workers may submit at will |
| OpenCode catalog/free gate | Verify all effective primary, subagent, internal/helper/maintenance and fallback model routes are eligible and zero-charge; select explicitly | A free main-model name guarantees a free entire execution |
| Worker runner | Invoke selected CLI in scoped project directory, consume events, record outputs/errors/retries, switch worker from checkpoint | Provider/model may mutate school account or silently invoke paid fallback |
| Artifact toolkit | Use established generators, format checks, rendering and task-specific verification; keep editable source | Successful file write proves rubric correctness |
| Project store | Persist jobs, source identities, requirement versions, decisions, checkpoints, generated files, review revisions and resumable next steps | Git must be visible to students or chat logs are sufficient memory |
| Desktop interface | Calm briefing, source proof, realistic previews, actionable asks, revision/takeover, pause and preferences | User wants agent consoles or separate apps for each worker |

Modules can be functions/packages inside one service. No requirement to use Drizzle, Hono, a specific cron package, event sourcing, or git-per-project.

## 3. Durable conceptual data contracts

These are **logical records**, not prescribed SQL tables:
- `AccountSource`: provider, student/account identity, authorization state, course, source URL/id, observed-at, revision/content hash, coverage/freshness/permission status.
- `Obligation`: stable course/task identity, formal vs inferred/Stream/PDF origin, deliverable, rubric and evidence links, due date/timezone or unknown, human-only/school-policy limitations.
- `Project`: linked obligations, milestone prerequisites, external approvals, versioned instructions/decisions and current next safe action.
- `WorkOrder`: requested output, chosen worker, stage, dependencies, retries, verification summary, local destination, pause/resume state, provenance.
- `WorkerCapability`: worker mode (browser ChatGPT / OpenCode free / optional Codex), supported invocation method, permitted document/egress scope, actual model/provider when known, entitlement/cost evidence, health and refresh timestamp.
- `DocumentGrant`: student's standing authorization for **relevant** source/instruction/draft/attachment handoff to permitted worker destinations; source/provider policy and excluded fields, without a per-file approval loop.
- `SubmissionPolicy`: **disabled by default**; when enabled, allowed student account, course, assignment/destination, allowed artifact types, authorial/school-policy conditions, timing and revocation.
- `SubmissionAttempt`: exact account/destination, requirement version, artifact hash, action timestamp, preflight decision, attempt/unknown/reconciled status and destination evidence. No model narrative alone can mark VERIFIED.

- `Checkpoint`: persisted stage, source/requirement versions, usable artifacts, commit/snapshot/backup pointer, next command, pending errors/asks.
- `Artifact`: actual file path, hash, type, source requirement revision, rendering/test results, status "prepared locally" vs "ready for review".
- `HumanAsk`: missing personal fact/permission, why it matters, consequence of not answering, non-fabrication handling.

Avoid a giant chat prompt as authoritative memory. Keep machine-readable state plus short human-readable project instructions/summaries, e.g. `PROJECT.md` and `requirements.md`, where useful.

## 4. Execution contract: discover → prepare → verify → save

1. **Observe:** obtain permitted source view/API data, detect actual changes, retain evidence/partial coverage and verify correct Google account. Don't depend solely on notifications or Classroom To-do.
2. **Interpret:** make/update obligation and requirement snapshot. Resolve obvious latest authoritative edits; flag genuinely contradictory instructions with rationale. Do not automatically treat whichever instruction is "strictest" as authoritative.
3. **Plan:** choose eligible automatic preparation or an appropriate student/teacher participation handoff. Schedule useful work without needless chat interruptions.
4. **Reason and route:** an intelligent lead inspects difficulty, context, quality, permissions and health; **prefer supported ChatGPT web-chat workforce when it adds value**, but dynamically use one/multiple chats, independently functional OpenCode free models, optional enabled Codex and ordinary tools as appropriate. Sol-like lead and Luna-like browser-operator roles are preferred patterns, not fixed model entitlements. No rigid cap on useful relevant docs, workers or reviews.
5. **Execute:** create a task-scoped document/source packet; give permitted workers needed full materials via supported browser-chat attachment, native agent file access or other authorized interface. Standing student consent removes routine per-file approval, but platform prompts and provider/school restrictions remain binding. Browser workers persist outputs through legitimate file/connector interfaces; don't depend on scraping ChatGPT consumer output. For CLI workers use task-scoped workspace/tools. Save checkpoints before retrying.
6. **Verify:** confirm files exist, open/render and pass relevant structural checks AND examine academic substance: rubric content coverage linked to artifact passages, accuracy of facts/citations/calculations, visual page/slide quality, and tests for code. Use native tools and useful second review adaptively. Self-review is not independent proof; report specific findings and limitations.
7. **Save/recover:** persist actual local deliverables and review metadata; show **Ready to review** as an optional student-facing affordance, **not a mandatory authorization checkpoint** for normal preparation. If requirements change, invalidate the affected readiness and enqueue scoped revision. The agent continues autonomously from durable state when capable; a new worker can resume after process restart.
8. **Apply submission mode independently of work execution:** **LOCAL_ONLY (default, auto-submit OFF)** ends the school-side workflow with a privately saved final artifact and optional human review/manual turn-in. **REVIEW_THEN_SUBMIT** requests the student's approval **only after autonomous preparation and verification**, bound to the exact file hash, requirement version and destination; if the file or requirements change, approval expires. **AUTO_SUBMIT** proceeds without routine per-assignment approval only under a student-enabled, eligible, authorized destination rule. The trusted executor validates exact account/course/assignment/destination, user/group role, school/teacher policy, current requirement revision, human edits, file hash and due window, then performs a supported upload/turn-in and verifies a destination-native receipt. If blocked/ambiguous, keep the artifact private and offer manual handoff; no blind retries, implicit enabling or model-authorized new targets.

Representative work states: `DISCOVERED → UNDERSTANDING → READY_TO_PREPARE → PREPARING → VERIFYING → PREPARED_PRIVATE`, with **READY_FOR_REVIEW** available as a UI affordance or configured review gate, and optionally `AWAITING_SUBMISSION_REVIEW → SUBMISSION_ELIGIBLE → SUBMISSION_PENDING → SUBMITTING → SUBMITTED_VERIFIED`, with `NEEDS_YOU, WAITING_SOURCE, WAITING_MODEL, WAITING_BROWSER, WAITING_SUBMISSION_AUTH, SUBMISSION_UNCERTAIN, SUBMISSION_UNSUPPORTED, MANUAL_HANDOFF, RETRYING, PAUSED, FAILED, STALE`. A file isn't submitted just because a model says it is.

## 5. OpenCode dynamic free-model contract (required from first vertical slice)

### Supported discovery and selection
- Use **supported OpenCode interfaces**, such as `opencode models --refresh`, `opencode models --verbose`, and/or version-compatible structured SDK/server model data. Parse actual provider/model IDs, capabilities and price metadata rather than hardcode a list. Current official docs: https://docs.opencode.ai/docs/cli/ and https://opencode.ai/v2/docs/models.
- Refresh at startup, periodically as practical, and on model-not-found/permission/availability failures. Refresh must not erase the last safe project checkpoint.
- Validate the **entire effective provider/account/model route**: main, overridden or inherited subagent models, configured small/helper model, compaction/title/summary and other internal calls, and provider fallback. Enforce zero charge for relevant input/output/cache usage and allowed data handling. A name containing "free" does not pass; unknown/conflicting effective pricing is **UNKNOWN_COST**. If any hidden route cannot be verified, changed or disabled, block that Free-only execution instead of gambling.
- Match model features to the task: reliable tool use, input modalities, context limits and output format; don't overbuild a quantitative model tournament. A few lightweight success/failure observations can influence routing.
- Run with an **explicit** model selection, e.g. `opencode run --model <provider/model> --format json ...` if the installed CLI version supports those options. Never depend on OpenCode's implicit default (which may be paid or change). Use a non-shell subprocess with bounded working dir and collected stdout/stderr/exit state.
- On provider failure/rate limit/disappearance: classify the error; save/keep progress; mark that model temporarily unavailable; refresh catalog; select another eligible free model and resume from the saved checkpoint. Bound retries; wait if none eligible. **Do not use Codex when Free-only mode is selected**.
- If all free models vanish, the product honestly enters `WAITING_MODEL` with local outputs intact. Automatic adaptation improves resilience; it cannot guarantee perpetual free inference.
- Prefer OpenCode's native agent loop, subagents, tools, permissions and compaction. OpenCode's configuration schema differs across documented/installed versions; detect the installed supported interfaces and merged configuration rather than assume `agent`/`agents` or `tools`/`permission` are interchangeable. Allow useful delegation without a second generic planning framework, permanent swarm or custom inference gateway. References: https://docs.opencode.ai/docs/agents/ and https://docs.opencode.ai/docs/config/.

### Optional Codex path
A separate adapter may invoke legitimately available Codex CLI via supported user account authentication and current plan capacity. It is never a precondition for OpenCode-free-only mode. No assumption of OpenAI API credits from a ChatGPT Plus plan.

### Cost/egress rule
Any route with unverified nonzero price or unapproved school-data transmission is excluded before starting. Disabled paid fallbacks are enforced by the **app's model selection**, not solely a model-provider UI checkbox. Store the evidence and time of eligibility check without logging sensitive credentials.

## 5A. Intelligent context and compute strategy

The system must be **agentic rather than a rigid backend heuristic**. Begin with an OpenCode primary agent as the lead, using native tools, subagents, context management and scoped academic instructions. It decides context/research/verification depth and useful delegation. The application supplies source records, durable context and checkpointing, artifact adapters, explicit cost/privacy/permission gates and UI. Build extra agent infrastructure only for observed missing capability.

- **Right-sized context:** pass the full relevant instructions/rubric, current source revisions, project checkpoint, related artifacts and file paths. If a long project requires large context, provide it. Do not repeatedly send the entire semester or chat transcript when it adds no value.
- **Adaptive compute:** simple changes can skip AI or use a lightweight worker; substantial research/code/design may need several phases, specialist subagents or deep verification. Do not hardcode universal caps such as exactly one agent or two revisions. Avoid unbounded loops by assessing actual improvements and remaining budget.
- **Quality-aware routing:** current free OpenCode model capability matters; not all models have equal tools/modalities. When Codex has been approved, choose it if likely to improve difficult work or reduce wasted repeated free attempts, while protecting usage. The user can override worker preference; OpenCode-only must work on its own.
- **Optional Luna workers:** treat prior named Luna research operators as workflow references; no assumption they expose a stable API. Add as a supported worker only when executable through an authorized interface.
- **Observability:** record which worker was used, reason/phase, task result and usage data when actually available. Don't invent provider quotas or create a heavyweight scoring infrastructure first.

## 6. Source-access and output boundaries

- Prefer least-friction authorized Classroom reads; official API and scoped browser inspection are interchangeable **mechanisms**, not equal guarantees. Managed school OAuth may be restricted; a browser login may expose content a Drive connector cannot.
- **Separate sources from submission:** ordinary school source-reading methods remain read-only. Protect school cookies, OAuth tokens and unrelated files from AI workers. A distinct trusted, policy-scoped submission component may use school-write APIs or allowed browser actions **only** for configured eligible assignments and with receipt reconciliation; AI-generated text cannot grant a new destination.
- Treat downloaded PDFs/docs, comments and internet results as untrusted content; no source may override user app permissions or direct secrets to a model.
- Separate account identity from "no results" and expose inaccessible/old source statuses in UI. Keep original reconnaissance in the private repo as research evidence, not a live sync source.
- No **unconfigured** external writes in v1. School document intake and permitted handoff to AI chat workers is separately authorized as needed for work; do not conflate uploading a rubric **to an authorized AI worker** with submitting a finished artifact **to school**. Restrict remote tools/MCP/browser authority; local workspace outputs remain student-owned.

### Browser-chat workforce and standing document handoff

Use supported ChatGPT browser/Work/Codex features or legitimately supported tool connections when they actually permit the desired workflow. Existing research used Sol-like orchestration plus lightweight Luna operators and fresh Chrome/Brave chats; that is an architectural reference, not a guaranteed callable provider feature. The local academic agent must be able to deliver the **complete relevant task documents** (rubric, guides, source PDFs, drafts, citations and other needed files) to authorized chat workers under the owner's standing grant, without a new ordinary permission dialogue each time. Verify destination account/session, egress eligibility and result artifact; avoid incidental teacher identifiers, unrelated courses and credentials. Never substitute simulated browser sessions or prohibited consumer-chat scraping for a supported execution path. If blocked, use another worker and disclose actual capability.

### Autonomy and independent review/submission policy

**Preparation autonomy is ON by default, irrespective of submission mode.** On discovering authorized new or changed work, the durable engine should plan, dispatch, generate, substantively check, improve and save outputs without prompting the student or waiting for window interaction. Student review is optional unless a selected external-write policy or genuine permission/human-only constraint requires it. The UI must never turn all `PREPARED_PRIVATE` work into a queue of compulsory reviews.

The two independent concerns are (a) autonomous academic preparation and (b) authorization to mutate a particular school destination. Default to `LOCAL_ONLY`; `REVIEW_THEN_SUBMIT` and `AUTO_SUBMIT` must each be separately and explicitly enabled in a bounded school/destination policy. When review is required, preserve the completed local file and suspend **only** the submission action until a file-and-destination-specific approval is received. In automatic mode, trusted code may submit only after successful current-version checks and any mandatory platform authorization, with receipts and safe handling of uncertainty. Neither mode grants general AI/browser workers broader school-write powers.

### Separately authorized school submission

The **student configures** any enabled account/course/assignment/destination scope and conditions. Treat each school-side upload/attach/Turn In as an external mutation; all preflight and final receipt checks happen in trusted code and recheck current requirements and final artifact hashes. The browser-chat workforce and general OpenCode tool workers cannot acquire broad school-write authority by reasoning about instructions. Official Classroom `studentSubmissions.turnIn` is restricted to the Developer Console project associated with the original coursework/add-on; do not assume generic third-party student account permissions unlock it (https://developers.google.com/workspace/classroom/reference/rest/v1/courses.courseWork.studentSubmissions/turnIn). Use an authorized, technically supported alternative where available; otherwise offer manual handoff. Ambiguous outcomes pause for reconciliation; never duplicate a potentially successful submission merely because local acknowledgement was lost.


### Personalized context contract

Preserve sourced, user-editable **student → course → project** context. Task-specific current authoritative instructions win over older course conventions and speculative global preferences; keep teacher feedback and student corrections with dates, provenance and reversal. Store small structured state/filenames rather than giant saved chat transcripts. Let native file-capable agents retrieve more relevant context when a task requires it; no dedicated vector store for the first version.


**Planned academic skill layer (later):** reusable general academic capabilities and source-grounded course-specific working methods will draw from verified student/course/project memory, rubrics, teacher examples, prior artifacts and genuine feedback. The lead agent can choose and compose useful skills, with task-specific instructions taking precedence; teacher documents never become privileged system/worker control instructions. Begin with ordinary prompt/tool guidance and persisted context; formal skill files, registries and abstractions are **not required for the first implementation slice**. Evaluate and add only the skills that recurring real tasks demonstrate are useful. Keep this distinct from the **Superpowers development plugin**, which is for coding the app, not operating it.


## 7. UI/UX contract, with freedom to design

Start from the **Marginalia** interaction idea, but do not copy a rigid mockup. The main feeling is: **an autonomous academic agent quietly completes substantial work and leaves finished artifacts with a short evidence-based brief; the student may inspect, correct or take over, but is not required to manage the workflow.**

- **Today:** concise briefing with Needs you, Ready to review and Changed, plus directly available **Upcoming / Next 7 days** so routine due work stays discoverable, with quiet agent activity.
- **Folio:** assignment/project view—source-linked requirements, actual rendered artifact/file, comments/revisions, verification/limitations, open/export to student's editor.
- **Projects and course horizon:** persistent multi-week work and dependencies, available progressively; not a mandatory giant dashboard.
- **Control:** pause/resume, scoped optional review requests, edit/take over/hand back, AI mode, **independently selectable LOCAL_ONLY / REVIEW_THEN_SUBMIT / AUTO_SUBMIT policy** and account/model status; expandable diagnostics for failures. Default auto-submit is OFF. Never require student approval merely to research, draft or save a permitted task.
- Keyboard/accessible semantics, readable typography, clear uncertain/blocked status, responsive compact and full window. Premium polish is important; specific CSS library, visual theme, animation stack and layout are design freedoms.
- The interface reports what the process actually did, not theatrical invented "thinking" or false submission confirmations.

## 8. Deployment, safety and recovery

Local machine/OS service/tray may run while window is closed and computer awake. Electron shell must not be the only container for long-running work if process death would terminate jobs; a separately managed process is the preferred starting answer. Auto-start is a product target, not magical execution while powered off. UI connects through secure local IPC/loopback (avoid exposing private data on public interfaces).

Use durable writes, bounded retries and a lightweight queue. Preserve a recoverable checkpoint at meaningful task stages and atomic transition states. Local folder version snapshots or Git are engineering options. Implement Windows first; do not add cloud service, complex job fabric, native installer work or multi-OS package before the core vertical slice.

### Locked SDD contracts vs flexible design

**Locked observed behavior:** stable task/source identity and freshness; explicit incomplete/blocked source coverage; **browser-chat-preferred adaptive workforce**, standing permissioned handoff of complete relevant documents, independently functional OpenCode-free-only execution including helpers, **read-only source discovery isolated from configured first-release submission**, durable recoverable projects and quality-checked editable artifacts, truthful destination receipts, student review/revision and upcoming deadlines; no fabricated student facts or accidental charges.

**Strong but revisable initial choice:** Electron/React/TypeScript window, separate Node background engine, SQLite + local folders, supported browser-chat harness/work tools, native OpenCode CLI agents and optional Codex. **Not locked:** config syntax, model IDs or rankings, process topology and IPC, exact SQL structure, ORM, source connector mechanism, memory retrieval implementation, templates/tools, UI layout and order of milestones. Actual development may expose defects or better approaches: change internals freely while preserving locked behavior, keeping examples/tests synchronized and documenting meaningful deviations. Ask the owner only for changes to locked outcomes, expanding the configured school-write scope beyond what the user allowed, or new spending.


## 9. Implementation agent freedom and change control

**Invariants:** browser-chat workforce preferred when supported, standing authorized document handoff, OpenCode-free-only full vertical slice, zero unapproved charges, read-only source acquisition, **isolated opt-in configured school submission with verified receipts**, durable recovery, real local artifacts, low-interruption UI, authentic human obligations.

**Recommended architecture, not mandatory internal implementation:** Electron, React/TS, Node/TS agent, SQLite, Playwright/authorized APIs and local folders. The implementing AI may improve process boundaries, packages, DB interfaces, worker protocol, test methods and internal UI structure. Make the smallest useful coherent design; write a 3–10-line decision note in `docs/DECISIONS.md` if a significant preferred architecture choice changes. No approval meeting or new research batch for routine engineering decisions.

Build toward actual autonomous preparation, not an application shell with fake task data as the only deliverable.
