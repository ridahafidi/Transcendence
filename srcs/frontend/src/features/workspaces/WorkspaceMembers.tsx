import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { AlertTriangle, Crown, Shield, Trash2, UserPlus, X } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { Modal } from '@/components/Modal'
import { parseApiError } from '@/features/auth/api/auth.api'
import { useAuth } from '@/features/auth/context/useAuth'
import { getAvatarByUsernameUrl } from '@/features/profile/api/profile.api'
import { profileInitials } from '@/features/settings/profile-preview'
import { workspacesApi } from './api/workspaces.api'
import type {
  AssignableWorkspaceRole,
  WorkspaceMember,
  WorkspaceMemberRole,
} from './types/workspace.types'
import { CONTROL, PANEL, PRIMARY } from './workspace-styles'

const ROLE_SELECT = `${CONTROL} scheme-light [&>option]:bg-white [&>option]:text-black`
const MEMBER_COLUMNS = 'lg:grid-cols-[minmax(0,1.4fr)_minmax(6rem,0.55fr)_minmax(6rem,0.6fr)_minmax(0,1.4fr)]'
const USERNAME_REGEX = /^[a-zA-Z0-9_]+$/

const ROLE_LABELS: Record<WorkspaceMemberRole, string> = {
  OWNER: 'Owner',
  MODERATOR: 'Moderator',
  MEMBER: 'Member',
}

function formatJoinedDate(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function WorkspaceMembers({
  workspaceId,
  members,
  currentUserId,
  isLoading,
  error,
  onRetry,
  onMembersReload,
  onMembersChange,
}: {
  workspaceId: string
  members: WorkspaceMember[]
  currentUserId: string | undefined
  isLoading: boolean
  error: string | null
  onRetry: () => void
  onMembersReload: (activity?: string) => Promise<void>
  onMembersChange: (members: WorkspaceMember[], activity: string) => void
}) {
  const { user: authUser } = useAuth()
  const [addError, setAddError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionFeedback, setActionFeedback] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const [busyUserId, setBusyUserId] = useState<string | null>(null)
  const [memberToRemove, setMemberToRemove] = useState<WorkspaceMember | null>(null)
  const [memberToTransfer, setMemberToTransfer] = useState<WorkspaceMember | null>(null)
  const removeDialog = useRef<HTMLDialogElement>(null)
  const transferDialog = useRef<HTMLDialogElement>(null)

  const currentRole = currentUserId
    ? members.find((member) => String(member.id) === String(currentUserId))?.role
    : undefined
  const isOwner = currentRole === 'OWNER'
  const isModerator = currentRole === 'MODERATOR'
  const canAddMembers = isOwner || isModerator

  async function handleAddMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canAddMembers || isAdding) return

    const form = event.currentTarget
    const formData = new FormData(form)
    const username = String(formData.get('username') ?? '').trim()
    const requestedRole = String(formData.get('role') ?? 'MEMBER')
    const role: AssignableWorkspaceRole =
      isOwner && requestedRole === 'MODERATOR' ? 'MODERATOR' : 'MEMBER'

    setAddError('')
    setActionError('')

    if (username.length < 3 || username.length > 20 || !USERNAME_REGEX.test(username)) {
      setAddError('Username must be 3–20 characters (letters, numbers, and underscores only).')
      return
    }

    if (members.some((member) => member.username.toLowerCase() === username.toLowerCase())) {
      setAddError('This user is already a member of this workspace.')
      return
    }

    setIsAdding(true)
    try {
      await workspacesApi.addMember(workspaceId, { username, role })
      form.reset()
      await onMembersReload(`You added @${username} as ${ROLE_LABELS[role]}`)
    } catch (err) {
      setAddError(parseApiError(err).message)
    } finally {
      setIsAdding(false)
    }
  }

  async function handleRoleChange(member: WorkspaceMember, nextRole: AssignableWorkspaceRole) {
    if (!isOwner || member.role === 'OWNER' || member.role === nextRole || busyUserId) return

    setActionError('')
    setBusyUserId(member.id)
    try {
      await workspacesApi.updateMemberRole(workspaceId, member.id, { role: nextRole })
      const nextMembers = members.map((item) =>
        item.id === member.id ? { ...item, role: nextRole } : item,
      )
      const label = member.displayName || `@${member.username}`
      onMembersChange(nextMembers, `You changed ${label}’s role to ${ROLE_LABELS[nextRole]}`)
    } catch (err) {
      setActionError(parseApiError(err).message)
    } finally {
      setBusyUserId(null)
    }
  }

  function requestTransferOwnership(member: WorkspaceMember) {
    if (!isOwner || member.role === 'OWNER' || busyUserId) return
    if (currentUserId && String(member.id) === String(currentUserId)) return
    setActionError('')
    setActionFeedback('')
    setMemberToTransfer(member)
    transferDialog.current?.showModal()
  }

  async function confirmTransferOwnership() {
    if (!memberToTransfer || busyUserId) return

    const member = memberToTransfer
    const label = member.displayName || `@${member.username}`

    setActionError('')
    setActionFeedback('')
    setBusyUserId(member.id)
    try {
      const result = await workspacesApi.transferOwnership(workspaceId, member.id)
      const nextMembers = members.map((item) => {
        if (String(item.id) === result.newOwnerId) {
          return { ...item, role: 'OWNER' as WorkspaceMemberRole }
        }
        if (String(item.id) === result.previousOwnerId) {
          return { ...item, role: result.formerOwnerRole }
        }
        return item
      })
      transferDialog.current?.close()
      setMemberToTransfer(null)
      setActionFeedback(
        `Transferred workspace ownership to ${label}. Your role is now ${ROLE_LABELS[result.formerOwnerRole]}.`,
      )
      onMembersChange(nextMembers, `You transferred workspace ownership to ${label}`)
      void onMembersReload()
    } catch (err) {
      setActionError(parseApiError(err).message)
    } finally {
      setBusyUserId(null)
    }
  }

  function requestRemoveMember(member: WorkspaceMember) {
    const canRemove = isOwner || (isModerator && member.role === 'MEMBER')
    if (!canRemove || member.role === 'OWNER' || busyUserId) return
    setActionError('')
    setMemberToRemove(member)
    removeDialog.current?.showModal()
  }

  async function confirmRemoveMember() {
    if (!memberToRemove || busyUserId) return

    const member = memberToRemove
    const label = member.displayName || `@${member.username}`

    setActionError('')
    setBusyUserId(member.id)
    try {
      await workspacesApi.removeMember(workspaceId, member.id)
      const nextMembers = members.filter((item) => item.id !== member.id)
      removeDialog.current?.close()
      setMemberToRemove(null)
      onMembersChange(nextMembers, `You removed ${label} from the workspace`)
    } catch (err) {
      setActionError(parseApiError(err).message)
    } finally {
      setBusyUserId(null)
    }
  }

  return (
    <div className="grid gap-4">
      {canAddMembers && (
        <form id="add-workspace-member" className={PANEL} onSubmit={handleAddMember} noValidate>
          <h2 className="mb-2 flex items-center gap-2 font-medium">
            <UserPlus className="size-4 text-primary" aria-hidden="true" />
            Add a member
          </h2>
          <div className="flex flex-wrap gap-2">
            <input
              id="workspace-member-username"
              name="username"
              required
              minLength={3}
              maxLength={20}
              aria-label="Username"
              placeholder="Enter username…"
              className={`${CONTROL} min-w-0 flex-1 basis-full sm:basis-40`}
              disabled={isAdding}
            />
            <select
              name="role"
              aria-label="New member role"
              className={ROLE_SELECT}
              disabled={isAdding}
            >
              <option value="MEMBER">Role: Member</option>
              {isOwner && <option value="MODERATOR">Role: Moderator</option>}
            </select>
            <button type="submit" disabled={isAdding} className={PRIMARY}>
              {isAdding ? 'Adding…' : 'Add member'}
            </button>
          </div>
          {addError && <p className="mt-2 text-sm text-danger" role="alert">{addError}</p>}
        </form>
      )}

      <section className={PANEL}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-medium">Members ({members.length})</h2>
          {currentRole && (
            <span className="inline-flex items-center gap-1 rounded-full bg-foreground/5 px-2.5 py-0.5 text-xs text-muted">
              <Shield className="size-3 text-primary" aria-hidden="true" />
              Your role: {ROLE_LABELS[currentRole]}
            </span>
          )}
        </div>
        <p className="mb-3 text-sm text-muted">
          Moderators can add and remove members. Owners manage roles and workspace settings.
        </p>

        {error && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="cursor-pointer rounded-md border border-danger/40 px-3 py-1 text-xs hover:bg-danger/20"
              onClick={onRetry}
            >
              Retry
            </button>
          </div>
        )}

        {actionFeedback && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-md border border-success/40 bg-success/10 p-3 text-sm text-success" role="status">
            <span>{actionFeedback}</span>
            <button
              type="button"
              onClick={() => setActionFeedback('')}
              aria-label="Dismiss message"
              className="cursor-pointer rounded p-0.5 hover:bg-success/20"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {actionError && (
          <p className="mb-3 rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">
            {actionError}
          </p>
        )}

        {isLoading ? (
          <p className="py-4 text-sm text-muted" role="status">Loading members…</p>
        ) : members.length === 0 ? (
          <p className="py-4 text-sm text-muted">No members found.</p>
        ) : (
          <>
            <div className={`hidden gap-3 px-3 pb-2 text-xs uppercase text-muted lg:grid ${MEMBER_COLUMNS}`} aria-hidden="true">
              <span>User</span>
              <span>Role</span>
              <span>Joined</span>
              <span>Actions</span>
            </div>
            <ul className="grid min-w-0 gap-2 lg:gap-0" aria-label="Workspace members" role="list">
              {members.map((member) => {
                const displayName = member.displayName || member.username
                const isSelf = currentUserId !== undefined && String(member.id) === String(currentUserId)
                const isBusy = busyUserId === member.id
                const canRemove = isOwner || (isModerator && member.role === 'MEMBER')

                return (
                  <li
                    key={member.id}
                    className={`grid min-w-0 items-center gap-3 rounded-md border border-foreground/10 p-3 sm:grid-cols-[minmax(0,1fr)_auto] lg:rounded-none lg:border-x-0 lg:border-b-0 ${MEMBER_COLUMNS}`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar
                        initials={profileInitials(displayName)}
                        src={getAvatarByUsernameUrl(
                          member.username,
                          isSelf ? authUser?.avatarFileId : undefined,
                        )}
                        badgeColor={member.badgeColor || '#6366F1'}
                        className="size-8 text-xs"
                      />
                      <div className="min-w-0 wrap-anywhere">
                        <p className="font-medium">
                          {displayName}
                          {isSelf && <span className="ml-1.5 text-xs text-muted">(you)</span>}
                        </p>
                        <p className="text-xs text-muted">@{member.username}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm sm:flex-col lg:contents">
                      <p className={member.role === 'OWNER' ? 'text-primary' : 'text-muted'}>
                        <span className="sr-only">Role: </span>
                        {ROLE_LABELS[member.role]}
                      </p>
                      <p className="text-muted">
                        <span className="lg:sr-only">Joined </span>
                        {formatJoinedDate(member.joinedAt)}
                      </p>
                    </div>

                    <div className="min-w-0 sm:col-span-2 lg:col-span-1">
                      {member.role === 'OWNER' ? (
                        <span className="text-xs text-muted">Workspace owner</span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 py-1">
                          {isOwner && (
                            <select
                              aria-label={`Role for ${displayName}`}
                              value={member.role}
                              disabled={isBusy}
                              className={ROLE_SELECT}
                              onChange={(event) => {
                                const nextRole: AssignableWorkspaceRole =
                                  event.target.value === 'MODERATOR' ? 'MODERATOR' : 'MEMBER'
                                void handleRoleChange(member, nextRole)
                              }}
                            >
                              <option value="MEMBER">Member</option>
                              <option value="MODERATOR">Moderator</option>
                            </select>
                          )}
                          {isOwner && !isSelf && (
                            <button
                              type="button"
                              disabled={Boolean(busyUserId)}
                              className={`${CONTROL} inline-flex cursor-pointer items-center gap-1.5 text-primary hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50`}
                              onClick={() => requestTransferOwnership(member)}
                            >
                              <Crown className="size-3.5" aria-hidden="true" />
                              Make owner
                            </button>
                          )}
                          {canRemove && (
                            <button
                              type="button"
                              disabled={isBusy}
                              className={`${CONTROL} inline-flex cursor-pointer items-center gap-1.5 text-danger hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-50`}
                              onClick={() => requestRemoveMember(member)}
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                              {isBusy ? 'Removing…' : 'Remove'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </section>

      <Modal
        ref={transferDialog}
        aria-labelledby="transfer-ownership-title"
        onClose={() => {
          if (!busyUserId) setMemberToTransfer(null)
        }}
      >
        {memberToTransfer && (
          <div className="grid gap-4">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/15 text-primary" aria-hidden="true">
                <Crown className="size-5" />
              </span>
              <div className="min-w-0">
                <h2 id="transfer-ownership-title" className="text-lg font-semibold">
                  Transfer workspace ownership?
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Make{' '}
                  <span className="font-medium text-foreground">
                    {memberToTransfer.displayName || memberToTransfer.username}
                  </span>{' '}
                  (@{memberToTransfer.username}) the new owner of this workspace? Your role will be
                  changed to <span className="font-medium text-foreground">Moderator</span>.
                </p>
              </div>
            </div>

            {actionError && (
              <p className="rounded-md border border-danger/40 bg-danger/10 p-2 text-sm text-danger" role="alert">
                {actionError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(busyUserId)}
                onClick={() => transferDialog.current?.close()}
                className={`${CONTROL} cursor-pointer disabled:cursor-not-allowed disabled:opacity-50`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(busyUserId)}
                onClick={() => void confirmTransferOwnership()}
                className={`${PRIMARY} inline-flex items-center gap-1.5`}
              >
                <Crown className="size-4" aria-hidden="true" />
                {busyUserId === memberToTransfer.id ? 'Transferring…' : 'Transfer ownership'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        ref={removeDialog}
        aria-labelledby="remove-member-title"
        onClose={() => {
          if (!busyUserId) setMemberToRemove(null)
        }}
      >
        {memberToRemove && (
          <div className="grid gap-4">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-danger/15 text-danger" aria-hidden="true">
                <AlertTriangle className="size-5" />
              </span>
              <div className="min-w-0">
                <h2 id="remove-member-title" className="text-lg font-semibold">
                  Remove member?
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Remove <span className="font-medium text-foreground">{memberToRemove.displayName || memberToRemove.username}</span> (@{memberToRemove.username}) from this workspace? Their assigned tasks will be unassigned.
                </p>
              </div>
            </div>

            {actionError && (
              <p className="rounded-md border border-danger/40 bg-danger/10 p-2 text-sm text-danger" role="alert">
                {actionError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(busyUserId)}
                onClick={() => removeDialog.current?.close()}
                className={`${CONTROL} cursor-pointer disabled:cursor-not-allowed disabled:opacity-50`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(busyUserId)}
                onClick={() => void confirmRemoveMember()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-danger px-4 py-2 text-sm font-semibold text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 className="size-4" aria-hidden="true" />
                {busyUserId ? 'Removing…' : 'Remove member'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
