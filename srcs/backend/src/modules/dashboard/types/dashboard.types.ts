export type DashboardActivityType = "TASK_CREATED" | "MEMBER_JOINED";


export interface DashboardSummary {
  activeTasks: number;
  completedTasks: number;
  onlineMembers: number;
  totalMembers: number;
  overdueTasks: number;
}

export interface DailyCount {
  date: string;
  count: number;
}

export interface DashboardDateRange {
  from: string;
  to: string;
}

export interface TasksByStatus {
  TODO: number;
  IN_PROGRESS: number;
  DONE: number;
}

export interface DashboardActivity {
  id: string;
  type: DashboardActivityType;

  actorId: string | null;
  actorName: string | null;

  workspaceId: string;
  workspaceName: string;

  taskId: string | null;
  taskTitle: string | null;

  occurredAt: string;
}

export interface DashboardTask {
  id: string;
  title: string;
  workspaceId: string;
  workspaceName: string;
  status: "TODO" | "IN_PROGRESS";
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  dueDate: string | null;
}

export interface DashboardResponse {
  summary: DashboardSummary;
  tasksByStatus: TasksByStatus;
  dateRange: DashboardDateRange;
  tasksCreated: DailyCount[];
  messagesSent: DailyCount[];
  myTasks: DashboardTask[];
  recentActivity: DashboardActivity[];
}