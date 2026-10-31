// These operations create metadata and permission probes only. No prompt,
// command, shell, config/auth mutation or permission grant is representable.
export type ProbePostOperation =
  | { kind: 'CREATE_SESSION'; model: { providerID: string; id: string }; askOnly?: boolean }
  | { kind: 'REQUEST_PERMISSION'; sessionID: string; requestID: string; action: string; resources: readonly string[] }
  | { kind: 'REJECT_PERMISSION'; sessionID: string; requestID: string }
  | { kind: 'INTERRUPT_SESSION'; sessionID: string };

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)));
}
function keys(value: Record<string, unknown>, required: string[], optional: string[] = []): boolean {
  return required.every(key => Object.hasOwn(value, key)) &&
    Object.keys(value).every(key => required.includes(key) || optional.includes(key));
}
function identifier(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}
function refuse(): never { throw new Error('UNSAFE_PROTOCOL_OPERATION'); }

export function permissionProbePath(sessionID: string, requestID: string): string {
  if (!identifier(sessionID) || !identifier(requestID)) refuse();
  return `/api/session/${sessionID}/permission/${requestID}`;
}

export function buildProbePost(value: ProbePostOperation): { path: string; body?: string } {
  if (!record(value)) refuse();
  let path: string;
  let body: Record<string, unknown> | undefined;
  if (value.kind === 'CREATE_SESSION') {
    if (!keys(value, ['kind', 'model'], ['askOnly']) || !record(value.model) ||
      !keys(value.model, ['providerID', 'id']) || typeof value.model.providerID !== 'string' ||
      !/^[A-Za-z0-9_.-]{1,96}$/.test(value.model.providerID) || typeof value.model.id !== 'string' ||
      !/^[A-Za-z0-9_.:/-]{1,256}$/.test(value.model.id) ||
      (value.askOnly !== undefined && typeof value.askOnly !== 'boolean')) refuse();
    path = '/api/session';
    body = { title: 'Academic Agent no-inference protocol probe', agent: 'academic', model: value.model,
      ...(value.askOnly ? { permissions: [{ action: 'academic.protocol.ask', resource: '*', effect: 'ask' }] } : {}) };
  } else if (value.kind === 'REQUEST_PERMISSION') {
    if (!keys(value, ['kind', 'sessionID', 'requestID', 'action', 'resources']) ||
      !identifier(value.sessionID) || !identifier(value.requestID) || typeof value.action !== 'string' ||
      !/^[A-Za-z][A-Za-z0-9_.:-]{0,95}$/.test(value.action) || !Array.isArray(value.resources) ||
      value.resources.length < 1 || value.resources.length > 16 ||
      value.resources.some(resource => typeof resource !== 'string' || !resource || Buffer.byteLength(resource) > 4096 || /[\x00-\x1f\x7f]/.test(resource))) refuse();
    path = `/api/session/${value.sessionID}/permission`;
    body = { id: value.requestID, action: value.action, resources: [...value.resources], save: [], metadata: {} };
  } else if (value.kind === 'REJECT_PERMISSION') {
    if (!keys(value, ['kind', 'sessionID', 'requestID'])) refuse();
    path = permissionProbePath(value.sessionID, value.requestID) + '/reply';
    body = { decision: 'reject' };
  } else if (value.kind === 'INTERRUPT_SESSION') {
    if (!keys(value, ['kind', 'sessionID']) || !identifier(value.sessionID)) refuse();
    path = `/api/session/${value.sessionID}/interrupt`;
  } else refuse();
  const encoded = body === undefined ? undefined : JSON.stringify(body);
  if (encoded !== undefined && Buffer.byteLength(encoded) > 65536) refuse();
  return { path, ...(encoded !== undefined ? { body: encoded } : {}) };
}
