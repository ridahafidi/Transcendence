import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../features/auth/context/useAuth'
import { Avatar } from './Avatar'
import { profileInitials } from '../features/settings/profile-preview'
import type { ProfileSettings } from '../features/settings/profile-preview'

const NAV_ITEMS = [
  { label: 'Dashboard', href: '/dashboard', icon: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z' },
  { label: 'Workspaces', href: '/workspaces', icon: 'M3 8a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z M8 7V4h8v3 M3 12h18' },
  { label: 'Messages', href: '/messages', icon: 'M21 11a9 9 0 0 1-9 9H8l-5 2 1.5-5A9 9 0 1 1 21 11z' },
  { label: 'Friends', href: '/friends', icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M22 21v-2a4 4 0 0 0-3-3.9 M17 3.1a4 4 0 0 1 0 7.8' },
  { label: 'Files', href: '/files', icon: 'M6 2h8l5 5v15H6z M14 2v6h5' },
  { label: 'Analytics', href: '/analytics', icon: 'M4 21V11 M12 21V4 M20 21v-8' },
  { label: 'Developer', href: '/developer', icon: 'm8 6-6 6 6 6 m8-12 6 6-6 6 M14 2l-4 20' },
  { label: 'Admin', href: '/admin/users', icon: 'M12 2l9 4v6c0 4-4 8-9 10-5-2-9-6-9-10V6z m-4 10 3 3 5-5' },
  { label: 'Settings', href: '/settings', icon: 'm10 2-1 3-2 1-3-1-2 4 2 2v2l-2 2 2 4 3-1 2 1 1 3h4l1-3 2-1 3 1 2-4-2-2v-2l2-2-2-4-3 1-2-1-1-3z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z' },
]

export function SidebarIcon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0" aria-hidden="true">
      <path d={path} />
    </svg>
  )
}

export default function Sidebar({ activePage, profile }: { activePage?: string; profile: ProfileSettings }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const displayName = user?.displayName || user?.username || profile.displayName

  async function handleLogout() {
    setLogoutError('')
    setIsLoggingOut(true)

    try {
      await logout()
    } catch {
      setLogoutError('Could not log out. Try again.')
      setIsLoggingOut(false)
      return
    }

    void navigate('/login', { replace: true })
  }

  return (
    <aside className="print:hidden flex flex-1 flex-col gap-4 border-b border-foreground/20 bg-surface/60 p-3 md:border-r md:border-b-0">
      <Link to="/" className="px-3 text-xl font-medium">// NEXA</Link>
      <nav aria-label="Workspace navigation" className="flex flex-wrap gap-1 text-sm md:grid">
        {NAV_ITEMS.map(({ label, icon, href }) => href ? (
          <Link key={label} to={href} aria-current={activePage === href ? 'page' : undefined} className="flex items-center gap-2 rounded-md px-3 py-2 text-muted hover:text-foreground aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary">
            <SidebarIcon path={icon} />
            {label}
          </Link>
        ) : (
          <span key={label} className="flex items-center gap-2 px-3 py-2 text-muted">
            <SidebarIcon path={icon} />
            {label}
          </span>
        ))}
      </nav>
      <div className="mt-auto px-2 py-2">
        <div className="flex items-center gap-2">
          <Link to="/profile" className="flex min-w-0 flex-1 items-center gap-2 rounded-md hover:text-primary">
            <Avatar initials={profileInitials(displayName)} src={profile.avatar} />
            <span className="min-w-0 text-sm leading-tight">
              <span className="block truncate">{displayName}</span>
              <span className="block text-xs text-muted">{user?.globalRole ?? 'Member'}</span>
            </span>
          </Link>

          <button
            type="button"
            aria-label="Log out"
            title="Log out"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-red-700 text-white hover:bg-red-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-50"
          >
            <SidebarIcon path="M11 5V3H3v18h8v-2M9 12h12m-4-4 4 4-4 4" />
          </button>
        </div>
        {logoutError && <p className="mt-2 text-xs text-danger" role="alert">{logoutError}</p>}
      </div>
    </aside>
  )
}
