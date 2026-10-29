import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  issueSyntheticPublicGrant,
  publicGrantDigest,
} from '../../apps/agent/src/documents/grants.ts';

const scope = {
  profileId: 'fixture-profile',
  projectId: 'fixture-project',
  requirementRevisionId: 'fixture-revision',
  documentDigest: 'f'.repeat(64),
};
function authorization() {
  return {
    authority: 'OWNER_AUTHORIZED_SYNTHETIC_PUBLIC' as const,
    authorizationId: 'fixture-owner-action',
    scope,
    expiresAt: new Date(Date.now() + 60000).toISOString(),
  };
}

test('public-test-grant-is-opaque-and-bound-to-exact-document-scope', () => {
  const grant = issueSyntheticPublicGrant(authorization());
  assert.match(publicGrantDigest(grant, scope)!, /^[a-f0-9]{64}$/);
  assert.equal(publicGrantDigest({ ...grant }, scope), undefined);
  assert.equal(publicGrantDigest(grant, { ...scope, projectId: 'another-project' }), undefined);
  assert.equal(publicGrantDigest(grant, { ...scope, documentDigest: '0'.repeat(64) }), undefined);
});

test('expired-or-unscoped-public-test-authority-is-not-minted', () => {
  assert.throws(
    () => issueSyntheticPublicGrant({ ...authorization(), expiresAt: '1970-01-01T00:00:00.000Z' }),
    /MATERIAL_NOT_AUTHORIZED/,
  );
  assert.throws(
    () => issueSyntheticPublicGrant({ ...authorization(), authorizationId: '' }),
    /MATERIAL_NOT_AUTHORIZED/,
  );
});

test('serialized-public-authority-with-a-missing-authorization-id-is-not-minted', () => {
  const missing = JSON.parse(JSON.stringify({ ...authorization(), authorizationId: undefined }));
  assert.throws(() => issueSyntheticPublicGrant(missing), /MATERIAL_NOT_AUTHORIZED/);
});
