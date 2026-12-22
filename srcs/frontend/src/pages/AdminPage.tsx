import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import axios from 'axios'
import {
  Eye,
  Pencil,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react'
import AppShell from '../components/AppShell'
import { Avatar } from '../components/Avatar'
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'
import { Pagination } from '../components/Pagination'
import { parseApiError } from '@/features/auth/api/auth.api'
import { useAuth } from '@/features/auth/context/useAuth'
import { adminApi } from '@/features/admin/api/admin.api'
import { getAvatarByUsernameUrl } from '@/features/profile/api/profile.api'
import type {
  AdminGlobalRole,
  AdminUserRecord,
} from '@/features/admin/types/admin.types'
import { profileInitials } from '../features/settings/profile-preview'

const TABS = ['Users', 'Roles & permissions', 'Workspaces', 'Audit log'] as const
const PAGE_SIZE = 10
const PANEL = 'min-w-0 rounded-lg border border-foreground/10 bg-surface p-4'
const CONTROL = 'rounded-md border border-foreground/15 bg-foreground/5 px-3 py-2 text-sm'
const SELECT = `${CONTROL} scheme-light [&>option]:bg-white [&>option]:text-black`
const ACTION =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-foreground/15 bg-foreground/5 px-2.5 py-1.5 text-xs font-medium hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-50'
const PRIMARY =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-medium text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50'
const COLUMNS =
  'lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(4.5rem,.55fr)_minmax(4.5rem,.6fr)_minmax(0,1.25fr)]'

const GLOBAL_ROLES: AdminGlobalRole[] = ['ADMIN', 'USER']

const ROLE_DETAILS: Record<AdminGlobalRole, string> = {
  ADMIN: 'Full platform administration: manage user accounts and assign global roles.',
  USER: 'Standard authenticated user: collaborate in workspaces, manage tasks, chat, and add friends.',
}

interface AuditEntry {
  action: string
  time: string
}

function formatDateTime(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString()
}

function deterministicBadgeColor(seed: string): string {
  const palette = ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6']
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return palette[hash % palette.length]
}

export default function AdminPage() {
  const { user: currentUser } = useAuth()
  const isAdmin = currentUser?.globalRole === 'ADMIN'

  const [tab, setTab] = useState<(typeof TABS)[number]>('Users')
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | AdminGlobalRole>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [page, setPage] = useState(0) // 0-based for <Pagination />
  const [reloadKey, setReloadKey] = useState(0)

  const [fetchState, setFetchState] = useState<{
    key: string
    users: AdminUserRecord[]
    total: number
    error: string | null
    forbidden: boolean
  } | null>(null)

  const [feedback, setFeedback] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [audit, setAudit] = useState<AuditEntry[]>([])

  // Create / Edit modal state
  const [editing, setEditing] = useState<AdminUserRecord | null>(null)
  const [formUsername, setFormUsername] = useState('')
  const [formEmail, setFormEmail] = useState('')
  const [formRole, setFormRole] = useState<AdminGlobalRole>('USER')
  const [formPassword, setFormPassword] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Inspect detail modal state (connects GET /api/v1/admin/users/:id)
  const [inspectedUser, setInspectedUser] = useState<AdminUserRecord | null>(null)
  const [isInspecting, setIsInspecting] = useState(false)
  const [inspectError, setInspectError] = useState<string | null>(null)

  // Deactivate / Enable confirmation modal state
  const [userToDeactivate, setUserToDeactivate] = useState<AdminUserRecord | null>(null)
  const [isDeactivating, setIsDeactivating] = useState(false)
  const [userToEnable, setUserToEnable] = useState<AdminUserRecord | null>(null)
  const [isEnabling, setIsEnabling] = useState(false)

  const formModalRef = useRef<HTMLDialogElement>(null)
  const detailModalRef = useRef<HTMLDialogElement>(null)
  const deactivateModalRef = useRef<HTMLDialogElement>(null)
  const enableModalRef = useRef<HTMLDialogElement>(null)

  const requestKey = `${page}:${reloadKey}`

  useEffect(() => {
    if (!isAdmin) return

    const controller = new AbortController()
    let active = true

    adminApi
      .listUsers({ page: page + 1, limit: PAGE_SIZE }, controller.signal)
      .then((res) => {
        if (!active) return
        setFetchState({
          key: requestKey,
          users: res.users,
          total: res.total,
          error: null,
          forbidden: false,
        })
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return
        const httpStatus = axios.isAxiosError(err) ? err.response?.status : undefined
        setFetchState({
          key: requestKey,
          users: [],
          total: 0,
          error: parseApiError(err).message,
          forbidden: httpStatus === 403,
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [isAdmin, page, requestKey])

  const isLoading = isAdmin && fetchState?.key !== requestKey
  const users = fetchState?.users ?? []
  const totalUsers = fetchState?.total ?? 0
  const loadError = fetchState?.error ?? null
  const isForbidden = !isAdmin || Boolean(fetchState?.forbidden)

  function recordAudit(action: string) {
    setAudit((prev) => [{ action, time: new Date().toLocaleString() }, ...prev])
  }

  function triggerReload() {
    setReloadKey((prev) => prev + 1)
  }

  function openCreateModal() {
    setEditing(null)
    setFormRole('USER')
    setFormUsername('')
    setFormEmail('')
    setFormPassword('')
    setFormError(null)
    formModalRef.current?.showModal()
  }

  function openEditModal(target: AdminUserRecord) {
    setEditing(target)
    setFormRole(target.globalRole)
    setFormUsername(target.username)
    setFormEmail(target.email)
    setFormPassword('')
    setFormError(null)
    formModalRef.current?.showModal()
  }

  function closeFormModal() {
    formModalRef.current?.close()
    setEditing(null)
    setFormError(null)
  }

  async function openInspectModal(target: AdminUserRecord) {
    setInspectedUser(target)
    setInspectError(null)
    setIsInspecting(true)
    detailModalRef.current?.showModal()
    try {
      const fresh = await adminApi.getUserById(target.id)
      setInspectedUser(fresh)
    } catch (err) {
      setInspectError(parseApiError(err).message)
    } finally {
      setIsInspecting(false)
    }
  }

  function closeInspectModal() {
    detailModalRef.current?.close()
    setInspectedUser(null)
    setInspectError(null)
  }

  function openDeactivateModal(target: AdminUserRecord) {
    setUserToDeactivate(target)
    setActionError(null)
    deactivateModalRef.current?.showModal()
  }

  function closeDeactivateModal() {
    deactivateModalRef.current?.close()
    setUserToDeactivate(null)
  }

  function openEnableModal(target: AdminUserRecord) {
    setUserToEnable(target)
    setActionError(null)
    enableModalRef.current?.showModal()
  }

  function closeEnableModal() {
    enableModalRef.current?.close()
    setUserToEnable(null)
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const username = formUsername.trim()
    const email = formEmail.trim().toLowerCase()

    if (!username || !email) {
      setFormError('Username and email are required.')
      return
    }

    setFormError(null)
    setActionError(null)
    setFeedback(null)
    setIsSubmitting(true)

    try {
      if (editing) {
        const payload: { username?: string; email?: string } = {}
        if (username !== editing.username) payload.username = username
        if (email !== editing.email.toLowerCase()) payload.email = email

        const profileChanged = Boolean(payload.username || payload.email)
        const roleChanged = formRole !== editing.globalRole
        if (!profileChanged && !roleChanged) {
          setFormError('No changes detected.')
          return
        }

        if (profileChanged) {
          const { user } = await adminApi.updateUser(editing.id, payload)
          setEditing(user)
          recordAudit(`Updated user #${user.id} (@${user.username})`)
        }
        if (roleChanged) {
          try {
            const user = await adminApi.updateUserRole(editing.id, formRole)
            recordAudit(`Changed @${user.username} to ${user.globalRole}`)
          } catch (err) {
            if (!profileChanged) throw err
            triggerReload()
            setFormError(`Profile saved. Role change failed. ${parseApiError(err).message}`)
            return
          }
        }
        setFeedback(`Updated user @${username}.`)
        closeFormModal()
        triggerReload()
      } else {
        if (!formPassword) {
          setFormError('Password is required when creating a user.')
          setIsSubmitting(false)
          return
        }
        const res = await adminApi.createUser({
          username,
          email,
          password: formPassword,
          globalRole: formRole,
        })
        setFeedback(`Created user @${res.user.username}.`)
        recordAudit(`Created user @${res.user.username} (${res.user.email})`)
        setPage(0)
        closeFormModal()
        triggerReload()
      }
    } catch (err) {
      setFormError(parseApiError(err).message)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleConfirmDeactivate() {
    if (!userToDeactivate) return
    const target = userToDeactivate
    setIsDeactivating(true)
    setActionError(null)
    setFeedback(null)

    try {
      await adminApi.deactivateUser(target.id)
      setFeedback(`Deactivated user @${target.username}.`)
      recordAudit(`Deactivated user #${target.id} (@${target.username})`)
      closeDeactivateModal()
      triggerReload()
    } catch (err) {
      setActionError(parseApiError(err).message)
      closeDeactivateModal()
    } finally {
      setIsDeactivating(false)
    }
  }

  async function handleConfirmEnable() {
    if (!userToEnable) return
    const target = userToEnable
    setIsEnabling(true)
    setActionError(null)
    setFeedback(null)

    try {
      const res = await adminApi.enableUser(target.id)
      setFeedback(`Reactivated user @${res.user.username}.`)
      recordAudit(`Reactivated user #${res.user.id} (@${res.user.username})`)
      closeEnableModal()
      triggerReload()
    } catch (err) {
      setActionError(parseApiError(err).message)
      closeEnableModal()
    } finally {
      setIsEnabling(false)
    }
  }

  const filterText = query.trim().toLowerCase()
  const filteredUsers = users.filter((item) => {
    const matchesSearch =
      !filterText ||
      `${item.username} ${item.displayName ?? ''} ${item.email}`
        .toLowerCase()
        .includes(filterText)
    const matchesRole = roleFilter === 'all' || item.globalRole === roleFilter
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' ? item.isActive : !item.isActive)
    return matchesSearch && matchesRole && matchesStatus
  })

  const pageCount = Math.max(1, Math.ceil(totalUsers / PAGE_SIZE))

  if (isForbidden) {
    return (
      <AppShell activePage="/admin/users" search={<span />}>
        <main className="flex flex-1 items-center justify-center p-6">
          <section className={`${PANEL} max-w-md space-y-3 text-center`}>
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-danger/15 text-danger">
              <ShieldAlert className="size-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-semibold">Admin access required</h1>
            <p className="text-sm text-muted">
              You do not have permission to view or manage platform users. This section requires
              the <strong>ADMIN</strong> global role.
            </p>
            <div className="pt-2">
              <Link to="/dashboard" className={PRIMARY}>
                Back to Dashboard
              </Link>
            </div>
          </section>
        </main>
      </AppShell>
    )
  }

  return (
    <AppShell
      activePage="/admin/users"
      search={
        <input
          type="search"
          aria-label="Search users on this page"
          placeholder="Search users on this page…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setTab('Users')
          }}
          className={`w-full max-w-sm ${CONTROL} placeholder:text-muted`}
        />
      }
    >
      <main className="flex-1 space-y-4 px-4 py-5 sm:px-7">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Admin — {tab}</h1>
            <p className="text-sm text-muted">
              Manage platform users and roles · {totalUsers}{' '}
              {totalUsers === 1 ? 'total user' : 'total users'}
            </p>
          </div>
          {tab === 'Users' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isLoading}
                onClick={triggerReload}
                className={`${ACTION} py-2`}
                aria-label="Refresh users"
              >
                <RefreshCw
                  className={`size-3.5 ${isLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Refresh
              </button>
              <button type="button" className={PRIMARY} onClick={openCreateModal}>
                <UserPlus className="size-4" aria-hidden="true" />
                Add user
              </button>
            </div>
          )}
        </header>

        {feedback && (
          <div
            className="flex items-center justify-between gap-2 rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-sm text-success"
            role="status"
          >
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss notification"
              className="cursor-pointer rounded p-0.5 hover:bg-success/20"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {(loadError || actionError) && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
            role="alert"
          >
            <span>{actionError ?? loadError}</span>
            {loadError && (
              <button
                type="button"
                onClick={triggerReload}
                className="cursor-pointer rounded border border-danger/40 px-2.5 py-0.5 text-xs hover:bg-danger/20"
              >
                Retry
              </button>
            )}
          </div>
        )}

        <div
          className="flex flex-wrap gap-x-4 border-b border-foreground/15"
          role="group"
          aria-label="Admin views"
        >
          {TABS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
              className="cursor-pointer border-b-2 border-transparent py-2 text-sm text-muted aria-pressed:border-primary aria-pressed:text-primary"
            >
              {name}
            </button>
          ))}
        </div>

        {tab === 'Users' && (
          <>
            <div className="flex flex-wrap gap-2">
              <input
                type="search"
                aria-label="Filter users"
                placeholder="Filter by name, username, or email…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className={`${CONTROL} w-full max-w-xs placeholder:text-muted`}
              />
              <select
                aria-label="Filter by role"
                className={SELECT}
                value={roleFilter}
                onChange={(event) =>
                  setRoleFilter(event.target.value as 'all' | AdminGlobalRole)
                }
              >
                <option value="all">All roles</option>
                {GLOBAL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by status"
                className={SELECT}
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value as 'all' | 'active' | 'inactive')
                }
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

            <section className={PANEL} aria-label="User management">
              <div
                className={`hidden gap-2 px-3 pb-2 text-xs uppercase text-muted lg:grid ${COLUMNS}`}
                aria-hidden="true"
              >
                <span>User</span>
                <span>Email</span>
                <span>Role</span>
                <span>Status</span>
                <span>Actions</span>
              </div>

              {isLoading && users.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted" role="status">
                  Loading users…
                </p>
              ) : filteredUsers.length === 0 ? (
                <p className="py-4 text-sm text-muted" role="status">
                  {users.length === 0
                    ? 'No users found.'
                    : 'No users on this page match your filters.'}
                </p>
              ) : (
                <ul className="grid gap-2 lg:gap-0" role="list">
                  {filteredUsers.map((item) => {
                    const displayLabel = item.displayName || item.username
                    const isSelf =
                      currentUser !== null && String(item.id) === String(currentUser.id)
                    return (
                      <li
                        key={item.id}
                        className={`grid min-w-0 items-center gap-2 rounded-md border border-foreground/10 p-3 text-sm sm:grid-cols-2 lg:rounded-none lg:border-x-0 lg:border-b-0 ${COLUMNS}`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Avatar
                            initials={profileInitials(displayLabel)}
                            src={getAvatarByUsernameUrl(
                              item.username,
                              isSelf ? currentUser?.avatarFileId : undefined,
                            )}
                            badgeColor={deterministicBadgeColor(item.username)}
                            className="size-8 shrink-0 text-xs"
                          />
                          <span className="min-w-0">
                            <span className="block truncate font-medium">
                              {displayLabel}
                              {isSelf && (
                                <span className="ml-1.5 text-xs text-muted">(you)</span>
                              )}
                            </span>
                            <span className="block truncate text-xs text-muted">
                              @{item.username}
                            </span>
                          </span>
                        </span>
                        <span className="text-muted wrap-anywhere">{item.email}</span>
                        <div>
                          <Badge>
                            <span className="sr-only">Role: </span>
                            {item.globalRole}
                          </Badge>
                        </div>
                        <span className={item.isActive ? 'text-emerald-400' : 'text-danger'}>
                          <span className="sr-only">Status: </span>
                          {item.isActive ? 'Active' : 'Inactive'}
                        </span>
                        <div className="flex flex-wrap gap-1.5 sm:col-span-2 lg:col-span-1">
                          <button
                            type="button"
                            onClick={() => void openInspectModal(item)}
                            aria-label={`View ${item.username}`}
                            className={ACTION}
                          >
                            <Eye className="size-3.5" aria-hidden="true" />
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label={`Edit ${item.username}`}
                            className={ACTION}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                            Edit
                          </button>
                          {!isSelf && item.isActive && (
                            <button
                              type="button"
                              onClick={() => openDeactivateModal(item)}
                              aria-label={`Deactivate ${item.username}`}
                              className={`${ACTION} border-danger/40 text-danger`}
                            >
                              <UserX className="size-3.5" aria-hidden="true" />
                              Deactivate
                            </button>
                          )}
                          {!item.isActive && (
                            <button
                              type="button"
                              onClick={() => openEnableModal(item)}
                              aria-label={`Enable ${item.username}`}
                              className={`${ACTION} border-emerald-500/40 text-emerald-400`}
                            >
                              <UserCheck className="size-3.5" aria-hidden="true" />
                              Enable
                            </button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            <Pagination page={page} pageCount={pageCount} onChange={setPage} />
          </>
        )}

        {tab === 'Roles & permissions' && (
          <dl className={`${PANEL} grid gap-3 sm:grid-cols-2`}>
            {GLOBAL_ROLES.map((r) => (
              <div key={r} className="rounded-md bg-foreground/5 p-3">
                <dt className="font-medium text-primary">{r}</dt>
                <dd className="mt-1 text-sm text-muted">{ROLE_DETAILS[r]}</dd>
              </div>
            ))}
          </dl>
        )}

        {tab === 'Workspaces' && (
          <section className={PANEL}>
            <h2 className="mb-2 font-medium">Workspace access</h2>
            <p className="mb-3 text-sm text-muted">
              Open a workspace and choose Members to manage workspace-level Owner, Moderator, and
              Member roles.
            </p>
            <Link to="/workspaces" className={PRIMARY}>
              Open workspaces
            </Link>
          </section>
        )}

        {tab === 'Audit log' && (
          <section className={PANEL}>
            <h2 className="mb-2 font-medium">Recent admin actions (this session)</h2>
            {audit.length === 0 ? (
              <p className="text-sm text-muted">No admin actions performed yet in this session.</p>
            ) : (
              <ul className="divide-y divide-foreground/10" role="list">
                {audit.map((entry, index) => (
                  <li key={index} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                    <span className="wrap-anywhere">{entry.action}</span>
                    <span className="text-xs text-muted">{entry.time}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>

      {/* Create / Edit User Modal */}
      <Modal
        ref={formModalRef}
        aria-labelledby="admin-user-form-title"
        onCancel={(event) => { if (isSubmitting) event.preventDefault() }}
        onClose={() => {
          setEditing(null)
          setFormError(null)
        }}
      >
        <form className="grid gap-3" onSubmit={handleFormSubmit}>
          <div className="flex items-center justify-between gap-2">
            <h2 id="admin-user-form-title" className="text-lg font-semibold">
              {editing ? `Edit @${editing.username}` : 'Add user'}
            </h2>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={closeFormModal}
              aria-label="Close"
              className="cursor-pointer rounded-md p-1 text-muted hover:bg-foreground/10 hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <label className="grid gap-1 text-sm">
            Username
            <input
              name="username"
              required
              minLength={3}
              maxLength={50}
              value={formUsername}
              onChange={(event) => setFormUsername(event.target.value)}
              className={CONTROL}
              placeholder="e.g. alice"
            />
          </label>

          <label className="grid gap-1 text-sm">
            Email
            <input
              name="email"
              type="email"
              required
              value={formEmail}
              onChange={(event) => setFormEmail(event.target.value)}
              className={CONTROL}
              placeholder="alice@example.com"
            />
          </label>

          {!editing ? (
            <label className="grid gap-1 text-sm">
              Password
              <input
                name="password"
                type="password"
                required
                minLength={8}
                value={formPassword}
                onChange={(event) => setFormPassword(event.target.value)}
                className={CONTROL}
                placeholder="Min 8 characters (letters + numbers/symbols)"
              />
            </label>
          ) : (
            <div className="flex flex-wrap items-center gap-2 rounded-md bg-foreground/5 px-3 py-2 text-xs text-muted">
              <span>Status:</span>
              <span className={editing.isActive ? 'text-emerald-400' : 'text-danger'}>
                {editing.isActive ? 'Active' : 'Inactive'}
              </span>
            </div>
          )}

          <label className="grid gap-1 text-sm">
            Global role
            <select
              name="globalRole"
              className={`${SELECT} disabled:opacity-60`}
              value={formRole}
              disabled={isSubmitting || (editing !== null && editing.id === String(currentUser?.id))}
              onChange={(event) => setFormRole(event.target.value as AdminGlobalRole)}
            >
              {GLOBAL_ROLES.map((role) => (
                <option key={role} value={role}>{role}</option>
              ))}
            </select>
          </label>

          {formError && (
            <p
              className="rounded-md border border-danger/40 bg-danger/10 p-2 text-xs text-danger"
              role="alert"
            >
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={closeFormModal}
              className={`${ACTION} px-4 py-2 text-sm`}
            >
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting} className={PRIMARY}>
              {isSubmitting
                ? editing
                  ? 'Saving…'
                  : 'Creating…'
                : editing
                  ? 'Save changes'
                  : 'Create user'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Inspect User Details Modal (GET /api/v1/admin/users/:id) */}
      <Modal ref={detailModalRef} aria-labelledby="admin-user-detail-title">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 id="admin-user-detail-title" className="text-lg font-semibold">
              User details
            </h2>
            <button
              type="button"
              onClick={closeInspectModal}
              aria-label="Close"
              className="cursor-pointer rounded-md p-1 text-muted hover:bg-foreground/10 hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          {inspectError && (
            <p className="rounded-md border border-danger/40 bg-danger/10 p-2 text-xs text-danger" role="alert">
              {inspectError}
            </p>
          )}

          {inspectedUser && (
            <>
              <div className="flex items-center gap-3 rounded-lg bg-foreground/5 p-3">
                <Avatar
                  initials={profileInitials(inspectedUser.displayName || inspectedUser.username)}
                  src={getAvatarByUsernameUrl(
                    inspectedUser.username,
                    currentUser !== null && String(inspectedUser.id) === String(currentUser.id)
                      ? currentUser.avatarFileId
                      : undefined,
                  )}
                  badgeColor={deterministicBadgeColor(inspectedUser.username)}
                  className="size-12 text-sm"
                />
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {inspectedUser.displayName || inspectedUser.username}
                  </p>
                  <p className="truncate text-xs text-muted">@{inspectedUser.username}</p>
                </div>
              </div>
              <dl className="grid gap-2 text-sm">
              <div className="flex justify-between gap-2 border-b border-foreground/10 pb-1.5">
                <dt className="text-muted">ID</dt>
                <dd className="font-mono">{inspectedUser.id}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-foreground/10 pb-1.5">
                <dt className="text-muted">Username</dt>
                <dd>@{inspectedUser.username}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-foreground/10 pb-1.5">
                <dt className="text-muted">Display name</dt>
                <dd>{inspectedUser.displayName || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-foreground/10 pb-1.5">
                <dt className="text-muted">Email</dt>
                <dd className="wrap-anywhere">{inspectedUser.email}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-foreground/10 pb-1.5">
                <dt className="text-muted">Role</dt>
                <dd><Badge>{inspectedUser.globalRole}</Badge></dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-foreground/10 pb-1.5">
                <dt className="text-muted">Status</dt>
                <dd className={inspectedUser.isActive ? 'text-emerald-400' : 'text-danger'}>
                  {inspectedUser.isActive ? 'Active' : 'Inactive'}
                </dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-foreground/10 pb-1.5">
                <dt className="text-muted">Created</dt>
                <dd>{formatDateTime(inspectedUser.createdAt)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Updated</dt>
                <dd>{formatDateTime(inspectedUser.updatedAt)}</dd>
              </div>
            </dl>
            </>
          )}

          {isInspecting && (
            <p className="text-xs text-muted" role="status">
              Refreshing latest details…
            </p>
          )}

          <div className="flex justify-end gap-2">
            {inspectedUser && (
              <Link
                to={`/users/${encodeURIComponent(inspectedUser.username)}`}
                onClick={closeInspectModal}
                className={`${ACTION} px-3 py-2 text-sm`}
              >
                Open profile
              </Link>
            )}
            <button type="button" onClick={closeInspectModal} className={PRIMARY}>
              Close
            </button>
          </div>
        </div>
      </Modal>

      {/* Deactivate User Confirmation Modal (DELETE /api/v1/admin/users/:id) */}
      <Modal ref={deactivateModalRef} aria-labelledby="deactivate-user-title">
        <div className="space-y-4">
          <h2 id="deactivate-user-title" className="text-lg font-semibold">
            Deactivate user?
          </h2>
          <p className="text-sm text-muted">
            Are you sure you want to deactivate{' '}
            <strong>@{userToDeactivate?.username ?? ''}</strong> ({userToDeactivate?.email ?? ''})?
            Their account will be marked inactive.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={isDeactivating}
              onClick={closeDeactivateModal}
              className={`${ACTION} px-4 py-2 text-sm`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeactivating}
              onClick={() => void handleConfirmDeactivate()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-danger px-4 py-2 text-sm font-semibold text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <UserX className="size-4" aria-hidden="true" />
              {isDeactivating ? 'Deactivating…' : 'Deactivate user'}
            </button>
          </div>
        </div>
      </Modal>
      <Modal ref={enableModalRef} aria-labelledby="enable-user-title">
        <div className="space-y-4">
          <h2 id="enable-user-title" className="text-lg font-semibold">
            Enable user?
          </h2>
          <p className="text-sm text-muted">
            Are you sure you want to reactivate{' '}
            <strong>@{userToEnable?.username ?? ''}</strong> ({userToEnable?.email ?? ''})?
            They will be able to sign in again.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={isEnabling}
              onClick={closeEnableModal}
              className={`${ACTION} px-4 py-2 text-sm`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isEnabling}
              onClick={() => void handleConfirmEnable()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <UserCheck className="size-4" aria-hidden="true" />
              {isEnabling ? 'Enabling…' : 'Enable user'}
            </button>
          </div>
        </div>
      </Modal>
    </AppShell>
  )
}
