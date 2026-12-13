import * as activityRepository from "@/modules/analytics/repositories/activity.repository";
import type { CreateActivityInput } from "@/modules/analytics/types/activity.types";

/**
 * Activity logging must not turn a successful business operation
 * into a failed HTTP request.
 *
 * This is intentionally best-effort for this first implementation.
 */
export async function logActivity(input: CreateActivityInput): Promise<void> {
  try {
    await activityRepository.createActivity(input);
  } catch (error) {
    console.error("Failed to record activity:", {
      action: input.action,
      userId: input.userId ?? null,
      workspaceId: input.workspaceId ?? null,
      entityId: input.entityId ?? null,
      error,
    });
  }
}