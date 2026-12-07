import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import Sidebar, { SidebarIcon } from './Sidebar'
import { Avatar } from './Avatar'
import { Dropdown } from './Dropdown'
import { ResponsiveContent } from './ResponsiveContent'
import { profileInitials, readProfile, watchProfile } from '../features/settings/profile-preview'
import { useAuth } from '@/features/auth/context/useAuth'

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
        <SidebarIcon path="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4" />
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
  const [profile, setProfile] = useState(readProfile)
  const { user } = useAuth()

  useEffect(() => watchProfile(setProfile), [])

  const displayName = user?.displayName || user?.username || profile.displayName

  return (
    <div className="min-h-dvh bg-background md:grid md:grid-cols-[clamp(8rem,15vw,13rem)_minmax(0,1fr)] print:block print:bg-white">
      <ResponsiveContent>
        <Sidebar activePage={activePage} profile={profile} />
      </ResponsiveContent>

      <div className="flex min-h-0 min-w-0 flex-col">
        <header className="print:hidden relative flex shrink-0 items-center justify-between gap-4 border-b border-foreground/20 px-4 py-3 sm:px-7">
          {search}
          <div className="ml-auto flex shrink-0 items-center gap-3">
            <NotificationButton />
            <Link to="/profile" className="grid size-8 shrink-0 place-items-center rounded-full bg-danger text-xs text-background hover:brightness-110" aria-label="My profile">
              <Avatar initials={profileInitials(displayName)} src={profile.avatar} />
            </Link>
          </div>
        </header>
        <ResponsiveContent footer={<footer className="p-4 text-center text-xs text-muted print:hidden">© 2026 Nexa</footer>}>
          {children}
        </ResponsiveContent>
      </div>
    </div>
  )
}
