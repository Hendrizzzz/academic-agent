import type { SourceObservation } from '../../../../../packages/contracts/src/index.ts';

export const CLASSROOM_PROVIDER_ID = 'google_classroom_api_v1' as const;
export const CLASSROOM_API_ORIGIN = 'https://classroom.googleapis.com' as const;
export const CLASSROOM_API_BASE = 'https://classroom.googleapis.com/v1' as const;

export const CLASSROOM_READONLY_SCOPES = {
  userProfile: 'https://www.googleapis.com/auth/classroom.rosters.readonly',
  userProfileEmail: 'https://www.googleapis.com/auth/classroom.profile.emails',
  courses: 'https://www.googleapis.com/auth/classroom.courses.readonly',
  courseWork: 'https://www.googleapis.com/auth/classroom.coursework.me.readonly',
  announcements: 'https://www.googleapis.com/auth/classroom.announcements.readonly',
  courseWorkMaterials: 'https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly',
} as const;

/**
 * Narrow read-only HTTP transport injected by the trusted auth boundary.
 * The adapter never handles OAuth tokens, refresh logic, or non-GET methods.
 */
export interface ClassroomReadRequest {
  readonly url: string;
  readonly method: 'GET';
  readonly signal?: AbortSignal;
}

export interface ClassroomReadResponse {
  readonly status: number;
  readonly headers?: Readonly<Record<string, string>> | Headers;
  readonly body: string;
}

export type ClassroomReadFetch = (request: ClassroomReadRequest) => Promise<ClassroomReadResponse>;

export type ClassroomCourseState =
  | 'COURSE_STATE_UNSPECIFIED'
  | 'ACTIVE'
  | 'ARCHIVED'
  | 'PROVISIONED'
  | 'DECLINED'
  | 'SUSPENDED';

export type ClassroomPostState =
  | 'COURSE_WORK_STATE_UNSPECIFIED'
  | 'ANNOUNCEMENT_STATE_UNSPECIFIED'
  | 'COURSEWORK_MATERIAL_STATE_UNSPECIFIED'
  | 'PUBLISHED'
  | 'DRAFT'
  | 'DELETED';

export type ClassroomSurface =
  | 'user_profile'
  | 'courses'
  | 'course_work'
  | 'announcements'
  | 'course_work_materials'
  | 'comments'
  | 'rubrics'
  | 'student_submissions'
  | 'attachment_contents';

export type CoverageStatus = 'COMPLETE' | 'PARTIAL' | 'BLOCKED' | 'NOT_CHECKED';

export type CoverageReason =
  | 'OK'
  | 'API_UNAVAILABLE'
  | 'NEEDS_AUTH'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'ACCOUNT_MISMATCH'
  | 'IDENTITY_UNVERIFIED'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'INVALID_RESPONSE'
  | 'PAGE_LIMIT_REACHED'
  | 'PAGINATION_LOOP'
  | 'DISABLED_BY_CONFIG'
  | 'EXTERNAL_FETCH_REQUIRED'
  | 'COURSE_LIST_INCOMPLETE';

export interface ClassroomDate {
  readonly year?: number;
  readonly month?: number;
  readonly day?: number;
}

export interface ClassroomTimeOfDay {
  readonly hours?: number;
  readonly minutes?: number;
  readonly seconds?: number;
  readonly nanos?: number;
}

export interface ClassroomUserProfileWire {
  readonly id?: string;
  readonly emailAddress?: string;
  readonly name?: {
    readonly givenName?: string;
    readonly familyName?: string;
    readonly fullName?: string;
  };
  readonly verifiedTeacher?: boolean;
}

export interface ClassroomDriveFileWire {
  readonly id?: string;
  readonly title?: string;
  readonly alternateLink?: string;
  readonly thumbnailUrl?: string;
}

export interface ClassroomMaterialWire {
  readonly driveFile?: {
    readonly driveFile?: ClassroomDriveFileWire;
    readonly shareMode?: string;
  };
  readonly youtubeVideo?: {
    readonly id?: string;
    readonly title?: string;
    readonly alternateLink?: string;
    readonly thumbnailUrl?: string;
  };
  readonly link?: {
    readonly url?: string;
    readonly title?: string;
    readonly thumbnailUrl?: string;
  };
  readonly form?: {
    readonly formUrl?: string;
    readonly responseUrl?: string;
    readonly title?: string;
    readonly thumbnailUrl?: string;
  };
  readonly [key: string]: unknown;
}

export interface ClassroomCourseWire {
  readonly id?: string;
  readonly name?: string;
  readonly section?: string;
  readonly descriptionHeading?: string;
  readonly description?: string;
  readonly room?: string;
  readonly ownerId?: string;
  readonly creationTime?: string;
  readonly updateTime?: string;
  readonly courseState?: string;
  readonly alternateLink?: string;
  readonly [key: string]: unknown;
}

export interface ClassroomCourseWorkWire {
  readonly id?: string;
  readonly courseId?: string;
  readonly title?: string;
  readonly description?: string;
  readonly materials?: readonly ClassroomMaterialWire[];
  readonly state?: string;
  readonly alternateLink?: string;
  readonly creationTime?: string;
  readonly updateTime?: string;
  readonly dueDate?: ClassroomDate;
  readonly dueTime?: ClassroomTimeOfDay;
  readonly scheduledTime?: string;
  readonly maxPoints?: number;
  readonly workType?: string;
  readonly associatedWithDeveloper?: boolean;
  readonly assigneeMode?: string;
  readonly submissionModificationMode?: string;
  readonly creatorUserId?: string;
  readonly topicId?: string;
  readonly [key: string]: unknown;
}

export interface ClassroomAnnouncementWire {
  readonly id?: string;
  readonly courseId?: string;
  readonly text?: string;
  readonly materials?: readonly ClassroomMaterialWire[];
  readonly state?: string;
  readonly alternateLink?: string;
  readonly creationTime?: string;
  readonly updateTime?: string;
  readonly scheduledTime?: string;
  readonly assigneeMode?: string;
  readonly creatorUserId?: string;
  readonly [key: string]: unknown;
}

export interface ClassroomCourseWorkMaterialWire {
  readonly id?: string;
  readonly courseId?: string;
  readonly title?: string;
  readonly description?: string;
  readonly materials?: readonly ClassroomMaterialWire[];
  readonly state?: string;
  readonly alternateLink?: string;
  readonly creationTime?: string;
  readonly updateTime?: string;
  readonly scheduledTime?: string;
  readonly assigneeMode?: string;
  readonly creatorUserId?: string;
  readonly topicId?: string;
  readonly [key: string]: unknown;
}

export interface ClassroomAccountIdentity {
  readonly accountId: string;
  readonly email: string | null;
  readonly fullName: string | null;
  readonly verificationSource: 'classroom_user_profile' | 'injected_account_context';
  readonly verifiedAt: string;
}

export interface NormalizedDueDate {
  readonly instant: string | null;
  readonly dateOnly: string | null;
  readonly timeZone: 'UTC' | null;
  readonly raw: {
    readonly dueDate?: ClassroomDate;
    readonly dueTime?: ClassroomTimeOfDay;
  } | null;
  readonly malformed: boolean;
  readonly note: string | null;
}

export type MaterialContentAvailability = 'EXTERNAL_FETCH_REQUIRED' | 'UNSUPPORTED';

export type NormalizedMaterial =
  | {
      readonly kind: 'driveFile';
      readonly id: string | null;
      readonly title: string | null;
      readonly url: string | null;
      readonly thumbnailUrl: string | null;
      readonly shareMode: string | null;
      readonly contentAvailability: 'EXTERNAL_FETCH_REQUIRED';
    }
  | {
      readonly kind: 'youtubeVideo';
      readonly id: string | null;
      readonly title: string | null;
      readonly url: string | null;
      readonly thumbnailUrl: string | null;
      readonly contentAvailability: 'EXTERNAL_FETCH_REQUIRED';
    }
  | {
      readonly kind: 'link';
      readonly url: string | null;
      readonly title: string | null;
      readonly thumbnailUrl: string | null;
      readonly contentAvailability: 'EXTERNAL_FETCH_REQUIRED';
    }
  | {
      readonly kind: 'form';
      readonly formUrl: string | null;
      readonly responseUrl: string | null;
      readonly title: string | null;
      readonly thumbnailUrl: string | null;
      readonly contentAvailability: 'EXTERNAL_FETCH_REQUIRED';
    }
  | {
      readonly kind: 'unknown';
      readonly rawKeys: readonly string[];
      readonly contentAvailability: 'UNSUPPORTED';
    };

export interface ClassroomProvenance {
  readonly provider: typeof CLASSROOM_PROVIDER_ID;
  readonly verifiedAccountId: string;
  readonly courseId: string;
  readonly surface: 'courses' | 'course_work' | 'announcements' | 'course_work_materials';
  readonly nativeId: string;
  readonly endpoint: string;
  readonly url: string | null;
  readonly observedAt: string;
  readonly creationTime: string | null;
  readonly updateTime: string | null;
  readonly contentSha256: string;
  readonly pageIndex: number;
}

export interface ClassroomCourseRecord {
  readonly id: string;
  readonly name: string;
  readonly section: string | null;
  readonly descriptionHeading: string | null;
  readonly description: string | null;
  readonly room: string | null;
  readonly ownerId: string | null;
  readonly courseState: string | null;
  readonly url: string | null;
  readonly creationTime: string | null;
  readonly updateTime: string | null;
  readonly provenance: ClassroomProvenance;
}

export interface ClassroomWorkItem {
  readonly id: string;
  readonly courseId: string;
  readonly title: string;
  readonly description: string | null;
  readonly workType: string | null;
  readonly state: string | null;
  readonly maxPoints: number | null;
  readonly topicId: string | null;
  readonly creatorUserId: string | null;
  readonly assigneeMode: string | null;
  readonly submissionModificationMode: string | null;
  readonly associatedWithDeveloper: boolean | null;
  readonly scheduledTime: string | null;
  readonly url: string | null;
  readonly due: NormalizedDueDate;
  readonly materials: readonly NormalizedMaterial[];
  readonly provenance: ClassroomProvenance;
}

export interface ClassroomAnnouncementItem {
  readonly id: string;
  readonly courseId: string;
  readonly text: string;
  readonly state: string | null;
  readonly creatorUserId: string | null;
  readonly assigneeMode: string | null;
  readonly scheduledTime: string | null;
  readonly url: string | null;
  readonly materials: readonly NormalizedMaterial[];
  readonly provenance: ClassroomProvenance;
}

export interface ClassroomMaterialPost {
  readonly id: string;
  readonly courseId: string;
  readonly title: string;
  readonly description: string | null;
  readonly state: string | null;
  readonly topicId: string | null;
  readonly creatorUserId: string | null;
  readonly assigneeMode: string | null;
  readonly scheduledTime: string | null;
  readonly url: string | null;
  readonly materials: readonly NormalizedMaterial[];
  readonly provenance: ClassroomProvenance;
}

export interface SurfaceCoverage {
  readonly surface: ClassroomSurface;
  readonly scope: 'account' | 'course';
  readonly courseId: string | null;
  readonly status: CoverageStatus;
  readonly reason: CoverageReason;
  readonly detail: string | null;
  readonly observedAt: string;
  readonly httpStatus: number | null;
  readonly pagesFetched: number;
  readonly itemCount: number;
  readonly pagination: {
    readonly complete: boolean;
    readonly nextPageToken: string | null;
  };
  readonly requiredScope: string | null;
}

export interface ClassroomNormalizedObservation {
  readonly observation: SourceObservation;
  readonly snapshotJson: string;
  readonly surface: ClassroomProvenance['surface'];
  readonly courseId: string;
  readonly nativeId: string;
}

export interface ClassroomProbeResult {
  readonly ok: boolean;
  readonly status: 'READY' | 'NEEDS_AUTH' | 'BLOCKED' | 'PARTIAL';
  readonly reason: CoverageReason;
  readonly account: ClassroomAccountIdentity | null;
  readonly supportedSurfaces: readonly ClassroomSurface[];
  readonly unavailableSurfaces: readonly {
    readonly surface: ClassroomSurface;
    readonly reason: CoverageReason;
    readonly detail: string;
  }[];
  readonly coverage: readonly SurfaceCoverage[];
  readonly checkedAt: string;
}

export interface ClassroomScanResult {
  readonly status: 'COMPLETE' | 'PARTIAL' | 'BLOCKED';
  readonly reason: CoverageReason;
  readonly apiCoverageComplete: boolean;
  readonly fullSourceCoverageComplete: false;
  readonly account: ClassroomAccountIdentity | null;
  readonly courses: readonly ClassroomCourseRecord[];
  readonly courseWork: readonly ClassroomWorkItem[];
  readonly announcements: readonly ClassroomAnnouncementItem[];
  readonly courseWorkMaterials: readonly ClassroomMaterialPost[];
  readonly coverage: readonly SurfaceCoverage[];
  readonly missingCoverage: readonly SurfaceCoverage[];
  readonly observations: readonly ClassroomNormalizedObservation[];
  readonly scannedAt: string;
}

export interface ExpectedAccountGuard {
  readonly id?: string;
  readonly email?: string;
}

export interface VerifiedAccountContext {
  readonly accountId: string;
  readonly email?: string | null;
  readonly fullName?: string | null;
}

export interface ClassroomSourceOptions {
  readonly fetch: ClassroomReadFetch;
  readonly expectedAccount?: ExpectedAccountGuard;
  readonly verifiedAccountContext?: VerifiedAccountContext;
  readonly courseStates?: readonly ClassroomCourseState[];
  readonly courseWorkStates?: readonly ClassroomPostState[];
  readonly announcementStates?: readonly ClassroomPostState[];
  readonly courseWorkMaterialStates?: readonly ClassroomPostState[];
  readonly includeAnnouncements?: boolean;
  readonly includeCourseWorkMaterials?: boolean;
  readonly pageSize?: number;
  readonly maxPagesPerSurface?: number;
  readonly now?: () => Date;
}

export interface ClassroomScanOptions {
  readonly signal?: AbortSignal;
  readonly courseIds?: readonly string[];
}

export interface ClassroomProbeOptions {
  readonly signal?: AbortSignal;
}

export interface ClassroomSourceReader {
  probe(options?: ClassroomProbeOptions): Promise<ClassroomProbeResult>;
  scan(options?: ClassroomScanOptions): Promise<ClassroomScanResult>;
}
