import { createHash } from 'node:crypto';
import type { SourceObservation } from '../../../../../packages/contracts/src/index.ts';
import {
  CLASSROOM_API_BASE,
  CLASSROOM_API_ORIGIN,
  CLASSROOM_PROVIDER_ID,
  type ClassroomAnnouncementItem,
  type ClassroomAnnouncementWire,
  type ClassroomCourseRecord,
  type ClassroomCourseWire,
  type ClassroomCourseWorkMaterialWire,
  type ClassroomCourseWorkWire,
  type ClassroomDate,
  type ClassroomMaterialPost,
  type ClassroomMaterialWire,
  type ClassroomNormalizedObservation,
  type ClassroomProvenance,
  type ClassroomTimeOfDay,
  type ClassroomWorkItem,
  type NormalizedDueDate,
  type NormalizedMaterial,
  type SurfaceCoverage,
} from './types.ts';

export function buildClassroomUrl(
  pathSegments: readonly string[],
  queryEntries: readonly (readonly [string, string])[] = [],
): string {
  const encodedPath = pathSegments.map((segment) => {
    if (!segment) throw new Error('EMPTY_CLASSROOM_PATH_SEGMENT');
    return encodeURIComponent(segment);
  }).join('/');

  const url = new URL(`${CLASSROOM_API_BASE}/${encodedPath}`);
  if (url.origin !== CLASSROOM_API_ORIGIN || !url.pathname.startsWith('/v1/')) {
    throw new Error('INVALID_CLASSROOM_ENDPOINT');
  }
  for (const [key, value] of queryEntries) {
    url.searchParams.append(key, value);
  }
  return url.toString();
}

export function sanitizeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function asOptionalString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function asOptionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function asOptionalBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : canonicalJson(item))).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',')}}`;
}

export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pad4(n: number): string {
  return String(n).padStart(4, '0');
}

export function normalizeDueDate(
  dueDate: ClassroomDate | undefined,
  dueTime: ClassroomTimeOfDay | undefined,
): NormalizedDueDate {
  if (!dueDate && !dueTime) {
    return {
      instant: null,
      dateOnly: null,
      timeZone: null,
      raw: null,
      malformed: false,
      note: null,
    };
  }

  const raw: { dueDate?: ClassroomDate; dueTime?: ClassroomTimeOfDay } = {};
  if (dueDate !== undefined) raw.dueDate = dueDate;
  if (dueTime !== undefined) raw.dueTime = dueTime;

  if (!dueDate) {
    return {
      instant: null,
      dateOnly: null,
      timeZone: null,
      raw,
      malformed: true,
      note: 'DUE_TIME_WITHOUT_DATE',
    };
  }

  if (
    typeof dueDate !== 'object' ||
    dueDate === null ||
    !isIntegerInRange(dueDate.year, 1970, 9999) ||
    !isIntegerInRange(dueDate.month, 1, 12) ||
    !isIntegerInRange(dueDate.day, 1, 31)
  ) {
    return {
      instant: null,
      dateOnly: null,
      timeZone: null,
      raw,
      malformed: true,
      note: 'INVALID_DUE_DATE',
    };
  }

  const dateCheck = new Date(Date.UTC(dueDate.year, dueDate.month - 1, dueDate.day));
  if (
    dateCheck.getUTCFullYear() !== dueDate.year ||
    dateCheck.getUTCMonth() !== dueDate.month - 1 ||
    dateCheck.getUTCDate() !== dueDate.day
  ) {
    return {
      instant: null,
      dateOnly: null,
      timeZone: null,
      raw,
      malformed: true,
      note: 'INVALID_CALENDAR_DATE',
    };
  }

  const dateOnlyStr = `${pad4(dueDate.year)}-${pad2(dueDate.month)}-${pad2(dueDate.day)}`;

  if (dueTime === undefined) {
    return {
      instant: null,
      dateOnly: dateOnlyStr,
      timeZone: 'UTC',
      raw,
      malformed: false,
      note: 'DUE_DATE_ONLY_NO_TIME',
    };
  }

  if (typeof dueTime !== 'object' || dueTime === null) {
    return {
      instant: null,
      dateOnly: null,
      timeZone: null,
      raw,
      malformed: true,
      note: 'INVALID_DUE_TIME',
    };
  }

  const hours = dueTime.hours ?? 0;
  const minutes = dueTime.minutes ?? 0;
  const seconds = dueTime.seconds ?? 0;
  const nanos = dueTime.nanos ?? 0;

  if (
    !isIntegerInRange(hours, 0, 23) ||
    !isIntegerInRange(minutes, 0, 59) ||
    !isIntegerInRange(seconds, 0, 59) ||
    !isIntegerInRange(nanos, 0, 999_999_999)
  ) {
    return {
      instant: null,
      dateOnly: null,
      timeZone: null,
      raw,
      malformed: true,
      note: 'INVALID_DUE_TIME',
    };
  }

  const ms = Math.floor(nanos / 1_000_000);
  const instant = new Date(
    Date.UTC(dueDate.year, dueDate.month - 1, dueDate.day, hours, minutes, seconds, ms),
  ).toISOString();

  return {
    instant,
    dateOnly: null,
    timeZone: 'UTC',
    raw,
    malformed: false,
    note: null,
  };
}

export function normalizeMaterials(rawMaterials: readonly ClassroomMaterialWire[] | undefined): NormalizedMaterial[] {
  if (!Array.isArray(rawMaterials)) return [];
  const normalized: NormalizedMaterial[] = [];

  for (const item of rawMaterials) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;

    if (item.driveFile && typeof item.driveFile === 'object') {
      const inner = item.driveFile.driveFile;
      normalized.push({
        kind: 'driveFile',
        id: asOptionalString(inner?.id),
        title: asOptionalString(inner?.title),
        url: sanitizeHttpUrl(inner?.alternateLink),
        thumbnailUrl: sanitizeHttpUrl(inner?.thumbnailUrl),
        shareMode: asOptionalString(item.driveFile.shareMode),
        contentAvailability: 'EXTERNAL_FETCH_REQUIRED',
      });
      continue;
    }

    if (item.youtubeVideo && typeof item.youtubeVideo === 'object') {
      normalized.push({
        kind: 'youtubeVideo',
        id: asOptionalString(item.youtubeVideo.id),
        title: asOptionalString(item.youtubeVideo.title),
        url: sanitizeHttpUrl(item.youtubeVideo.alternateLink),
        thumbnailUrl: sanitizeHttpUrl(item.youtubeVideo.thumbnailUrl),
        contentAvailability: 'EXTERNAL_FETCH_REQUIRED',
      });
      continue;
    }

    if (item.link && typeof item.link === 'object') {
      normalized.push({
        kind: 'link',
        url: sanitizeHttpUrl(item.link.url),
        title: asOptionalString(item.link.title),
        thumbnailUrl: sanitizeHttpUrl(item.link.thumbnailUrl),
        contentAvailability: 'EXTERNAL_FETCH_REQUIRED',
      });
      continue;
    }

    if (item.form && typeof item.form === 'object') {
      normalized.push({
        kind: 'form',
        formUrl: sanitizeHttpUrl(item.form.formUrl),
        responseUrl: sanitizeHttpUrl(item.form.responseUrl),
        title: asOptionalString(item.form.title),
        thumbnailUrl: sanitizeHttpUrl(item.form.thumbnailUrl),
        contentAvailability: 'EXTERNAL_FETCH_REQUIRED',
      });
      continue;
    }

    normalized.push({
      kind: 'unknown',
      rawKeys: Object.keys(item).sort(),
      contentAvailability: 'UNSUPPORTED',
    });
  }

  return normalized;
}

function buildProvenance(params: {
  verifiedAccountId: string;
  courseId: string;
  surface: ClassroomProvenance['surface'];
  nativeId: string;
  endpoint: string;
  url: string | null;
  observedAt: string;
  creationTime: string | null;
  updateTime: string | null;
  rawWire: unknown;
  pageIndex: number;
}): { provenance: ClassroomProvenance; snapshotJson: string } {
  const snapshotJson = canonicalJson(params.rawWire);
  const contentSha256 = sha256Hex(snapshotJson);
  return {
    snapshotJson,
    provenance: {
      provider: CLASSROOM_PROVIDER_ID,
      verifiedAccountId: params.verifiedAccountId,
      courseId: params.courseId,
      surface: params.surface,
      nativeId: params.nativeId,
      endpoint: params.endpoint,
      url: params.url,
      observedAt: params.observedAt,
      creationTime: params.creationTime,
      updateTime: params.updateTime,
      contentSha256,
      pageIndex: params.pageIndex,
    },
  };
}

export function normalizeCourse(
  wire: ClassroomCourseWire,
  context: { verifiedAccountId: string; endpoint: string; observedAt: string; pageIndex: number },
): { record: ClassroomCourseRecord; snapshotJson: string } | null {
  const id = asOptionalString(wire.id);
  if (!id) return null;
  const url = sanitizeHttpUrl(wire.alternateLink);
  const creationTime = asOptionalString(wire.creationTime);
  const updateTime = asOptionalString(wire.updateTime);
  const { provenance, snapshotJson } = buildProvenance({
    verifiedAccountId: context.verifiedAccountId,
    courseId: id,
    surface: 'courses',
    nativeId: id,
    endpoint: context.endpoint,
    url,
    observedAt: context.observedAt,
    creationTime,
    updateTime,
    rawWire: wire,
    pageIndex: context.pageIndex,
  });

  return {
    snapshotJson,
    record: {
      id,
      name: asOptionalString(wire.name) ?? '',
      section: asOptionalString(wire.section),
      descriptionHeading: asOptionalString(wire.descriptionHeading),
      description: asOptionalString(wire.description),
      room: asOptionalString(wire.room),
      ownerId: asOptionalString(wire.ownerId),
      courseState: asOptionalString(wire.courseState),
      url,
      creationTime,
      updateTime,
      provenance,
    },
  };
}

export function normalizeCourseWork(
  wire: ClassroomCourseWorkWire,
  context: { verifiedAccountId: string; courseId: string; endpoint: string; observedAt: string; pageIndex: number },
): { record: ClassroomWorkItem; snapshotJson: string } | null {
  const id = asOptionalString(wire.id);
  if (!id) return null;
  const courseId = asOptionalString(wire.courseId) ?? context.courseId;
  const url = sanitizeHttpUrl(wire.alternateLink);
  const creationTime = asOptionalString(wire.creationTime);
  const updateTime = asOptionalString(wire.updateTime);
  const { provenance, snapshotJson } = buildProvenance({
    verifiedAccountId: context.verifiedAccountId,
    courseId,
    surface: 'course_work',
    nativeId: id,
    endpoint: context.endpoint,
    url,
    observedAt: context.observedAt,
    creationTime,
    updateTime,
    rawWire: wire,
    pageIndex: context.pageIndex,
  });

  return {
    snapshotJson,
    record: {
      id,
      courseId,
      title: asOptionalString(wire.title) ?? '',
      description: asOptionalString(wire.description),
      workType: asOptionalString(wire.workType),
      state: asOptionalString(wire.state),
      maxPoints: asOptionalNumber(wire.maxPoints),
      topicId: asOptionalString(wire.topicId),
      creatorUserId: asOptionalString(wire.creatorUserId),
      assigneeMode: asOptionalString(wire.assigneeMode),
      submissionModificationMode: asOptionalString(wire.submissionModificationMode),
      associatedWithDeveloper: asOptionalBoolean(wire.associatedWithDeveloper),
      scheduledTime: asOptionalString(wire.scheduledTime),
      url,
      due: normalizeDueDate(wire.dueDate, wire.dueTime),
      materials: normalizeMaterials(wire.materials),
      provenance,
    },
  };
}

export function normalizeAnnouncement(
  wire: ClassroomAnnouncementWire,
  context: { verifiedAccountId: string; courseId: string; endpoint: string; observedAt: string; pageIndex: number },
): { record: ClassroomAnnouncementItem; snapshotJson: string } | null {
  const id = asOptionalString(wire.id);
  if (!id) return null;
  const courseId = asOptionalString(wire.courseId) ?? context.courseId;
  const url = sanitizeHttpUrl(wire.alternateLink);
  const creationTime = asOptionalString(wire.creationTime);
  const updateTime = asOptionalString(wire.updateTime);
  const { provenance, snapshotJson } = buildProvenance({
    verifiedAccountId: context.verifiedAccountId,
    courseId,
    surface: 'announcements',
    nativeId: id,
    endpoint: context.endpoint,
    url,
    observedAt: context.observedAt,
    creationTime,
    updateTime,
    rawWire: wire,
    pageIndex: context.pageIndex,
  });

  return {
    snapshotJson,
    record: {
      id,
      courseId,
      text: typeof wire.text === 'string' ? wire.text : '',
      state: asOptionalString(wire.state),
      creatorUserId: asOptionalString(wire.creatorUserId),
      assigneeMode: asOptionalString(wire.assigneeMode),
      scheduledTime: asOptionalString(wire.scheduledTime),
      url,
      materials: normalizeMaterials(wire.materials),
      provenance,
    },
  };
}

export function normalizeCourseWorkMaterial(
  wire: ClassroomCourseWorkMaterialWire,
  context: { verifiedAccountId: string; courseId: string; endpoint: string; observedAt: string; pageIndex: number },
): { record: ClassroomMaterialPost; snapshotJson: string } | null {
  const id = asOptionalString(wire.id);
  if (!id) return null;
  const courseId = asOptionalString(wire.courseId) ?? context.courseId;
  const url = sanitizeHttpUrl(wire.alternateLink);
  const creationTime = asOptionalString(wire.creationTime);
  const updateTime = asOptionalString(wire.updateTime);
  const { provenance, snapshotJson } = buildProvenance({
    verifiedAccountId: context.verifiedAccountId,
    courseId,
    surface: 'course_work_materials',
    nativeId: id,
    endpoint: context.endpoint,
    url,
    observedAt: context.observedAt,
    creationTime,
    updateTime,
    rawWire: wire,
    pageIndex: context.pageIndex,
  });

  return {
    snapshotJson,
    record: {
      id,
      courseId,
      title: asOptionalString(wire.title) ?? '',
      description: asOptionalString(wire.description),
      state: asOptionalString(wire.state),
      topicId: asOptionalString(wire.topicId),
      creatorUserId: asOptionalString(wire.creatorUserId),
      assigneeMode: asOptionalString(wire.assigneeMode),
      scheduledTime: asOptionalString(wire.scheduledTime),
      url,
      materials: normalizeMaterials(wire.materials),
      provenance,
    },
  };
}

export function toNormalizedObservation(params: {
  provenance: ClassroomProvenance;
  snapshotJson: string;
  surfaceCoverage: SurfaceCoverage;
  coverageLabels: readonly string[];
}): ClassroomNormalizedObservation {
  const { provenance, snapshotJson, surfaceCoverage, coverageLabels } = params;
  const pagination: SourceObservation['pagination'] = surfaceCoverage.pagination.nextPageToken
    ? { complete: surfaceCoverage.pagination.complete, cursor: surfaceCoverage.pagination.nextPageToken }
    : { complete: surfaceCoverage.pagination.complete };

  const observation: SourceObservation = {
    identity: {
      kind: 'native',
      provider: provenance.provider,
      verifiedAccountId: provenance.verifiedAccountId,
      courseId: provenance.courseId,
      surface: provenance.surface,
      nativeId: provenance.nativeId,
    },
    url: provenance.url,
    snapshot: {
      path: `classroom-api:${provenance.surface}/${provenance.courseId}/${provenance.nativeId}/${provenance.contentSha256}`,
      sha256: provenance.contentSha256,
    },
    observedAt: provenance.observedAt,
    permission: 'READ_ONLY_API',
    freshness: surfaceCoverage.status === 'COMPLETE' ? 'current' : 'partial',
    pagination,
    coverage: [...coverageLabels],
    parentIds: [],
  };

  return {
    observation,
    snapshotJson,
    surface: provenance.surface,
    courseId: provenance.courseId,
    nativeId: provenance.nativeId,
  };
}
