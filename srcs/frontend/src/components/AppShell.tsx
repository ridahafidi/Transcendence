import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Bell, Menu, Trash2 } from 'lucide-react'
import Sidebar from './Sidebar'
import { Avatar } from './Avatar'
import { Dropdown } from './Dropdown'
import { profileInitials } from '../features/settings/profile-preview'
import { useAuth } from '@/features/auth/context/useAuth'
import { getAvatarUrl } from '@/features/profile/api/profile.api'
import { useNotifications } from '@/features/realtime/hooks/useNotifications'
import type { NotificationItem } from '@/features/notifications/types/notifications.types'

function formatNotificationTime(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function resolveNotificationTarget(item: NotificationItem): string | null {
  const type = item.type.toUpperCase()
  const entityType = item.entityType?.toUpperCase() ?? ''

  if (type === 'WORKSPACE_REMOVED') {
    return '/workspaces'
  }
  if (entityType === 'WORKSPACE' && item.entityId) {
    return `/workspaces/${encodeURIComponent(item.entityId)}`
  }
  if (entityType === 'TASK') {
    return '/workspaces'
  }
  if (entityType === 'CONVERSATION') {
    return '/messages'
  }
  if (entityType === 'FRIENDSHIP' || type.startsWith('FRIEND_')) {
    return '/friends'
  }
  return null
}

function NotificationButton() {
  const [isOpen, setIsOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const navigate = useNavigate()
  const {
    notifications,
    unreadCount,
    unreadOnly,
    hasMore,
    isLoading,
    isLoadingMore,
    error,
    changeFilter,
    loadMore,
    reload,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  } = useNotifications()

  function handleSelectNotification(item: NotificationItem) {
    if (!item.isRead) {
      void markAsRead(item.id)
    }
    const target = resolveNotificationTarget(item)
    setIsOpen(false)
    if (target) {
      navigate(target)
    }
  }

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsOpen(false)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && isOpen) {
          setIsOpen(false)
          button.current?.focus()
        }
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={isOpen}
        aria-controls="workspace-notifications"
        onClick={() => setIsOpen(!isOpen)}
        className="relative grid size-8 cursor-pointer place-items-center rounded-md text-muted hover:bg-foreground/10 hover:text-foreground"
      >
        <Bell className="size-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] leading-4 font-semibold text-background">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
      <Dropdown
        id="workspace-notifications"
        aria-label="Notifications"
        hidden={!isOpen}
        className="absolute top-full right-0 z-20 mt-2 w-80 max-w-[90vw]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-foreground/10 pb-2">
          <h2 className="font-semibold">Notifications</h2>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllAsRead()}
              className="cursor-pointer text-xs text-primary hover:underline"
            >
              Mark all read
            </button>
          )}
        </div>

        <div className="mt-2 flex gap-1.5" role="group" aria-label="Notification filter">
          <button
            type="button"
            aria-pressed={!unreadOnly}
            onClick={() => changeFilter(false)}
            className="cursor-pointer rounded-md border border-foreground/10 px-2 py-0.5 text-xs text-muted hover:bg-foreground/5 aria-pressed:border-primary/40 aria-pressed:bg-primary/10 aria-pressed:text-primary"
          >
            All
          </button>
          <button
            type="button"
            aria-pressed={unreadOnly}
            onClick={() => changeFilter(true)}
            className="cursor-pointer rounded-md border border-foreground/10 px-2 py-0.5 text-xs text-muted hover:bg-foreground/5 aria-pressed:border-primary/40 aria-pressed:bg-primary/10 aria-pressed:text-primary"
          >
            Unread{unreadCount > 0 ? ` (${unreadCount})` : ''}
          </button>
        </div>

        {error && (
          <div
            className="mt-2 flex items-center justify-between gap-2 rounded-md border border-danger/40 bg-danger/10 p-2 text-xs text-danger"
            role="alert"
          >
            <span className="min-w-0 truncate">{error}</span>
            <button
              type="button"
              onClick={() => void reload()}
              className="shrink-0 cursor-pointer underline"
            >
              Retry
            </button>
          </div>
        )}

        {isLoading && notifications.length === 0 ? (
          <p className="mt-3 text-sm text-muted" role="status">
            Loading notifications…
          </p>
        ) : notifications.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            {unreadOnly ? 'No unread notifications.' : 'No notifications yet.'}
          </p>
        ) : (
          <ul className="mt-2 grid max-h-72 gap-1 overflow-y-auto pr-0.5" role="list">
            {notifications.map((item) => (
              <li
                key={item.id}
                className={`group flex items-start gap-1 rounded-md p-1.5 hover:bg-foreground/5 ${
                  item.isRead ? 'text-muted' : 'bg-primary/5 text-foreground'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectNotification(item)}
                  className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 text-left text-sm"
                >
                  <span
                    className={`mt-1.5 size-1.5 shrink-0 rounded-full ${
                      item.isRead ? 'bg-transparent' : 'bg-primary'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block wrap-anywhere">{item.message}</span>
                    <span className="block text-[11px] text-muted">
                      {formatNotificationTime(item.createdAt)}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Delete notification"
                  title="Delete notification"
                  onClick={(event) => {
                    event.stopPropagation()
                    void deleteNotification(item.id)
                  }}
                  className="shrink-0 cursor-pointer rounded p-1 text-muted hover:bg-danger/15 hover:text-danger"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {hasMore && !isLoading && (
          <div className="mt-2 border-t border-foreground/10 pt-2 text-center">
            <button
              type="button"
              disabled={isLoadingMore}
              onClick={() => void loadMore()}
              className="w-full cursor-pointer rounded-md border border-foreground/15 py-1 text-xs text-muted hover:bg-foreground/5 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoadingMore ? 'Loading…' : 'Load more'}
            </button>
          </div>
        )}
      </Dropdown>
    </div>
  )
}

export default function AppShell({ activePage, search, children }: {
  activePage?: string
  search: ReactNode
  children: ReactNode
}) {
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (!isSidebarOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsSidebarOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isSidebarOpen])

  async function handleLogout() {
    if (isLoggingOut) return
    setIsLoggingOut(true)
    try {
      await logout()
      navigate('/login', { replace: true })
    } finally {
      setIsLoggingOut(false)
    }
  }

  const displayName = user?.displayName || user?.username || 'User'
  const roleLabel = user?.globalRole ?? 'Member'
  const avatarSrc = getAvatarUrl(user?.avatarFileId)
  const badgeColor = user?.badgeColor

  return (
    <div className="min-h-dvh bg-background md:grid md:grid-cols-[clamp(8rem,15vw,13rem)_minmax(0,1fr)] print:block print:bg-white">
      <Sidebar
        activePage={activePage}
        avatarSrc={avatarSrc}
        badgeColor={badgeColor}
        displayName={displayName}
        roleLabel={roleLabel}
        onLogout={handleLogout}
        isLoggingOut={isLoggingOut}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-col">
        <header className="print:hidden relative flex items-center justify-between gap-3 border-b border-foreground/20 px-4 py-3 sm:px-7">
          <button
            type="button"
            aria-label="Open navigation menu"
            aria-expanded={isSidebarOpen}
            aria-controls="app-sidebar"
            onClick={() => setIsSidebarOpen(true)}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-muted hover:bg-foreground/10 hover:text-foreground md:hidden"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>

          <div className="min-w-0 flex-1">{search}</div>

          <div className="ml-auto flex shrink-0 items-center gap-3">
            <NotificationButton />
            <Link to="/profile" className="grid size-8 shrink-0 place-items-center rounded-full hover:brightness-110" aria-label="My profile">
              <Avatar initials={profileInitials(displayName)} src={avatarSrc} badgeColor={badgeColor} />
            </Link>
          </div>
        </header>
        {children}
        <footer className="print:hidden p-4 text-center text-xs text-muted">© 2026 Nexa</footer>
      </div>
    </div>
  )
}
