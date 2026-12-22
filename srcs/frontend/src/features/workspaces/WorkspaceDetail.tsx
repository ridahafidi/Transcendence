import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { AlertTriangle, ArrowLeft, Calendar, Pencil, RefreshCw, Trash2, X } from 'lucide-react'
import { useAuth } from '@/features/auth/context/useAuth'
import { parseApiError } from '@/features/auth/api/auth.api'
import { getAvatarByUsernameUrl } from '@/features/profile/api/profile.api'
import { useSocket } from '@/features/realtime/context/useSocket'
import { Avatar } from '../../components/Avatar'
import { profileInitials } from '../settings/profile-preview'
import { Modal } from '../../components/Modal'
import { ProgressBar } from '../../components/ProgressBar'
import { Select } from '../../components/Select'
import AddTaskDialog from './AddTaskDialog'
import { calculateTaskProgress, workspacesApi } from './api/workspaces.api'
import type {
  CreateTaskPayload,
  TaskPriority,
  TaskStatus,
  UpdateTaskPayload,
  UpdatedWorkspaceResult,
  WorkspaceItem,
  WorkspaceMember,
  WorkspaceMemberSummary,
  WorkspaceTask,
} from './types/workspace.types'
import { WorkspaceChat } from './WorkspaceChat'
import { WorkspaceFiles } from './WorkspaceFiles'
import { WorkspaceMembers } from './WorkspaceMembers'
import { CONTROL, PRIMARY } from './workspace-styles'

const VIEWS = ['Tasks', 'Chat', 'Files', 'Members'] as const

const STATUS_COLUMNS: { value: TaskStatus; label: string }[] = [
  { value: 'TODO', label: 'To do' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'DONE', label: 'Done' },
]

const STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  DONE: 'Done',
}

const PRIORITY_OPTIONS: { value: TaskPriority; label: string }[] = [
  { value: 'URGENT', label: 'Urgent' },
  { value: 'HIGH', label: 'High' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'LOW', label: 'Low' },
]

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  URGENT: 'Urgent',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
}

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  URGENT: 'font-semibold text-danger',
  HIGH: 'text-danger',
  MEDIUM: 'text-primary',
  LOW: 'text-emerald-400',
}

function toMemberSummaries(members: WorkspaceMember[]): WorkspaceMemberSummary[] {
  return members.map((member) => ({
    id: member.id,
    username: member.username,
    name: member.displayName || member.username,
    badgeColor: member.badgeColor,
  }))
}

function toDatetimeLocal(isoString: string | null): string {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatDueDate(isoString: string | null): string {
  if (!isoString) return 'No due date'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

interface TaskEditDraft {
  title: string
  description: string
  priority: TaskPriority
  status: TaskStatus
  assigneeId: string
  dueDate: string
}

function draftFromTask(task: WorkspaceTask): TaskEditDraft {
  return {
    title: task.title,
    description: task.description ?? '',
    priority: task.priority,
    status: task.status,
    assigneeId: task.assignee?.id ?? '',
    dueDate: toDatetimeLocal(task.dueDate),
  }
}

export default function WorkspaceDetail({
  workspace,
  search,
  onWorkspaceUpdated,
  onWorkspaceDeleted,
  onMembersSynced,
  onTaskStatsSynced,
}: {
  workspace: WorkspaceItem
  search: string
  onWorkspaceUpdated?: (updated: UpdatedWorkspaceResult) => void
  onWorkspaceDeleted?: (workspaceId: string) => void
  onMembersSynced?: (workspaceId: string, members: WorkspaceMemberSummary[]) => void
  onTaskStatsSynced?: (
    workspaceId: string,
    taskCount: number,
    doneTaskCount: number,
    progressPercentage: number,
  ) => void
}) {
  const { user } = useAuth()
  const { socket } = useSocket()
  const [view, setView] = useState<typeof VIEWS[number]>('Tasks')

  // Members state
  const [members, setMembers] = useState<WorkspaceMember[]>([])
  const [membersLoading, setMembersLoading] = useState(true)
  const [membersError, setMembersError] = useState<string | null>(null)
  const [membersReloadKey, setMembersReloadKey] = useState(0)

  // Tasks state
  const [tasks, setTasks] = useState<WorkspaceTask[]>([])
  const [tasksLoading, setTasksLoading] = useState(true)
  const [tasksError, setTasksError] = useState<string | null>(null)
  const [tasksReloadKey, setTasksReloadKey] = useState(0)
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null)
  const [dragOverStatus, setDragOverStatus] = useState<TaskStatus | null>(null)

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [taskDraft, setTaskDraft] = useState<TaskEditDraft | null>(null)
  const [isUpdatingTask, setIsUpdatingTask] = useState(false)
  const [isDeletingTask, setIsDeletingTask] = useState(false)
  const [confirmingTaskDelete, setConfirmingTaskDelete] = useState(false)
  const [taskActionError, setTaskActionError] = useState<string | null>(null)
  const [taskConflict, setTaskConflict] = useState(false)
  const taskDialog = useRef<HTMLDialogElement>(null)

  const workspaceDescription = workspace.description ?? ''

  const [editName, setEditName] = useState(workspace.name)
  const [editDescription, setEditDescription] = useState(workspace.description ?? '')
  const [editError, setEditError] = useState<string | null>(null)
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const editDialog = useRef<HTMLDialogElement>(null)

  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const deleteWorkspaceDialog = useRef<HTMLDialogElement>(null)

  const syncStats = useCallback(
    (nextTasks: WorkspaceTask[]) => {
      const stats = calculateTaskProgress(nextTasks)
      onTaskStatsSynced?.(
        workspace.id,
        stats.taskCount,
        stats.doneTaskCount,
        stats.progressPercentage,
      )
    },
    [workspace.id, onTaskStatsSynced],
  )

  // Fetch workspace members
  useEffect(() => {
    const controller = new AbortController()
    let active = true

    workspacesApi
      .getMembers(workspace.id, controller.signal)
      .then((list) => {
        if (!active) return
        setMembers(list)
        setMembersError(null)
        onMembersSynced?.(workspace.id, toMemberSummaries(list))
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return
        setMembersError(parseApiError(err).message)
      })
      .finally(() => {
        if (active) setMembersLoading(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [workspace.id, membersReloadKey, onMembersSynced])

  // Fetch workspace tasks
  useEffect(() => {
    const controller = new AbortController()
    let active = true

    workspacesApi
      .getTasks(workspace.id, controller.signal)
      .then((list) => {
        if (!active) return
        setTasks(list)
        setTasksError(null)
        syncStats(list)
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return
        setTasksError(parseApiError(err).message)
      })
      .finally(() => {
        if (active) setTasksLoading(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [workspace.id, tasksReloadKey, syncStats])

  const reloadMembers = useCallback(
    async () => {
      try {
        const list = await workspacesApi.getMembers(workspace.id)
        setMembers(list)
        setMembersError(null)
        onMembersSynced?.(workspace.id, toMemberSummaries(list))
      } catch (err) {
        setMembersError(parseApiError(err).message)
      }
    },
    [workspace.id, onMembersSynced],
  )
  useEffect(() => {
    const targetWorkspaceId = String(workspace.id)

    function handleMemberRolesChanged(payload: { workspaceId: string }) {
      if (String(payload.workspaceId) === targetWorkspaceId) {
        void reloadMembers()
      }
    }

    socket.on('workspace:member_roles_changed', handleMemberRolesChanged)
    return () => {
      socket.off('workspace:member_roles_changed', handleMemberRolesChanged)
    }
  }, [socket, workspace.id, reloadMembers])

  const refreshTasksAndModal = useCallback(async () => {
    setTasksLoading(true)
    try {
      const list = await workspacesApi.getTasks(workspace.id)
      setTasks(list)
      setTasksError(null)
      syncStats(list)
      setTaskConflict(false)
      setTaskActionError(null)
      if (selectedTaskId) {
        const refreshed = list.find((task) => task.id === selectedTaskId)
        if (refreshed) {
          setTaskDraft(draftFromTask(refreshed))
        } else {
          setSelectedTaskId(null)
          setTaskDraft(null)
          taskDialog.current?.close()
        }
      }
    } catch (err) {
      setTasksError(parseApiError(err).message)
    } finally {
      setTasksLoading(false)
    }
  }, [workspace.id, selectedTaskId, syncStats])

  const currentRole = user
    ? members.find((member) => String(member.id) === String(user.id))?.role
    : undefined
  const canEditWorkspace = currentRole === 'OWNER' || currentRole === 'MODERATOR'
  const canDeleteWorkspace = currentRole === 'OWNER'

  function openEditDialog() {
    setEditName(workspace.name)
    setEditDescription(workspace.description ?? '')
    setEditError(null)
    editDialog.current?.showModal()
  }

  async function handleUpdateWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canEditWorkspace || isSavingEdit) return

    const trimmedName = editName.trim()
    const trimmedDescription = editDescription.trim()

    if (trimmedName.length < 2 || trimmedName.length > 150) {
      setEditError('Workspace name must be between 2 and 150 characters.')
      return
    }
    if (trimmedDescription.length > 2000) {
      setEditError('Description must not exceed 2000 characters.')
      return
    }

    const payload: { name?: string; description?: string } = {}
    if (trimmedName !== workspace.name) payload.name = trimmedName
    if (trimmedDescription !== (workspace.description ?? '')) payload.description = trimmedDescription

    if (Object.keys(payload).length === 0) {
      editDialog.current?.close()
      return
    }

    setEditError(null)
    setIsSavingEdit(true)
    try {
      const updated = await workspacesApi.updateWorkspace(workspace.id, payload)
      onWorkspaceUpdated?.(updated)
      editDialog.current?.close()
    } catch (err) {
      setEditError(parseApiError(err).message)
    } finally {
      setIsSavingEdit(false)
    }
  }

  function openDeleteWorkspaceDialog() {
    if (!canDeleteWorkspace) return
    setDeleteError(null)
    deleteWorkspaceDialog.current?.showModal()
  }

  async function handleDeleteWorkspace() {
    if (!canDeleteWorkspace || isDeleting) return

    setDeleteError(null)
    setIsDeleting(true)
    try {
      await workspacesApi.deleteWorkspace(workspace.id)
      deleteWorkspaceDialog.current?.close()
      onWorkspaceDeleted?.(workspace.id)
    } catch (err) {
      setDeleteError(parseApiError(err).message)
      setIsDeleting(false)
    }
  }

  const selectedTask = tasks.find((task) => task.id === selectedTaskId) ?? null
  const canDeleteSelectedTask = Boolean(
    selectedTask &&
    (currentRole === 'OWNER' ||
      currentRole === 'MODERATOR' ||
      (user && String(selectedTask.createdBy) === String(user.id))),
  )

  function openTask(task: WorkspaceTask) {
    setSelectedTaskId(task.id)
    setTaskDraft(draftFromTask(task))
    setTaskActionError(null)
    setTaskConflict(false)
    setConfirmingTaskDelete(false)
    taskDialog.current?.showModal()
  }

  async function handleCreateTask(payload: CreateTaskPayload) {
    const created = await workspacesApi.createTask(workspace.id, payload)
    const nextTasks = [created, ...tasks]
    setTasks(nextTasks)
    syncStats(nextTasks)
  }

  async function applyTaskUpdate(payload: UpdateTaskPayload) {
    if (!selectedTask || isUpdatingTask) return

    setTaskActionError(null)
    setTaskConflict(false)
    setIsUpdatingTask(true)
    try {
      const updated = await workspacesApi.updateTask(workspace.id, selectedTask.id, payload)
      const nextTasks = tasks.map((item) => (item.id === updated.id ? updated : item))
      setTasks(nextTasks)
      setTaskDraft(draftFromTask(updated))
      syncStats(nextTasks)
    } catch (err) {
      const parsed = parseApiError(err)
      setTaskActionError(parsed.message)
      if (parsed.status === 409) {
        setTaskConflict(true)
      }
    } finally {
      setIsUpdatingTask(false)
    }
  }

  async function handleSaveTaskEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedTask || !taskDraft || isUpdatingTask) return

    const trimmedTitle = taskDraft.title.trim()
    const trimmedDescription = taskDraft.description.trim()

    if (!trimmedTitle || trimmedTitle.length > 200) {
      setTaskActionError('Title must be between 1 and 200 characters.')
      return
    }
    if (trimmedDescription.length > 5000) {
      setTaskActionError('Description must not exceed 5000 characters.')
      return
    }

    let nextDueDate: string | null = null
    if (taskDraft.dueDate) {
      const parsed = new Date(taskDraft.dueDate)
      if (Number.isNaN(parsed.getTime())) {
        setTaskActionError('Please enter a valid due date.')
        return
      }
      nextDueDate = parsed.toISOString()
    }

    const payload: UpdateTaskPayload = { version: selectedTask.version }
    if (trimmedTitle !== selectedTask.title) payload.title = trimmedTitle
    if ((trimmedDescription || null) !== (selectedTask.description ?? null)) {
      payload.description = trimmedDescription || null
    }
    if (taskDraft.priority !== selectedTask.priority) payload.priority = taskDraft.priority
    if (taskDraft.status !== selectedTask.status) payload.status = taskDraft.status
    if ((taskDraft.assigneeId || null) !== (selectedTask.assignee?.id ?? null)) {
      payload.assigneeId = taskDraft.assigneeId || null
    }
    if (toDatetimeLocal(selectedTask.dueDate) !== taskDraft.dueDate) {
      payload.dueDate = nextDueDate
    }

    if (Object.keys(payload).length <= 1) {
      taskDialog.current?.close()
      return
    }

    await applyTaskUpdate(payload)
  }

  async function handleDropTask(task: WorkspaceTask, status: TaskStatus) {
    setDraggedTaskId(null)
    setDragOverStatus(null)
    if (task.status === status) return

    try {
      const updated = await workspacesApi.updateTask(workspace.id, task.id, {
        status,
        version: task.version,
      })
      const nextTasks = tasks.map((item) => (item.id === updated.id ? updated : item))
      setTasks(nextTasks)
      syncStats(nextTasks)
    } catch (err) {
      setTasksError(parseApiError(err).message)
    }
  }

  async function handleDeleteTask() {
    if (!selectedTask || !canDeleteSelectedTask || isDeletingTask) return

    setTaskActionError(null)
    setIsDeletingTask(true)
    try {
      await workspacesApi.deleteTask(workspace.id, selectedTask.id)
      const nextTasks = tasks.filter((item) => item.id !== selectedTask.id)
      setTasks(nextTasks)
      syncStats(nextTasks)
      setConfirmingTaskDelete(false)
      setSelectedTaskId(null)
      setTaskDraft(null)
      taskDialog.current?.close()
    } catch (err) {
      setTaskActionError(parseApiError(err).message)
    } finally {
      setIsDeletingTask(false)
    }
  }

  const query = search.trim().toLowerCase()
  const visibleTasks = tasks.filter((task) => {
    if (!query) return true
    const assigneeText = task.assignee
      ? `${task.assignee.displayName ?? ''} ${task.assignee.username}`
      : ''
    return `${task.title} ${task.description ?? ''} ${assigneeText} ${PRIORITY_LABELS[task.priority]}`
      .toLowerCase()
      .includes(query)
  })

  const memberCount = membersLoading ? workspace.members.length : members.length
  const liveStats = calculateTaskProgress(tasks)
  const taskCount = tasksLoading ? workspace.taskCount : liveStats.taskCount
  const doneCount = tasksLoading ? (workspace.doneTaskCount ?? 0) : liveStats.doneTaskCount
  const progressPercentage = tasksLoading
    ? workspace.progressPercentage
    : liveStats.progressPercentage

  return (
    <main className="flex-1 space-y-5 px-4 py-5 sm:px-7">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to="/workspaces" className="inline-flex items-center gap-1 text-sm text-muted hover:text-primary">
            <ArrowLeft className="size-4" aria-hidden="true" />
            All workspaces
          </Link>
          <h1 className="mt-2 text-2xl leading-tight font-semibold break-words uppercase">{workspace.name}</h1>
          <p className="mt-1 text-sm text-muted">
            {memberCount} {memberCount === 1 ? 'member' : 'members'} · {taskCount} {taskCount === 1 ? 'task' : 'tasks'}
          </p>
          {workspaceDescription && <p className="mt-1 text-sm break-words text-muted">{workspaceDescription}</p>}
          <div className="mt-3 max-w-sm">
            <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted">
              <span>
                Task progress{!tasksLoading && taskCount > 0 ? ` (${doneCount}/${taskCount} done)` : ''}
              </span>
              <span className="font-medium text-foreground">{progressPercentage}%</span>
            </div>
            <ProgressBar value={progressPercentage} label={`${workspace.name} task progress`} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEditWorkspace && (
            <button
              type="button"
              onClick={openEditDialog}
              className={`${CONTROL} inline-flex cursor-pointer items-center gap-1.5 hover:bg-foreground/10`}
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              Edit
            </button>
          )}
          {canDeleteWorkspace && (
            <button
              type="button"
              onClick={openDeleteWorkspaceDialog}
              disabled={isDeleting}
              className={`${CONTROL} inline-flex cursor-pointer items-center gap-1.5 text-danger hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              {isDeleting ? 'Deleting…' : 'Delete'}
            </button>
          )}
          {view === 'Tasks' && <AddTaskDialog members={members} onAdd={handleCreateTask} />}
          {view === 'Chat' && <button type="button" className="cursor-pointer rounded-md bg-primary px-4 py-2 text-sm text-background" onClick={() => setView('Members')}>View members</button>}
        </div>
      </header>

      {deleteError && (
        <p className="rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">
          {deleteError}
        </p>
      )}

      <div className="flex flex-wrap gap-x-5 border-b border-foreground/15" role="group" aria-label="Workspace views">
        {VIEWS.map((label) => (
          <button key={label} type="button" aria-pressed={view === label} onClick={() => setView(label)} className="cursor-pointer border-b-2 border-transparent pb-2 text-sm text-muted hover:text-foreground aria-pressed:border-primary aria-pressed:text-primary">
            {label}
          </button>
        ))}
      </div>

      {view === 'Tasks' && (
        <>
          {tasksError && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">
              <span>{tasksError}</span>
              <button
                type="button"
                className="cursor-pointer rounded-md border border-danger/40 px-3 py-1 text-xs hover:bg-danger/20"
                onClick={() => {
                  setTasksLoading(true)
                  setTasksReloadKey((prev) => prev + 1)
                }}
              >
                Retry
              </button>
            </div>
          )}

          {tasksLoading ? (
            <p className="rounded-lg border border-foreground/10 bg-surface p-6 text-center text-sm text-muted" role="status">
              Loading tasks…
            </p>
          ) : (
            <div className="grid items-start gap-4 lg:grid-cols-3">
              {STATUS_COLUMNS.map(({ value: status, label }) => {
                const columnTasks = visibleTasks.filter((task) => task.status === status)
                return (
                  <section
                    key={status}
                    onDragOver={(event) => {
                      event.preventDefault()
                      setDragOverStatus(status)
                    }}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                        setDragOverStatus(null)
                      }
                    }}
                    onDrop={(event) => {
                      event.preventDefault()
                      const task = tasks.find((item) => item.id === event.dataTransfer.getData('text/plain'))
                      if (task) void handleDropTask(task, status)
                      else setDragOverStatus(null)
                    }}
                    className={`min-w-0 rounded-lg border bg-surface p-3 transition-colors ${dragOverStatus === status ? 'border-primary bg-primary/5' : 'border-foreground/10'}`}
                  >
                    <h2 className="mb-3 flex items-center justify-between font-medium">
                      {label}
                      <span className="rounded-full bg-foreground/5 px-2 py-0.5 text-xs text-muted">{columnTasks.length}</span>
                    </h2>
                    <ul className="grid gap-2" role="list">
                      {columnTasks.map((task) => (
                        <li key={task.id}>
                          <button
                            type="button"
                            draggable
                            onDragStart={(event) => {
                              event.dataTransfer.setData('text/plain', task.id)
                              event.dataTransfer.effectAllowed = 'move'
                              setDraggedTaskId(task.id)
                            }}
                            onDragEnd={() => {
                              setDraggedTaskId(null)
                              setDragOverStatus(null)
                            }}
                            onClick={() => openTask(task)}
                            className={`w-full cursor-grab rounded-md border border-foreground/10 bg-foreground/5 p-3 text-left hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-primary active:cursor-grabbing ${draggedTaskId === task.id ? 'opacity-50' : ''}`}
                          >
                            <span className="block text-sm wrap-anywhere">{task.title}</span>
                            <span className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className={PRIORITY_COLORS[task.priority]}>
                                {PRIORITY_LABELS[task.priority]}
                              </span>
                              <span className="inline-flex items-center gap-1.5 text-muted">
                                {task.assignee ? (
                                  <>
                                    <Avatar
                                      initials={profileInitials(
                                        task.assignee.displayName || task.assignee.username,
                                      )}
                                      src={getAvatarByUsernameUrl(
                                        task.assignee.username,
                                        user?.username === task.assignee.username
                                          ? user?.avatarFileId
                                          : undefined,
                                      )}
                                      badgeColor={task.assignee.badgeColor || '#6366F1'}
                                      className="size-5 text-[9px]"
                                    />
                                    <span>
                                      {task.assignee.displayName || `@${task.assignee.username}`}
                                    </span>
                                  </>
                                ) : (
                                  'Unassigned'
                                )}
                              </span>
                            </span>
                            {task.dueDate && (
                              <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-muted">
                                <Calendar className="size-3" aria-hidden="true" />
                                {formatDueDate(task.dueDate)}
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {columnTasks.length === 0 && <p className="text-sm text-muted">No tasks to show.</p>}
                  </section>
                )
              })}
            </div>
          )}
        </>
      )}

      {view === 'Chat' && (
        <WorkspaceChat
          workspaceId={workspace.id}
          name={workspace.name}
          description={workspaceDescription}
          memberCount={memberCount}
          onFiles={() => setView('Files')}
        />
      )}
      {view === 'Files' && (
        <WorkspaceFiles
          workspaceId={workspace.id}
          name={workspace.name}
          members={members}
          currentUserId={user?.id}
        />
      )}
      {view === 'Members' && (
        <WorkspaceMembers
          workspaceId={workspace.id}
          members={members}
          currentUserId={user?.id}
          isLoading={membersLoading}
          error={membersError}
          onRetry={() => {
            setMembersLoading(true)
            setMembersReloadKey((prev) => prev + 1)
          }}
          onMembersReload={reloadMembers}
          onMembersChange={(nextMembers) => {
            setMembers(nextMembers)
            onMembersSynced?.(workspace.id, toMemberSummaries(nextMembers))
            setTasksReloadKey((prev) => prev + 1)
          }}
        />
      )}

      <dialog ref={editDialog} aria-labelledby="edit-workspace-title" className="m-auto w-11/12 max-w-md rounded-xl border border-foreground/20 bg-surface p-5 text-foreground backdrop:bg-black/60">
        <form className="grid gap-4" onSubmit={handleUpdateWorkspace} noValidate>
          <h2 id="edit-workspace-title" className="text-xl font-semibold">Edit workspace</h2>
          <label className="grid gap-1 text-sm">
            Name
            <input
              name="name"
              required
              minLength={2}
              maxLength={150}
              value={editName}
              onChange={(event) => setEditName(event.target.value)}
              className={CONTROL}
            />
          </label>
          <label className="grid gap-1 text-sm">
            Description
            <textarea
              name="description"
              rows={3}
              maxLength={2000}
              value={editDescription}
              onChange={(event) => setEditDescription(event.target.value)}
              className={CONTROL}
            />
          </label>
          {editError && (
            <p className="rounded-md border border-danger/40 bg-danger/10 p-2 text-sm text-danger" role="alert">
              {editError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className={`${CONTROL} cursor-pointer`} onClick={() => editDialog.current?.close()}>
              Cancel
            </button>
            <button type="submit" disabled={isSavingEdit} className={PRIMARY}>
              {isSavingEdit ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </dialog>

      <Modal
        ref={deleteWorkspaceDialog}
        aria-labelledby="delete-workspace-title"
        onClose={() => setDeleteError(null)}
      >
        <div className="grid gap-4">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-danger/15 text-danger" aria-hidden="true">
              <AlertTriangle className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 id="delete-workspace-title" className="text-lg font-semibold">
                Delete workspace?
              </h2>
              <p className="mt-1 text-sm text-muted">
                Are you sure you want to delete <span className="font-medium text-foreground">{workspace.name}</span>? All tasks and memberships in this workspace will be permanently removed. This cannot be undone.
              </p>
            </div>
          </div>

          {deleteError && (
            <p className="rounded-md border border-danger/40 bg-danger/10 p-2 text-sm text-danger" role="alert">
              {deleteError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => deleteWorkspaceDialog.current?.close()}
              className={`${CONTROL} cursor-pointer disabled:cursor-not-allowed disabled:opacity-50`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => void handleDeleteWorkspace()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-danger px-4 py-2 text-sm font-semibold text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              {isDeleting ? 'Deleting…' : 'Delete workspace'}
            </button>
          </div>
        </div>
      </Modal>

      <dialog
        ref={taskDialog}
        aria-labelledby="task-title"
        onClose={() => {
          setTaskActionError(null)
          setTaskConflict(false)
          setConfirmingTaskDelete(false)
        }}
        className="m-auto w-11/12 max-w-2xl rounded-xl border border-foreground/15 bg-surface p-5 text-foreground backdrop:bg-black/60 sm:p-6"
      >
        {selectedTask && taskDraft && (
          <form className="grid gap-4" onSubmit={handleSaveTaskEdit} noValidate>
            <header className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 id="task-title" className="text-xl font-semibold wrap-anywhere">
                  {selectedTask.title}
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  Status: {STATUS_LABELS[selectedTask.status]} · Version {selectedTask.version}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close task dialog"
                onClick={() => taskDialog.current?.close()}
                className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-muted hover:bg-foreground/10 hover:text-foreground"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </header>

            <label className="grid gap-1 text-sm">
              Title
              <input
                required
                maxLength={200}
                value={taskDraft.title}
                onChange={(event) => setTaskDraft({ ...taskDraft, title: event.target.value })}
                className={CONTROL}
                disabled={isUpdatingTask || isDeletingTask}
              />
            </label>

            <label className="grid gap-1 text-sm">
              Description
              <textarea
                rows={4}
                maxLength={5000}
                value={taskDraft.description}
                onChange={(event) => setTaskDraft({ ...taskDraft, description: event.target.value })}
                className={CONTROL}
                placeholder="No description."
                disabled={isUpdatingTask || isDeletingTask}
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="grid gap-1 text-sm">
                Status
                <Select
                  value={taskDraft.status}
                  onChange={(event) =>
                    setTaskDraft({ ...taskDraft, status: event.target.value as TaskStatus })
                  }
                  disabled={isUpdatingTask || isDeletingTask}
                >
                  {STATUS_COLUMNS.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </Select>
              </label>

              <label className="grid gap-1 text-sm">
                Priority
                <Select
                  value={taskDraft.priority}
                  onChange={(event) =>
                    setTaskDraft({ ...taskDraft, priority: event.target.value as TaskPriority })
                  }
                  disabled={isUpdatingTask || isDeletingTask}
                >
                  {PRIORITY_OPTIONS.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </Select>
              </label>

              <label className="grid gap-1 text-sm">
                Assignee
                <Select
                  value={taskDraft.assigneeId}
                  onChange={(event) =>
                    setTaskDraft({ ...taskDraft, assigneeId: event.target.value })
                  }
                  disabled={isUpdatingTask || isDeletingTask}
                >
                  <option value="">Unassigned</option>
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.displayName || member.username} (@{member.username})
                    </option>
                  ))}
                </Select>
              </label>
            </div>

            <label className="grid gap-1 text-sm">
              Due date
              <input
                type="datetime-local"
                value={taskDraft.dueDate}
                onChange={(event) => setTaskDraft({ ...taskDraft, dueDate: event.target.value })}
                className={CONTROL}
                disabled={isUpdatingTask || isDeletingTask}
              />
            </label>

            {taskActionError && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">
                <span>{taskActionError}</span>
                {taskConflict && (
                  <button
                    type="button"
                    onClick={() => void refreshTasksAndModal()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-danger/40 px-2.5 py-1 text-xs hover:bg-danger/20"
                  >
                    <RefreshCw className="size-3" aria-hidden="true" />
                    Refresh task
                  </button>
                )}
              </div>
            )}

            {confirmingTaskDelete && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-danger/40 bg-danger/10 p-3 text-sm" role="alert">
                <div className="flex items-center gap-2 text-danger">
                  <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                  <span>Delete task &ldquo;{selectedTask.title}&rdquo;? This cannot be undone.</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isDeletingTask}
                    onClick={() => setConfirmingTaskDelete(false)}
                    className={`${CONTROL} cursor-pointer py-1.5 text-xs`}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isDeletingTask}
                    onClick={() => void handleDeleteTask()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-danger px-3 py-1.5 text-xs font-semibold text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    {isDeletingTask ? 'Deleting…' : 'Confirm delete'}
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-foreground/10 pt-4">
              <div className="flex flex-wrap items-center gap-2">
                {canDeleteSelectedTask && !confirmingTaskDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmingTaskDelete(true)}
                    disabled={isDeletingTask || isUpdatingTask}
                    className={`${CONTROL} inline-flex cursor-pointer items-center gap-1.5 text-danger hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-50`}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    Delete
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isUpdatingTask || isDeletingTask}
                  className={PRIMARY}
                >
                  {isUpdatingTask ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </div>
          </form>
        )}
      </dialog>

    </main>
  )
}
