import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Send } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { parseApiError } from '@/features/auth/api/auth.api'
import { useAuth } from '@/features/auth/context/useAuth'
import { getAvatarByUsernameUrl } from '@/features/profile/api/profile.api'
import { profileInitials } from '@/features/settings/profile-preview'
import { useSocket } from '@/features/realtime/context/useSocket'
import type { ChatMessagePayload } from '@/lib/socket.types'
import { normalizeWorkspaceMessage, workspacesApi } from './api/workspaces.api'
import type { WorkspaceChatMessage } from './types/workspace.types'
import { CONTROL, PANEL, PRIMARY } from './workspace-styles'

function formatMessageTime(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function appendUniqueMessage(
  list: WorkspaceChatMessage[],
  incoming: WorkspaceChatMessage,
): WorkspaceChatMessage[] {
  if (list.some((item) => item.id === incoming.id)) return list
  return [...list, incoming]
}

export function WorkspaceChat({
  workspaceId,
  name,
  description,
  memberCount,
  onFiles,
  onMessageSent,
}: {
  workspaceId: string
  name: string
  description: string
  memberCount: number
  onFiles: () => void
  onMessageSent?: () => void
}) {
  const { user } = useAuth()
  const { socket } = useSocket()

  const [messages, setMessages] = useState<WorkspaceChatMessage[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingOlder, setIsLoadingOlder] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)

  const listRef = useRef<HTMLUListElement>(null)
  const shouldStickToBottomRef = useRef(true)

  const channel = name.toLowerCase().replace(/\s+/g, '-')

  // 1. Load initial message history via REST
  useEffect(() => {
    const controller = new AbortController()
    let active = true

    workspacesApi
      .getWorkspaceMessages(workspaceId, { limit: 30 }, controller.signal)
      .then((res) => {
        if (!active) return
        shouldStickToBottomRef.current = true
        setMessages(res.messages)
        setHasMore(res.pagination.hasMore)
        setNextCursor(res.pagination.nextCursor)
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
  }, [workspaceId, reloadKey])

  // 2. Join workspace Socket.IO room & listen for live messages
  useEffect(() => {
    const targetWorkspaceId = String(workspaceId)
    let active = true

    function joinRoom() {
      socket.emit('workspace:join', { workspaceId: targetWorkspaceId }, (res) => {
        if (!active) return
        if (!res?.success && res?.error?.message) {
          setLoadError(res.error.message)
        }
      })
    }

    function handleIncomingMessage(raw: ChatMessagePayload) {
      if (raw.workspaceId && String(raw.workspaceId) !== targetWorkspaceId) {
        return
      }
      const normalized = normalizeWorkspaceMessage(raw, targetWorkspaceId)
      shouldStickToBottomRef.current = true
      setMessages((current) => appendUniqueMessage(current, normalized))
    }

    function handleAccessRevoked(payload: { workspaceId: string }) {
      if (String(payload.workspaceId) === targetWorkspaceId) {
        setLoadError('Your access to this workspace chat was revoked.')
      }
    }

    if (socket.connected) {
      joinRoom()
    }

    socket.on('connect', joinRoom)
    socket.on('message:new', handleIncomingMessage)
    socket.on('workspace:access_revoked', handleAccessRevoked)

    return () => {
      active = false
      socket.off('connect', joinRoom)
      socket.off('message:new', handleIncomingMessage)
      socket.off('workspace:access_revoked', handleAccessRevoked)
      if (socket.connected) {
        socket.emit('workspace:leave', { workspaceId: targetWorkspaceId }, () => {})
      }
    }
  }, [socket, workspaceId])

  // Auto-scroll to newest message when appropriate
  const newestMessageId = messages.at(-1)?.id
  useLayoutEffect(() => {
    const list = listRef.current
    if (list && shouldStickToBottomRef.current) {
      list.scrollTop = list.scrollHeight
    }
  }, [newestMessageId])

  const loadOlderMessages = useCallback(async () => {
    if (!hasMore || !nextCursor || isLoadingOlder) return

    setIsLoadingOlder(true)
    setLoadError(null)
    shouldStickToBottomRef.current = false

    try {
      const res = await workspacesApi.getWorkspaceMessages(workspaceId, {
        limit: 30,
        before: nextCursor,
      })
      setMessages((current) => {
        const existingIds = new Set(current.map((m) => m.id))
        const older = res.messages.filter((m) => !existingIds.has(m.id))
        return [...older, ...current]
      })
      setHasMore(res.pagination.hasMore)
      setNextCursor(res.pagination.nextCursor)
    } catch (err) {
      setLoadError(parseApiError(err).message)
    } finally {
      setIsLoadingOlder(false)
    }
  }, [workspaceId, hasMore, nextCursor, isLoadingOlder])

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const content = draft.trim()
    if (!content || isSending) return

    setSendError(null)
    setIsSending(true)
    try {
      const created = await workspacesApi.sendWorkspaceMessage(workspaceId, content)
      shouldStickToBottomRef.current = true
      setMessages((current) => appendUniqueMessage(current, created))
      setDraft('')
      onMessageSent?.()
    } catch (err) {
      setSendError(parseApiError(err).message)
    } finally {
      setIsSending(false)
    }
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(12rem,1fr)]">
      <section className={PANEL}>
        <div className="border-b border-foreground/10 pb-3">
          <h2 className="font-medium"># {channel}</h2>
          <p className="mt-0.5 text-xs text-muted">
            {memberCount} {memberCount === 1 ? 'member' : 'members'} · Workspace conversation
          </p>
        </div>

        {loadError && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/40 bg-danger/10 p-2.5 text-xs text-danger" role="alert">
            <span>{loadError}</span>
            <button
              type="button"
              className="cursor-pointer rounded border border-danger/40 px-2 py-0.5 hover:bg-danger/20"
              onClick={() => {
                setIsLoading(true)
                setReloadKey((prev) => prev + 1)
              }}
            >
              Retry
            </button>
          </div>
        )}

        {hasMore && !isLoading && (
          <div className="mt-3 text-center">
            <button
              type="button"
              disabled={isLoadingOlder}
              onClick={() => void loadOlderMessages()}
              className={`${CONTROL} cursor-pointer py-1 text-xs hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-50`}
            >
              {isLoadingOlder ? 'Loading older messages…' : 'Load older messages'}
            </button>
          </div>
        )}

        <ul
          ref={listRef}
          className="my-4 grid max-h-96 min-h-40 content-start gap-3 overflow-y-auto pr-1"
          aria-label="Chat messages"
          role="list"
        >
          {isLoading ? (
            <li className="py-8 text-center text-sm text-muted" role="status">
              Loading messages…
            </li>
          ) : messages.length === 0 ? (
            <li className="py-8 text-center text-sm text-muted">
              No messages yet. Start the conversation!
            </li>
          ) : (
            messages.map((message) => {
              const isMe = user !== null && String(message.sender.id) === String(user.id)
              const authorLabel = isMe
                ? 'You'
                : message.sender.displayName || `@${message.sender.username}`
              const senderAvatarSrc = getAvatarByUsernameUrl(
                message.sender.username,
                isMe ? user?.avatarFileId : undefined,
              )

              return (
                <li
                  key={message.id}
                  className={`flex max-w-[85%] items-end gap-2 ${
                    isMe ? 'ml-auto flex-row-reverse' : ''
                  }`}
                >
                  <Avatar
                    initials={profileInitials(message.sender.displayName || message.sender.username)}
                    src={senderAvatarSrc}
                    badgeColor={message.sender.badgeColor || '#6366F1'}
                    className="size-7 text-[10px]"
                  />
                  <div className="min-w-0">
                    <p className={`mb-1 text-xs text-muted ${isMe ? 'text-right' : ''}`}>
                      {authorLabel} · {formatMessageTime(message.createdAt)}
                    </p>
                    <p
                      className={`rounded-md px-3 py-2 text-sm wrap-anywhere whitespace-pre-wrap ${
                        isMe ? 'bg-primary/15 text-foreground' : 'bg-foreground/5 text-foreground'
                      }`}
                    >
                      {message.content}
                    </p>
                  </div>
                </li>
              )
            })
          )}
        </ul>

        {sendError && (
          <p className="mb-2 rounded-md border border-danger/40 bg-danger/10 p-2 text-xs text-danger" role="alert">
            {sendError}
          </p>
        )}

        <form className="flex gap-2" onSubmit={handleSend}>
          <input
            name="message"
            required
            maxLength={1000}
            aria-label="Message"
            placeholder={`Message #${channel}…`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            disabled={isSending}
            className={`${CONTROL} min-w-0 flex-1`}
          />
          <button
            type="submit"
            disabled={isSending || !draft.trim()}
            className={`${PRIMARY} inline-flex items-center gap-1.5`}
          >
            <Send className="size-3.5" aria-hidden="true" />
            {isSending ? 'Sending…' : 'Send'}
          </button>
        </form>
      </section>

      <aside className={PANEL}>
        <h2 className="font-medium">About this channel</h2>
        <p className="mt-2 text-sm text-muted">{description || 'No description.'}</p>
        <p className="mt-4 text-sm">
          Shared with all {memberCount} {memberCount === 1 ? 'workspace member' : 'workspace members'}
        </p>
        <button type="button" className={`${CONTROL} mt-3 w-full cursor-pointer hover:bg-foreground/10`} onClick={onFiles}>
          View shared files
        </button>
      </aside>
    </div>
  )
}
