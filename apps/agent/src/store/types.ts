import type { WorkOrderState } from '../../../../packages/contracts/src/index.ts';

export interface WorkRow {
  id: string;
  project_id: string;
  profile_id: string;
  requirement_revision_id: string;
  current_attempt_id: string | null;
  attempt_seq: number;
  ownership_epoch: number;
  state: WorkOrderState;
  schema_version: number;
  updated_at: string;
  retry_at: string | null;
  resume_state: WorkOrderState | null;
  next_action: string | null;
  action: string;
  reason: string | null;
}
export interface ArtifactRow {
  id: string;
  sha256: string;
  path: string;
}
export const utcNow = () => new Date().toISOString();
