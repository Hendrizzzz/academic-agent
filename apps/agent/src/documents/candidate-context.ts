import { readPacket } from './broker.ts';
import type { CandidateContext } from './candidate.ts';
import type { PacketManifest } from './packet.ts';

// The only way to obtain a CandidateContext for a worker run. Everything that
// constrains a worker's output (revision, references, criteria) is derived from
// the engine-issued, still-authorized packet; nothing comes from the worker.
// The outline is the trusted requirement revision's section plan, supplied by the
// engine alongside the packet, never by worker output.
export function candidateContextFromPacket(
  packet: PacketManifest,
  plan: {
    requirementRevisionId: string;
    outline: readonly { id: string; title: string }[];
    maxContentBytes?: number;
    maxJsonBytes?: number;
  },
  source: PacketManifest['source'] = 'LIVE_METADATA',
): CandidateContext {
  // Fails closed for forged/serialized/expired packets and changed snapshots.
  const documents = readPacket(packet, source);
  if (plan.requirementRevisionId !== packet.documentScope.requirementRevisionId)
    throw new Error('REQUIREMENT_REVISION_MISMATCH');
  const rubric = packet.documents.filter((document) => document.role === 'RUBRIC');
  if (rubric.length !== 1) throw new Error('PACKET_RUBRIC_REQUIRED');
  const rubricText = documents.find((document) => document.id === rubric[0].id)?.extracted;
  let criteria: unknown;
  try {
    criteria = (JSON.parse(rubricText!.toString('utf8')) as { criteria?: unknown }).criteria;
  } catch {
    throw new Error('PACKET_RUBRIC_UNREADABLE');
  }
  if (
    !Array.isArray(criteria) ||
    criteria.length === 0 ||
    criteria.some(
      (item) =>
        !item ||
        typeof item !== 'object' ||
        typeof (item as { id?: unknown }).id !== 'string' ||
        !/^[A-Za-z0-9_-]{1,96}$/.test((item as { id: string }).id),
    )
  )
    throw new Error('PACKET_RUBRIC_UNREADABLE');
  const criterionIds = (criteria as { id: string }[]).map((item) => item.id);
  if (new Set(criterionIds).size !== criterionIds.length) throw new Error('PACKET_RUBRIC_UNREADABLE');
  return Object.freeze({
    requirementRevisionId: packet.documentScope.requirementRevisionId,
    outline: Object.freeze(plan.outline.map(({ id, title }) => Object.freeze({ id, title }))),
    references: Object.freeze(
      packet.documents
        .filter((document) => document.role === 'REFERENCE')
        .map(({ id, title, locator }) => Object.freeze({ id, title, locator })),
    ),
    criterionIds: Object.freeze(criterionIds),
    maxContentBytes: plan.maxContentBytes ?? 200_000,
    maxJsonBytes: plan.maxJsonBytes ?? 2_000_000,
  });
}
