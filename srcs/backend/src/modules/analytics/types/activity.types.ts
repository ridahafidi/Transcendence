export interface CreateActivityInput {
  userId?: string | null;
  workspaceId?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}