import { createHash, randomUUID } from 'node:crypto';

export interface DocumentScope {
  profileId: string;
  projectId: string;
  requirementRevisionId: string;
  documentDigest: string;
}

export interface SyntheticPublicGrant {
  readonly id: string;
  readonly digest: string;
  readonly expiresAt: string;
}

const publicGrants = new WeakMap<
  SyntheticPublicGrant,
  { scopeDigest: string; expiresAt: number }
>();
const scopeKeys = ['profileId', 'projectId', 'requirementRevisionId', 'documentDigest'];

export function copyDocumentScope(value: unknown): Readonly<DocumentScope> {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).length !== scopeKeys.length ||
    Object.keys(value).some((key) => !scopeKeys.includes(key))
  )
    throw new Error('MATERIAL_NOT_AUTHORIZED');
  const scope = value as DocumentScope;
  if (
    ![scope.profileId, scope.projectId, scope.requirementRevisionId].every(
      (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(id),
    ) ||
    typeof scope.documentDigest !== 'string' ||
    !/^[a-f0-9]{64}$/.test(scope.documentDigest)
  )
    throw new Error('MATERIAL_NOT_AUTHORIZED');
  return Object.freeze({
    profileId: scope.profileId,
    projectId: scope.projectId,
    requirementRevisionId: scope.requirementRevisionId,
    documentDigest: scope.documentDigest,
  });
}

function scopeDigest(scope: DocumentScope): string {
  return createHash('sha256')
    .update(JSON.stringify(copyDocumentScope(scope)))
    .digest('hex');
}

// Called only by the trusted engine controller after explicit public-test
// authority is established. No IPC accepts serialized grants or source claims.
export function issueSyntheticPublicGrant(authorization: {
  authority: 'OWNER_AUTHORIZED_SYNTHETIC_PUBLIC';
  authorizationId: string;
  scope: DocumentScope;
  expiresAt: string;
}): SyntheticPublicGrant {
  const time = Date.now(),
    expiresAt = Date.parse(authorization.expiresAt);
  if (
    authorization.authority !== 'OWNER_AUTHORIZED_SYNTHETIC_PUBLIC' ||
    typeof authorization.authorizationId !== 'string' ||
    !/^[A-Za-z0-9_-]{1,96}$/.test(authorization.authorizationId) ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= time ||
    expiresAt - time > 24 * 60 * 60 * 1000
  )
    throw new Error('MATERIAL_NOT_AUTHORIZED');
  const scopeHash = scopeDigest(authorization.scope);
  const id = randomUUID();
  const grant = Object.freeze({
    id,
    expiresAt: authorization.expiresAt,
    digest: createHash('sha256')
      .update(
        JSON.stringify({
          id,
          scopeHash,
          authorizationId: authorization.authorizationId,
          expiresAt: authorization.expiresAt,
        }),
      )
      .digest('hex'),
  });
  publicGrants.set(grant, { scopeDigest: scopeHash, expiresAt });
  return grant;
}

export function publicGrantDigest(grant: unknown, scope: DocumentScope): string | undefined {
  if (!grant || typeof grant !== 'object') return undefined;
  const issued = publicGrants.get(grant as SyntheticPublicGrant);
  if (!issued || issued.expiresAt <= Date.now() || issued.scopeDigest !== scopeDigest(scope))
    return undefined;
  return (grant as SyntheticPublicGrant).digest;
}
