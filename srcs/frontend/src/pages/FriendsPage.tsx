import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link } from 'react-router'
import {
  Check,
  Clock,
  MessageSquare,
  RefreshCw,
  Search,
  UserMinus,
  UserPlus,
  UserX,
  X,
} from 'lucide-react'
import AppShell from '../components/AppShell'
import { Avatar } from '../components/Avatar'
import { Modal } from '../components/Modal'
import { parseApiError } from '@/features/auth/api/auth.api'
import { useAuth } from '@/features/auth/context/useAuth'
import { friendshipsApi } from '@/features/friends/api/friendships.api'
import { getUserAvatarUrl } from '@/features/profile/api/profile.api'
import { usePresence } from '@/features/realtime/hooks/usePresence'
import type {
  FriendRequestItem,
  FriendUser,
  UserLookupProfile,
} from '@/features/friends/types/friendships.types'
import { profileInitials } from '../features/settings/profile-preview'

const ACTION =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-foreground/15 px-2.5 py-1.5 text-xs font-medium hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-50'
const PRIMARY =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50'
const CONTROL =
  'rounded-md border border-foreground/15 bg-foreground/5 px-3 py-2 text-sm placeholder:text-muted'

function readCachedFriendshipIds(userId?: string): Record<string, string> {
  if (!userId) return {}
  try {
    const raw = localStorage.getItem(`nexa-friendship-ids-${userId}`)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}
  } catch {
    return {}
  }
}

function writeCachedFriendshipIds(userId: string | undefined, map: Record<string, string>) {
  if (!userId) return
  try {
    localStorage.setItem(`nexa-friendship-ids-${userId}`, JSON.stringify(map))
  } catch {
    // Ignore storage quota errors
  }
}

function extractFriendshipIdMap(
  friendsList: FriendUser[],
  incomingList: FriendRequestItem[],
  outgoingList: FriendRequestItem[],
): Record<string, string> {
  const map: Record<string, string> = {}
  for (const item of friendsList) {
    if (item.friendshipId) map[item.id] = item.friendshipId
  }
  for (const item of incomingList) {
    if (item.friendshipId) map[item.id] = item.friendshipId
  }
  for (const item of outgoingList) {
    if (item.friendshipId) map[item.id] = item.friendshipId
  }
  return map
}

function deterministicBadgeColor(seed: string): string {
  const palette = ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6']
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return palette[hash % palette.length]
}

function PersonCard({
  username,
  displayName,
  avatarFileId,
  badgeColor,
  subtitle,
  online,
  children,
}: {
  username: string
  displayName: string | null
  avatarFileId?: string | null
  badgeColor?: string | null
  subtitle?: string
  online?: boolean
  children: ReactNode
}) {
  const label = displayName || username
  return (
    <li className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-foreground/10 bg-surface p-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="relative shrink-0">
          <Avatar
            initials={profileInitials(label)}
            src={getUserAvatarUrl(username, avatarFileId)}
            badgeColor={badgeColor || deterministicBadgeColor(username)}
            className="size-9 text-xs"
          />
          {online !== undefined && (
            <span
              aria-hidden="true"
              className={`absolute right-0 bottom-0 size-2.5 rounded-full ring-2 ring-surface ${
                online ? 'bg-emerald-400' : 'bg-muted/60'
              }`}
            />
          )}
        </span>
        <div className="min-w-0">
          <Link
            to={`/users/${encodeURIComponent(username)}`}
            className="block truncate text-sm font-semibold hover:text-primary"
          >
            {label}
          </Link>
          <p className="truncate text-xs text-muted">
            {online !== undefined ? (online ? 'Online · ' : 'Offline · ') : ''}@{username}
            {subtitle ? ` · ${subtitle}` : ''}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </li>
  )
}

export default function FriendsPage() {
  const { user } = useAuth()
  const { isOnline } = usePresence()
  const [search, setSearch] = useState(() => {
    const q = new URLSearchParams(window.location.search).get('q')?.trim()
    return q ? `@${q.replace(/^@/, '')}` : ''
  })
  const [view, setView] = useState<'friends' | 'requests'>('friends')

  const [friends, setFriends] = useState<FriendUser[]>([])
  const [incoming, setIncoming] = useState<FriendRequestItem[]>([])
  const [outgoing, setOutgoing] = useState<FriendRequestItem[]>([])
  const [cachedFriendshipIds, setCachedFriendshipIds] = useState<Record<string, string>>(() =>
    readCachedFriendshipIds(user?.id),
  )

  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)

  // User lookup state (for top @username search & Add Friend modal)
  const [lookupInput, setLookupInput] = useState('')
  const [lookupResult, setLookupResult] = useState<UserLookupProfile | null>(null)
  const [lookupNotFound, setLookupNotFound] = useState<string | null>(null)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [isLookingUp, setIsLookingUp] = useState(false)

  const [isAddModalOpen, setIsAddModalOpen] = useState(false)

  // Confirmation modal for removing a friend
  const [friendToRemove, setFriendToRemove] = useState<{
    friend: FriendUser
    friendshipId: string
  } | null>(null)

  const addModalRef = useRef<HTMLDialogElement>(null)
  const removeModalRef = useRef<HTMLDialogElement>(null)

  const rememberFriendshipIds = useCallback(
    (entries: Record<string, string>) => {
      if (Object.keys(entries).length === 0) return
      setCachedFriendshipIds((prev) => {
        const next = { ...readCachedFriendshipIds(user?.id), ...prev, ...entries }
        writeCachedFriendshipIds(user?.id, next)
        return next
      })
    },
    [user?.id],
  )

  const forgetFriendshipId = useCallback(
    (friendUserId: string) => {
      setCachedFriendshipIds((prev) => {
        const next = { ...readCachedFriendshipIds(user?.id), ...prev }
        delete next[friendUserId]
        writeCachedFriendshipIds(user?.id, next)
        return next
      })
    },
    [user?.id],
  )

  const loadAll = useCallback(
    async (signal?: AbortSignal) => {
      const [nextFriends, nextIncoming, nextOutgoing] = await Promise.all([
        friendshipsApi.getFriends(signal),
        friendshipsApi.getIncomingRequests(signal),
        friendshipsApi.getOutgoingRequests(signal),
      ])
      setFriends(nextFriends)
      setIncoming(nextIncoming)
      setOutgoing(nextOutgoing)
      rememberFriendshipIds(extractFriendshipIdMap(nextFriends, nextIncoming, nextOutgoing))
      setLoadError(null)
    },
    [rememberFriendshipIds],
  )

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    Promise.all([
      friendshipsApi.getFriends(controller.signal),
      friendshipsApi.getIncomingRequests(controller.signal),
      friendshipsApi.getOutgoingRequests(controller.signal),
    ])
      .then(([nextFriends, nextIncoming, nextOutgoing]) => {
        if (!active) return
        setFriends(nextFriends)
        setIncoming(nextIncoming)
        setOutgoing(nextOutgoing)
        rememberFriendshipIds(extractFriendshipIdMap(nextFriends, nextIncoming, nextOutgoing))
        setLoadError(null)
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return
        setLoadError(parseApiError(err).message)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [rememberFriendshipIds])

  // Sync ?q=username deep link lookup automatically on mount
  const initialQuery = useRef(
    new URLSearchParams(window.location.search).get('q')?.trim().replace(/^@/, '') ?? '',
  )
  useEffect(() => {
    const target = initialQuery.current
    if (!target) return
    const controller = new AbortController()
    let active = true

    friendshipsApi
      .lookupUserByUsername(target, controller.signal)
      .then((found) => {
        if (!active) return
        setLookupResult(found)
        setLookupNotFound(found ? null : target)
        setLookupError(null)
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return
        setLookupError(parseApiError(err).message)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [])

  async function handleRefresh() {
    setIsRefreshing(true)
    setActionError(null)
    try {
      await loadAll()
    } catch (err) {
      setLoadError(parseApiError(err).message)
    } finally {
      setIsRefreshing(false)
    }
  }

  async function runUserLookup(rawUsername: string) {
    const cleaned = rawUsername.trim().replace(/^@/, '')
    if (!cleaned) {
      setLookupResult(null)
      setLookupNotFound(null)
      setLookupError(null)
      return
    }

    setIsLookingUp(true)
    setLookupError(null)
    setLookupNotFound(null)
    try {
      const found = await friendshipsApi.lookupUserByUsername(cleaned)
      setLookupResult(found)
      if (!found) {
        setLookupNotFound(cleaned)
      }
    } catch (err) {
      setLookupResult(null)
      setLookupError(parseApiError(err).message)
    } finally {
      setIsLookingUp(false)
    }
  }

  function openAddModal() {
    setActionError(null)
    setLookupError(null)
    setLookupNotFound(null)
    setLookupResult(null)
    setLookupInput('')
    setIsAddModalOpen(true)
    addModalRef.current?.showModal()
  }

  function closeAddModal() {
    addModalRef.current?.close()
    setIsAddModalOpen(false)
  }

  function openRemoveModal(friend: FriendUser, friendshipId: string) {
    setFriendToRemove({ friend, friendshipId })
    removeModalRef.current?.showModal()
  }

  function closeRemoveModal() {
    removeModalRef.current?.close()
    setFriendToRemove(null)
  }

  async function handleSendRequest(targetUser: UserLookupProfile) {
    setActionError(null)
    setFeedback(null)
    setBusyKey(`send:${targetUser.id}`)
    try {
      const res = await friendshipsApi.sendFriendRequest(targetUser.id)
      if (res.friendship.id) {
        rememberFriendshipIds({ [targetUser.id]: res.friendship.id })
      }
      if (res.autoAccepted) {
        setFeedback(`You and @${targetUser.username} are now friends!`)
      } else {
        setFeedback(`Friend request sent to @${targetUser.username}.`)
      }
      await loadAll()
    } catch (err) {
      setActionError(parseApiError(err).message)
    } finally {
      setBusyKey(null)
    }
  }

  async function handleAccept(request: FriendRequestItem) {
    setActionError(null)
    setFeedback(null)
    setBusyKey(`accept:${request.friendshipId}`)
    try {
      const res = await friendshipsApi.acceptFriendRequest(request.friendshipId)
      rememberFriendshipIds({ [request.id]: res.friendship.id || request.friendshipId })
      setFeedback(`Accepted friend request from @${request.username}.`)
      await loadAll()
    } catch (err) {
      setActionError(parseApiError(err).message)
    } finally {
      setBusyKey(null)
    }
  }

  async function handleReject(request: FriendRequestItem) {
    setActionError(null)
    setFeedback(null)
    setBusyKey(`reject:${request.friendshipId}`)
    try {
      await friendshipsApi.rejectFriendRequest(request.friendshipId)
      forgetFriendshipId(request.id)
      setFeedback(`Rejected friend request from @${request.username}.`)
      await loadAll()
    } catch (err) {
      setActionError(parseApiError(err).message)
    } finally {
      setBusyKey(null)
    }
  }

  async function handleCancel(request: FriendRequestItem) {
    setActionError(null)
    setFeedback(null)
    setBusyKey(`cancel:${request.friendshipId}`)
    try {
      await friendshipsApi.cancelFriendRequest(request.friendshipId)
      forgetFriendshipId(request.id)
      setFeedback(`Canceled friend request to @${request.username}.`)
      await loadAll()
    } catch (err) {
      setActionError(parseApiError(err).message)
    } finally {
      setBusyKey(null)
    }
  }

  async function handleConfirmRemove() {
    if (!friendToRemove) return
    const { friend, friendshipId } = friendToRemove
    setActionError(null)
    setFeedback(null)
    setBusyKey(`remove:${friendshipId}`)
    try {
      await friendshipsApi.removeFriend(friendshipId)
      forgetFriendshipId(friend.id)
      setFeedback(`Removed @${friend.username} from your friends.`)
      closeRemoveModal()
      await loadAll()
    } catch (err) {
      setActionError(parseApiError(err).message)
      closeRemoveModal()
    } finally {
      setBusyKey(null)
    }
  }

  function handleTopSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (search.trim()) {
      void runUserLookup(search)
    }
  }

  function handleModalLookupSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void runUserLookup(lookupInput)
  }

  const isUserSearch = search.trimStart().startsWith('@')
  const filterQuery = search.trim().replace(/^@/, '').toLowerCase()

  const filteredFriends = friends.filter((item) => {
    if (!filterQuery) return true
    return (
      item.username.toLowerCase().includes(filterQuery) ||
      (item.displayName ?? '').toLowerCase().includes(filterQuery)
    )
  })

  const filteredIncoming = incoming.filter((item) => {
    if (!filterQuery) return true
    return (
      item.username.toLowerCase().includes(filterQuery) ||
      (item.displayName ?? '').toLowerCase().includes(filterQuery)
    )
  })

  const filteredOutgoing = outgoing.filter((item) => {
    if (!filterQuery) return true
    return (
      item.username.toLowerCase().includes(filterQuery) ||
      (item.displayName ?? '').toLowerCase().includes(filterQuery)
    )
  })

  const persistedFriendshipIds = readCachedFriendshipIds(user?.id)

  function resolveFriendShipId(friend: FriendUser): string | null {
    return (
      friend.friendshipId ??
      cachedFriendshipIds[friend.id] ??
      persistedFriendshipIds[friend.id] ??
      null
    )
  }

  function renderLookupActions(target: UserLookupProfile) {
    if (user && String(target.id) === String(user.id)) {
      return <span className="rounded-full bg-foreground/10 px-2.5 py-1 text-xs text-muted">You</span>
    }

    const existingFriend = friends.find((f) => f.id === target.id)
    if (existingFriend) {
      const fId = resolveFriendShipId(existingFriend)
      return (
        <>
          <Link to={`/messages?to=${encodeURIComponent(target.username)}`} className={ACTION}>
            <MessageSquare className="size-3.5" aria-hidden="true" />
            Message
          </Link>
          <button
            type="button"
            disabled={!fId || busyKey !== null}
            title={
              fId
                ? 'Remove friend'
                : 'Backend GET /friendships/friends does not return friendship_id yet'
            }
            onClick={() => fId && openRemoveModal(existingFriend, fId)}
            className={`${ACTION} border-danger/50 text-danger`}
          >
            <UserMinus className="size-3.5" aria-hidden="true" />
            Remove
          </button>
        </>
      )
    }

    const incomingReq = incoming.find((r) => r.id === target.id)
    if (incomingReq) {
      return (
        <>
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={() => void handleAccept(incomingReq)}
            className={`${ACTION} border-success/50 text-success`}
          >
            <Check className="size-3.5" aria-hidden="true" />
            {busyKey === `accept:${incomingReq.friendshipId}` ? 'Accepting…' : 'Accept'}
          </button>
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={() => void handleReject(incomingReq)}
            className={`${ACTION} border-danger/50 text-danger`}
          >
            <UserX className="size-3.5" aria-hidden="true" />
            Reject
          </button>
        </>
      )
    }

    const outgoingReq = outgoing.find((r) => r.id === target.id)
    if (outgoingReq) {
      return (
        <button
          type="button"
          disabled={busyKey !== null}
          onClick={() => void handleCancel(outgoingReq)}
          className={ACTION}
        >
          <X className="size-3.5" aria-hidden="true" />
          {busyKey === `cancel:${outgoingReq.friendshipId}` ? 'Canceling…' : 'Cancel request'}
        </button>
      )
    }

    return (
      <button
        type="button"
        disabled={busyKey !== null}
        onClick={() => void handleSendRequest(target)}
        className={`${ACTION} border-primary/50 text-primary`}
      >
        <UserPlus className="size-3.5" aria-hidden="true" />
        {busyKey === `send:${target.id}` ? 'Sending…' : 'Send request'}
      </button>
    )
  }

  const totalRequests = incoming.length + outgoing.length

  return (
    <AppShell
      activePage="/friends"
      search={
        <form onSubmit={handleTopSearchSubmit} className="flex w-full max-w-md items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Filter friends or type @username and press Enter to find a user"
              placeholder="Filter friends or type @username + Enter…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                if (!event.target.value.trim()) {
                  setLookupResult(null)
                  setLookupNotFound(null)
                  setLookupError(null)
                }
              }}
              className={`${CONTROL} w-full pl-8`}
            />
          </div>
          {isUserSearch && filterQuery && (
            <button
              type="submit"
              disabled={isLookingUp}
              className={`${ACTION} py-2`}
            >
              {isLookingUp ? 'Searching…' : 'Find'}
            </button>
          )}
        </form>
      }
    >
      <main className="flex-1 px-4 py-5 sm:px-7">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Friends</h1>
            <p className="text-sm text-muted">Your connections and friend requests</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isRefreshing}
              onClick={() => void handleRefresh()}
              className={`${ACTION} py-2`}
              aria-label="Refresh friends and requests"
            >
              <RefreshCw
                className={`size-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
            <button type="button" className={PRIMARY} onClick={openAddModal}>
              <UserPlus className="size-4" aria-hidden="true" />
              Add friend
            </button>
          </div>
        </header>

        {feedback && (
          <div
            className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-sm text-success"
            role="status"
          >
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="cursor-pointer rounded p-0.5 hover:bg-success/20"
              aria-label="Dismiss message"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {(loadError || actionError) && (
          <div
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
            role="alert"
          >
            <span>{actionError ?? loadError}</span>
            {loadError && (
              <button
                type="button"
                onClick={() => void handleRefresh()}
                className="cursor-pointer rounded border border-danger/40 px-2.5 py-0.5 text-xs hover:bg-danger/20"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {/* Inline @username lookup result panel */}
        {(lookupResult || lookupNotFound || lookupError) && !isAddModalOpen && (
          <section className="mt-4 space-y-2 rounded-xl border border-primary/25 bg-primary/5 p-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
                User lookup result
              </h2>
              <button
                type="button"
                onClick={() => {
                  setLookupResult(null)
                  setLookupNotFound(null)
                  setLookupError(null)
                }}
                className="cursor-pointer text-xs text-muted hover:text-foreground"
              >
                Clear
              </button>
            </div>
            {lookupError ? (
              <p className="text-sm text-danger" role="alert">
                {lookupError}
              </p>
            ) : lookupNotFound ? (
              <p className="text-sm text-muted">
                No user found with exact username <strong>@{lookupNotFound}</strong>.
              </p>
            ) : (
              lookupResult && (
                <ul className="grid gap-3" role="list">
                  <PersonCard
                    username={lookupResult.username}
                    displayName={lookupResult.displayName}
                    avatarFileId={lookupResult.avatarFileId}
                    badgeColor={lookupResult.badgeColor}
                    subtitle={lookupResult.bio || undefined}
                  >
                    {renderLookupActions(lookupResult)}
                  </PersonCard>
                </ul>
              )
            )}
          </section>
        )}

        <div
          className="mt-4 flex gap-4 border-b border-foreground/10"
          role="group"
          aria-label="Friends views"
        >
          <button
            type="button"
            aria-pressed={view === 'friends'}
            onClick={() => setView('friends')}
            className="cursor-pointer border-b-2 border-transparent px-2 py-2 text-sm text-muted aria-pressed:border-primary aria-pressed:text-primary"
          >
            All friends ({friends.length})
          </button>
          <button
            type="button"
            aria-pressed={view === 'requests'}
            onClick={() => setView('requests')}
            className="cursor-pointer border-b-2 border-transparent px-2 py-2 text-sm text-muted aria-pressed:border-primary aria-pressed:text-primary"
          >
            Requests ({totalRequests})
          </button>
        </div>

        {isLoading ? (
          <p className="mt-6 text-sm text-muted" role="status">
            Loading friends…
          </p>
        ) : view === 'friends' ? (
          filteredFriends.length === 0 ? (
            <p className="mt-6 text-sm text-muted" role="status">
              {friends.length === 0
                ? 'You have no friends yet. Click "Add friend" to send your first request.'
                : 'No friends match your filter.'}
            </p>
          ) : (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" role="list">
              {filteredFriends.map((friend) => {
                const fId = resolveFriendShipId(friend)
                return (
                  <PersonCard
                    key={friend.id}
                    username={friend.username}
                    displayName={friend.displayName}
                    avatarFileId={friend.avatarFileId}
                    badgeColor={friend.badgeColor}
                    online={isOnline(friend.id)}
                  >
                    <Link
                      to={`/messages?to=${encodeURIComponent(friend.username)}`}
                      className={ACTION}
                    >
                      <MessageSquare className="size-3.5" aria-hidden="true" />
                      Message
                    </Link>
                    <button
                      type="button"
                      disabled={!fId || busyKey !== null}
                      title={
                        fId
                          ? 'Remove friend'
                          : 'Waiting for backend GET /friendships/friends to include friendship_id'
                      }
                      onClick={() => fId && openRemoveModal(friend, fId)}
                      className={`${ACTION} border-danger/50 text-danger`}
                    >
                      <UserMinus className="size-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  </PersonCard>
                )
              })}
            </ul>
          )
        ) : (
          <div className="mt-4 space-y-6">
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                Incoming requests ({filteredIncoming.length})
              </h2>
              {filteredIncoming.length === 0 ? (
                <p className="text-sm text-muted">No incoming friend requests.</p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" role="list">
                  {filteredIncoming.map((request) => (
                    <PersonCard
                      key={request.friendshipId || request.id}
                      username={request.username}
                      displayName={request.displayName}
                      avatarFileId={request.avatarFileId}
                      badgeColor={request.badgeColor}
                      subtitle="Wants to connect"
                    >
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => void handleAccept(request)}
                        className={`${ACTION} border-success/50 text-success`}
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                        {busyKey === `accept:${request.friendshipId}` ? 'Accepting…' : 'Accept'}
                      </button>
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => void handleReject(request)}
                        className={`${ACTION} border-danger/50 text-danger`}
                      >
                        <UserX className="size-3.5" aria-hidden="true" />
                        {busyKey === `reject:${request.friendshipId}` ? 'Rejecting…' : 'Reject'}
                      </button>
                    </PersonCard>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <Clock className="size-4 text-muted" aria-hidden="true" />
                Outgoing requests ({filteredOutgoing.length})
              </h2>
              {filteredOutgoing.length === 0 ? (
                <p className="text-sm text-muted">No pending outgoing requests.</p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" role="list">
                  {filteredOutgoing.map((request) => (
                    <PersonCard
                      key={request.friendshipId || request.id}
                      username={request.username}
                      displayName={request.displayName}
                      avatarFileId={request.avatarFileId}
                      badgeColor={request.badgeColor}
                      subtitle="Pending approval"
                    >
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => void handleCancel(request)}
                        className={ACTION}
                      >
                        <X className="size-3.5" aria-hidden="true" />
                        {busyKey === `cancel:${request.friendshipId}` ? 'Canceling…' : 'Cancel'}
                      </button>
                    </PersonCard>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Add Friend Modal */}
      <Modal
        ref={addModalRef}
        aria-labelledby="add-friend-title"
        onClose={() => setIsAddModalOpen(false)}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 id="add-friend-title" className="text-lg font-semibold">
              Add a friend
            </h2>
            <button
              type="button"
              onClick={closeAddModal}
              aria-label="Close"
              className="cursor-pointer rounded-md p-1 text-muted hover:bg-foreground/10 hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <p className="text-sm text-muted">
            Enter a user&apos;s exact username to look up their profile and send a friend request.
          </p>

          <form onSubmit={handleModalLookupSubmit} className="flex gap-2">
            <input
              type="text"
              required
              autoFocus
              aria-label="Username"
              placeholder="e.g. sara or @sara"
              value={lookupInput}
              onChange={(event) => setLookupInput(event.target.value)}
              className={`${CONTROL} min-w-0 flex-1`}
            />
            <button
              type="submit"
              disabled={isLookingUp || !lookupInput.trim()}
              className={PRIMARY}
            >
              <Search className="size-4" aria-hidden="true" />
              {isLookingUp ? 'Searching…' : 'Find'}
            </button>
          </form>

          {lookupError && (
            <p className="rounded-md border border-danger/40 bg-danger/10 p-2.5 text-xs text-danger" role="alert">
              {lookupError}
            </p>
          )}

          {actionError && (
            <p className="rounded-md border border-danger/40 bg-danger/10 p-2.5 text-xs text-danger" role="alert">
              {actionError}
            </p>
          )}

          {lookupNotFound && (
            <p className="text-sm text-muted">
              No user found with username <strong>@{lookupNotFound}</strong>.
            </p>
          )}

          {lookupResult && (
            <ul className="grid gap-2" role="list">
              <PersonCard
                username={lookupResult.username}
                displayName={lookupResult.displayName}
                avatarFileId={lookupResult.avatarFileId}
                badgeColor={lookupResult.badgeColor}
                subtitle={lookupResult.bio || undefined}
              >
                {renderLookupActions(lookupResult)}
              </PersonCard>
            </ul>
          )}
        </div>
      </Modal>

      {/* Remove Friend Confirmation Modal */}
      <Modal ref={removeModalRef} aria-labelledby="remove-friend-title">
        <div className="space-y-4">
          <h2 id="remove-friend-title" className="text-lg font-semibold">
            Remove friend?
          </h2>
          <p className="text-sm text-muted">
            Are you sure you want to remove{' '}
            <strong>
              {friendToRemove?.friend.displayName || `@${friendToRemove?.friend.username ?? ''}`}
            </strong>{' '}
            from your friends? You will need to send a new request to reconnect.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeRemoveModal}
              disabled={busyKey !== null}
              className={`${ACTION} px-4 py-2 text-sm`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleConfirmRemove()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-danger px-4 py-2 text-sm font-semibold text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <UserMinus className="size-4" aria-hidden="true" />
              {busyKey?.startsWith('remove:') ? 'Removing…' : 'Remove friend'}
            </button>
          </div>
        </div>
      </Modal>
    </AppShell>
  )
}
