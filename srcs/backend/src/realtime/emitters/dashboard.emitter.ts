import { getIO } from "@/realtime/socket";
import { userRoom } from "@/realtime/utils/rooms";

import * as dashboardRepository from
  "@/modules/dashboard/repositories/dashboard.repository";

export function invalidateUsersDashboards(
  userIds: string[],
): void {
  try {
    const uniqueIds = [...new Set(userIds)];

    if (uniqueIds.length === 0) return;

    const rooms = uniqueIds.map((id) => userRoom(id));

    getIO().to(rooms).emit("dashboard:invalidate");
  } catch (error) {
    console.error(
      "[Dashboard] Failed to emit invalidation",
      error,
    );
  }
}

export async function invalidateWorkspaceDashboard(
  workspaceId: string,
  extraUserIds: string[] = [],
): Promise<void> {
  try {
    const memberIds =
      await dashboardRepository.getMemberIdsByWorkspace(
        workspaceId,
      );

    invalidateUsersDashboards([
      ...memberIds,
      ...extraUserIds,
    ]);
  } catch (error) {
    console.error(
      "[Dashboard] Failed to invalidate workspace",
      error,
    );
  }
}

export async function invalidatePresenceDashboard(
  userId: string,
): Promise<void> {
  try {
    const memberIds =
      await dashboardRepository.getWorkspaceMemberIds(
        userId,
      );

    invalidateUsersDashboards(memberIds);
  } catch (error) {
    console.error(
      "[Dashboard] Failed to invalidate presence",
      error,
    );
  }
}