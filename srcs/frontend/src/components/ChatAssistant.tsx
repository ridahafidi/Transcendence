import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useParams } from 'react-router'
import { Bot, MessageCircle, Send, X } from 'lucide-react'
import { io, type Socket } from 'socket.io-client'
import { api } from '@/lib/api'

type Message = {
  id: string
  role: 'assistant' | 'user'
  text: string
}

type ConnectionState = 'connecting' | 'connected' | 'disconnected' | 'error'

type AssistantMessageResponse =
  | { ok: true; reply: string; toolsUsed: string[] }
  | { ok: false; error: string }

interface ClientToServerEvents {
  'assistant:message': (
    payload: { message: string; workspaceId?: string },
    acknowledge: (response: AssistantMessageResponse) => void,
  ) => void
}

type ServerToClientEvents = Record<never, never>
type AssistantSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export default function ChatAssistant() {
  const { workspaceId } = useParams()
  const [isOpen, setIsOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [connection, setConnection] = useState<ConnectionState>('disconnected')
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hi! Ask me about your workspaces and tasks.',
    },
  ])
  const socketRef = useRef<AssistantSocket | null>(null)
  const messageEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isOpen) return

    let active = true
    let refreshAttempted = false
    const socket: AssistantSocket = io({
      path: '/socket.io',
      withCredentials: true,
      autoConnect: false,
    })

    socketRef.current = socket
    setConnection('connecting')

    socket.on('connect', () => {
      if (!active) return
      refreshAttempted = false
      setConnection('connected')
    })

    socket.on('disconnect', () => {
      if (active) setConnection('disconnected')
    })

    socket.on('connect_error', (error) => {
      if (!active) return

      if (!refreshAttempted && error.message === 'Authentication required') {
        refreshAttempted = true
        void api.post('/auth/refresh')
          .then(() => {
            if (active) socket.connect()
          })
          .catch(() => {
            if (active) setConnection('error')
          })
        return
      }

      setConnection('error')
    })

    socket.connect()

    return () => {
      active = false
      socket.removeAllListeners()
      socket.disconnect()
      socketRef.current = null
    }
  }, [isOpen])

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, isBusy])

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = draft.trim()
    const socket = socketRef.current

    if (!message || isBusy || !socket?.connected) return

    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: 'user', text: message },
    ])
    setDraft('')
    setIsBusy(true)

    socket.timeout(120_000).emit(
      'assistant:message',
      { message, ...(workspaceId ? { workspaceId } : {}) },
      (timeoutError, response) => {
        setIsBusy(false)

        if (timeoutError || !response) {
          setMessages((current) => [
            ...current,
            {
              id: crypto.randomUUID(),
              role: 'assistant',
              text: 'The assistant took too long to respond. Please try again.',
            },
          ])
          return
        }

        setMessages((current) => [
          ...current,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            text: response.ok ? response.reply : response.error,
          },
        ])

        if (!response.ok && response.error.includes('session has expired')) {
          setConnection('connecting')
          void api.post('/auth/refresh')
            .then(() => {
              setConnection('connecting')
              socket.connect()
            })
            .catch(() => setConnection('error'))
        }
      },
    )
  }

  const connectionLabel = {
    connecting: 'Connecting…',
    connected: 'Online',
    disconnected: 'Reconnecting…',
    error: 'Connection unavailable',
  }[connection]

  return (
    <div className="print:hidden fixed right-4 bottom-4 z-50">
      {isOpen && (
        <section
          aria-label="Chat assistant"
          className="absolute right-0 bottom-14 flex h-[min(32rem,calc(100dvh-6rem))] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-foreground/15 bg-surface shadow-2xl"
        >
          <header className="flex items-center justify-between border-b border-foreground/10 p-4">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-full bg-primary/15 text-primary">
                <Bot className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-semibold">Chat assistant</h2>
                <p
                  className={`text-xs ${connection === 'connected' ? 'text-emerald-600' : 'text-muted'}`}
                  aria-live="polite"
                >
                  {connectionLabel}
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close chat assistant"
              onClick={() => setIsOpen(false)}
              className="grid size-8 cursor-pointer place-items-center rounded-md text-muted hover:bg-foreground/10 hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </header>

          <div
            className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4"
            role="log"
            aria-label="Chat messages"
            aria-live="polite"
          >
            {messages.map(({ id, role, text }) => (
              <p
                key={id}
                className={role === 'user'
                  ? 'ml-auto w-fit max-w-[90%] whitespace-pre-wrap break-words rounded-lg rounded-tr-sm bg-primary px-3 py-2 text-sm text-background'
                  : 'w-fit max-w-[90%] whitespace-pre-wrap break-words rounded-lg rounded-tl-sm bg-foreground/5 px-3 py-2 text-sm'}
              >
                {text}
              </p>
            ))}
            {isBusy && (
              <p className="w-fit rounded-lg bg-foreground/5 px-3 py-2 text-sm text-muted" aria-label="Assistant is thinking">
                Thinking…
              </p>
            )}
            {connection === 'error' && (
              <p className="text-center text-xs text-muted">
                Could not connect. Close and reopen the chat to retry.
              </p>
            )}
            <div ref={messageEndRef} />
          </div>

          <form onSubmit={sendMessage} className="flex items-end gap-2 border-t border-foreground/10 p-3">
            <label className="sr-only" htmlFor="assistant-message">Message</label>
            <textarea
              id="assistant-message"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={4000}
              rows={1}
              placeholder="Write a message…"
              className="max-h-28 min-h-10 min-w-0 flex-1 resize-y rounded-md border border-foreground/10 bg-background px-3 py-2 text-sm placeholder:text-muted focus-visible:outline-2 focus-visible:outline-primary"
            />
            <button
              type="submit"
              aria-label="Send message"
              disabled={!draft.trim() || isBusy || connection !== 'connected'}
              className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-md bg-primary text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="size-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        aria-label={isOpen ? 'Close chat assistant' : 'Open chat assistant'}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className="ml-auto grid size-12 cursor-pointer place-items-center rounded-full bg-primary text-background shadow-lg hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        {isOpen
          ? <X className="size-5" aria-hidden="true" />
          : <MessageCircle className="size-5" aria-hidden="true" />}
      </button>
    </div>
  )
}
