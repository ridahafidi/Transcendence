import type { DashboardResponse } from "@/modules/dashboard/types/dashboard.types";

const columns = [
  "section",
  "date",
  "metric",
  "value",
  "id",
  "workspaceId",
  "workspaceName",
  "title",
  "status",
  "priority",
  "dueDate",
  "actor",
] as const;

type CsvCell = string | number | null | undefined;

type CsvRow = Partial<
  Record<(typeof columns)[number], CsvCell>
>;

function escapeCsv(value: CsvCell): string {
  if (value === null || value === undefined) {
    return '""';
  }

  let text = String(value);

  if (
    typeof value === "string" &&
    /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(text)
  ) {
    text = "'" + text;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

export function dashboardToCsv(
  dashboard: DashboardResponse,
  workspaceId?: string,
): string {
  const rows: CsvRow[] = [];

  // Export metadata.
  rows.push(
    {
      section: "metadata",
      metric: "from",
      value: dashboard.dateRange.from,
    },
    {
      section: "metadata",
      metric: "to",
      value: dashboard.dateRange.to,
    },
    {
      section: "metadata",
      metric: "workspace",
      value: workspaceId ?? "all",
    },
  );

  // Summary cards.
  for (const [metric, value] of Object.entries(
    dashboard.summary,
  )) {
    rows.push({
      section: "summary",
      metric,
      value,
    });
  }

  // Doughnut chart.
  for (const [status, count] of Object.entries(
    dashboard.tasksByStatus,
  )) {
    rows.push({
      section: "tasks_by_status",
      metric: status,
      value: count,
    });
  }

  // Bar chart.
  for (const item of dashboard.tasksCreated) {
    rows.push({
      section: "tasks_created",
      date: item.date,
      metric: "count",
      value: item.count,
    });
  }

  // Line chart.
  for (const item of dashboard.messagesSent) {
    rows.push({
      section: "messages_sent",
      date: item.date,
      metric: "count",
      value: item.count,
    });
  }

  // My tasks.
  for (const task of dashboard.myTasks) {
    rows.push({
      section: "my_tasks",
      id: task.id,
      workspaceId: task.workspaceId,
      workspaceName: task.workspaceName,
      title: task.title,
      status: task.status,
      priority: task.priority,
      dueDate: task.dueDate,
    });
  }

  // Recent activity.
  for (const activity of dashboard.recentActivity) {
    rows.push({
      section: "recent_activity",
      id: activity.id,
      date: activity.occurredAt,
      metric: activity.type,
      workspaceId: activity.workspaceId,
      workspaceName: activity.workspaceName,
      title: activity.taskTitle,
      actor: activity.actorName,
    });
  }

  const header = columns.join(",");

  const body = rows.map((row) =>
    columns
      .map((column) => escapeCsv(row[column]))
      .join(","),
  );

  return "\uFEFF" + [header, ...body].join("\r\n");
}