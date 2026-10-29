import { createHmac, timingSafeEqual } from 'node:crypto';

export interface EndpointRecord {
  version: 1;
  profileId: string;
  launchId: string;
  endpoint: string;
  token: string;
  issuedAt: string;
  expiresAt: string;
  pid: number;
}
export function hmac(
  record: EndpointRecord,
  role: 'server' | 'client',
  clientNonce: string,
  serverNonce: string,
) {
  return createHmac('sha256', Buffer.from(record.token, 'hex'))
    .update(
      JSON.stringify([
        'academic-agent-ipc-v1',
        role,
        record.profileId,
        record.launchId,
        clientNonce,
        serverNonce,
        record.expiresAt,
      ]),
    )
    .digest('hex');
}
export function validProof(actual: unknown, expected: string): boolean {
  return (
    typeof actual === 'string' &&
    /^[a-f0-9]{64}$/.test(actual) &&
    timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'))
  );
}
