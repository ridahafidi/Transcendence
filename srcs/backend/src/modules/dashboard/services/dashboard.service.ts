import type { DashboardResponse } from "@/modules/dashboard/types/dashboard.types";
import type { DashboardQuery } from "@repo/contracts";
import { NotFoundError } from "@/errors/http-errors";
import * as dashboardRepository from
  "@/modules/dashboard/repositories/dashboard.repository";
import { isUserOnline } from "@/realtime/utils/presence";
import { getIO } from "@/realtime/socket";

import { resolveDateRange } from
  "@/modules/dashboard/utils/date-range";

export async function getDashboard(
  userId: string,
  query: DashboardQuery,
): Promise<DashboardResponse> {
  const { workspaceId } = query;

  const dateRange = resolveDateRange(query);

  const [
    taskStats,
    memberIds,
    dailyActivity,
    myTasks,
    recentActivity,
  ] = await Promise.all([
    dashboardRepository.getTaskStats(
      userId,
      workspaceId,
    ),

    dashboardRepository.getWorkspaceMemberIds(
      userId,
      workspaceId,
    ),

    dashboardRepository.getDailyActivity(
      userId,
      workspaceId,
      dateRange,
    ),

    dashboardRepository.getMyTasks(
      userId,
      workspaceId,
    ),

    dashboardRepository.getRecentActivity(
      userId,
      workspaceId,
    ),
  ]);

  if (workspaceId && memberIds.length === 0) {
    throw new NotFoundError("Workspace not found");
  }

  const io = getIO();

  const onlineMembers = memberIds.filter(
    (memberId) => isUserOnline(io, memberId),
  ).length;

  const { tasksByStatus, ...summaryStats } = taskStats;

  return {
    summary: {
      ...summaryStats,
      onlineMembers,
      totalMembers: memberIds.length,
    },

    tasksByStatus,

    dateRange,

    tasksCreated: dailyActivity.map((item) => ({
      date: item.date,
      count: item.tasksCreated,
    })),

    messagesSent: dailyActivity.map((item) => ({
      date: item.date,
      count: item.messagesSent,
    })),

    myTasks,
    recentActivity,
  };
}
