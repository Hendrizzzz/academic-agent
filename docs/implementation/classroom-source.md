# Classroom API Read-Only Source Adapter (M3)

Implemented under `apps/agent/src/sources/classroom/` for Milestone M3 read-only Google Classroom discovery.

## Scope and trust boundary

- **Read-only by construction:** `ClassroomSourceAdapter` exposes only `probe()` and `scan()`, and only issues `GET` requests to `https://classroom.googleapis.com/v1/...`.
- **No token handling:** The adapter never reads, stores, refreshes, or logs OAuth tokens. The trusted auth boundary injects `ClassroomReadFetch`, attaches credentials only for `https://classroom.googleapis.com/v1/...`, and handles OAuth token refresh or revocation outside this module.
- **No external URL chasing:** Links inside Classroom payloads (`alternateLink`, Drive links, external `material.link.url`, Forms) are sanitized (`http:`/`https:` without embedded credentials) and recorded as metadata only. The adapter never fetches them.
- **Fail-closed identity:** `userProfiles/me` is checked before listing courses. Wrong accounts (`ACCOUNT_MISMATCH`), expired/revoked credentials (`401` -> `NEEDS_AUTH`), and unverified identities (`IDENTITY_UNVERIFIED`) block the scan rather than returning an empty "all clear" result.

## Verified official Google Classroom REST API v1 endpoints

| Surface | HTTP Endpoint | Query Parameters Used | JSON List Key | Read-Only OAuth Scope |
|---|---|---|---|---|
| `user_profile` | `GET /v1/userProfiles/me` | — | *(object)* | `https://www.googleapis.com/auth/classroom.rosters.readonly` (+ `https://www.googleapis.com/auth/classroom.profile.emails` for `emailAddress`) |
| `courses` | `GET /v1/courses` | `studentId=me`, `courseStates[]` (default `ACTIVE`), `pageSize`, `pageToken` | `courses` | `https://www.googleapis.com/auth/classroom.courses.readonly` |
| `course_work` | `GET /v1/courses/{courseId}/courseWork` | `courseWorkStates[]` (default `PUBLISHED`), `orderBy=updateTime desc`, `pageSize`, `pageToken` | `courseWork` | `https://www.googleapis.com/auth/classroom.coursework.me.readonly` |
| `announcements` (Stream) | `GET /v1/courses/{courseId}/announcements` | `announcementStates[]` (default `PUBLISHED`), `orderBy=updateTime desc`, `pageSize`, `pageToken` | `announcements` | `https://www.googleapis.com/auth/classroom.announcements.readonly` |
| `course_work_materials` | `GET /v1/courses/{courseId}/courseWorkMaterials` | `courseWorkMaterialStates[]` (default `PUBLISHED`), `orderBy=updateTime desc`, `pageSize`, `pageToken` | `courseWorkMaterial` | `https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly` |

Path segments such as `{courseId}` are encoded with `encodeURIComponent` before URL construction. Empty Google API responses (`{}` with the list key omitted) on HTTP `200` with no `nextPageToken` are treated as valid empty lists; non-array list values fail with `INVALID_RESPONSE`.

## Honest missing coverage

Even when `status === 'COMPLETE'` and `apiCoverageComplete === true`, `fullSourceCoverageComplete` is always `false` for this adapter and `missingCoverage` always reports what the REST API did not or cannot inspect:

| Surface | Status | Reason | Meaning |
|---|---|---|---|
| `comments` | `BLOCKED` | `API_UNAVAILABLE` | Google Classroom REST API v1 has no coursework or announcement comment resource (neither class nor private comments). Assignment/announcement responses never imply comments were checked. |
| `attachment_contents` | `NOT_CHECKED` | `EXTERNAL_FETCH_REQUIRED` | Classroom API returns `Material` metadata (`driveFile`, `youtubeVideo`, `link`, `form`) only; downloading and extracting Drive PDFs/docs/links happens in a separate authorized step. |
| `rubrics` | `NOT_CHECKED` | `DISABLED_BY_CONFIG` | Structured rubrics endpoint (`courses.courseWork.rubrics.list`) is not queried by this adapter; attached rubric files remain in `materials`. |
| `student_submissions` | `NOT_CHECKED` | `DISABLED_BY_CONFIG` | Submission state is not queried by this adapter; never infer submitted state from coursework listings. |

Any per-course or per-surface error (`401`, `403`, `404`, `429`, `5xx`, network error, timeout, abort, invalid JSON, pagination loop, or `maxPagesPerSurface` cap while `nextPageToken` remains) preserves already-fetched items, marks that surface `PARTIAL` or `BLOCKED` with `pagination.complete = false`, and sets `apiCoverageComplete = false`. A mid-scan `401` (`NEEDS_AUTH`) or `ABORTED` stops further requests immediately while marking unvisited surfaces `BLOCKED`.

## Due dates, materials, and provenance

- **Due dates (`normalizeDueDate`):** Google Classroom `dueDate` and `dueTime` are UTC.
  - `dueDate` + `dueTime` -> `{ instant: '<ISO-8601 UTC>', dateOnly: null, timeZone: 'UTC', malformed: false }`
  - `dueDate` only -> `{ instant: null, dateOnly: 'YYYY-MM-DD', timeZone: 'UTC', malformed: false, note: 'DUE_DATE_ONLY_NO_TIME' }`
  - Neither -> `{ instant: null, dateOnly: null, timeZone: null, malformed: false }`
  - Invalid calendar date (e.g., Feb 30), out-of-range time, or `dueTime` without `dueDate` -> `malformed: true`, `instant: null`, `dateOnly: null` (no silent date rollover).
- **Materials (`normalizeMaterials`):** Normalizes `driveFile` (including `shareMode`), `youtubeVideo`, `link`, `form`, and unrecognized future variants (`kind: 'unknown'`, `contentAvailability: 'UNSUPPORTED'`).
- **Provenance & `SourceObservation`:** Every normalized record carries `provenance` (`provider: 'google_classroom_api_v1'`, `verifiedAccountId`, `courseId`, `surface`, `nativeId`, `endpoint`, `url`, `observedAt`, `creationTime`, `updateTime`, `pageIndex`, and deterministic canonical JSON `contentSha256`). `scan().observations` projects each record to the shared `SourceObservation` shape in `packages/contracts/src/records.ts` alongside its canonical `snapshotJson` for M3-02 persistence and unchanged-poll detection.

## Integration example (engine side)

```ts
import {
  CLASSROOM_API_BASE,
  createClassroomSourceAdapter,
  type ClassroomReadFetch,
} from '../sources/classroom/index.ts';

// Supplied by the trusted auth boundary (reads DPAPI-backed token, handles refresh, enforces GET-only).
function createAuthorizedClassroomFetch(getAccessToken: () => Promise<string>): ClassroomReadFetch {
  return async ({ url, method, signal }) => {
    if (method !== 'GET' || !url.startsWith(`${CLASSROOM_API_BASE}/`)) {
      throw new Error('CLASSROOM_READ_ONLY_VIOLATION');
    }
    const token = await getAccessToken();
    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      redirect: 'error',
      signal,
    });
    return { status: res.status, headers: res.headers, body: await res.text() };
  };
}

const reader = createClassroomSourceAdapter({
  fetch: createAuthorizedClassroomFetch(getReadOnlyAccessToken),
  expectedAccount: { id: profile.expectedGoogleUserId, email: profile.expectedGoogleEmail },
  // Optional fallback ONLY when classroom.rosters.readonly is not granted (403 on userProfiles/me);
  // never overrides 401 NEEDS_AUTH or ACCOUNT_MISMATCH:
  verifiedAccountContext: oauthIdTokenIdentity,
});

const probe = await reader.probe();
if (!probe.ok) {
  // Map probe.reason === 'NEEDS_AUTH' -> WAITING_SOURCE(NEEDS_AUTH); preserve prior local work.
}
const scan = await reader.scan();
// Persist scan.observations (using store.ingestObservation after writing snapshotJson),
// persist scan.coverage / scan.missingCoverage, and never mark all-clear if !scan.apiCoverageComplete.
```

## Verification (synthetic fixtures only)

No live school authentication or network calls were performed. Verified deterministically with synthetic fixtures:

- `node --test tests/unit/classroom-source.test.ts tests/unit/classroom-source-edge-cases.test.ts` (17/17 passing)
- `npx tsc --noEmit` (exit 0)

## Storage integration

[Sync](../../apps/agent/src/sources/classroom/sync.ts) takes a trusted account ID and
read capability. It persists verified snapshots, account-scoped coverage and revision
history. Published assignments appear in Today and Folio as waiting for source materials.
Announcements are preserved as evidence. A missing item on a partial scan never deletes
existing work. The integration test exercises repeated scans, account mismatch, a changed
assignment and reopening SQLite. Live OAuth enrollment, attachment retrieval and semantic
interpretation of Stream posts remain open. The desktop does not perform a live scan.
