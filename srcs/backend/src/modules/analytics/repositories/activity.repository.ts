import { pool } from "@/config/database";
import type { CreateActivityInput } from "@/modules/analytics/types/activity.types";

export async function createActivity(input: CreateActivityInput): Promise<void> {
  await pool.query(
    `
      INSERT INTO activity_logs (
        user_id,
        workspace_id,
        action,
        entity_type,
        entity_id,
        metadata,
        ip_address
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::inet)
    `,
    [
      input.userId ?? null,
      input.workspaceId ?? null,
      input.action,
      input.entityType ?? null,
      input.entityId ?? null,
      JSON.stringify(input.metadata ?? {}),
      input.ipAddress ?? null,
    ],
  );
}