import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { useMatch } from 'react-router'
import { Bot, MessageCircle, Send, X } from 'lucide-react'
import { useSocket } from '@/features/realtime/context/useSocket'
import type { AssistantChunkPayload, AssistantErrorPayload, AssistantReplyPayload } from '@/lib/socket.types'

type Message = {
  id: string
  role: 'user' | 'assistant' | 'error'
  text: string
}

const MESSAGE_STYLES: Record<Message['role'], string> = {
  user: 'ml-auto rounded-tr-sm bg-primary text-background',
  assistant: 'rounded-tl-sm bg-foreground/5',
  error: 'rounded-tl-sm bg-danger/10 text-danger',
}

export default function ChatAssistant() {
  const [isOpen, setIsOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [isWaiting, setIsWaiting] = useState(false)
  const [partial, setPartial] = useState('')
  const partialRef = useRef('')
  const { socket, isConnected } = useSocket()
  const pendingIdRef = useRef<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  const workspaceId = useMatch('/workspaces/:workspaceId')?.params.workspaceId ?? null

  function addMessage(role: Message['role'], text: string) {
    setMessages((current) => [...current, { id: crypto.randomUUID(), role, text }])
  }

  useEffect(() => {
    function finishPending() {
      pendingIdRef.current = null
      partialRef.current = ''
      setPartial('')
      setIsWaiting(false)
    }

    // Keep whatever was already on screen when a stream fails.
    function failPending(message: string) {
      const received = partialRef.current
      finishPending()
      if (received) addMessage('assistant', received)
      addMessage('error', message)
    }

    function onChunk({ id, text }: AssistantChunkPayload) {
      if (id !== pendingIdRef.current) return
      partialRef.current += text
      setPartial(partialRef.current)
    }

    function onDisconnect() {
      if (pendingIdRef.current) {
        failPending('Connection lost. Please send your message again.')
      }
    }

    function onReply({ id, text }: AssistantReplyPayload) {
      if (id !== pendingIdRef.current) return
      finishPending()
      addMessage('assistant', text)
    }

    function onError({ id, message }: AssistantErrorPayload) {
      if (id !== null && id !== pendingIdRef.current) return
      failPending(message)
    }

    socket.on('disconnect', onDisconnect)
    socket.on('assistant:chunk', onChunk)
    socket.on('assistant:reply', onReply)
    socket.on('assistant:error', onError)

    return () => {
      socket.off('disconnect', onDisconnect)
      socket.off('assistant:chunk', onChunk)
      socket.off('assistant:reply', onReply)
      socket.off('assistant:error', onError)
    }
  }, [socket])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages, partial, isWaiting, isOpen])

  function send() {
    const text = draft.trim()
    if (!text || isWaiting || !isConnected) return

    const id = crypto.randomUUID()
    pendingIdRef.current = id
    setIsWaiting(true)
    setMessages((current) => [...current, { id, role: 'user', text }])
    setDraft('')
    socket.emit('assistant:message', { id, text, workspaceId })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    send()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      send()
    }
  }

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
                <p className="text-xs text-muted">{isConnected ? 'Here to help' : 'Connecting…'}</p>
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

          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4" role="log" aria-label="Chat messages" aria-live="polite">
            <p className="w-fit max-w-[90%] rounded-lg rounded-tl-sm bg-foreground/5 px-3 py-2 text-sm">
              Hi! Ask me about your workspaces and tasks.
            </p>
            {messages.map(({ id, role, text }) => (
              <p key={id} className={`w-fit max-w-[90%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap wrap-break-word ${MESSAGE_STYLES[role]}`}>
                {text}
              </p>
            ))}
            {partial && (
              <p aria-hidden="true" className={`w-fit max-w-[90%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap wrap-break-word ${MESSAGE_STYLES.assistant}`}>
                {partial}
              </p>
            )}
            {isWaiting && !partial && (
              <p className="w-fit rounded-lg rounded-tl-sm bg-foreground/5 px-3 py-2 text-sm text-muted">
                Thinking…
              </p>
            )}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={handleSubmit} className="flex items-end gap-2 border-t border-foreground/10 p-3">
            <label className="sr-only" htmlFor="assistant-message">Message</label>
            <textarea
              id="assistant-message"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={4000}
              rows={1}
              placeholder="Write a message…"
              className="max-h-28 min-h-10 min-w-0 flex-1 resize-y rounded-md border border-foreground/10 bg-background px-3 py-2 text-sm placeholder:text-muted focus-visible:outline-2 focus-visible:outline-primary"
            />
            <button
              type="submit"
              aria-label="Send message"
              disabled={!draft.trim() || isWaiting || !isConnected}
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
