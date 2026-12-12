import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLASSROOM_API_BASE,
  CLASSROOM_READONLY_SCOPES,
  createClassroomSourceAdapter,
  normalizeDueDate,
  normalizeMaterials,
  type ClassroomReadFetch,
  type ClassroomReadRequest,
  type ClassroomReadResponse,
} from '../../apps/agent/src/sources/classroom/index.ts';

interface RouteHandlerResult {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}

function createFixtureFetch(
  routes: Record<string, RouteHandlerResult | ((req: ClassroomReadRequest) => RouteHandlerResult | Promise<RouteHandlerResult>)>,
) {
  const requests: ClassroomReadRequest[] = [];
  const fetch: ClassroomReadFetch = async (request) => {
    requests.push(request);
    assert.equal(request.method, 'GET', 'Classroom adapter must only issue GET requests');
    assert.ok(
      request.url.startsWith(`${CLASSROOM_API_BASE}/`),
      `Classroom adapter must only request official API base, got: ${request.url}`,
    );
    const key = request.url.slice(CLASSROOM_API_BASE.length);
    const handler = routes[key];
    if (!handler) {
      return {
        status: 404,
        body: JSON.stringify({ error: { code: 404, message: `No fixture for ${key}`, status: 'NOT_FOUND' } }),
      };
    }
    const result = typeof handler === 'function' ? await handler(request) : handler;
    return {
      status: result.status,
      headers: result.headers,
      body: typeof result.body === 'string' ? result.body : JSON.stringify(result.body),
    } satisfies ClassroomReadResponse;
  };
  return { fetch, requests };
}

const FIXED_NOW = () => new Date('2026-10-15T08:00:00.000Z');

test('read-only-surface-and-scopes-expose-no-write-methods', () => {
  const { fetch } = createFixtureFetch({});
  const adapter = createClassroomSourceAdapter({ fetch, now: FIXED_NOW });

  assert.equal(typeof adapter.probe, 'function');
  assert.equal(typeof adapter.scan, 'function');
  for (const forbidden of ['submit', 'turnIn', 'create', 'update', 'patch', 'delete', 'postComment', 'write']) {
    assert.equal(forbidden in adapter, false, `Adapter must not expose write method ${forbidden}`);
  }
  for (const scope of Object.values(CLASSROOM_READONLY_SCOPES)) {
    assert.ok(
      scope.endsWith('.readonly') || scope === 'https://www.googleapis.com/auth/classroom.profile.emails',
      `Scope must be read-only: ${scope}`,
    );
  }
});

test('paginated-student-courses-coursework-announcements-and-materials-with-provenance', async () => {
  const { fetch, requests } = createFixtureFetch({
    '/userProfiles/me': {
      status: 200,
      body: {
        id: 'student-101',
        emailAddress: 'alex.rivera@example.edu',
        name: { givenName: 'Alex', familyName: 'Rivera', fullName: 'Alex Rivera' },
      },
    },
    '/courses?studentId=me&courseStates=ACTIVE&pageSize=100': {
      status: 200,
      body: {
        courses: [
          {
            id: 'course-bio-1',
            name: 'Biology 101',
            section: 'Sec A',
            courseState: 'ACTIVE',
            alternateLink: 'https://classroom.google.com/c/Y291cnNlLWJpby0x',
            creationTime: '2026-08-01T00:00:00Z',
            updateTime: '2026-09-01T12:00:00Z',
          },
        ],
        nextPageToken: 'courses-p2',
      },
    },
    '/courses?studentId=me&courseStates=ACTIVE&pageSize=100&pageToken=courses-p2': {
      status: 200,
      body: {
        courses: [
          {
            id: 'course-hist-2',
            name: 'World History',
            courseState: 'ACTIVE',
            alternateLink: 'https://classroom.google.com/c/Y291cnNlLWhpc3QtMg',
          },
        ],
      },
    },
    '/courses/course-bio-1/courseWork?courseWorkStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': {
      status: 200,
      body: {
        courseWork: [
          {
            id: 'cw-1',
            courseId: 'course-bio-1',
            title: 'Lab Report 1',
            description: 'Compare cell respiration results.',
            workType: 'ASSIGNMENT',
            state: 'PUBLISHED',
            maxPoints: 50,
            alternateLink: 'https://classroom.google.com/c/bio/a/cw1/details',
            creationTime: '2026-10-01T09:00:00Z',
            updateTime: '2026-10-02T10:30:00Z',
            dueDate: { year: 2026, month: 10, day: 20 },
            dueTime: { hours: 23, minutes: 59 },
            materials: [
              {
                driveFile: {
                  driveFile: {
                    id: 'drv-rubric-1',
                    title: 'Lab Rubric.pdf',
                    alternateLink: 'https://drive.google.com/file/d/drv-rubric-1/view',
                  },
                  shareMode: 'VIEW',
                },
              },
              {
                link: {
                  url: 'https://example.org/respiration-guide',
                  title: 'Respiration Reference',
                },
              },
              {
                youtubeVideo: {
                  id: 'yt-123',
                  title: 'Lab Walkthrough',
                  alternateLink: 'https://www.youtube.com/watch?v=yt-123',
                },
              },
              {
                form: {
                  formUrl: 'https://docs.google.com/forms/d/e/form-1/viewform',
                  responseUrl: 'https://docs.google.com/forms/d/e/form-1/edit',
                  title: 'Pre-lab Check',
                },
              },
            ],
          },
        ],
        nextPageToken: 'cw-bio-p2',
      },
    },
    '/courses/course-bio-1/courseWork?courseWorkStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100&pageToken=cw-bio-p2': {
      status: 200,
      body: {
        courseWork: [
          {
            id: 'cw-2',
            courseId: 'course-bio-1',
            title: 'Quiz Reflection',
            workType: 'SHORT_ANSWER_QUESTION',
            state: 'PUBLISHED',
            alternateLink: 'https://classroom.google.com/c/bio/sa/cw2/details',
            dueDate: { year: 2026, month: 10, day: 25 },
          },
        ],
      },
    },
    '/courses/course-bio-1/announcements?announcementStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': {
      status: 200,
      body: {
        announcements: [
          {
            id: 'ann-1',
            courseId: 'course-bio-1',
            text: 'Remember to include error bars in Lab Report 1 and submit essay draft by Friday.',
            state: 'PUBLISHED',
            alternateLink: 'https://classroom.google.com/c/bio/p/ann1',
            creationTime: '2026-10-10T07:00:00Z',
            updateTime: '2026-10-10T07:05:00Z',
          },
        ],
        nextPageToken: 'ann-bio-p2',
      },
    },
    '/courses/course-bio-1/announcements?announcementStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100&pageToken=ann-bio-p2': {
      status: 200,
      body: {
        announcements: [
          {
            id: 'ann-2',
            courseId: 'course-bio-1',
            text: 'Lab safety reminder.',
            state: 'PUBLISHED',
          },
        ],
      },
    },
    '/courses/course-bio-1/courseWorkMaterials?courseWorkMaterialStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': {
      status: 200,
      body: {
        courseWorkMaterial: [
          {
            id: 'mat-1',
            courseId: 'course-bio-1',
            title: 'Course Syllabus & Project Milestones',
            description: 'See page 4 for milestone dates.',
            state: 'PUBLISHED',
            alternateLink: 'https://classroom.google.com/c/bio/m/mat1/details',
            updateTime: '2026-08-15T06:00:00Z',
            materials: [
              {
                driveFile: {
                  driveFile: {
                    id: 'drv-syllabus',
                    title: 'Syllabus.pdf',
                    alternateLink: 'https://drive.google.com/file/d/drv-syllabus/view',
                  },
                  shareMode: 'VIEW',
                },
              },
            ],
          },
        ],
      },
    },
    // Empty responses from Google Classroom API often omit the list property altogether (`{}`).
    '/courses/course-hist-2/courseWork?courseWorkStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': {
      status: 200,
      body: {},
    },
    '/courses/course-hist-2/announcements?announcementStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': {
      status: 200,
      body: {},
    },
    '/courses/course-hist-2/courseWorkMaterials?courseWorkMaterialStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': {
      status: 200,
      body: {},
    },
  });

  const adapter = createClassroomSourceAdapter({
    fetch,
    expectedAccount: { id: 'student-101', email: 'ALEX.RIVERA@example.edu' },
    now: FIXED_NOW,
  });

  const result = await adapter.scan();

  assert.equal(result.status, 'COMPLETE');
  assert.equal(result.reason, 'OK');
  assert.equal(result.apiCoverageComplete, true);
  assert.equal(result.fullSourceCoverageComplete, false, 'REST API alone never has full coverage (comments unavailable)');
  assert.equal(result.account?.accountId, 'student-101');
  assert.equal(result.account?.email, 'alex.rivera@example.edu');
  assert.equal(result.account?.verificationSource, 'classroom_user_profile');

  assert.equal(result.courses.length, 2);
  assert.deepEqual(
    result.courses.map((c) => c.id),
    ['course-bio-1', 'course-hist-2'],
  );
  assert.equal(result.courses[0].provenance.pageIndex, 0);
  assert.equal(result.courses[1].provenance.pageIndex, 1);

  assert.equal(result.courseWork.length, 2);
  assert.equal(result.courseWork[0].id, 'cw-1');
  assert.equal(result.courseWork[0].due.instant, '2026-10-20T23:59:00.000Z');
  assert.equal(result.courseWork[0].due.dateOnly, null);
  assert.equal(result.courseWork[0].due.timeZone, 'UTC');
  assert.equal(result.courseWork[0].materials.length, 4);
  assert.equal(result.courseWork[0].materials[0].kind, 'driveFile');
  assert.equal(result.courseWork[0].materials[0].contentAvailability, 'EXTERNAL_FETCH_REQUIRED');
  assert.equal(result.courseWork[1].due.instant, null);
  assert.equal(result.courseWork[1].due.dateOnly, '2026-10-25');
  assert.equal(result.courseWork[1].due.timeZone, 'UTC');

  assert.equal(result.announcements.length, 2);
  assert.equal(result.announcements[0].provenance.surface, 'announcements');
  assert.equal(result.announcements[1].provenance.pageIndex, 1);

  assert.equal(result.courseWorkMaterials.length, 1);
  assert.equal(result.courseWorkMaterials[0].id, 'mat-1');
  assert.equal(result.courseWorkMaterials[0].provenance.surface, 'course_work_materials');

  // Honest missing coverage: comments MUST be explicitly BLOCKED(API_UNAVAILABLE) per course.
  const commentGaps = result.missingCoverage.filter((c) => c.surface === 'comments');
  assert.equal(commentGaps.length, 2);
  for (const gap of commentGaps) {
    assert.equal(gap.status, 'BLOCKED');
    assert.equal(gap.reason, 'API_UNAVAILABLE');
  }

  // Attachment contents are explicitly NOT_CHECKED(EXTERNAL_FETCH_REQUIRED).
  const attachmentGaps = result.missingCoverage.filter((c) => c.surface === 'attachment_contents');
  assert.ok(attachmentGaps.length >= 1);
  assert.equal(attachmentGaps[0].status, 'NOT_CHECKED');
  assert.equal(attachmentGaps[0].reason, 'EXTERNAL_FETCH_REQUIRED');

  // Observations map cleanly to the shared SourceObservation contract.
  const cwObs = result.observations.find(
    (o) => o.observation.identity.kind === 'native' && o.observation.identity.nativeId === 'cw-1',
  );
  assert.ok(cwObs);
  assert.equal(cwObs.observation.identity.kind, 'native');
  assert.equal(cwObs.observation.identity.provider, 'google_classroom_api_v1');
  assert.equal(cwObs.observation.identity.verifiedAccountId, 'student-101');
  assert.equal(cwObs.observation.identity.courseId, 'course-bio-1');
  assert.equal(cwObs.observation.identity.surface, 'course_work');
  assert.equal(cwObs.observation.pagination.complete, true);
  assert.match(cwObs.observation.snapshot.sha256, /^[a-f0-9]{64}$/);

  // Ensure external material URLs were never fetched.
  assert.ok(requests.every((r) => r.url.startsWith(`${CLASSROOM_API_BASE}/`)));
});

test('wrong-account-not-empty-fails-closed-on-probe-and-scan', async () => {
  const { fetch, requests } = createFixtureFetch({
    '/userProfiles/me': {
      status: 200,
      body: { id: 'wrong-user-999', emailAddress: 'other@example.edu' },
    },
  });

  const adapter = createClassroomSourceAdapter({
    fetch,
    expectedAccount: { id: 'student-101', email: 'alex.rivera@example.edu' },
    now: FIXED_NOW,
  });

  const probe = await adapter.probe();
  assert.equal(probe.ok, false);
  assert.equal(probe.status, 'BLOCKED');
  assert.equal(probe.reason, 'ACCOUNT_MISMATCH');

  const scan = await adapter.scan();
  assert.equal(scan.status, 'BLOCKED');
  assert.equal(scan.reason, 'ACCOUNT_MISMATCH');
  assert.equal(scan.apiCoverageComplete, false);
  assert.equal(scan.fullSourceCoverageComplete, false);
  assert.equal(scan.courses.length, 0);
  // Courses must never be fetched after an account mismatch!
  assert.equal(requests.filter((r) => r.url.includes('/courses')).length, 0);
});

test('auth-expiry-401-surfaces-needs-auth-not-empty-all-clear', async () => {
  const { fetch } = createFixtureFetch({
    '/userProfiles/me': {
      status: 401,
      body: { error: { code: 401, message: 'Request had invalid authentication credentials.', status: 'UNAUTHENTICATED' } },
    },
  });

  const adapter = createClassroomSourceAdapter({
    fetch,
    // Even if verifiedAccountContext was previously cached, a 401 means auth is invalid!
    verifiedAccountContext: { accountId: 'student-101', email: 'alex.rivera@example.edu' },
    now: FIXED_NOW,
  });

  const probe = await adapter.probe();
  assert.equal(probe.ok, false);
  assert.equal(probe.status, 'NEEDS_AUTH');
  assert.equal(probe.reason, 'NEEDS_AUTH');

  const scan = await adapter.scan();
  assert.equal(scan.status, 'BLOCKED');
  assert.equal(scan.reason, 'NEEDS_AUTH');
  assert.equal(scan.apiCoverageComplete, false);
});

test('user-profile-403-uses-injected-verified-account-or-fails-closed-without-it', async () => {
  const routes = {
    '/userProfiles/me': {
      status: 403,
      body: { error: { code: 403, message: 'Insufficient Permission', status: 'PERMISSION_DENIED' } },
    },
    '/courses?studentId=me&courseStates=ACTIVE&pageSize=100': {
      status: 200,
      body: { courses: [] },
    },
  };

  // Without injected verified account identity -> fail closed!
  const unverifiedAdapter = createClassroomSourceAdapter({
    fetch: createFixtureFetch(routes).fetch,
    now: FIXED_NOW,
  });
  const unverifiedScan = await unverifiedAdapter.scan();
  assert.equal(unverifiedScan.status, 'BLOCKED');
  assert.equal(unverifiedScan.reason, 'IDENTITY_UNVERIFIED');
  assert.equal(unverifiedScan.apiCoverageComplete, false);

  // With injected verified OAuth account context -> allowed, while recording user_profile as BLOCKED(PERMISSION_DENIED).
  const verifiedAdapter = createClassroomSourceAdapter({
    fetch: createFixtureFetch(routes).fetch,
    verifiedAccountContext: { accountId: 'student-101', email: 'alex.rivera@example.edu' },
    expectedAccount: { id: 'student-101', email: 'alex.rivera@example.edu' },
    now: FIXED_NOW,
  });
  const verifiedScan = await verifiedAdapter.scan();
  assert.equal(verifiedScan.status, 'COMPLETE');
  assert.equal(verifiedScan.account?.verificationSource, 'injected_account_context');
  const profileGap = verifiedScan.missingCoverage.find((c) => c.surface === 'user_profile');
  assert.ok(profileGap);
  assert.equal(profileGap.status, 'BLOCKED');
  assert.equal(profileGap.reason, 'PERMISSION_DENIED');
});

test('partial-pagination-failure-retains-page-one-and-never-claims-complete', async () => {
  const { fetch } = createFixtureFetch({
    '/userProfiles/me': {
      status: 200,
      body: { id: 'student-101' },
    },
    '/courses?studentId=me&courseStates=ACTIVE&pageSize=100': {
      status: 200,
      body: {
        courses: [{ id: 'course-1', name: 'Physics', courseState: 'ACTIVE' }],
      },
    },
    '/courses/course-1/courseWork?courseWorkStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': {
      status: 200,
      body: {
        courseWork: [{ id: 'cw-page1', courseId: 'course-1', title: 'Problem Set 1', state: 'PUBLISHED' }],
        nextPageToken: 'tok-2',
      },
    },
    '/courses/course-1/courseWork?courseWorkStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100&pageToken=tok-2': {
      status: 503,
      body: { error: { code: 503, message: 'Service temporarily unavailable', status: 'UNAVAILABLE' } },
    },
    '/courses/course-1/announcements?announcementStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': {
      status: 403,
      body: { error: { code: 403, message: 'Missing announcements readonly scope', status: 'PERMISSION_DENIED' } },
    },
    '/courses/course-1/courseWorkMaterials?courseWorkMaterialStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': {
      status: 200,
      body: {},
    },
  });

  const adapter = createClassroomSourceAdapter({ fetch, now: FIXED_NOW });
  const scan = await adapter.scan();

  assert.equal(scan.status, 'PARTIAL');
  assert.equal(scan.apiCoverageComplete, false);
  assert.equal(scan.courseWork.length, 1, 'Page 1 coursework must be retained');
  assert.equal(scan.courseWork[0].id, 'cw-page1');

  const cwCov = scan.coverage.find((c) => c.courseId === 'course-1' && c.surface === 'course_work');
  assert.ok(cwCov);
  assert.equal(cwCov.status, 'PARTIAL');
  assert.equal(cwCov.reason, 'UPSTREAM_ERROR');
  assert.equal(cwCov.httpStatus, 503);
  assert.equal(cwCov.pagination.complete, false);
  assert.equal(cwCov.pagination.nextPageToken, 'tok-2');

  const annCov = scan.coverage.find((c) => c.courseId === 'course-1' && c.surface === 'announcements');
  assert.ok(annCov);
  assert.equal(annCov.status, 'BLOCKED');
  assert.equal(annCov.reason, 'PERMISSION_DENIED');

  // Observation produced from a partial surface must reflect pagination.complete === false.
  const cwObs = scan.observations.find(
    (o) => o.observation.identity.kind === 'native' && o.observation.identity.nativeId === 'cw-page1',
  );
  assert.ok(cwObs);
  assert.equal(cwObs.observation.pagination.complete, false);
  assert.equal(cwObs.observation.pagination.cursor, 'tok-2');
});

test('pagination-guards-detect-page-limit-and-token-loops', async () => {
  const loopFetch = createFixtureFetch({
    '/userProfiles/me': { status: 200, body: { id: 'student-101' } },
    '/courses?studentId=me&courseStates=ACTIVE&pageSize=100': {
      status: 200,
      body: { courses: [{ id: 'c1', name: 'Math' }], nextPageToken: 'repeat-tok' },
    },
    '/courses?studentId=me&courseStates=ACTIVE&pageSize=100&pageToken=repeat-tok': {
      status: 200,
      body: { courses: [{ id: 'c2', name: 'Chem' }], nextPageToken: 'repeat-tok' },
    },
    '/courses/c1/courseWork?courseWorkStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': { status: 200, body: {} },
    '/courses/c2/courseWork?courseWorkStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': { status: 200, body: {} },
  });

  const loopAdapter = createClassroomSourceAdapter({
    fetch: loopFetch.fetch,
    includeAnnouncements: false,
    includeCourseWorkMaterials: false,
    now: FIXED_NOW,
  });
  const loopScan = await loopAdapter.scan();
  assert.equal(loopScan.status, 'PARTIAL');
  assert.equal(loopScan.apiCoverageComplete, false);
  const coursesCov = loopScan.coverage.find((c) => c.surface === 'courses');
  assert.equal(coursesCov?.status, 'PARTIAL');
  assert.equal(coursesCov?.reason, 'PAGINATION_LOOP');

  // Page limit guard
  const capFetch = createFixtureFetch({
    '/userProfiles/me': { status: 200, body: { id: 'student-101' } },
    '/courses?studentId=me&courseStates=ACTIVE&pageSize=100': {
      status: 200,
      body: { courses: [{ id: 'c1', name: 'Math' }], nextPageToken: 'p2' },
    },
    '/courses/c1/courseWork?courseWorkStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': { status: 200, body: {} },
  });
  const capAdapter = createClassroomSourceAdapter({
    fetch: capFetch.fetch,
    maxPagesPerSurface: 1,
    includeAnnouncements: false,
    includeCourseWorkMaterials: false,
    now: FIXED_NOW,
  });
  const capScan = await capAdapter.scan();
  assert.equal(capScan.status, 'PARTIAL');
  assert.equal(capScan.coverage.find((c) => c.surface === 'courses')?.reason, 'PAGE_LIMIT_REACHED');
  // Disabled surfaces are recorded honestly as NOT_CHECKED(DISABLED_BY_CONFIG).
  const disabledAnn = capScan.missingCoverage.find((c) => c.courseId === 'c1' && c.surface === 'announcements');
  assert.equal(disabledAnn?.status, 'NOT_CHECKED');
  assert.equal(disabledAnn?.reason, 'DISABLED_BY_CONFIG');
});

test('due-date-normalization-handles-utc-date-only-absent-and-malformed-safely', () => {
  const exact = normalizeDueDate({ year: 2026, month: 3, day: 5 }, { hours: 14, minutes: 30, seconds: 15 });
  assert.equal(exact.instant, '2026-03-05T14:30:15.000Z');
  assert.equal(exact.dateOnly, null);
  assert.equal(exact.timeZone, 'UTC');
  assert.equal(exact.malformed, false);

  const midnight = normalizeDueDate({ year: 2026, month: 12, day: 1 }, {});
  assert.equal(midnight.instant, '2026-12-01T00:00:00.000Z');
  assert.equal(midnight.malformed, false);

  const dateOnly = normalizeDueDate({ year: 2026, month: 11, day: 9 }, undefined);
  assert.equal(dateOnly.instant, null);
  assert.equal(dateOnly.dateOnly, '2026-11-09');
  assert.equal(dateOnly.timeZone, 'UTC');
  assert.equal(dateOnly.malformed, false);

  const none = normalizeDueDate(undefined, undefined);
  assert.equal(none.instant, null);
  assert.equal(none.dateOnly, null);
  assert.equal(none.timeZone, null);
  assert.equal(none.malformed, false);

  const badCalendar = normalizeDueDate({ year: 2026, month: 2, day: 30 }, { hours: 12, minutes: 0 });
  assert.equal(badCalendar.instant, null);
  assert.equal(badCalendar.dateOnly, null);
  assert.equal(badCalendar.malformed, true);

  const badTime = normalizeDueDate({ year: 2026, month: 4, day: 10 }, { hours: 25, minutes: 0 });
  assert.equal(badTime.instant, null);
  assert.equal(badTime.malformed, true);

  const timeOnly = normalizeDueDate(undefined, { hours: 10, minutes: 0 });
  assert.equal(timeOnly.instant, null);
  assert.equal(timeOnly.malformed, true);
});

test('materials-sanitization-blocks-unsafe-urls-and-preserves-unknown-variants', () => {
  const materials = normalizeMaterials([
    { link: { url: 'javascript:alert(1)', title: 'Evil Link' } },
    {
      driveFile: {
        driveFile: { id: 'd1', title: 'Notes.pdf', alternateLink: 'file:///C:/secret.txt' },
        shareMode: 'STUDENT_COPY',
      },
    },
    { futureAttachmentType: { id: 'f1' } } as never,
  ]);

  assert.equal(materials.length, 3);
  assert.equal(materials[0].kind, 'link');
  assert.equal(materials[0].url, null);
  assert.equal(materials[1].kind, 'driveFile');
  assert.equal(materials[1].url, null);
  assert.equal(materials[1].shareMode, 'STUDENT_COPY');
  assert.equal(materials[2].kind, 'unknown');
  assert.deepEqual(materials[2].rawKeys, ['futureAttachmentType']);
  assert.equal(materials[2].contentAvailability, 'UNSUPPORTED');
});

test('path-segment-encoding-prevents-course-id-traversal-and-hashes-are-canonical', async () => {
  const { fetch, requests } = createFixtureFetch({
    '/userProfiles/me': { status: 200, body: { id: 'student-101' } },
    '/courses?studentId=me&courseStates=ACTIVE&pageSize=100': {
      status: 200,
      body: { courses: [{ id: '../evil/course', name: 'Weird ID Course', courseState: 'ACTIVE' }] },
    },
    '/courses/..%2Fevil%2Fcourse/courseWork?courseWorkStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': {
      status: 200,
      body: {
        courseWork: [{ title: 'A', id: 'cw-a', courseId: '../evil/course', state: 'PUBLISHED' }],
      },
    },
  });

  const adapter1 = createClassroomSourceAdapter({
    fetch,
    includeAnnouncements: false,
    includeCourseWorkMaterials: false,
    now: FIXED_NOW,
  });
  const scan1 = await adapter1.scan();

  assert.equal(scan1.status, 'COMPLETE');
  assert.equal(scan1.courseWork.length, 1);
  assert.ok(requests.some((r) => r.url.includes('/courses/..%2Fevil%2Fcourse/courseWork')));

  // Reordered JSON keys must produce identical contentSha256 for unchanged-poll detection.
  const { fetch: fetchReordered } = createFixtureFetch({
    '/userProfiles/me': { status: 200, body: { id: 'student-101' } },
    '/courses?studentId=me&courseStates=ACTIVE&pageSize=100': {
      status: 200,
      body: { courses: [{ courseState: 'ACTIVE', name: 'Weird ID Course', id: '../evil/course' }] },
    },
    '/courses/..%2Fevil%2Fcourse/courseWork?courseWorkStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': {
      status: 200,
      body: {
        courseWork: [{ state: 'PUBLISHED', courseId: '../evil/course', id: 'cw-a', title: 'A' }],
      },
    },
  });
  const adapter2 = createClassroomSourceAdapter({
    fetch: fetchReordered,
    includeAnnouncements: false,
    includeCourseWorkMaterials: false,
    now: FIXED_NOW,
  });
  const scan2 = await adapter2.scan();
  assert.equal(scan1.courseWork[0].provenance.contentSha256, scan2.courseWork[0].provenance.contentSha256);
});

test('probe-checks-identity-and-courses-readability-and-reports-unavailable-comments', async () => {
  const { fetch, requests } = createFixtureFetch({
    '/userProfiles/me': {
      status: 200,
      body: { id: 'student-101', emailAddress: 'alex.rivera@example.edu' },
    },
    '/courses?studentId=me&courseStates=ACTIVE&pageSize=1': {
      status: 200,
      body: { courses: [{ id: 'c1', name: 'Bio' }] },
    },
  });

  const adapter = createClassroomSourceAdapter({ fetch, now: FIXED_NOW });
  const probe = await adapter.probe();

  assert.equal(probe.ok, true);
  assert.equal(probe.status, 'READY');
  assert.equal(probe.account?.accountId, 'student-101');
  assert.ok(probe.supportedSurfaces.includes('courses'));
  assert.ok(probe.supportedSurfaces.includes('course_work'));
  assert.ok(probe.supportedSurfaces.includes('announcements'));
  assert.ok(probe.supportedSurfaces.includes('course_work_materials'));
  assert.ok(
    probe.unavailableSurfaces.some((u) => u.surface === 'comments' && u.reason === 'API_UNAVAILABLE'),
  );
  assert.equal(requests.length, 2);
});

test('malformed-json-and-invalid-array-types-return-invalid-response-without-throwing', async () => {
  const { fetch } = createFixtureFetch({
    '/userProfiles/me': { status: 200, body: { id: 'student-101' } },
    '/courses?studentId=me&courseStates=ACTIVE&pageSize=100': {
      status: 200,
      body: { courses: [{ id: 'c1', name: 'Bio' }] },
    },
    '/courses/c1/courseWork?courseWorkStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': {
      status: 200,
      body: '{not-valid-json',
    },
    '/courses/c1/announcements?announcementStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': {
      status: 200,
      body: { announcements: 'not-an-array' },
    },
    '/courses/c1/courseWorkMaterials?courseWorkMaterialStates=PUBLISHED&orderBy=updateTime+desc&pageSize=100': {
      status: 200,
      body: {},
    },
  });

  const adapter = createClassroomSourceAdapter({ fetch, now: FIXED_NOW });
  const scan = await adapter.scan();

  assert.equal(scan.status, 'PARTIAL');
  assert.equal(scan.apiCoverageComplete, false);
  assert.equal(scan.coverage.find((c) => c.courseId === 'c1' && c.surface === 'course_work')?.reason, 'INVALID_RESPONSE');
  assert.equal(scan.coverage.find((c) => c.courseId === 'c1' && c.surface === 'announcements')?.reason, 'INVALID_RESPONSE');
});
