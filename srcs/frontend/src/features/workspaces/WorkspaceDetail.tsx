import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import { useAuth } from '@/features/auth/context/useAuth'
import { parseApiError } from '@/features/auth/api/auth.api'
import AddTaskDialog from './AddTaskDialog'
import type { TaskPriority } from './AddTaskDialog'
import { workspacesApi } from './api/workspaces.api'
import type {
  UpdatedWorkspaceResult,
  WorkspaceItem,
  WorkspaceMember,
  WorkspaceMemberSummary,
} from './types/workspace.types'
import { initialWorkspaceTabs, MEMBER_NAMES } from './workspace-preview-data'
import { WorkspaceActivity } from './WorkspaceActivity'
import { WorkspaceChat } from './WorkspaceChat'
import { WorkspaceFiles } from './WorkspaceFiles'
import { WorkspaceMembers } from './WorkspaceMembers'
import { CONTROL, PRIMARY } from './workspace-styles'

const VIEWS = ['Tasks', 'Chat', 'Files', 'Members', 'Activity'] as const

const STATUS_COLUMNS = ['To do', 'In progress', 'Done'] as const

type Task = {
  id: number
  title: string
  description: string
  status: typeof STATUS_COLUMNS[number]
  priority: TaskPriority
  assignee: string
}

const PRIORITY_COLORS = {
  High: 'text-danger',
  Medium: 'text-primary',
  Low: 'text-emerald-400',
}

const SAMPLE_TASKS: Record<string, Omit<Task, 'id'>[]> = {
  'ws-001': [
    { title: 'Order supplies', description: 'Check the stock list and order the supplies needed for this week’s kitchen prep.', status: 'To do', priority: 'High', assignee: 'SM' },
    { title: 'Clean freezer', description: 'Empty and sanitize the freezer, then put labeled items back in their assigned sections.', status: 'To do', priority: 'Low', assignee: 'YK' },
    { title: 'Update menu prices', description: 'Review ingredient costs and update the prices on the menu.', status: 'To do', priority: 'Medium', assignee: 'AL' },
    { title: 'Prep weekly menu', description: 'Draft the weekly menu and confirm ingredients and preparation times with the kitchen team.', status: 'In progress', priority: 'High', assignee: 'SM' },
    { title: 'Inventory check', description: 'Count the ingredients in storage and note any items that need to be reordered.', status: 'In progress', priority: 'Medium', assignee: 'YK' },
    { title: 'Train new cook', description: 'Walk the new cook through the prep stations, opening checklist, and safety procedures.', status: 'Done', priority: 'Medium', assignee: 'AL' },
    { title: 'Fix oven timer', description: 'Check the oven timer and test it after the repair.', status: 'Done', priority: 'Low', assignee: 'SM' },
  ],
  'ws-002': [
    { title: 'Update the floor plan', description: 'Review seating capacity and update the floor plan for the next service.', status: 'To do', priority: 'Medium', assignee: 'AL' },
    { title: 'Prepare the shift schedule', description: 'Confirm availability and publish the next shift schedule.', status: 'In progress', priority: 'High', assignee: 'SM' },
    { title: 'Review customer feedback', description: 'Read recent feedback and summarize the issues the team should address.', status: 'Done', priority: 'Low', assignee: 'YK' },
  ],
}

function toMemberSummaries(members: WorkspaceMember[]): WorkspaceMemberSummary[] {
  return members.map((member) => ({
    id: member.id,
    name: member.displayName || member.username,
    badgeColor: member.badgeColor,
  }))
}

export default function WorkspaceDetail({
  workspace,
  search,
  onWorkspaceUpdated,
  onWorkspaceDeleted,
  onMembersSynced,
}: {
  workspace: WorkspaceItem
  search: string
  onWorkspaceUpdated?: (updated: UpdatedWorkspaceResult) => void
  onWorkspaceDeleted?: (workspaceId: string) => void
  onMembersSynced?: (workspaceId: string, members: WorkspaceMemberSummary[]) => void
}) {
  const { user } = useAuth()
  const [view, setView] = useState<typeof VIEWS[number]>('Tasks')
  const [members, setMembers] = useState<WorkspaceMember[]>([])
  const [membersLoading, setMembersLoading] = useState(true)
  const [membersError, setMembersError] = useState<string | null>(null)
  const [membersReloadKey, setMembersReloadKey] = useState(0)

  const [tabs, setTabs] = useState(() =>
    initialWorkspaceTabs(workspace.id === 'ws-001' || workspace.name === 'Kitchen'),
  )
  const workspaceDescription = workspace.description ?? ''

  const [editName, setEditName] = useState(workspace.name)
  const [editDescription, setEditDescription] = useState(workspace.description ?? '')
  const [editError, setEditError] = useState<string | null>(null)
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const editDialog = useRef<HTMLDialogElement>(null)

  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const addActivity = useCallback((text: string, detail: string) => {
    setTabs((current) => ({ ...current, activity: [{ day: 'Today', text, detail }, ...current.activity] }))
  }, [])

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

  const reloadMembers = useCallback(
    async (activity?: string) => {
      try {
        const list = await workspacesApi.getMembers(workspace.id)
        setMembers(list)
        setMembersError(null)
        onMembersSynced?.(workspace.id, toMemberSummaries(list))
        if (activity) addActivity(activity, 'Membership changed')
      } catch (err) {
        setMembersError(parseApiError(err).message)
      }
    },
    [workspace.id, onMembersSynced, addActivity],
  )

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
      addActivity(`You updated workspace details`, 'Workspace updated')
      editDialog.current?.close()
    } catch (err) {
      setEditError(parseApiError(err).message)
    } finally {
      setIsSavingEdit(false)
    }
  }

  async function handleDeleteWorkspace() {
    if (!canDeleteWorkspace || isDeleting) return
    if (!window.confirm(`Delete workspace "${workspace.name}"? This cannot be undone.`)) return

    setDeleteError(null)
    setIsDeleting(true)
    try {
      await workspacesApi.deleteWorkspace(workspace.id)
      onWorkspaceDeleted?.(workspace.id)
    } catch (err) {
      setDeleteError(parseApiError(err).message)
      setIsDeleting(false)
    }
  }

  const [tasks, setTasks] = useState(() => (SAMPLE_TASKS[workspace.id] ?? []).map((task, id) => ({ ...task, id })))
  const [selectedId, setSelectedId] = useState<number>()
  const taskDialog = useRef<HTMLDialogElement>(null)
  const selectedTask = tasks.find(({ id }) => id === selectedId)
  const previousStatus = selectedTask?.status === 'Done' ? 'In progress' : 'To do'
  const nextStatus = selectedTask?.status === 'To do' ? 'In progress' : 'Done'

  function openTask(id: number) {
    setSelectedId(id)
    taskDialog.current?.showModal()
  }

  function addTask(draft: Pick<Task, 'title' | 'description' | 'priority'>) {
    setTasks((current) => [
      ...current,
      { ...draft, id: current.length, status: 'To do', assignee: '' },
    ])
    addActivity(`You created ${draft.title}`, 'Task added')
  }

  function moveTask(status: Task['status']) {
    if (!selectedTask || selectedTask.status === status) return
    setTasks((current) => current.map((task) =>
      task.id === selectedTask.id ? { ...task, status } : task,
    ))
    addActivity(`You moved ${selectedTask.title} to ${status}`, 'Task status changed')
  }

  const query = search.trim().toLowerCase()
  const visibleTasks = tasks.filter(({ title, assignee }) =>
    `${title} ${MEMBER_NAMES[assignee] ?? ''}`.toLowerCase().includes(query),
  )

  const memberCount = membersLoading ? workspace.members.length : members.length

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
            {memberCount} {memberCount === 1 ? 'member' : 'members'} · {workspace.taskCount} {workspace.taskCount === 1 ? 'task' : 'tasks'}
          </p>
          {workspaceDescription && <p className="mt-1 text-sm break-words text-muted">{workspaceDescription}</p>}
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
              onClick={() => void handleDeleteWorkspace()}
              disabled={isDeleting}
              className={`${CONTROL} inline-flex cursor-pointer items-center gap-1.5 text-danger hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              {isDeleting ? 'Deleting…' : 'Delete'}
            </button>
          )}
          {view === 'Tasks' && <AddTaskDialog onAdd={addTask} />}
          {view === 'Chat' && <button type="button" className="cursor-pointer rounded-md bg-primary px-4 py-2 text-sm text-background" onClick={() => setView('Members')}>View members</button>}
          {view === 'Activity' && <button type="button" className="cursor-pointer rounded-md bg-primary px-4 py-2 text-sm text-background" onClick={() => setView('Tasks')}>View tasks</button>}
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
        <div className="grid items-start gap-4 lg:grid-cols-3">
          {STATUS_COLUMNS.map((status) => {
            const columnTasks = visibleTasks.filter((task) => task.status === status)
            return (
              <section key={status} className="min-w-0 rounded-lg border border-foreground/10 bg-surface p-3">
                <h2 className="mb-3 flex items-center justify-between font-medium">
                  {status}
                  <span className="rounded-full bg-foreground/5 px-2 py-0.5 text-xs text-muted">{columnTasks.length}</span>
                </h2>
                <ul className="grid gap-2" role="list">
                  {columnTasks.map(({ id, title, priority, assignee }) => (
                    <li key={id}>
                      <button type="button" onClick={() => openTask(id)} className="w-full cursor-pointer rounded-md border border-foreground/10 bg-foreground/5 p-3 text-left hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-primary">
                        <span className="block text-sm wrap-anywhere">{title}</span>
                        <span className="mt-2 flex flex-wrap justify-between gap-2 text-xs">
                          <span className={PRIORITY_COLORS[priority]}>{priority}</span>
                          <span className="text-muted">{MEMBER_NAMES[assignee] ?? 'Unassigned'}</span>
                        </span>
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

      {view === 'Chat' && (
        <WorkspaceChat name={workspace.name} description={workspaceDescription} memberCount={memberCount} messages={tabs.messages} onFiles={() => setView('Files')} onSend={(message) => {
          setTabs((current) => ({ ...current, messages: [...current.messages, message] }))
          addActivity('You sent a message', 'Chat')
        }} />
      )}
      {view === 'Files' && (
        <WorkspaceFiles name={workspace.name} files={tabs.files} onUpload={(file) => {
          setTabs((current) => ({ ...current, files: [...current.files, file] }))
          addActivity(`You added ${file.name}`, 'File added in preview')
        }} />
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
          onMembersChange={(nextMembers, activity) => {
            setMembers(nextMembers)
            onMembersSynced?.(workspace.id, toMemberSummaries(nextMembers))
            addActivity(activity, 'Membership changed')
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

      <dialog ref={taskDialog} aria-labelledby="task-title" className="m-auto w-11/12 max-w-2xl rounded-xl border border-foreground/15 bg-surface p-5 text-foreground backdrop:bg-black/60 sm:p-6">
        {selectedTask && (
          <>
            <header className="mb-4 flex items-start justify-between gap-4">
              <h2 id="task-title" className="min-w-0 text-xl font-semibold wrap-anywhere">{selectedTask.title}</h2>
              <form method="dialog">
                <button className="cursor-pointer rounded-md px-2 py-1 text-sm text-muted hover:bg-foreground/10">Close</button>
              </form>
            </header>
            <p className="text-sm wrap-anywhere whitespace-pre-wrap">{selectedTask.description || 'No description.'}</p>
            <dl className="mt-4 grid gap-2 text-sm">
              <div className="flex gap-2"><dt className="text-muted">Assignee</dt><dd>{MEMBER_NAMES[selectedTask.assignee] ?? 'Unassigned'}</dd></div>
              <div className="flex gap-2"><dt className="text-muted">Priority</dt><dd className={PRIORITY_COLORS[selectedTask.priority]}>{selectedTask.priority}</dd></div>
              <div className="flex gap-2"><dt className="text-muted">Status</dt><dd role="status">{selectedTask.status}</dd></div>
            </dl>

            <div className="mt-6 flex justify-between gap-3 border-t border-foreground/10 pt-4">
              <button type="button" onClick={() => moveTask(previousStatus)} disabled={selectedTask.status === previousStatus} className="cursor-pointer rounded-md border border-foreground/15 px-4 py-2 text-sm hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-50">
                Back to {previousStatus}
              </button>
              <button type="button" onClick={() => moveTask(nextStatus)} disabled={selectedTask.status === nextStatus} className="cursor-pointer rounded-md bg-primary px-4 py-2 text-sm font-medium text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
                {selectedTask.status === nextStatus ? 'Done' : `Move to ${nextStatus}`}
              </button>
            </div>
          </>
        )}
      </dialog>

      {view === 'Activity' && <WorkspaceActivity name={workspace.name} activity={tabs.activity} />}
    </main>
  )
}
