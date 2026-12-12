import { fetchClassroomJson, fetchPaginatedClassroomList } from './http.ts';
import {
  asOptionalString,
  normalizeAnnouncement,
  normalizeCourse,
  normalizeCourseWork,
  normalizeCourseWorkMaterial,
  toNormalizedObservation,
} from './normalize.ts';
import {
  CLASSROOM_READONLY_SCOPES,
  type ClassroomAccountIdentity,
  type ClassroomAnnouncementItem,
  type ClassroomAnnouncementWire,
  type ClassroomCourseRecord,
  type ClassroomCourseState,
  type ClassroomCourseWire,
  type ClassroomCourseWorkMaterialWire,
  type ClassroomCourseWorkWire,
  type ClassroomMaterialPost,
  type ClassroomNormalizedObservation,
  type ClassroomPostState,
  type ClassroomProbeOptions,
  type ClassroomProbeResult,
  type ClassroomScanOptions,
  type ClassroomScanResult,
  type ClassroomSourceOptions,
  type ClassroomSourceReader,
  type ClassroomSurface,
  type ClassroomUserProfileWire,
  type ClassroomWorkItem,
  type CoverageReason,
  type SurfaceCoverage,
} from './types.ts';

const DEFAULT_COURSE_STATES: readonly ClassroomCourseState[] = ['ACTIVE'];
const DEFAULT_POST_STATES: readonly ClassroomPostState[] = ['PUBLISHED'];
const DEFAULT_PAGE_SIZE = 100;
const DEFAULT_MAX_PAGES = 50;

const COMMENTS_UNAVAILABLE_DETAIL =
  'Google Classroom REST API v1 does not expose coursework or announcement comments; use a separately authorized read-only browser path or manual inspection.';
const ATTACHMENT_CONTENTS_DETAIL =
  'Classroom API returns attachment metadata only; Drive files, PDFs, and external links require a separate authorized read/extraction step.';
const RUBRICS_NOT_CHECKED_DETAIL =
  'Structured rubrics endpoint was not queried by this adapter; rubric files attached as materials remain listed in material metadata.';
const SUBMISSIONS_NOT_CHECKED_DETAIL =
  'Student submission status was not queried by this scan; never infer submission state from coursework listings.';

interface IdentityResolution {
  readonly ok: boolean;
  readonly reason: CoverageReason;
  readonly account: ClassroomAccountIdentity | null;
  readonly coverage: SurfaceCoverage;
}

function clampInt(value: number | undefined, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function emailsEqual(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function makeGapCoverage(params: {
  surface: ClassroomSurface;
  scope: 'account' | 'course';
  courseId: string | null;
  status: 'BLOCKED' | 'NOT_CHECKED';
  reason: CoverageReason;
  detail: string;
  observedAt: string;
  requiredScope?: string | null;
}): SurfaceCoverage {
  return {
    surface: params.surface,
    scope: params.scope,
    courseId: params.courseId,
    status: params.status,
    reason: params.reason,
    detail: params.detail,
    observedAt: params.observedAt,
    httpStatus: null,
    pagesFetched: 0,
    itemCount: 0,
    pagination: { complete: false, nextPageToken: null },
    requiredScope: params.requiredScope ?? null,
  };
}

export class ClassroomSourceAdapter implements ClassroomSourceReader {
  private readonly options: ClassroomSourceOptions;
  private readonly courseStates: readonly ClassroomCourseState[];
  private readonly courseWorkStates: readonly ClassroomPostState[];
  private readonly announcementStates: readonly ClassroomPostState[];
  private readonly courseWorkMaterialStates: readonly ClassroomPostState[];
  private readonly includeAnnouncements: boolean;
  private readonly includeCourseWorkMaterials: boolean;
  private readonly pageSize: number;
  private readonly maxPagesPerSurface: number;
  private readonly now: () => Date;

  constructor(options: ClassroomSourceOptions) {
    this.options = options;
    this.courseStates = options.courseStates && options.courseStates.length > 0
      ? [...options.courseStates]
      : DEFAULT_COURSE_STATES;
    this.courseWorkStates = options.courseWorkStates && options.courseWorkStates.length > 0
      ? [...options.courseWorkStates]
      : DEFAULT_POST_STATES;
    this.announcementStates = options.announcementStates && options.announcementStates.length > 0
      ? [...options.announcementStates]
      : DEFAULT_POST_STATES;
    this.courseWorkMaterialStates = options.courseWorkMaterialStates && options.courseWorkMaterialStates.length > 0
      ? [...options.courseWorkMaterialStates]
      : DEFAULT_POST_STATES;
    this.includeAnnouncements = options.includeAnnouncements ?? true;
    this.includeCourseWorkMaterials = options.includeCourseWorkMaterials ?? true;
    this.pageSize = clampInt(options.pageSize, DEFAULT_PAGE_SIZE, 1, 100);
    this.maxPagesPerSurface = clampInt(options.maxPagesPerSurface, DEFAULT_MAX_PAGES, 1, 500);
    this.now = options.now ?? (() => new Date());
  }

  private enabledApiSurfaces(): ClassroomSurface[] {
    const surfaces: ClassroomSurface[] = ['courses', 'course_work'];
    if (this.includeAnnouncements) surfaces.push('announcements');
    if (this.includeCourseWorkMaterials) surfaces.push('course_work_materials');
    return surfaces;
  }

  private verifyExpectedAccount(account: ClassroomAccountIdentity): { ok: boolean; reason: CoverageReason; detail: string | null } {
    const expected = this.options.expectedAccount;
    if (!expected) return { ok: true, reason: 'OK', detail: null };

    if (expected.id && account.accountId !== expected.id) {
      return {
        ok: false,
        reason: 'ACCOUNT_MISMATCH',
        detail: `Verified Classroom account ID "${account.accountId}" did not match expected account ID`,
      };
    }

    if (expected.email) {
      if (!account.email) {
        return {
          ok: false,
          reason: 'IDENTITY_UNVERIFIED',
          detail: 'Expected account email could not be verified because emailAddress was not present',
        };
      }
      if (!emailsEqual(account.email, expected.email)) {
        return {
          ok: false,
          reason: 'ACCOUNT_MISMATCH',
          detail: 'Verified Classroom account email did not match expected account email',
        };
      }
    }

    return { ok: true, reason: 'OK', detail: null };
  }

  private async resolveAccountIdentity(observedAt: string, signal?: AbortSignal): Promise<IdentityResolution> {
    const res = await fetchClassroomJson(this.options.fetch, ['userProfiles', 'me'], [], signal);

    if (res.ok && res.data) {
      const profile = res.data as ClassroomUserProfileWire;
      const accountId = asOptionalString(profile.id);
      if (!accountId) {
        return {
          ok: false,
          reason: 'INVALID_RESPONSE',
          account: null,
          coverage: {
            surface: 'user_profile',
            scope: 'account',
            courseId: null,
            status: 'BLOCKED',
            reason: 'INVALID_RESPONSE',
            detail: 'userProfiles/me response omitted user id',
            observedAt,
            httpStatus: res.httpStatus,
            pagesFetched: 1,
            itemCount: 0,
            pagination: { complete: false, nextPageToken: null },
            requiredScope: CLASSROOM_READONLY_SCOPES.userProfile,
          },
        };
      }

      const injected = this.options.verifiedAccountContext;
      const fallbackEmail = injected && injected.accountId === accountId ? asOptionalString(injected.email) : null;
      const account: ClassroomAccountIdentity = {
        accountId,
        email: asOptionalString(profile.emailAddress) ?? fallbackEmail,
        fullName: asOptionalString(profile.name?.fullName),
        verificationSource: 'classroom_user_profile',
        verifiedAt: observedAt,
      };

      const check = this.verifyExpectedAccount(account);
      if (!check.ok) {
        return {
          ok: false,
          reason: check.reason,
          account,
          coverage: {
            surface: 'user_profile',
            scope: 'account',
            courseId: null,
            status: 'BLOCKED',
            reason: check.reason,
            detail: check.detail,
            observedAt,
            httpStatus: res.httpStatus,
            pagesFetched: 1,
            itemCount: 1,
            pagination: { complete: true, nextPageToken: null },
            requiredScope: CLASSROOM_READONLY_SCOPES.userProfile,
          },
        };
      }

      return {
        ok: true,
        reason: 'OK',
        account,
        coverage: {
          surface: 'user_profile',
          scope: 'account',
          courseId: null,
          status: 'COMPLETE',
          reason: 'OK',
          detail: null,
          observedAt,
          httpStatus: res.httpStatus,
          pagesFetched: 1,
          itemCount: 1,
          pagination: { complete: true, nextPageToken: null },
          requiredScope: CLASSROOM_READONLY_SCOPES.userProfile,
        },
      };
    }

    // 401 / auth failures NEVER fall back to cached account context.
    if (res.reason === 'PERMISSION_DENIED' && this.options.verifiedAccountContext) {
      const injected = this.options.verifiedAccountContext;
      const accountId = asOptionalString(injected.accountId);
      if (accountId) {
        const account: ClassroomAccountIdentity = {
          accountId,
          email: asOptionalString(injected.email),
          fullName: asOptionalString(injected.fullName),
          verificationSource: 'injected_account_context',
          verifiedAt: observedAt,
        };
        const check = this.verifyExpectedAccount(account);
        if (!check.ok) {
          return {
            ok: false,
            reason: check.reason,
            account,
            coverage: {
              surface: 'user_profile',
              scope: 'account',
              courseId: null,
              status: 'BLOCKED',
              reason: check.reason,
              detail: check.detail,
              observedAt,
              httpStatus: res.httpStatus,
              pagesFetched: 0,
              itemCount: 0,
              pagination: { complete: false, nextPageToken: null },
              requiredScope: CLASSROOM_READONLY_SCOPES.userProfile,
            },
          };
        }

        return {
          ok: true,
          reason: 'OK',
          account,
          coverage: {
            surface: 'user_profile',
            scope: 'account',
            courseId: null,
            status: 'BLOCKED',
            reason: 'PERMISSION_DENIED',
            detail: res.detail ?? 'userProfiles/me returned 403; using verified OAuth account context',
            observedAt,
            httpStatus: res.httpStatus,
            pagesFetched: 0,
            itemCount: 0,
            pagination: { complete: false, nextPageToken: null },
            requiredScope: CLASSROOM_READONLY_SCOPES.userProfile,
          },
        };
      }
    }

    const failReason: CoverageReason =
      res.reason === 'PERMISSION_DENIED' ? 'IDENTITY_UNVERIFIED' : res.reason;

    return {
      ok: false,
      reason: failReason,
      account: null,
      coverage: {
        surface: 'user_profile',
        scope: 'account',
        courseId: null,
        status: 'BLOCKED',
        reason: failReason,
        detail: res.detail ?? 'Unable to verify Classroom account identity',
        observedAt,
        httpStatus: res.httpStatus,
        pagesFetched: 0,
        itemCount: 0,
        pagination: { complete: false, nextPageToken: null },
        requiredScope: CLASSROOM_READONLY_SCOPES.userProfile,
      },
    };
  }

  async probe(options?: ClassroomProbeOptions): Promise<ClassroomProbeResult> {
    const checkedAt = this.now().toISOString();
    const unavailableSurfaces: { surface: ClassroomSurface; reason: CoverageReason; detail: string }[] = [
      { surface: 'comments', reason: 'API_UNAVAILABLE', detail: COMMENTS_UNAVAILABLE_DETAIL },
      { surface: 'attachment_contents', reason: 'EXTERNAL_FETCH_REQUIRED', detail: ATTACHMENT_CONTENTS_DETAIL },
    ];

    const identity = await this.resolveAccountIdentity(checkedAt, options?.signal);
    const coverage: SurfaceCoverage[] = [
      identity.coverage,
      makeGapCoverage({
        surface: 'comments',
        scope: 'account',
        courseId: null,
        status: 'BLOCKED',
        reason: 'API_UNAVAILABLE',
        detail: COMMENTS_UNAVAILABLE_DETAIL,
        observedAt: checkedAt,
      }),
      makeGapCoverage({
        surface: 'attachment_contents',
        scope: 'account',
        courseId: null,
        status: 'NOT_CHECKED',
        reason: 'EXTERNAL_FETCH_REQUIRED',
        detail: ATTACHMENT_CONTENTS_DETAIL,
        observedAt: checkedAt,
      }),
    ];

    if (!identity.ok || !identity.account) {
      return {
        ok: false,
        status: identity.reason === 'NEEDS_AUTH' ? 'NEEDS_AUTH' : 'BLOCKED',
        reason: identity.reason,
        account: identity.account,
        supportedSurfaces: [],
        unavailableSurfaces,
        coverage,
        checkedAt,
      };
    }

    const courseProbeQuery: (readonly [string, string])[] = [
      ['studentId', 'me'],
      ...this.courseStates.map((state) => ['courseStates', state] as const),
      ['pageSize', '1'],
    ];
    const coursesRes = await fetchClassroomJson(
      this.options.fetch,
      ['courses'],
      courseProbeQuery,
      options?.signal,
    );

    if (!coursesRes.ok || !coursesRes.data) {
      coverage.push({
        surface: 'courses',
        scope: 'account',
        courseId: null,
        status: 'BLOCKED',
        reason: coursesRes.reason,
        detail: coursesRes.detail,
        observedAt: checkedAt,
        httpStatus: coursesRes.httpStatus,
        pagesFetched: 0,
        itemCount: 0,
        pagination: { complete: false, nextPageToken: null },
        requiredScope: CLASSROOM_READONLY_SCOPES.courses,
      });

      return {
        ok: false,
        status: coursesRes.reason === 'NEEDS_AUTH' ? 'NEEDS_AUTH' : 'BLOCKED',
        reason: coursesRes.reason,
        account: identity.account,
        supportedSurfaces: [],
        unavailableSurfaces,
        coverage,
        checkedAt,
      };
    }

    const rawCourses = coursesRes.data.courses;
    if (rawCourses !== undefined && !Array.isArray(rawCourses)) {
      coverage.push({
        surface: 'courses',
        scope: 'account',
        courseId: null,
        status: 'BLOCKED',
        reason: 'INVALID_RESPONSE',
        detail: 'Expected array or omitted field for "courses"',
        observedAt: checkedAt,
        httpStatus: coursesRes.httpStatus,
        pagesFetched: 0,
        itemCount: 0,
        pagination: { complete: false, nextPageToken: null },
        requiredScope: CLASSROOM_READONLY_SCOPES.courses,
      });
      return {
        ok: false,
        status: 'BLOCKED',
        reason: 'INVALID_RESPONSE',
        account: identity.account,
        supportedSurfaces: [],
        unavailableSurfaces,
        coverage,
        checkedAt,
      };
    }

    const nextToken = typeof coursesRes.data.nextPageToken === 'string' && coursesRes.data.nextPageToken.length > 0
      ? coursesRes.data.nextPageToken
      : null;

    coverage.push({
      surface: 'courses',
      scope: 'account',
      courseId: null,
      status: nextToken ? 'PARTIAL' : 'COMPLETE',
      reason: 'OK',
      detail: 'Read-only probe verified courses.list access',
      observedAt: checkedAt,
      httpStatus: coursesRes.httpStatus,
      pagesFetched: 1,
      itemCount: Array.isArray(rawCourses) ? rawCourses.length : 0,
      pagination: { complete: nextToken === null, nextPageToken: nextToken },
      requiredScope: CLASSROOM_READONLY_SCOPES.courses,
    });

    return {
      ok: true,
      status: identity.coverage.status === 'COMPLETE' ? 'READY' : 'PARTIAL',
      reason: 'OK',
      account: identity.account,
      supportedSurfaces: this.enabledApiSurfaces(),
      unavailableSurfaces,
      coverage,
      checkedAt,
    };
  }

  async scan(options?: ClassroomScanOptions): Promise<ClassroomScanResult> {
    const scannedAt = this.now().toISOString();
    const coverage: SurfaceCoverage[] = [];

    const identity = await this.resolveAccountIdentity(scannedAt, options?.signal);
    coverage.push(identity.coverage);

    if (!identity.ok || !identity.account) {
      coverage.push(
        makeGapCoverage({
          surface: 'comments',
          scope: 'account',
          courseId: null,
          status: 'BLOCKED',
          reason: 'API_UNAVAILABLE',
          detail: COMMENTS_UNAVAILABLE_DETAIL,
          observedAt: scannedAt,
        }),
        makeGapCoverage({
          surface: 'attachment_contents',
          scope: 'account',
          courseId: null,
          status: 'NOT_CHECKED',
          reason: 'EXTERNAL_FETCH_REQUIRED',
          detail: ATTACHMENT_CONTENTS_DETAIL,
          observedAt: scannedAt,
        }),
      );
      return {
        status: 'BLOCKED',
        reason: identity.reason,
        apiCoverageComplete: false,
        fullSourceCoverageComplete: false,
        account: identity.account,
        courses: [],
        courseWork: [],
        announcements: [],
        courseWorkMaterials: [],
        coverage,
        missingCoverage: coverage.filter((c) => c.status !== 'COMPLETE'),
        observations: [],
        scannedAt,
      };
    }

    const verifiedAccountId = identity.account.accountId;

    const courseListRes = await fetchPaginatedClassroomList<ClassroomCourseWire>({
      fetch: this.options.fetch,
      surface: 'courses',
      scope: 'account',
      courseId: null,
      pathSegments: ['courses'],
      baseQuery: [
        ['studentId', 'me'],
        ...this.courseStates.map((state) => ['courseStates', state] as const),
      ],
      arrayKey: 'courses',
      pageSize: this.pageSize,
      maxPages: this.maxPagesPerSurface,
      requiredScope: CLASSROOM_READONLY_SCOPES.courses,
      observedAt: scannedAt,
      signal: options?.signal,
    });
    coverage.push(courseListRes.coverage);

    if (courseListRes.coverage.status === 'BLOCKED') {
      coverage.push(
        makeGapCoverage({
          surface: 'comments',
          scope: 'account',
          courseId: null,
          status: 'BLOCKED',
          reason: 'API_UNAVAILABLE',
          detail: COMMENTS_UNAVAILABLE_DETAIL,
          observedAt: scannedAt,
        }),
        makeGapCoverage({
          surface: 'attachment_contents',
          scope: 'account',
          courseId: null,
          status: 'NOT_CHECKED',
          reason: 'EXTERNAL_FETCH_REQUIRED',
          detail: ATTACHMENT_CONTENTS_DETAIL,
          observedAt: scannedAt,
        }),
      );
      return {
        status: 'BLOCKED',
        reason: courseListRes.coverage.reason,
        apiCoverageComplete: false,
        fullSourceCoverageComplete: false,
        account: identity.account,
        courses: [],
        courseWork: [],
        announcements: [],
        courseWorkMaterials: [],
        coverage,
        missingCoverage: coverage.filter((c) => c.status !== 'COMPLETE'),
        observations: [],
        scannedAt,
      };
    }

    const courses: ClassroomCourseRecord[] = [];
    const seenCourseIds = new Set<string>();
    const observations: ClassroomNormalizedObservation[] = [];

    for (const entry of courseListRes.items) {
      const normalized = normalizeCourse(entry.item, {
        verifiedAccountId,
        endpoint: entry.endpoint,
        observedAt: scannedAt,
        pageIndex: entry.pageIndex,
      });
      if (!normalized || seenCourseIds.has(normalized.record.id)) continue;
      seenCourseIds.add(normalized.record.id);
      courses.push(normalized.record);
      observations.push(
        toNormalizedObservation({
          provenance: normalized.record.provenance,
          snapshotJson: normalized.snapshotJson,
          surfaceCoverage: courseListRes.coverage,
          coverageLabels: ['course_metadata'],
        }),
      );
    }

    const requestedCourseIds = options?.courseIds ? new Set(options.courseIds) : null;
    const coursesToScan = requestedCourseIds
      ? courses.filter((course) => requestedCourseIds.has(course.id))
      : courses;

    let anyEnabledSurfaceIncomplete = courseListRes.coverage.status !== 'COMPLETE';
    let firstFailureReason: CoverageReason = courseListRes.coverage.status === 'COMPLETE'
      ? 'OK'
      : courseListRes.coverage.reason;

    if (requestedCourseIds) {
      for (const wantedId of requestedCourseIds) {
        if (!seenCourseIds.has(wantedId)) {
          anyEnabledSurfaceIncomplete = true;
          if (firstFailureReason === 'OK') firstFailureReason = 'NOT_FOUND';
          coverage.push(
            makeGapCoverage({
              surface: 'courses',
              scope: 'course',
              courseId: wantedId,
              status: 'BLOCKED',
              reason: 'NOT_FOUND',
              detail: 'Requested courseId was not found in verified student course list',
              observedAt: scannedAt,
              requiredScope: CLASSROOM_READONLY_SCOPES.courses,
            }),
          );
        }
      }
    }

    const courseWork: ClassroomWorkItem[] = [];
    const announcements: ClassroomAnnouncementItem[] = [];
    const courseWorkMaterials: ClassroomMaterialPost[] = [];

    if (coursesToScan.length === 0) {
      coverage.push(
        makeGapCoverage({
          surface: 'comments',
          scope: 'account',
          courseId: null,
          status: 'BLOCKED',
          reason: 'API_UNAVAILABLE',
          detail: COMMENTS_UNAVAILABLE_DETAIL,
          observedAt: scannedAt,
        }),
        makeGapCoverage({
          surface: 'attachment_contents',
          scope: 'account',
          courseId: null,
          status: 'NOT_CHECKED',
          reason: 'EXTERNAL_FETCH_REQUIRED',
          detail: ATTACHMENT_CONTENTS_DETAIL,
          observedAt: scannedAt,
        }),
        makeGapCoverage({
          surface: 'rubrics',
          scope: 'account',
          courseId: null,
          status: 'NOT_CHECKED',
          reason: 'DISABLED_BY_CONFIG',
          detail: RUBRICS_NOT_CHECKED_DETAIL,
          observedAt: scannedAt,
        }),
        makeGapCoverage({
          surface: 'student_submissions',
          scope: 'account',
          courseId: null,
          status: 'NOT_CHECKED',
          reason: 'DISABLED_BY_CONFIG',
          detail: SUBMISSIONS_NOT_CHECKED_DETAIL,
          observedAt: scannedAt,
        }),
      );
    }

    let haltReason: 'NEEDS_AUTH' | 'ABORTED' | null = null;

    for (let courseIdx = 0; courseIdx < coursesToScan.length; courseIdx++) {
      const course = coursesToScan[courseIdx];
      const courseId = course.id;

      const recordPerCourseGaps = () => {
        coverage.push(
          makeGapCoverage({
            surface: 'comments',
            scope: 'course',
            courseId,
            status: 'BLOCKED',
            reason: 'API_UNAVAILABLE',
            detail: COMMENTS_UNAVAILABLE_DETAIL,
            observedAt: scannedAt,
          }),
          makeGapCoverage({
            surface: 'attachment_contents',
            scope: 'course',
            courseId,
            status: 'NOT_CHECKED',
            reason: 'EXTERNAL_FETCH_REQUIRED',
            detail: ATTACHMENT_CONTENTS_DETAIL,
            observedAt: scannedAt,
          }),
          makeGapCoverage({
            surface: 'rubrics',
            scope: 'course',
            courseId,
            status: 'NOT_CHECKED',
            reason: 'DISABLED_BY_CONFIG',
            detail: RUBRICS_NOT_CHECKED_DETAIL,
            observedAt: scannedAt,
          }),
          makeGapCoverage({
            surface: 'student_submissions',
            scope: 'course',
            courseId,
            status: 'NOT_CHECKED',
            reason: 'DISABLED_BY_CONFIG',
            detail: SUBMISSIONS_NOT_CHECKED_DETAIL,
            observedAt: scannedAt,
          }),
        );
      };

      if (haltReason !== null) {
        const haltDetail = haltReason === 'NEEDS_AUTH'
          ? 'Skipped after Classroom authentication expired mid-scan'
          : 'Skipped after scan was aborted mid-scan';
        coverage.push(
          makeGapCoverage({
            surface: 'course_work',
            scope: 'course',
            courseId,
            status: 'BLOCKED',
            reason: haltReason,
            detail: haltDetail,
            observedAt: scannedAt,
            requiredScope: CLASSROOM_READONLY_SCOPES.courseWork,
          }),
        );
        if (this.includeAnnouncements) {
          coverage.push(
            makeGapCoverage({
              surface: 'announcements',
              scope: 'course',
              courseId,
              status: 'BLOCKED',
              reason: haltReason,
              detail: haltDetail,
              observedAt: scannedAt,
              requiredScope: CLASSROOM_READONLY_SCOPES.announcements,
            }),
          );
        } else {
          coverage.push(
            makeGapCoverage({
              surface: 'announcements',
              scope: 'course',
              courseId,
              status: 'NOT_CHECKED',
              reason: 'DISABLED_BY_CONFIG',
              detail: 'Announcements scanning was disabled in adapter options',
              observedAt: scannedAt,
              requiredScope: CLASSROOM_READONLY_SCOPES.announcements,
            }),
          );
        }
        if (this.includeCourseWorkMaterials) {
          coverage.push(
            makeGapCoverage({
              surface: 'course_work_materials',
              scope: 'course',
              courseId,
              status: 'BLOCKED',
              reason: haltReason,
              detail: haltDetail,
              observedAt: scannedAt,
              requiredScope: CLASSROOM_READONLY_SCOPES.courseWorkMaterials,
            }),
          );
        } else {
          coverage.push(
            makeGapCoverage({
              surface: 'course_work_materials',
              scope: 'course',
              courseId,
              status: 'NOT_CHECKED',
              reason: 'DISABLED_BY_CONFIG',
              detail: 'CourseWorkMaterials scanning was disabled in adapter options',
              observedAt: scannedAt,
              requiredScope: CLASSROOM_READONLY_SCOPES.courseWorkMaterials,
            }),
          );
        }
        recordPerCourseGaps();
        continue;
      }

      // 1. Coursework (formal assignments & questions)
      const cwRes = await fetchPaginatedClassroomList<ClassroomCourseWorkWire>({
        fetch: this.options.fetch,
        surface: 'course_work',
        scope: 'course',
        courseId,
        pathSegments: ['courses', courseId, 'courseWork'],
        baseQuery: [
          ...this.courseWorkStates.map((state) => ['courseWorkStates', state] as const),
          ['orderBy', 'updateTime desc'],
        ],
        arrayKey: 'courseWork',
        pageSize: this.pageSize,
        maxPages: this.maxPagesPerSurface,
        requiredScope: CLASSROOM_READONLY_SCOPES.courseWork,
        observedAt: scannedAt,
        signal: options?.signal,
      });
      coverage.push(cwRes.coverage);
      if (cwRes.coverage.status !== 'COMPLETE') {
        anyEnabledSurfaceIncomplete = true;
        if (cwRes.coverage.reason === 'NEEDS_AUTH' || cwRes.coverage.reason === 'ABORTED') {
          haltReason = cwRes.coverage.reason;
          firstFailureReason = cwRes.coverage.reason;
        } else if (firstFailureReason === 'OK') {
          firstFailureReason = cwRes.coverage.reason;
        }
      }

      const seenCwIds = new Set<string>();
      for (const entry of cwRes.items) {
        const normalized = normalizeCourseWork(entry.item, {
          verifiedAccountId,
          courseId,
          endpoint: entry.endpoint,
          observedAt: scannedAt,
          pageIndex: entry.pageIndex,
        });
        if (!normalized || seenCwIds.has(normalized.record.id)) continue;
        seenCwIds.add(normalized.record.id);
        courseWork.push(normalized.record);
        observations.push(
          toNormalizedObservation({
            provenance: normalized.record.provenance,
            snapshotJson: normalized.snapshotJson,
            surfaceCoverage: cwRes.coverage,
            coverageLabels: [
              'course_work',
              ...(normalized.record.materials.length > 0 ? ['material_metadata'] : []),
            ],
          }),
        );
      }

      // 2. Announcements (Stream posts)
      if (!this.includeAnnouncements) {
        coverage.push(
          makeGapCoverage({
            surface: 'announcements',
            scope: 'course',
            courseId,
            status: 'NOT_CHECKED',
            reason: 'DISABLED_BY_CONFIG',
            detail: 'Announcements scanning was disabled in adapter options',
            observedAt: scannedAt,
            requiredScope: CLASSROOM_READONLY_SCOPES.announcements,
          }),
        );
      } else if (haltReason !== null) {
        coverage.push(
          makeGapCoverage({
            surface: 'announcements',
            scope: 'course',
            courseId,
            status: 'BLOCKED',
            reason: haltReason,
            detail: haltReason === 'NEEDS_AUTH'
              ? 'Skipped after Classroom authentication expired mid-scan'
              : 'Skipped after scan was aborted mid-scan',
            observedAt: scannedAt,
            requiredScope: CLASSROOM_READONLY_SCOPES.announcements,
          }),
        );
      } else {
        const annRes = await fetchPaginatedClassroomList<ClassroomAnnouncementWire>({
          fetch: this.options.fetch,
          surface: 'announcements',
          scope: 'course',
          courseId,
          pathSegments: ['courses', courseId, 'announcements'],
          baseQuery: [
            ...this.announcementStates.map((state) => ['announcementStates', state] as const),
            ['orderBy', 'updateTime desc'],
          ],
          arrayKey: 'announcements',
          pageSize: this.pageSize,
          maxPages: this.maxPagesPerSurface,
          requiredScope: CLASSROOM_READONLY_SCOPES.announcements,
          observedAt: scannedAt,
          signal: options?.signal,
        });
        coverage.push(annRes.coverage);
        if (annRes.coverage.status !== 'COMPLETE') {
          anyEnabledSurfaceIncomplete = true;
          if (annRes.coverage.reason === 'NEEDS_AUTH' || annRes.coverage.reason === 'ABORTED') {
            haltReason = annRes.coverage.reason;
            firstFailureReason = annRes.coverage.reason;
          } else if (firstFailureReason === 'OK') {
            firstFailureReason = annRes.coverage.reason;
          }
        }

        const seenAnnIds = new Set<string>();
        for (const entry of annRes.items) {
          const normalized = normalizeAnnouncement(entry.item, {
            verifiedAccountId,
            courseId,
            endpoint: entry.endpoint,
            observedAt: scannedAt,
            pageIndex: entry.pageIndex,
          });
          if (!normalized || seenAnnIds.has(normalized.record.id)) continue;
          seenAnnIds.add(normalized.record.id);
          announcements.push(normalized.record);
          observations.push(
            toNormalizedObservation({
              provenance: normalized.record.provenance,
              snapshotJson: normalized.snapshotJson,
              surfaceCoverage: annRes.coverage,
              coverageLabels: [
                'announcements',
                ...(normalized.record.materials.length > 0 ? ['material_metadata'] : []),
              ],
            }),
          );
        }
      }

      // 3. CourseWorkMaterials (Stream / Classwork reference material posts)
      if (!this.includeCourseWorkMaterials) {
        coverage.push(
          makeGapCoverage({
            surface: 'course_work_materials',
            scope: 'course',
            courseId,
            status: 'NOT_CHECKED',
            reason: 'DISABLED_BY_CONFIG',
            detail: 'CourseWorkMaterials scanning was disabled in adapter options',
            observedAt: scannedAt,
            requiredScope: CLASSROOM_READONLY_SCOPES.courseWorkMaterials,
          }),
        );
      } else if (haltReason !== null) {
        coverage.push(
          makeGapCoverage({
            surface: 'course_work_materials',
            scope: 'course',
            courseId,
            status: 'BLOCKED',
            reason: haltReason,
            detail: haltReason === 'NEEDS_AUTH'
              ? 'Skipped after Classroom authentication expired mid-scan'
              : 'Skipped after scan was aborted mid-scan',
            observedAt: scannedAt,
            requiredScope: CLASSROOM_READONLY_SCOPES.courseWorkMaterials,
          }),
        );
      } else {
        const matRes = await fetchPaginatedClassroomList<ClassroomCourseWorkMaterialWire>({
          fetch: this.options.fetch,
          surface: 'course_work_materials',
          scope: 'course',
          courseId,
          pathSegments: ['courses', courseId, 'courseWorkMaterials'],
          baseQuery: [
            ...this.courseWorkMaterialStates.map((state) => ['courseWorkMaterialStates', state] as const),
            ['orderBy', 'updateTime desc'],
          ],
          arrayKey: 'courseWorkMaterial',
          pageSize: this.pageSize,
          maxPages: this.maxPagesPerSurface,
          requiredScope: CLASSROOM_READONLY_SCOPES.courseWorkMaterials,
          observedAt: scannedAt,
          signal: options?.signal,
        });
        coverage.push(matRes.coverage);
        if (matRes.coverage.status !== 'COMPLETE') {
          anyEnabledSurfaceIncomplete = true;
          if (matRes.coverage.reason === 'NEEDS_AUTH' || matRes.coverage.reason === 'ABORTED') {
            haltReason = matRes.coverage.reason;
            firstFailureReason = matRes.coverage.reason;
          } else if (firstFailureReason === 'OK') {
            firstFailureReason = matRes.coverage.reason;
          }
        }

        const seenMatIds = new Set<string>();
        for (const entry of matRes.items) {
          const normalized = normalizeCourseWorkMaterial(entry.item, {
            verifiedAccountId,
            courseId,
            endpoint: entry.endpoint,
            observedAt: scannedAt,
            pageIndex: entry.pageIndex,
          });
          if (!normalized || seenMatIds.has(normalized.record.id)) continue;
          seenMatIds.add(normalized.record.id);
          courseWorkMaterials.push(normalized.record);
          observations.push(
            toNormalizedObservation({
              provenance: normalized.record.provenance,
              snapshotJson: normalized.snapshotJson,
              surfaceCoverage: matRes.coverage,
              coverageLabels: [
                'course_work_materials',
                ...(normalized.record.materials.length > 0 ? ['material_metadata'] : []),
              ],
            }),
          );
        }
      }

      // 4. Honest per-course missing coverage (never imply these were checked!)
      recordPerCourseGaps();
    }

    const status: ClassroomScanResult['status'] = anyEnabledSurfaceIncomplete ? 'PARTIAL' : 'COMPLETE';
    const reason: CoverageReason = anyEnabledSurfaceIncomplete ? firstFailureReason : 'OK';

    return {
      status,
      reason,
      apiCoverageComplete: !anyEnabledSurfaceIncomplete,
      fullSourceCoverageComplete: false,
      account: identity.account,
      courses,
      courseWork,
      announcements,
      courseWorkMaterials,
      coverage,
      missingCoverage: coverage.filter((c) => c.status !== 'COMPLETE'),
      observations,
      scannedAt,
    };
  }
}

export function createClassroomSourceAdapter(options: ClassroomSourceOptions): ClassroomSourceReader {
  return new ClassroomSourceAdapter(options);
}
