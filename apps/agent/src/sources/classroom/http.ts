import {
  CLASSROOM_API_BASE,
  type ClassroomReadFetch,
  type ClassroomSurface,
  type CoverageReason,
  type CoverageStatus,
  type SurfaceCoverage,
} from './types.ts';
import { buildClassroomUrl } from './normalize.ts';

export interface ClassroomJsonResult {
  readonly ok: boolean;
  readonly httpStatus: number | null;
  readonly reason: CoverageReason;
  readonly detail: string | null;
  readonly data: Record<string, unknown> | null;
  readonly endpoint: string;
}

export interface PaginatedItem<T> {
  readonly item: T;
  readonly pageIndex: number;
  readonly endpoint: string;
}

export interface PaginatedListResult<T> {
  readonly items: readonly PaginatedItem<T>[];
  readonly coverage: SurfaceCoverage;
}

function parseErrorBody(body: string): { status?: string; message?: string } {
  try {
    const parsed: unknown = JSON.parse(body);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const record = parsed as Record<string, unknown>;
    const err = record.error;
    if (err && typeof err === 'object' && !Array.isArray(err)) {
      const e = err as Record<string, unknown>;
      return {
        status: typeof e.status === 'string' ? e.status : undefined,
        message: typeof e.message === 'string' ? e.message : undefined,
      };
    }
    if (typeof err === 'string') {
      return {
        status: err,
        message: typeof record.error_description === 'string' ? record.error_description : undefined,
      };
    }
  } catch {
    // Non-JSON upstream error body; fall back to HTTP status classification.
  }
  return {};
}

function classifyHttpError(httpStatus: number, body: string): { reason: CoverageReason; detail: string } {
  const parsed = parseErrorBody(body);
  const statusUpper = (parsed.status ?? '').toUpperCase();
  const detail = parsed.message ? `HTTP ${httpStatus}: ${parsed.message}` : `HTTP ${httpStatus}`;

  if (httpStatus === 401 || statusUpper === 'UNAUTHENTICATED' || statusUpper === 'INVALID_GRANT') {
    return { reason: 'NEEDS_AUTH', detail };
  }
  if (httpStatus === 403 || statusUpper === 'PERMISSION_DENIED') {
    return { reason: 'PERMISSION_DENIED', detail };
  }
  if (httpStatus === 404 || statusUpper === 'NOT_FOUND') {
    return { reason: 'NOT_FOUND', detail };
  }
  if (httpStatus === 429 || statusUpper === 'RESOURCE_EXHAUSTED') {
    return { reason: 'RATE_LIMITED', detail };
  }
  if (httpStatus >= 500 && httpStatus <= 599) {
    return { reason: 'UPSTREAM_ERROR', detail };
  }
  return { reason: 'UPSTREAM_ERROR', detail };
}

function classifyTransportError(error: unknown): { reason: CoverageReason; detail: string } {
  if (error instanceof Error) {
    const name = error.name;
    const message = error.message || name;
    if (name === 'AbortError' || /\babort/i.test(message)) {
      return { reason: 'ABORTED', detail: message };
    }
    if (name === 'TimeoutError' || /\btimeout\b|\btimed out\b/i.test(message)) {
      return { reason: 'TIMEOUT', detail: message };
    }
    return { reason: 'NETWORK_ERROR', detail: message };
  }
  return { reason: 'NETWORK_ERROR', detail: 'Unknown transport error' };
}

export async function fetchClassroomJson(
  fetch: ClassroomReadFetch,
  pathSegments: readonly string[],
  queryEntries: readonly (readonly [string, string])[] = [],
  signal?: AbortSignal,
): Promise<ClassroomJsonResult> {
  const endpoint = buildClassroomUrl(pathSegments, queryEntries);
  if (!endpoint.startsWith(`${CLASSROOM_API_BASE}/`)) {
    return {
      ok: false,
      httpStatus: null,
      reason: 'INVALID_RESPONSE',
      detail: 'Refused off-origin Classroom endpoint',
      data: null,
      endpoint,
    };
  }

  let response;
  try {
    response = await fetch({ url: endpoint, method: 'GET', signal });
  } catch (error) {
    const classified = classifyTransportError(error);
    return {
      ok: false,
      httpStatus: null,
      reason: classified.reason,
      detail: classified.detail,
      data: null,
      endpoint,
    };
  }

  if (response.status < 200 || response.status >= 300) {
    const classified = classifyHttpError(response.status, response.body);
    return {
      ok: false,
      httpStatus: response.status,
      reason: classified.reason,
      detail: classified.detail,
      data: null,
      endpoint,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(response.body);
  } catch {
    return {
      ok: false,
      httpStatus: response.status,
      reason: 'INVALID_RESPONSE',
      detail: 'Response body was not valid JSON',
      data: null,
      endpoint,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      httpStatus: response.status,
      reason: 'INVALID_RESPONSE',
      detail: 'Response JSON root must be an object',
      data: null,
      endpoint,
    };
  }

  return {
    ok: true,
    httpStatus: response.status,
    reason: 'OK',
    detail: null,
    data: parsed as Record<string, unknown>,
    endpoint,
  };
}

export async function fetchPaginatedClassroomList<T extends Record<string, unknown>>(params: {
  fetch: ClassroomReadFetch;
  surface: ClassroomSurface;
  scope: 'account' | 'course';
  courseId: string | null;
  pathSegments: readonly string[];
  baseQuery: readonly (readonly [string, string])[];
  arrayKey: string;
  pageSize: number;
  maxPages: number;
  requiredScope: string;
  observedAt: string;
  signal?: AbortSignal;
}): Promise<PaginatedListResult<T>> {
  const items: PaginatedItem<T>[] = [];
  const seenTokens = new Set<string>();
  let pageToken: string | null = null;
  let pagesFetched = 0;
  let lastHttpStatus: number | null = null;

  while (true) {
    const query: (readonly [string, string])[] = [
      ...params.baseQuery,
      ['pageSize', String(params.pageSize)],
    ];
    if (pageToken !== null) {
      query.push(['pageToken', pageToken]);
    }

    const res = await fetchClassroomJson(params.fetch, params.pathSegments, query, params.signal);
    lastHttpStatus = res.httpStatus;

    if (!res.ok || !res.data) {
      const status: CoverageStatus = pagesFetched > 0 ? 'PARTIAL' : 'BLOCKED';
      return {
        items,
        coverage: {
          surface: params.surface,
          scope: params.scope,
          courseId: params.courseId,
          status,
          reason: res.reason,
          detail: res.detail,
          observedAt: params.observedAt,
          httpStatus: res.httpStatus,
          pagesFetched,
          itemCount: items.length,
          pagination: {
            complete: false,
            nextPageToken: pageToken,
          },
          requiredScope: params.requiredScope,
        },
      };
    }

    const rawList = res.data[params.arrayKey];
    if (rawList !== undefined && !Array.isArray(rawList)) {
      const status: CoverageStatus = pagesFetched > 0 ? 'PARTIAL' : 'BLOCKED';
      return {
        items,
        coverage: {
          surface: params.surface,
          scope: params.scope,
          courseId: params.courseId,
          status,
          reason: 'INVALID_RESPONSE',
          detail: `Expected array or omitted field for "${params.arrayKey}"`,
          observedAt: params.observedAt,
          httpStatus: res.httpStatus,
          pagesFetched,
          itemCount: items.length,
          pagination: {
            complete: false,
            nextPageToken: pageToken,
          },
          requiredScope: params.requiredScope,
        },
      };
    }

    const pageIndex = pagesFetched;
    pagesFetched += 1;

    if (Array.isArray(rawList)) {
      for (const entry of rawList) {
        if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
          items.push({ item: entry as T, pageIndex, endpoint: res.endpoint });
        }
      }
    }

    const rawNext = res.data.nextPageToken;
    if (rawNext !== undefined && typeof rawNext !== 'string') {
      return {
        items,
        coverage: {
          surface: params.surface,
          scope: params.scope,
          courseId: params.courseId,
          status: 'PARTIAL',
          reason: 'INVALID_RESPONSE',
          detail: 'Expected string nextPageToken',
          observedAt: params.observedAt,
          httpStatus: res.httpStatus,
          pagesFetched,
          itemCount: items.length,
          pagination: {
            complete: false,
            nextPageToken: null,
          },
          requiredScope: params.requiredScope,
        },
      };
    }

    const nextToken = typeof rawNext === 'string' && rawNext.length > 0 ? rawNext : null;
    if (nextToken === null) {
      return {
        items,
        coverage: {
          surface: params.surface,
          scope: params.scope,
          courseId: params.courseId,
          status: 'COMPLETE',
          reason: 'OK',
          detail: null,
          observedAt: params.observedAt,
          httpStatus: lastHttpStatus,
          pagesFetched,
          itemCount: items.length,
          pagination: {
            complete: true,
            nextPageToken: null,
          },
          requiredScope: params.requiredScope,
        },
      };
    }

    if (seenTokens.has(nextToken)) {
      return {
        items,
        coverage: {
          surface: params.surface,
          scope: params.scope,
          courseId: params.courseId,
          status: 'PARTIAL',
          reason: 'PAGINATION_LOOP',
          detail: 'Classroom API repeated a previously seen nextPageToken',
          observedAt: params.observedAt,
          httpStatus: lastHttpStatus,
          pagesFetched,
          itemCount: items.length,
          pagination: {
            complete: false,
            nextPageToken: nextToken,
          },
          requiredScope: params.requiredScope,
        },
      };
    }

    if (pagesFetched >= params.maxPages) {
      return {
        items,
        coverage: {
          surface: params.surface,
          scope: params.scope,
          courseId: params.courseId,
          status: 'PARTIAL',
          reason: 'PAGE_LIMIT_REACHED',
          detail: `Stopped after ${params.maxPages} pages while nextPageToken remained`,
          observedAt: params.observedAt,
          httpStatus: lastHttpStatus,
          pagesFetched,
          itemCount: items.length,
          pagination: {
            complete: false,
            nextPageToken: nextToken,
          },
          requiredScope: params.requiredScope,
        },
      };
    }

    seenTokens.add(nextToken);
    pageToken = nextToken;
  }
}
