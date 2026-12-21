import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import axios from 'axios'
import { Check, MessageSquare, UserPlus, UserX, X } from 'lucide-react'
import AppShell from '../components/AppShell'
import { Avatar } from '../components/Avatar'
import { useAuth } from '@/features/auth/context/useAuth'
import {
  getAvatarUrl,
  getUserAvatarUrl,
  profileApi,
  type PublicUserProfile,
} from '@/features/profile/api/profile.api'
import { friendshipsApi } from '@/features/friends/api/friendships.api'
import { parseApiError } from '@/features/auth/api/auth.api'
import type { AuthUser } from '@/features/auth/types/auth.types'
import { profileInitials } from '../features/settings/profile-preview'

const PANEL = 'rounded-xl border border-foreground/10 bg-surface p-4'
const PRIMARY =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50'
const SECONDARY =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-foreground/15 bg-foreground/5 px-4 py-2 text-sm font-medium hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-50'

type ProfileData = AuthUser | PublicUserProfile

type RelationshipState =
  | { status: 'none' }
  | { status: 'friend' }
  | { status: 'incoming'; friendshipId: string }
  | { status: 'outgoing'; friendshipId: string }

function cacheFriendshipId(userId: string | undefined, friendUserId: string, friendshipId: string) {
  if (!userId || !friendshipId) return
  try {
    const key = `nexa-friendship-ids-${userId}`
    const raw = localStorage.getItem(key)
    const prev: Record<string, string> = raw ? JSON.parse(raw) : {}
    localStorage.setItem(key, JSON.stringify({ ...prev, [friendUserId]: friendshipId }))
  } catch {
    // Ignore storage errors
  }
}

function formatJoinedDate(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

export default function ProfilePage() {
  const { username } = useParams()
  const { user, setUser } = useAuth()
  const isOwnProfile = !username || username === user?.username
  const profileKey = isOwnProfile ? '__me__' : username

  const [fetchState, setFetchState] = useState<{
    key: string
    profile: ProfileData | null
    relationship: RelationshipState
    error: string | null
    notFound: boolean
  } | null>(null)

  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionFeedback, setActionFeedback] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    if (isOwnProfile) {
      profileApi
        .getMe()
        .then((me) => {
          if (!active) return
          setUser(me)
          setFetchState({
            key: profileKey,
            profile: me,
            relationship: { status: 'none' },
            error: null,
            notFound: false,
          })
        })
        .catch((err) => {
          if (!active) return
          setFetchState({
            key: profileKey,
            profile: null,
            relationship: { status: 'none' },
            error: parseApiError(err).message,
            notFound: false,
          })
        })
    } else if (username) {
      Promise.all([
        profileApi.getUserByUsername(username, controller.signal),
        friendshipsApi.getFriends(controller.signal).catch(() => []),
        friendshipsApi.getIncomingRequests(controller.signal).catch(() => []),
        friendshipsApi.getOutgoingRequests(controller.signal).catch(() => []),
      ])
        .then(([publicProfile, friendsList, incomingList, outgoingList]) => {
          if (!active) return
          const targetId = String(publicProfile.id)
          let relationship: RelationshipState = { status: 'none' }

          if (friendsList.some((f) => f.id === targetId)) {
            relationship = { status: 'friend' }
          } else {
            const incoming = incomingList.find((r) => r.id === targetId)
            const outgoing = outgoingList.find((r) => r.id === targetId)
            if (incoming) {
              relationship = { status: 'incoming', friendshipId: incoming.friendshipId }
            } else if (outgoing) {
              relationship = { status: 'outgoing', friendshipId: outgoing.friendshipId }
            }
          }

          setFetchState({
            key: profileKey,
            profile: publicProfile,
            relationship,
            error: null,
            notFound: false,
          })
        })
        .catch((err) => {
          if (!active || controller.signal.aborted) return
          const status = axios.isAxiosError(err) ? err.response?.status : undefined
          setFetchState({
            key: profileKey,
            profile: null,
            relationship: { status: 'none' },
            error: parseApiError(err).message,
            notFound: status === 404,
          })
        })
    }

    return () => {
      active = false
      controller.abort()
    }
  }, [isOwnProfile, username, profileKey, setUser])

  const isCurrent = fetchState?.key === profileKey
  const profile: ProfileData | null = isCurrent
    ? (fetchState.profile ?? (isOwnProfile ? user : null))
    : isOwnProfile
      ? user
      : null
  const relationship: RelationshipState = isCurrent
    ? fetchState.relationship
    : { status: 'none' }
  const error = isCurrent ? fetchState.error : null
  const notFound = isCurrent ? fetchState.notFound : false
  const isLoading = !isCurrent

  function updateRelationship(next: RelationshipState) {
    setFetchState((current) =>
      current && current.key === profileKey
        ? { ...current, relationship: next }
        : current,
    )
  }

  async function handleSendFriendRequest(target: ProfileData) {
    setActionBusy(true)
    setActionError(null)
    setActionFeedback(null)
    try {
      const res = await friendshipsApi.sendFriendRequest(target.id)
      if (res.friendship.id) {
        cacheFriendshipId(user?.id, target.id, res.friendship.id)
      }
      if (res.autoAccepted) {
        updateRelationship({ status: 'friend' })
        setActionFeedback(`You and @${target.username} are now friends!`)
      } else {
        updateRelationship({ status: 'outgoing', friendshipId: res.friendship.id })
        setActionFeedback(`Friend request sent to @${target.username}.`)
      }
    } catch (err) {
      setActionError(parseApiError(err).message)
    } finally {
      setActionBusy(false)
    }
  }

  async function handleAcceptRequest(target: ProfileData, friendshipId: string) {
    setActionBusy(true)
    setActionError(null)
    setActionFeedback(null)
    try {
      const res = await friendshipsApi.acceptFriendRequest(friendshipId)
      cacheFriendshipId(user?.id, target.id, res.friendship.id || friendshipId)
      updateRelationship({ status: 'friend' })
      setActionFeedback(`You and @${target.username} are now friends!`)
    } catch (err) {
      setActionError(parseApiError(err).message)
    } finally {
      setActionBusy(false)
    }
  }

  async function handleRejectRequest(target: ProfileData, friendshipId: string) {
    setActionBusy(true)
    setActionError(null)
    setActionFeedback(null)
    try {
      await friendshipsApi.rejectFriendRequest(friendshipId)
      updateRelationship({ status: 'none' })
      setActionFeedback(`Rejected friend request from @${target.username}.`)
    } catch (err) {
      setActionError(parseApiError(err).message)
    } finally {
      setActionBusy(false)
    }
  }

  async function handleCancelRequest(target: ProfileData, friendshipId: string) {
    setActionBusy(true)
    setActionError(null)
    setActionFeedback(null)
    try {
      await friendshipsApi.cancelFriendRequest(friendshipId)
      updateRelationship({ status: 'none' })
      setActionFeedback(`Canceled friend request to @${target.username}.`)
    } catch (err) {
      setActionError(parseApiError(err).message)
    } finally {
      setActionBusy(false)
    }
  }

  const searchInput = (
    <form action="/friends" className="w-full max-w-sm">
      <input
        name="q"
        type="search"
        required
        aria-label="Find a user"
        placeholder="Search people…"
        className="w-full rounded-md border border-foreground/15 bg-foreground/5 px-3 py-2 text-sm placeholder:text-muted"
      />
    </form>
  )

  if (isLoading && !profile) {
    return (
      <AppShell search={searchInput}>
        <main className="flex flex-1 items-center justify-center p-6 text-sm text-muted" role="status">
          Loading profile…
        </main>
      </AppShell>
    )
  }

  if (notFound) {
    return (
      <AppShell search={searchInput}>
        <main className="flex-1 p-6">
          <div className={`${PANEL} space-y-3`}>
            <h1 className="text-xl font-semibold">User not found</h1>
            <p className="text-sm text-muted">
              No profile was found for <strong>@{username}</strong>.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link to="/friends" className={PRIMARY}>Browse friends</Link>
              <Link to="/profile" className={SECONDARY}>My profile</Link>
            </div>
          </div>
        </main>
      </AppShell>
    )
  }

  if (!profile) {
    return (
      <AppShell search={searchInput}>
        <main className="flex-1 p-6">
          <p className="rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm text-danger" role="alert">
            {error ?? (isOwnProfile ? 'Unable to load your profile.' : `Unable to load @${username}'s profile.`)}
          </p>
        </main>
      </AppShell>
    )
  }

  const displayName = profile.displayName || profile.username
  const avatarSrc = isOwnProfile
    ? getAvatarUrl(profile.avatarFileId)
    : getUserAvatarUrl(profile.username, profile.avatarFileId)
  const email = 'email' in profile ? profile.email : null
  const isActive = 'isActive' in profile ? profile.isActive : undefined

  return (
    <AppShell search={searchInput}>
      <main className="flex-1 space-y-4 px-4 py-5 sm:px-7">
        <h1 className="text-2xl font-semibold">{isOwnProfile ? 'Profile' : displayName}</h1>

        {actionFeedback && (
          <p className="rounded-lg border border-success/40 bg-success/10 p-3 text-sm text-success" role="status">
            {actionFeedback}
          </p>
        )}

        {(error || actionError) && (
          <p className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">
            {actionError ?? error}
          </p>
        )}

        <section className={`${PANEL} flex flex-wrap items-center justify-between gap-5 sm:p-6`} aria-labelledby="profile-name">
          <div className="flex items-center gap-4">
            <Avatar
              initials={profileInitials(displayName)}
              src={avatarSrc}
              badgeColor={profile.badgeColor || '#6366F1'}
              className="size-16 text-xl sm:size-20"
            />
            <div>
              <h2 id="profile-name" className="text-2xl font-medium">{displayName}</h2>
              <p className="text-sm text-muted">@{profile.username}</p>
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-foreground/5 px-2.5 py-1 text-info">{profile.globalRole}</span>
                {email && (
                  <span className="rounded-full bg-foreground/5 px-2.5 py-1 text-muted">{email}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isOwnProfile ? (
              <Link to="/settings" className={PRIMARY}>Edit profile</Link>
            ) : relationship.status === 'friend' ? (
              <Link to={`/messages?to=${encodeURIComponent(profile.username)}`} className={PRIMARY}>
                <MessageSquare className="size-4" aria-hidden="true" />
                Message
              </Link>
            ) : relationship.status === 'incoming' ? (
              <>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleAcceptRequest(profile, relationship.friendshipId)}
                  className={PRIMARY}
                >
                  <Check className="size-4" aria-hidden="true" />
                  {actionBusy ? 'Accepting…' : 'Accept friend request'}
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleRejectRequest(profile, relationship.friendshipId)}
                  className={`${SECONDARY} border-danger/40 text-danger`}
                >
                  <UserX className="size-4" aria-hidden="true" />
                  Reject
                </button>
              </>
            ) : relationship.status === 'outgoing' ? (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleCancelRequest(profile, relationship.friendshipId)}
                className={SECONDARY}
              >
                <X className="size-4" aria-hidden="true" />
                {actionBusy ? 'Canceling…' : 'Cancel friend request'}
              </button>
            ) : (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleSendFriendRequest(profile)}
                className={PRIMARY}
              >
                <UserPlus className="size-4" aria-hidden="true" />
                {actionBusy ? 'Sending…' : 'Send friend request'}
              </button>
            )}
          </div>
        </section>

        <div className={isOwnProfile ? 'grid gap-4 md:grid-cols-3' : 'grid gap-4 md:grid-cols-2'}>
          <section className={PANEL}>
            <h2 className="mb-2 font-medium">About</h2>
            <p className="text-sm text-muted">{profile.bio || 'No bio yet.'}</p>
          </section>

          {isOwnProfile && (
            <section className={PANEL}>
              <h2 className="mb-2 font-medium">My workspaces</h2>
              <p className="text-sm text-muted">
                View your workspaces on the <Link to="/workspaces" className="text-primary hover:underline">Workspaces</Link> page.
              </p>
            </section>
          )}

          <section className={PANEL}>
            <h2 className="mb-2 font-medium">Account</h2>
            <dl className="grid gap-2 text-sm">
              <div className="flex gap-1 text-muted"><dt>Joined:</dt><dd>{formatJoinedDate(profile.createdAt)}</dd></div>
              {isOwnProfile ? (
                <div className="flex gap-1 text-muted"><dt>Status:</dt><dd>{isActive === false ? 'Inactive' : 'Active'}</dd></div>
              ) : (
                <div className="flex gap-1 text-muted"><dt>Role:</dt><dd>{profile.globalRole}</dd></div>
              )}
            </dl>
          </section>
        </div>
      </main>
    </AppShell>
  )
}
