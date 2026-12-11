export type WorkspaceMemberRole = 'OWNER' | 'MODERATOR' | 'MEMBER'
export type AssignableWorkspaceRole = 'MODERATOR' | 'MEMBER'

export interface WorkspaceMemberSummary {
  id: string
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

export interface WorkspaceItem {
  id: string
  name: string
  description: string | null
  taskCount: number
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
