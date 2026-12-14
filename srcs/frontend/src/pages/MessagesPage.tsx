import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { Wifi, WifiOff } from 'lucide-react'
import AppShell from '../components/AppShell'
import { useAuth } from '@/features/auth/context/useAuth'
import { useSocket } from '@/features/realtime/context/useSocket'
import type { ChatMessagePayload } from '@/lib/socket.types'
import { PEOPLE, readFriends } from '../features/friends/friends-preview-data'
import type { Person } from '../features/friends/friends-preview-data'

type Message = { id: string; text: string; fromMe: boolean; sentAt?: number }
type Threads = Record<string, Message[]>

const SAMPLE_THREADS: Threads = {
  sara: [
    { id: 's1', text: 'Hi! Did you check the new schedule?', fromMe: false, sentAt: 6 },
    { id: 's2', text: 'Yes, looks good. Updating the tasks now.', fromMe: true, sentAt: 7 },
    { id: 's3', text: 'Perfect, see you at the meeting.', fromMe: false, sentAt: 8 },
  ],
  youssef: [{ id: 'y1', text: 'I sent the invoice.', fromMe: false, sentAt: 5 }],
  hajar: [{ id: 'h1', text: 'Thanks!', fromMe: false, sentAt: 4 }],
}

const THREADS_KEY = 'nexa-preview-direct-messages'
const INPUT = 'w-full rounded-md border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm placeholder:text-muted'
const DESKTOP_CHAT_LAYOUT = 'lg:h-dvh lg:[&>div]:h-full lg:[&>div]:grid-rows-[minmax(0,1fr)] lg:[&>div>div:last-child]:min-h-0'
const OPEN_CHAT_LAYOUT = 'h-dvh [&>div]:h-full md:[&>div]:grid-rows-[minmax(0,1fr)] [&>div>div:last-child]:min-h-0 max-md:[&>div>div:last-child]:h-full'

function readThreads(): Threads {
  try {
    const saved = sessionStorage.getItem(THREADS_KEY)
    return saved ? JSON.parse(saved) : SAMPLE_THREADS
  } catch {
    return SAMPLE_THREADS
  }
}

function Avatar({ person }: { person: Person }) {
  return (
    <span className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-background ${person.color}`} aria-hidden="true">
      {person.initials}
    </span>
  )
}

export default function MessagesPage() {
  const [params, setParams] = useSearchParams()
  const { user } = useAuth()
  const { socket, status, isConnected } = useSocket()
  const [friends] = useState(readFriends)
  const [threads, setThreads] = useState(readThreads)
  const [search, setSearch] = useState('')
  const history = useRef<HTMLUListElement>(null)
  const recentConversations = PEOPLE.filter(({ username }) => friends.includes(username))
    .sort((first, second) => lastMessageTime(second.username) - lastMessageTime(first.username))

  function lastMessageTime(username: string) {
    const latest = threads[username]?.at(-1)
    // Earlier preview messages were saved without timestamps.
    return latest?.sentAt ?? (latest ? 1 : 0)
  }

  const requested = params.get('to')
  const mobileThreadOpen = !!requested && recentConversations.some(({ username }) => username === requested)
  const recipient = mobileThreadOpen ? requested : recentConversations.find(({ username }) => threads[username]?.length)?.username
  const [draft, setDraft] = useState({ recipient, text: '' })
  const draftText = draft.recipient === recipient ? draft.text : ''
  const currentPerson = PEOPLE.find(({ username }) => username === recipient)
  const messages = recipient ? threads[recipient] ?? [] : []
  const newestMessageId = messages.at(-1)?.id
  const query = search.trim().toLowerCase()
  const conversations = recentConversations.filter(({ username, name }) =>
    (threads[username]?.length || recipient === username) &&
    `${name} ${username}`.toLowerCase().includes(query),
  )

  useEffect(() => {
    if (!recipient) return

    function joinRoom() {
      if (recipient) {
        socket.emit('dm:join', recipient)
      }
    }

    function handleIncomingDm(incoming: ChatMessagePayload) {
      const senderId = incoming.sender?.id ?? incoming.senderId
      const senderUsername = incoming.sender?.username ?? incoming.senderUsername
      const fromMe = Boolean(user && senderId && String(senderId) === String(user.id))
      const targetThreadKey = incoming.conversationId || senderUsername || recipient
      if (!targetThreadKey) return

      const parsedTime = new Date(incoming.createdAt).getTime()
      const nextMessage: Message = {
        id: String(incoming.id),
        text: incoming.content,
        fromMe,
        sentAt: Number.isNaN(parsedTime) ? Date.now() : parsedTime,
      }

      setThreads((current) => {
        const existing = current[targetThreadKey] ?? []
        if (existing.some((item) => item.id === nextMessage.id)) return current
        const nextThreads: Threads = {
          ...current,
          [targetThreadKey]: [...existing, nextMessage],
        }
        try {
          sessionStorage.setItem(THREADS_KEY, JSON.stringify(nextThreads))
        } catch {
          // Ignore storage quota errors
        }
        return nextThreads
      })
    }

    if (socket.connected) {
      joinRoom()
    }

    socket.on('connect', joinRoom)
    socket.on('dm:message:new', handleIncomingDm)

    return () => {
      socket.off('connect', joinRoom)
      socket.off('dm:message:new', handleIncomingDm)
      if (socket.connected) {
        socket.emit('dm:leave', recipient)
      }
    }
  }, [socket, recipient, user])

  useLayoutEffect(() => {
    const list = history.current
    if (list) list.scrollTop = list.scrollHeight
  }, [recipient, mobileThreadOpen, newestMessageId])

  function selectConversation(username: string) {
    const next = new URLSearchParams(params)
    next.set('to', username)
    setParams(next, { replace: mobileThreadOpen })
    setDraft({ recipient: username, text: '' })
  }

  function showConversations() {
    const next = new URLSearchParams(params)
    next.delete('to')
    setParams(next, { replace: true })
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draftText.trim()
    if (!recipient || !text) return

    const nextThreads = {
      ...threads,
      [recipient]: [...messages, { id: crypto.randomUUID(), text, fromMe: true, sentAt: Date.now() }],
    }
    sessionStorage.setItem(THREADS_KEY, JSON.stringify(nextThreads))
    setThreads(nextThreads)
    setDraft({ recipient, text: '' })
  }

  return (
    <div className={mobileThreadOpen ? OPEN_CHAT_LAYOUT : DESKTOP_CHAT_LAYOUT}>
    <AppShell activePage="/messages" search={
      <input type="search" aria-label="Search conversations" placeholder="Search conversations…" className={`${INPUT} max-w-xs ${mobileThreadOpen ? 'hidden lg:block' : ''}`} value={search} onChange={(event) => setSearch(event.target.value)} />
    }>
      <main className="flex min-h-0 flex-1 flex-col gap-4 px-4 py-5 sm:px-7 lg:[@media(max-height:760px)]:gap-2 lg:[@media(max-height:760px)]:py-2">
        <header className={`flex flex-wrap items-center justify-between gap-2 ${mobileThreadOpen ? 'hidden lg:flex' : ''}`}>
          <div>
            <h1 className="text-2xl font-semibold">Messages</h1>
            <p className="text-sm text-muted">Direct messages with your friends</p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs ${
              isConnected ? 'bg-success/15 text-success' : 'bg-foreground/10 text-muted'
            }`}
          >
            {isConnected ? (
              <Wifi className="size-3" aria-hidden="true" />
            ) : (
              <WifiOff className="size-3" aria-hidden="true" />
            )}
            {isConnected ? 'Live' : status === 'reconnecting' ? 'Reconnecting…' : 'Offline'}
          </span>
        </header>

        <div className={`flex min-h-0 flex-1 flex-col gap-4 lg:flex-row ${mobileThreadOpen ? 'h-0' : 'lg:h-0'}`}>
          <aside aria-label="Conversations" className={`min-w-0 rounded-lg border border-foreground/10 bg-surface p-3 lg:flex-1 lg:overflow-y-auto ${mobileThreadOpen ? 'hidden lg:block' : ''}`}>
            <ul className="grid gap-1" role="list">
              {conversations.map((person) => {
                const lastMessage = threads[person.username]?.at(-1)
                return (
                  <li key={person.username}>
                    <button
                      type="button"
                      aria-pressed={recipient === person.username}
                      aria-controls="direct-message-thread"
                      onClick={() => selectConversation(person.username)}
                      className="flex w-full cursor-pointer items-center gap-3 rounded-md p-2 text-left hover:bg-foreground/5 aria-pressed:bg-primary/10"
                    >
                      <Avatar person={person} />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{person.name}</span>
                        <span className="block truncate text-xs text-muted">{lastMessage?.text ?? 'New conversation'}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {conversations.length === 0 && <p className="p-2 text-sm text-muted">No conversations found.</p>}
            <a href="/friends" className="mt-4 inline-block px-2 text-sm text-muted underline hover:text-primary">Start a chat from Friends</a>
          </aside>

          <section id="direct-message-thread" aria-label="Direct message thread" className={`min-h-0 min-w-0 flex-1 flex-col rounded-lg border border-foreground/10 bg-surface lg:flex-[2.4] ${mobileThreadOpen ? 'flex' : 'hidden lg:flex'}`}>
            {currentPerson ? (
              <>
                <header className="flex shrink-0 items-center gap-3 border-b border-foreground/10 p-4">
                  <button type="button" aria-label="Back to conversations" onClick={showConversations}
                    className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-md text-xl hover:bg-foreground/10 lg:hidden">
                    <span aria-hidden="true">←</span>
                  </button>
                  <Avatar person={currentPerson} />
                  <div>
                    <h2 className="font-medium"><a href={`/users/${currentPerson.username}`} className="hover:text-primary">{currentPerson.name}</a></h2>
                    <p className={currentPerson.online ? 'text-xs text-emerald-400' : 'text-xs text-muted'}>{currentPerson.online ? 'Online' : 'Offline'}</p>
                  </div>
                </header>

                <ul ref={history} tabIndex={0} className="relative grid min-h-0 flex-1 content-start gap-3 overflow-y-auto overscroll-y-contain p-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary" aria-label="Message history" role="list">
                  {messages.map(({ id, text, fromMe }) => (
                    <li key={id} className={`w-fit max-w-[85%] rounded-md px-3 py-2 text-sm wrap-anywhere ${fromMe ? 'ml-auto bg-primary text-background' : 'bg-foreground/5'}`}>
                      <span className="sr-only">{fromMe ? 'You' : currentPerson.name}: </span>{text}
                    </li>
                  ))}
                  {messages.length === 0 && <li className="text-sm text-muted">No messages yet.</li>}
                </ul>

                <form className="flex shrink-0 gap-3 p-4" onSubmit={sendMessage}>
                  <input aria-label="Type a message" maxLength={1000} value={draftText} onChange={(event) => setDraft({ recipient, text: event.target.value })} placeholder="Type a message…" className={`${INPUT} min-w-0`} />
                  <button type="submit" disabled={!draftText.trim()} className="cursor-pointer rounded-md bg-primary px-4 text-sm font-semibold text-background disabled:cursor-not-allowed disabled:opacity-50">Send</button>
                </form>
              </>
            ) : (
              <p className="m-auto rounded p-4 text-center text-sm text-muted">Open a conversation or start one from Friends.</p>
            )}
          </section>
        </div>
      </main>
    </AppShell>
    </div>
  )
}
