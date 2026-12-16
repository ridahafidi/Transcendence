import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Bell, Menu } from 'lucide-react'
import Sidebar from './Sidebar'
import { Avatar } from './Avatar'
import { Dropdown } from './Dropdown'
import { profileInitials } from '../features/settings/profile-preview'
import { useAuth } from '@/features/auth/context/useAuth'
import { getAvatarUrl } from '@/features/profile/api/profile.api'

function NotificationButton() {
  const [isOpen, setIsOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)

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
        aria-label="Notifications"
        aria-expanded={isOpen}
        aria-controls="workspace-notifications"
        onClick={() => setIsOpen(!isOpen)}
        className="grid size-8 cursor-pointer place-items-center rounded-md text-muted hover:bg-foreground/10 hover:text-foreground"
      >
        <Bell className="size-4" aria-hidden="true" />
      </button>
      <Dropdown
        id="workspace-notifications"
        aria-label="Notifications"
        hidden={!isOpen}
        className="absolute top-full right-0 z-10 mt-2 w-56 "
      >
        <h2 className="font-semibold">Notifications</h2>
        <p className="mt-1 text-sm text-muted">No notifications yet.</p>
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
