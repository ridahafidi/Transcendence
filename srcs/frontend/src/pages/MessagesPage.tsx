import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowLeft, Plus, RefreshCw, Send } from 'lucide-react'
import AppShell from '../components/AppShell'
import { Avatar } from '../components/Avatar'
import { parseApiError } from '@/features/auth/api/auth.api'
import { useAuth } from '@/features/auth/context/useAuth'
import { friendshipsApi } from '@/features/friends/api/friendships.api'
import { getUserAvatarUrl } from '@/features/profile/api/profile.api'
import type { FriendUser } from '@/features/friends/types/friendships.types'
import {
  directChatApi,
  normalizeDirectMessage,
} from '@/features/messages/api/direct-chat.api'
import type {
  DirectChatFriend,
  DirectConversation,
  DirectMessage,
} from '@/features/messages/types/direct-chat.types'
import { useSocket } from '@/features/realtime/context/useSocket'
import { usePresence } from '@/features/realtime/hooks/usePresence'
import type { DirectMessageEventPayload } from '@/lib/socket.types'
import { profileInitials } from '../features/settings/profile-preview'

const INPUT =
  'w-full rounded-md border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm placeholder:text-muted'
const CONTROL =
  'rounded-md border border-foreground/15 bg-foreground/5 px-3 py-1.5 text-xs hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-50'
const DESKTOP_CHAT_LAYOUT =
  'lg:h-dvh lg:[&>div]:h-full lg:[&>div]:grid-rows-[minmax(0,1fr)] lg:[&>div>div:last-child]:min-h-0'
const OPEN_CHAT_LAYOUT =
  'h-dvh [&>div]:h-full md:[&>div]:grid-rows-[minmax(0,1fr)] [&>div>div:last-child]:min-h-0 max-md:[&>div>div:last-child]:h-full'

interface ThreadState {
  conversationId: string | null
  messages: DirectMessage[]
  hasMore: boolean
  nextCursor: string | null
  loaded: boolean
  error: string | null
}

function deterministicBadgeColor(seed: string): string {
  const palette = ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6']
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return palette[hash % palette.length]
}

function formatMessageTime(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function appendUniqueDirectMessage(
  list: DirectMessage[],
  incoming: DirectMessage,
): DirectMessage[] {
  if (list.some((item) => item.id === incoming.id)) return list
  return [...list, incoming]
}

function friendToChatFriend(friend: FriendUser): DirectChatFriend {
  return {
    id: friend.id,
    username: friend.username,
    displayName: friend.displayName,
    badgeColor: friend.badgeColor || deterministicBadgeColor(friend.username),
    avatarFileId: friend.avatarFileId,
  }
}

function FriendAvatar({
  friend,
  online,
}: {
  friend: DirectChatFriend
  online: boolean
}) {
  const label = friend.displayName || friend.username
  return (
    <span className="relative shrink-0">
      <Avatar
        initials={profileInitials(label)}
        src={getUserAvatarUrl(friend.username, friend.avatarFileId)}
        badgeColor={friend.badgeColor || deterministicBadgeColor(friend.username)}
        className="size-9 text-xs"
      />
      <span
        aria-hidden="true"
        className={`absolute right-0 bottom-0 size-2.5 rounded-full ring-2 ring-surface ${
          online ? 'bg-emerald-400' : 'bg-muted/60'
        }`}
      />
    </span>
  )
}

export default function MessagesPage() {
  const [params, setParams] = useSearchParams()
  const { user } = useAuth()
  const { socket } = useSocket()
  const { isOnline } = usePresence()

  const [conversations, setConversations] = useState<DirectConversation[]>([])
  const [friends, setFriends] = useState<FriendUser[]>([])
  const [threads, setThreads] = useState<Record<string, ThreadState>>({})
  const [isLoadingSidebar, setIsLoadingSidebar] = useState(true)
  const [sidebarError, setSidebarError] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState<{ friendId: string | null; text: string }>({
    friendId: null,
    text: '',
  })
  const [isSending, setIsSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [isLoadingOlder, setIsLoadingOlder] = useState(false)
  const [reloadCounter, setReloadCounter] = useState(0)

  const historyRef = useRef<HTMLUListElement>(null)
  const shouldStickToBottomRef = useRef(true)

  // 1. Load existing conversations + accepted friends in parallel
  useEffect(() => {
    const controller = new AbortController()
    let active = true

    Promise.all([
      directChatApi.getConversations(controller.signal),
      friendshipsApi.getFriends(controller.signal),
    ])
      .then(([nextConversations, nextFriends]) => {
        if (!active) return
        setConversations(nextConversations)
        setFriends(nextFriends)
        setSidebarError(null)
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return
        setSidebarError(parseApiError(err).message)
      })
      .finally(() => {
        if (active) setIsLoadingSidebar(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [reloadCounter])

  // Resolve requested ?to=<username> against conversations or accepted friends
  const requestedUsername = params.get('to')?.trim() || null

  const friendsById = useMemo(() => {
    const map = new Map<string, DirectChatFriend>()
    for (const f of friends) {
      map.set(f.id, friendToChatFriend(f))
    }
    for (const c of conversations) {
      map.set(c.friend.id, c.friend)
    }
    return map
  }, [friends, conversations])

  const requestedFriend = useMemo<DirectChatFriend | null>(() => {
    if (!requestedUsername) return null
    const lower = requestedUsername.toLowerCase()
    const fromConv = conversations.find((c) => c.friend.username.toLowerCase() === lower)?.friend
    if (fromConv) return fromConv
    const fromFriends = friends.find((f) => f.username.toLowerCase() === lower)
    return fromFriends ? friendToChatFriend(fromFriends) : null
  }, [requestedUsername, conversations, friends])

  const mobileThreadOpen = Boolean(requestedFriend)
  const activeFriend: DirectChatFriend | null =
    requestedFriend ?? conversations[0]?.friend ?? null
  const activeFriendId = activeFriend?.id ?? null
  const activeThread = activeFriendId ? threads[activeFriendId] : undefined

  const draftText = draft.friendId === activeFriendId ? draft.text : ''

  // 2. Load message history when switching to a friend thread not yet loaded
  const needsHistoryFetch = Boolean(activeFriendId && !activeThread?.loaded && !activeThread?.error)
  useEffect(() => {
    if (!activeFriendId || !needsHistoryFetch) return

    const controller = new AbortController()
    let active = true

    directChatApi
      .getDirectMessages(activeFriendId, { limit: 30 }, controller.signal)
      .then((res) => {
        if (!active) return
        shouldStickToBottomRef.current = true
        setThreads((current) => {
          const prev = current[activeFriendId]
          // Merge any live socket messages that arrived while history was loading
          const merged = prev?.messages.length
            ? res.messages.reduce(appendUniqueDirectMessage, [...res.messages]).concat(
                prev.messages.filter((m) => !res.messages.some((r) => r.id === m.id)),
              )
            : res.messages
          merged.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
          return {
            ...current,
            [activeFriendId]: {
              conversationId: res.conversationId,
              messages: merged,
              hasMore: res.pagination.hasMore,
              nextCursor: res.pagination.nextCursor,
              loaded: true,
              error: null,
            },
          }
        })
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return
        setThreads((current) => ({
          ...current,
          [activeFriendId]: {
            conversationId: current[activeFriendId]?.conversationId ?? null,
            messages: current[activeFriendId]?.messages ?? [],
            hasMore: current[activeFriendId]?.hasMore ?? false,
            nextCursor: current[activeFriendId]?.nextCursor ?? null,
            loaded: false,
            error: parseApiError(err).message,
          },
        }))
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [activeFriendId, needsHistoryFetch])

  const upsertConversationWithMessage = useCallback(
    (friendId: string, message: DirectMessage, fallbackFriend?: DirectChatFriend) => {
      setConversations((current) => {
        const existingIndex = current.findIndex((c) => c.friend.id === friendId)
        const lastMessage = {
          id: message.id,
          content: message.content,
          senderId: message.sender.id,
          createdAt: message.createdAt,
        }

        if (existingIndex >= 0) {
          const updated: DirectConversation = {
            ...current[existingIndex],
            id: message.conversationId || current[existingIndex].id,
            lastMessage,
          }
          return [updated, ...current.filter((_, idx) => idx !== existingIndex)]
        }

        const friendProfile =
          fallbackFriend ??
          friendsById.get(friendId) ?? {
            id: friendId,
            username: message.sender.id === friendId ? message.sender.username : `user-${friendId}`,
            displayName: message.sender.id === friendId ? message.sender.displayName : null,
            badgeColor: message.sender.badgeColor || deterministicBadgeColor(friendId),
            avatarFileId: null,
          }

        const created: DirectConversation = {
          id: message.conversationId,
          friend: friendProfile,
          lastMessage,
        }
        return [created, ...current]
      })
    },
    [friendsById],
  )

  // 3. Subscribe to live direct:message:new Socket.IO events (delivered to userRoom)
  useEffect(() => {
    function handleDirectMessage(payload: DirectMessageEventPayload) {
      if (!payload?.message) return
      const normalized = normalizeDirectMessage(payload.message)
      const isFromMe = Boolean(user && String(normalized.sender.id) === String(user.id))
      const otherFriendId = isFromMe ? String(payload.recipientId) : String(normalized.sender.id)
      if (!otherFriendId) return

      if (otherFriendId === activeFriendId) {
        shouldStickToBottomRef.current = true
      }

      setThreads((current) => {
        const prev = current[otherFriendId]
        const nextMessages = appendUniqueDirectMessage(prev?.messages ?? [], normalized)
        return {
          ...current,
          [otherFriendId]: {
            conversationId: normalized.conversationId || prev?.conversationId || null,
            messages: nextMessages,
            hasMore: prev?.hasMore ?? false,
            nextCursor: prev?.nextCursor ?? null,
            loaded: prev?.loaded ?? false,
            error: prev?.error ?? null,
          },
        }
      })

      upsertConversationWithMessage(otherFriendId, normalized)
    }

    socket.on('direct:message:new', handleDirectMessage)
    return () => {
      socket.off('direct:message:new', handleDirectMessage)
    }
  }, [socket, user, activeFriendId, upsertConversationWithMessage])

  const messages = activeThread?.messages ?? []
  const newestMessageId = messages.at(-1)?.id

  useLayoutEffect(() => {
    const list = historyRef.current
    if (list && shouldStickToBottomRef.current) {
      list.scrollTop = list.scrollHeight
    }
  }, [activeFriendId, mobileThreadOpen, newestMessageId])

  function selectConversation(username: string, friendId: string) {
    const next = new URLSearchParams(params)
    next.set('to', username)
    setParams(next, { replace: mobileThreadOpen })
    setDraft({ friendId, text: '' })
    setSendError(null)
    shouldStickToBottomRef.current = true
  }

  function showConversations() {
    const next = new URLSearchParams(params)
    next.delete('to')
    setParams(next, { replace: true })
  }

  async function loadOlderMessages() {
    if (
      !activeFriendId ||
      !activeThread?.hasMore ||
      !activeThread.nextCursor ||
      isLoadingOlder
    ) {
      return
    }

    setIsLoadingOlder(true)
    shouldStickToBottomRef.current = false
    try {
      const res = await directChatApi.getDirectMessages(activeFriendId, {
        limit: 30,
        before: activeThread.nextCursor,
      })
      setThreads((current) => {
        const prev = current[activeFriendId]
        const existing = prev?.messages ?? []
        const existingIds = new Set(existing.map((m) => m.id))
        const older = res.messages.filter((m) => !existingIds.has(m.id))
        return {
          ...current,
          [activeFriendId]: {
            conversationId: res.conversationId ?? prev?.conversationId ?? null,
            messages: [...older, ...existing],
            hasMore: res.pagination.hasMore,
            nextCursor: res.pagination.nextCursor,
            loaded: true,
            error: null,
          },
        }
      })
    } catch (err) {
      setSendError(parseApiError(err).message)
    } finally {
      setIsLoadingOlder(false)
    }
  }

  async function handleSendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const content = draftText.trim()
    if (!activeFriend || !content || isSending) return

    setSendError(null)
    setIsSending(true)
    try {
      const created = await directChatApi.sendDirectMessage(activeFriend.id, content)
      shouldStickToBottomRef.current = true
      setThreads((current) => {
        const prev = current[activeFriend.id]
        return {
          ...current,
          [activeFriend.id]: {
            conversationId: created.conversationId || prev?.conversationId || null,
            messages: appendUniqueDirectMessage(prev?.messages ?? [], created),
            hasMore: prev?.hasMore ?? false,
            nextCursor: prev?.nextCursor ?? null,
            loaded: true,
            error: null,
          },
        }
      })
      upsertConversationWithMessage(activeFriend.id, created, activeFriend)
      setDraft({ friendId: activeFriend.id, text: '' })
    } catch (err) {
      setSendError(parseApiError(err).message)
    } finally {
      setIsSending(false)
    }
  }

  function retryActiveThread() {
    if (!activeFriendId) return
    setThreads((current) => {
      const next = { ...current }
      delete next[activeFriendId]
      return next
    })
  }

  // Build sidebar entries: existing conversations + requested new friend + matching friends when searching
  const query = search.trim().toLowerCase()
  const sidebarItems = useMemo(() => {
    const items: Array<{
      friend: DirectChatFriend
      lastMessageText: string
      lastMessageTime: string
    }> = conversations.map((c) => ({
      friend: c.friend,
      lastMessageText: c.lastMessage.content,
      lastMessageTime: formatMessageTime(c.lastMessage.createdAt),
    }))

    const includedIds = new Set(items.map((item) => item.friend.id))

    if (requestedFriend && !includedIds.has(requestedFriend.id)) {
      items.unshift({
        friend: requestedFriend,
        lastMessageText: 'New conversation',
        lastMessageTime: '',
      })
      includedIds.add(requestedFriend.id)
    }

    // Include accepted friends without conversations when filtering or when no conversations exist yet
    if (query || items.length === 0) {
      for (const f of friends) {
        if (!includedIds.has(f.id)) {
          items.push({
            friend: friendToChatFriend(f),
            lastMessageText: 'Start a conversation',
            lastMessageTime: '',
          })
          includedIds.add(f.id)
        }
      }
    }

    if (!query) return items
    return items.filter(({ friend }) =>
      `${friend.displayName ?? ''} ${friend.username}`.toLowerCase().includes(query),
    )
  }, [conversations, friends, requestedFriend, query])

  const activeFriendDisplayName = activeFriend
    ? activeFriend.displayName || activeFriend.username
    : ''
  const activeFriendOnline = activeFriend ? isOnline(activeFriend.id) : false
  const isThreadLoading = Boolean(activeFriendId && !activeThread?.loaded && !activeThread?.error)

  return (
    <div className={mobileThreadOpen ? OPEN_CHAT_LAYOUT : DESKTOP_CHAT_LAYOUT}>
      <AppShell
        activePage="/messages"
        search={
          <input
            type="search"
            aria-label="Search conversations or friends"
            placeholder="Search conversations or friends…"
            className={`${INPUT} max-w-xs ${mobileThreadOpen ? 'hidden lg:block' : ''}`}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        }
      >
        <main className="flex min-h-0 flex-1 flex-col gap-4 px-4 py-5 sm:px-7 lg:[@media(max-height:760px)]:gap-2 lg:[@media(max-height:760px)]:py-2">
          <header
            className={`flex flex-wrap items-center justify-between gap-2 ${mobileThreadOpen ? 'hidden lg:flex' : ''}`}
          >
            <div>
              <h1 className="text-2xl font-semibold">Messages</h1>
              <p className="text-sm text-muted">Direct messages with your friends</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsLoadingSidebar(true)
                setReloadCounter((n) => n + 1)
              }}
              className={`${CONTROL} inline-flex cursor-pointer items-center gap-1`}
              aria-label="Refresh conversations"
            >
              <RefreshCw className="size-3" aria-hidden="true" />
              Refresh
            </button>
          </header>

          {sidebarError && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger"
              role="alert"
            >
              <span>{sidebarError}</span>
              <button
                type="button"
                onClick={() => {
                  setIsLoadingSidebar(true)
                  setReloadCounter((n) => n + 1)
                }}
                className="cursor-pointer rounded border border-danger/40 px-2 py-0.5 hover:bg-danger/20"
              >
                Retry
              </button>
            </div>
          )}

          {requestedUsername && !isLoadingSidebar && !requestedFriend && (
            <p
              className="rounded-lg border border-foreground/15 bg-surface px-3 py-2 text-xs text-muted"
              role="status"
            >
              You can only message accepted friends. <strong>@{requestedUsername}</strong> is not in
              your friends list yet.{' '}
              <Link to={`/friends?q=${encodeURIComponent(requestedUsername)}`} className="text-primary underline">
                Find on Friends
              </Link>
            </p>
          )}

          <div
            className={`flex min-h-0 flex-1 flex-col gap-4 lg:flex-row ${mobileThreadOpen ? 'h-0' : 'lg:h-0'}`}
          >
            <aside
              aria-label="Conversations"
              className={`min-h-0 min-w-0 flex-1 flex-col rounded-lg border border-foreground/10 bg-surface p-3 ${mobileThreadOpen ? 'hidden lg:flex' : 'flex'}`}
            >
              <div className="min-h-0 flex-1 overflow-y-auto">
                {isLoadingSidebar ? (
                  <p className="p-2 text-sm text-muted" role="status">
                    Loading conversations…
                  </p>
                ) : (
                  <>
                    <ul className="grid gap-1" role="list">
                      {sidebarItems.map(({ friend, lastMessageText, lastMessageTime }) => {
                        const displayName = friend.displayName || friend.username
                        const online = isOnline(friend.id)
                        return (
                          <li key={friend.id}>
                            <button
                              type="button"
                              aria-pressed={activeFriendId === friend.id}
                              aria-controls="direct-message-thread"
                              onClick={() => selectConversation(friend.username, friend.id)}
                              className="flex w-full cursor-pointer items-center gap-3 rounded-md p-2 text-left hover:bg-foreground/5 aria-pressed:bg-primary/10"
                            >
                              <FriendAvatar friend={friend} online={online} />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center justify-between gap-2">
                                  <span className="truncate text-sm font-medium">{displayName}</span>
                                  {lastMessageTime && (
                                    <span className="shrink-0 text-[11px] text-muted">
                                      {lastMessageTime}
                                    </span>
                                  )}
                                </span>
                                <span className="block truncate text-xs text-muted">
                                  {lastMessageText}
                                </span>
                              </span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                    {sidebarItems.length === 0 && (
                      <p className="p-2 text-sm text-muted">
                        {friends.length === 0
                          ? 'No friends to message yet.'
                          : 'No matching conversations.'}
                      </p>
                    )}
                  </>
                )}
              </div>
              <div className="mt-3 flex justify-end border-t border-foreground/10 pt-3">
                <Link
                  to="/friends"
                  aria-label="Start a chat from Friends"
                  title="Start a chat from Friends"
                  className="grid size-11 place-items-center rounded-full bg-primary text-background shadow-md transition hover:brightness-110"
                >
                  <Plus className="size-5" aria-hidden="true" />
                </Link>
              </div>
            </aside>

            <section
              id="direct-message-thread"
              aria-label="Direct message thread"
              className={`min-h-0 min-w-0 flex-1 flex-col rounded-lg border border-foreground/10 bg-surface lg:flex-[2.4] ${mobileThreadOpen ? 'flex' : 'hidden lg:flex'}`}
            >
              {activeFriend ? (
                <>
                  <header className="flex shrink-0 items-center gap-3 border-b border-foreground/10 p-4">
                    <button
                      type="button"
                      aria-label="Back to conversations"
                      onClick={showConversations}
                      className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-foreground/10 lg:hidden"
                    >
                      <ArrowLeft className="size-5" aria-hidden="true" />
                    </button>
                    <FriendAvatar friend={activeFriend} online={activeFriendOnline} />
                    <div className="min-w-0">
                      <h2 className="truncate font-medium">
                        <Link
                          to={`/users/${encodeURIComponent(activeFriend.username)}`}
                          className="hover:text-primary"
                        >
                          {activeFriendDisplayName}
                        </Link>
                      </h2>
                      <p
                        className={
                          activeFriendOnline ? 'text-xs text-emerald-400' : 'text-xs text-muted'
                        }
                      >
                        {activeFriendOnline ? 'Online' : 'Offline'} · @{activeFriend.username}
                      </p>
                    </div>
                  </header>

                  {activeThread?.error && (
                    <div
                      className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/40 bg-danger/10 p-2.5 text-xs text-danger"
                      role="alert"
                    >
                      <span>{activeThread.error}</span>
                      <button
                        type="button"
                        onClick={retryActiveThread}
                        className="cursor-pointer rounded border border-danger/40 px-2 py-0.5 hover:bg-danger/20"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {activeThread?.hasMore && !isThreadLoading && (
                    <div className="pt-3 text-center">
                      <button
                        type="button"
                        disabled={isLoadingOlder}
                        onClick={() => void loadOlderMessages()}
                        className={`${CONTROL} cursor-pointer`}
                      >
                        {isLoadingOlder ? 'Loading older messages…' : 'Load older messages'}
                      </button>
                    </div>
                  )}

                  <ul
                    ref={historyRef}
                    tabIndex={0}
                    className="relative grid min-h-0 flex-1 content-start gap-3 overflow-y-auto overscroll-y-contain p-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                    aria-label="Message history"
                    role="list"
                  >
                    {isThreadLoading ? (
                      <li className="py-8 text-center text-sm text-muted" role="status">
                        Loading messages…
                      </li>
                    ) : messages.length === 0 ? (
                      <li className="py-8 text-center text-sm text-muted">
                        No messages yet. Say hello to {activeFriendDisplayName}!
                      </li>
                    ) : (
                      messages.map((msg) => {
                        const fromMe = Boolean(
                          user && String(msg.sender.id) === String(user.id),
                        )
                        return (
                          <li
                            key={msg.id}
                            className={fromMe ? 'ml-auto w-fit max-w-[85%]' : 'w-fit max-w-[85%]'}
                          >
                            <p
                              className={`mb-1 text-[11px] text-muted ${fromMe ? 'text-right' : ''}`}
                            >
                              {fromMe ? 'You' : activeFriendDisplayName} ·{' '}
                              {formatMessageTime(msg.createdAt)}
                            </p>
                            <p
                              className={`rounded-md px-3 py-2 text-sm wrap-anywhere whitespace-pre-wrap ${
                                fromMe
                                  ? 'bg-primary text-background'
                                  : 'bg-foreground/5 text-foreground'
                              }`}
                            >
                              {msg.content}
                            </p>
                          </li>
                        )
                      })
                    )}
                  </ul>

                  {sendError && (
                    <p
                      className="mx-4 rounded-md border border-danger/40 bg-danger/10 p-2 text-xs text-danger"
                      role="alert"
                    >
                      {sendError}
                    </p>
                  )}

                  <form className="flex shrink-0 gap-3 p-4" onSubmit={handleSendMessage}>
                    <input
                      aria-label="Type a message"
                      maxLength={4000}
                      disabled={isSending}
                      value={draftText}
                      onChange={(event) =>
                        setDraft({ friendId: activeFriend.id, text: event.target.value })
                      }
                      placeholder={`Message ${activeFriendDisplayName}…`}
                      className={`${INPUT} min-w-0`}
                    />
                    <button
                      type="submit"
                      disabled={isSending || !draftText.trim()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-primary px-4 text-sm font-semibold text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send className="size-3.5" aria-hidden="true" />
                      {isSending ? 'Sending…' : 'Send'}
                    </button>
                  </form>
                </>
              ) : (
                <p className="m-auto rounded p-4 text-center text-sm text-muted">
                  Open a conversation or start one from Friends.
                </p>
              )}
            </section>
          </div>
        </main>
      </AppShell>
    </div>
  )
}
