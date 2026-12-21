export type WorkspaceMemberRole = 'OWNER' | 'MODERATOR' | 'MEMBER'
export type AssignableWorkspaceRole = 'MODERATOR' | 'MEMBER'

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE'
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'

export interface WorkspaceMemberSummary {
  id: string
  username?: string
  name: string
  badgeColor: string
}

export interface WorkspaceMember {
  id: string
  username: string
  displayName: string | null
  badgeColor: string
  role: WorkspaceMemberRole
  joinedAt: string
}

export interface TaskAssignee {
  id: string
  username: string
  displayName: string | null
  badgeColor: string
}

export interface WorkspaceTask {
  id: string
  workspaceId: string
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  assignee: TaskAssignee | null
  createdBy: string
  dueDate: string | null
  createdAt: string
  updatedAt: string
  version: number
}

export interface WorkspaceItem {
  id: string
  name: string
  description: string | null
  taskCount: number
  doneTaskCount?: number
  progressPercentage: number
  members: WorkspaceMemberSummary[]
}

export type WorkspaceSort = 'recent' | 'name' | 'tasks'
export type WorkspaceFilter = 'all' | 'with-tasks' | 'without-tasks'

export interface GetWorkspacesParams {
  sort?: WorkspaceSort
  page?: number
  limit?: number
  search?: string
  filter?: WorkspaceFilter
}

export interface GetWorkspacesResponse {
  workspaces: WorkspaceItem[]
  total?: number
  page?: number
  limit?: number
  totalPages?: number
}

export interface CreateWorkspacePayload {
  name: string
  description?: string
}

export interface UpdateWorkspacePayload {
  name?: string
  description?: string
}

export interface UpdatedWorkspaceResult {
  id: string
  name: string
  description: string | null
}

export interface AddWorkspaceMemberPayload {
  username: string
  role: AssignableWorkspaceRole
}

export interface UpdateWorkspaceMemberRolePayload {
  role: AssignableWorkspaceRole
}

export interface TransferOwnershipResult {
  previousOwnerId: string
  newOwnerId: string
  formerOwnerRole: WorkspaceMemberRole
}

export interface CreateTaskPayload {
  title: string
  description?: string | null
  status?: TaskStatus
  priority?: TaskPriority
  assigneeId?: string | null
  dueDate?: string | null
}

export interface UpdateTaskPayload {
  title?: string
  description?: string | null
  status?: TaskStatus
  priority?: TaskPriority
  assigneeId?: string | null
  dueDate?: string | null
  version: number
}

export interface WorkspaceChatSender {
  id: string
  username: string
  displayName: string | null
  badgeColor: string
}

export interface WorkspaceChatMessage {
  id: string
  workspaceId: string
  content: string
  sender: WorkspaceChatSender
  createdAt: string
}

export interface WorkspaceMessagesPagination {
  hasMore: boolean
  nextCursor: string | null
}

export interface WorkspaceMessagesResponse {
  messages: WorkspaceChatMessage[]
  pagination: WorkspaceMessagesPagination
}
