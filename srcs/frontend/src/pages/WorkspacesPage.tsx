import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ProgressBar } from '../components/ProgressBar'
import { Pagination } from '../components/Pagination'
import AppShell from '../components/AppShell'
import { Avatar } from '../components/Avatar'
import WorkspaceDetail from '../features/workspaces/WorkspaceDetail'
import { calculateTaskProgress, workspacesApi } from '../features/workspaces/api/workspaces.api'
import { getAvatarByUsernameUrl } from '../features/profile/api/profile.api'
import { useAuth } from '../features/auth/context/useAuth'
import type {
  UpdatedWorkspaceResult,
  WorkspaceFilter,
  WorkspaceItem,
  WorkspaceMemberSummary,
  WorkspaceSort,
} from '../features/workspaces/types/workspace.types'
import { parseApiError } from '../features/auth/api/auth.api'
import ErrorPage from './ErrorPage'

const PAGE_LIMIT = 8
const CONTROL = 'rounded-md border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm text-foreground'
const PRIMARY = 'cursor-pointer rounded-md bg-primary px-4 py-2 text-sm font-semibold text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50'

function memberInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

function WorkspaceCard({
  workspace,
  currentUserUsername,
  currentUserAvatarId,
}: {
  workspace: WorkspaceItem
  currentUserUsername?: string
  currentUserAvatarId?: string | null
}) {
  const {
    id,
    name,
    description,
    taskCount = 0,
    doneTaskCount,
    progressPercentage = 0,
    members = [],
  } = workspace

  const percent =
    doneTaskCount !== undefined
      ? taskCount === 0
        ? 0
        : Math.round((doneTaskCount * 100) / taskCount)
      : progressPercentage

  return (
    <li className="min-w-0">
      <Link to={`/workspaces/${id}`} className="block h-full rounded-lg border border-foreground/10 bg-surface p-3 hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-primary sm:p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="min-w-0 text-lg leading-tight wrap-anywhere">{name}</h2>
          <span className="shrink-0 rounded-full bg-foreground/5 px-2.5 py-1 text-xs text-primary">
            {doneTaskCount !== undefined && taskCount > 0
              ? `${doneTaskCount}/${taskCount} done`
              : `${taskCount} ${taskCount === 1 ? 'task' : 'tasks'}`}
          </span>
        </div>
        <p className="mt-2 truncate text-sm text-muted" title={description ?? undefined}>{description || 'No description'}</p>
        <div className="mt-3"><ProgressBar value={percent} label={`${name} task progress`} /></div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <ul className="flex min-h-8 -space-x-2" aria-label="Workspace members" role="list">
            {members.map((member) => {
              const avatarVersion =
                currentUserUsername && member.username === currentUserUsername
                  ? currentUserAvatarId
                  : undefined
              return (
                <li key={member.id} title={member.name} className="shrink-0">
                  <Avatar
                    initials={memberInitials(member.name)}
                    src={getAvatarByUsernameUrl(member.username, avatarVersion)}
                    badgeColor={member.badgeColor || '#6366F1'}
                    className="size-8 border border-surface text-xs"
                  />
                </li>
              )
            })}
          </ul>
          <span className="text-xs text-muted">{percent}%</span>
        </div>
      </Link>
    </li>
  )
}

export default function WorkspacesPage() {
  const { workspaceId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>([])
  const [detailState, setDetailState] = useState<{
    id: string
    workspace: WorkspaceItem | null
    notFound: boolean
    error: string | null
  } | null>(null)

  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [filter, setFilter] = useState<WorkspaceFilter>('all')
  const [sort, setSort] = useState<WorkspaceSort>('recent')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState<number | undefined>(undefined)

  const [fetchedKey, setFetchedKey] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const previousWorkspaceId = useRef<string | undefined>(workspaceId)

  useEffect(() => {
    if (previousWorkspaceId.current && !workspaceId) {
      setReloadKey((prev) => prev + 1)
    }
    previousWorkspaceId.current = workspaceId
  }, [workspaceId])

  const [isCreating, setIsCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const createDialog = useRef<HTMLDialogElement>(null)

  const listQueryKey = `${sort}:${page}:${debouncedSearch}:${filter}:${reloadKey}`
  const isLoading = fetchedKey !== listQueryKey

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    workspacesApi
      .getWorkspaces(
        {
          sort,
          page,
          limit: PAGE_LIMIT,
          search: debouncedSearch || undefined,
          filter: filter !== 'all' ? filter : undefined,
        },
        controller.signal,
      )
      .then(async (res) => {
        if (!active) return
        setWorkspaces(res.workspaces)
        setTotalPages(res.totalPages)
        setError(null)
        setFetchedKey(listQueryKey)

        if (res.workspaces.length === 0) return

        const enrichResults = await Promise.allSettled(
          res.workspaces.map(async (ws) => {
            const [tasksRes, membersRes] = await Promise.allSettled([
              workspacesApi.getTasks(ws.id, controller.signal),
              workspacesApi.getMembers(ws.id, controller.signal),
            ])
            const stats =
              tasksRes.status === 'fulfilled' ? calculateTaskProgress(tasksRes.value) : null
            const memberSummaries: WorkspaceMemberSummary[] | null =
              membersRes.status === 'fulfilled'
                ? membersRes.value.map((member) => ({
                    id: member.id,
                    username: member.username,
                    name: member.displayName || member.username,
                    badgeColor: member.badgeColor,
                  }))
                : null
            return { id: ws.id, stats, members: memberSummaries }
          }),
        )

        if (!active || controller.signal.aborted) return

        const enrichById = new Map<
          string,
          {
            stats: { taskCount: number; doneTaskCount: number; progressPercentage: number } | null
            members: WorkspaceMemberSummary[] | null
          }
        >()
        for (const result of enrichResults) {
          if (result.status === 'fulfilled') {
            enrichById.set(result.value.id, {
              stats: result.value.stats,
              members: result.value.members,
            })
          }
        }

        if (enrichById.size > 0) {
          setWorkspaces((current) =>
            current.map((ws) => {
              const enriched = enrichById.get(ws.id)
              if (!enriched) return ws
              return {
                ...ws,
                ...(enriched.stats ?? {}),
                ...(enriched.members ? { members: enriched.members } : {}),
              }
            }),
          )
        }
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return
        setError(parseApiError(err).message)
        setFetchedKey(listQueryKey)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [listQueryKey, sort, page, debouncedSearch, filter])

  const workspaceFromList = workspaceId
    ? workspaces.find(({ id }) => String(id) === workspaceId)
    : undefined

  useEffect(() => {
    if (!workspaceId || workspaceFromList || isLoading) return

    const controller = new AbortController()

    workspacesApi
      .getWorkspaceById(workspaceId, controller.signal)
      .then((ws) => {
        if (controller.signal.aborted) return
        setDetailState({ id: workspaceId, workspace: ws, notFound: !ws, error: null })
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        const parsed = parseApiError(err)
        setDetailState({
          id: workspaceId,
          workspace: null,
          notFound: parsed.status === 404,
          error: parsed.status === 404 ? null : parsed.message,
        })
      })

    return () => controller.abort()
  }, [workspaceId, workspaceFromList, isLoading])

  const query = search.trim().toLowerCase()
  const visibleWorkspaces = workspaces.filter(({ name, description, taskCount }) => {
    const matchesSearch = !query || `${name} ${description ?? ''}`.toLowerCase().includes(query)
    const matchesFilter = filter === 'all' || (filter === 'with-tasks' ? taskCount > 0 : taskCount === 0)
    return matchesSearch && matchesFilter
  })

  async function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const name = String(fields.get('name') ?? '').trim()
    const description = String(fields.get('description') ?? '').trim()

    if (!name || isCreating) return

    setCreateError(null)
    setIsCreating(true)
    try {
      const created = await workspacesApi.createWorkspace({ name, description })
      setWorkspaces((current) => [created, ...current.filter((item) => item.id !== created.id)])
      setSearch('')
      setDebouncedSearch('')
      setFilter('all')
      setSort('recent')
      setPage(1)
      form.reset()
      createDialog.current?.close()
    } catch (err) {
      setCreateError(parseApiError(err).message)
    } finally {
      setIsCreating(false)
    }
  }

  const handleWorkspaceUpdated = useCallback((updated: UpdatedWorkspaceResult) => {
    setWorkspaces((current) =>
      current.map((item) =>
        item.id === updated.id
          ? { ...item, name: updated.name, description: updated.description }
          : item,
      ),
    )
    setDetailState((current) =>
      current && current.workspace && current.workspace.id === updated.id
        ? {
            ...current,
            workspace: {
              ...current.workspace,
              name: updated.name,
              description: updated.description,
            },
          }
        : current,
    )
  }, [])

  const handleWorkspaceDeleted = useCallback(
    (deletedId: string) => {
      setWorkspaces((current) => current.filter((item) => item.id !== deletedId))
      setDetailState(null)
      navigate('/workspaces', { replace: true })
    },
    [navigate],
  )

  const handleMembersSynced = useCallback(
    (targetWorkspaceId: string, nextMembers: WorkspaceMemberSummary[]) => {
      setWorkspaces((current) =>
        current.map((item) =>
          item.id === targetWorkspaceId ? { ...item, members: nextMembers } : item,
        ),
      )
      setDetailState((current) =>
        current && current.workspace && current.workspace.id === targetWorkspaceId
          ? {
              ...current,
              workspace: { ...current.workspace, members: nextMembers },
            }
          : current,
      )
    },
    [],
  )

  const handleTaskStatsSynced = useCallback(
    (
      targetWorkspaceId: string,
      taskCount: number,
      doneTaskCount: number,
      progressPercentage: number,
    ) => {
      setWorkspaces((current) =>
        current.map((item) =>
          item.id === targetWorkspaceId
            ? { ...item, taskCount, doneTaskCount, progressPercentage }
            : item,
        ),
      )
      setDetailState((current) =>
        current && current.workspace && current.workspace.id === targetWorkspaceId
          ? {
              ...current,
              workspace: {
                ...current.workspace,
                taskCount,
                doneTaskCount,
                progressPercentage,
              },
            }
          : current,
      )
    },
    [],
  )

  const detailForRoute = workspaceId && detailState?.id === workspaceId ? detailState : null
  const detailNotFound = Boolean(detailForRoute?.notFound)
  const detailLoading = Boolean(workspaceId && !workspaceFromList && (isLoading || !detailForRoute))
  const detailError = detailForRoute?.error ?? error

  if (workspaceId && detailNotFound) return <ErrorPage code={404} />

  const activeWorkspace = workspaceFromList ?? detailForRoute?.workspace ?? null
  const hasNextPage = totalPages !== undefined ? page < totalPages : workspaces.length >= PAGE_LIMIT

  return (
    <AppShell activePage="/workspaces" search={
      <input
        type="search"
        aria-label={activeWorkspace ? 'Search tasks' : 'Search workspace names and descriptions'}
        placeholder={activeWorkspace ? 'Search tasks…' : 'Search workspaces…'}
        value={search}
        onChange={(event) => {
          setSearch(event.target.value)
          if (!activeWorkspace) setPage(1)
        }}
        className={`${CONTROL} w-full max-w-xs bg-background placeholder:text-muted`}
      />
    }>
      {workspaceId ? (
        activeWorkspace ? (
          <WorkspaceDetail
            key={activeWorkspace.id}
            workspace={activeWorkspace}
            search={search}
            onWorkspaceUpdated={handleWorkspaceUpdated}
            onWorkspaceDeleted={handleWorkspaceDeleted}
            onMembersSynced={handleMembersSynced}
            onTaskStatsSynced={handleTaskStatsSynced}
          />
        ) : (
          <main className="flex flex-1 items-center justify-center p-6 text-sm text-muted">
            {detailLoading ? 'Loading workspace…' : detailError ?? 'Unable to load workspace.'}
          </main>
        )
      ) : (
        <main className="flex flex-1 flex-col gap-[clamp(1.5rem,5dvh,3rem)] px-4 py-5 sm:px-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl leading-tight font-semibold uppercase">Workspaces</h1>
              <p className="text-sm text-muted">All workspaces you belong to</p>
            </div>
            <button
              className={PRIMARY}
              type="button"
              onClick={() => {
                setCreateError(null)
                createDialog.current?.showModal()
              }}
            >
              + New workspace
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              aria-label="Filter workspace cards"
              placeholder="Search workspaces…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              className={`${CONTROL} w-full sm:max-w-sm placeholder:text-muted`}
            />
            <div className="flex flex-wrap gap-3">
              <select
                aria-label="Filter by task count"
                value={filter}
                onChange={(event) => {
                  setFilter(event.target.value as WorkspaceFilter)
                  setPage(1)
                }}
                className={`${CONTROL} scheme-light [&>option]:bg-white [&>option]:text-black`}
              >
                <option value="all">Filter: All</option>
                <option value="with-tasks">With tasks</option>
                <option value="without-tasks">Without tasks</option>
              </select>
              <select
                aria-label="Sort workspaces"
                value={sort}
                onChange={(event) => {
                  setSort(event.target.value as WorkspaceSort)
                  setPage(1)
                }}
                className={`${CONTROL} scheme-light [&>option]:bg-white [&>option]:text-black`}
              >
                <option value="recent">Sort: Recent</option>
                <option value="name">Sort: Name</option>
                <option value="tasks">Sort: Task count</option>
              </select>
            </div>
          </div>

          {error && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm text-danger" role="alert">
              <span>{error}</span>
              <button
                type="button"
                className="cursor-pointer rounded-md border border-danger/40 px-3 py-1 text-xs hover:bg-danger/20"
                onClick={() => setReloadKey((prev) => prev + 1)}
              >
                Retry
              </button>
            </div>
          )}

          {isLoading ? (
            <p className="rounded-lg border border-foreground/10 bg-surface p-6 text-center text-muted" role="status">
              Loading workspaces…
            </p>
          ) : visibleWorkspaces.length > 0 ? (
            <>
              <ul className="grid gap-3 min-[500px]:grid-cols-2 md:grid-cols-3 lg:gap-5" role="list">
                {visibleWorkspaces.map((workspace) => (
                  <WorkspaceCard
                    key={workspace.id}
                    workspace={workspace}
                    currentUserUsername={user?.username}
                    currentUserAvatarId={user?.avatarFileId}
                  />
                ))}
              </ul>
              {totalPages !== undefined ? (
                <Pagination
                  page={page - 1}
                  pageCount={totalPages}
                  onChange={(nextZeroBasedPage) => setPage(nextZeroBasedPage + 1)}
                />
              ) : (page > 1 || hasNextPage) ? (
                <nav className="flex flex-wrap items-center justify-end gap-2 text-sm" aria-label="Pagination">
                  <button
                    type="button"
                    className="cursor-pointer rounded-md border border-foreground/15 bg-foreground/5 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={page <= 1}
                    onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                  >
                    Previous
                  </button>
                  <span className="text-muted" aria-live="polite">Page {page}</span>
                  <button
                    type="button"
                    className="cursor-pointer rounded-md border border-foreground/15 bg-foreground/5 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={!hasNextPage}
                    onClick={() => setPage((prev) => prev + 1)}
                  >
                    Next
                  </button>
                </nav>
              ) : null}
            </>
          ) : (
            <p className="rounded-lg border border-foreground/10 bg-surface p-6 text-center text-muted" role="status">
              {query || filter !== 'all' ? 'No workspaces match your search.' : 'No workspaces yet. Create your first workspace to get started.'}
            </p>
          )}
        </main>
      )}

      <dialog ref={createDialog} aria-labelledby="new-workspace-title" className="m-auto w-11/12 max-w-md rounded-xl border border-foreground/20 bg-surface p-5 text-foreground backdrop:bg-black/60">
        <form className="grid gap-4" onSubmit={createWorkspace}>
          <h2 id="new-workspace-title" className="text-xl font-semibold">New workspace</h2>
          <label className="grid gap-1 text-sm">
            Name
            <input name="name" required minLength={2} maxLength={150} pattern={'.*\\S.*'} className={CONTROL} />
          </label>
          <label className="grid gap-1 text-sm">
            Description
            <textarea name="description" rows={3} maxLength={2000} className={CONTROL} />
          </label>
          {createError && (
            <p className="rounded-md border border-danger/40 bg-danger/10 p-2 text-sm text-danger" role="alert">
              {createError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className={`${CONTROL} cursor-pointer`} onClick={() => createDialog.current?.close()}>Cancel</button>
            <button type="submit" disabled={isCreating} className={PRIMARY}>
              {isCreating ? 'Creating…' : 'Create workspace'}
            </button>
          </div>
        </form>
      </dialog>
    </AppShell>
  )
}
