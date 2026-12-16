import { useState } from 'react'
import { Link } from 'react-router'
import {
  BarChart3,
  Briefcase,
  CodeXml,
  File,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Settings,
  ShieldCheck,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Avatar } from './Avatar'
import { profileInitials } from '../features/settings/profile-preview'

interface NavItem {
  label: string
  href?: string
  icon: LucideIcon
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Workspaces', href: '/workspaces', icon: Briefcase },
  { label: 'Messages', href: '/messages', icon: MessageCircle },
  { label: 'Friends', href: '/friends', icon: Users },
  { label: 'Files', href: '/files', icon: File },
  { label: 'Analytics', href: '/analytics', icon: BarChart3 },
  { label: 'Developer', href: '/developer', icon: CodeXml },
  { label: 'Admin', href: '/admin/users', icon: ShieldCheck },
  { label: 'Settings', href: '/settings', icon: Settings },
]

export default function Sidebar({
  activePage,
  avatarSrc,
  badgeColor,
  displayName,
  roleLabel,
  onLogout,
  isLoggingOut,
  isOpen = false,
  onClose,
}: {
  activePage?: string
  avatarSrc?: string
  badgeColor?: string
  displayName: string
  roleLabel: string
  onLogout: () => Promise<void>
  isLoggingOut: boolean
  isOpen?: boolean
  onClose?: () => void
}) {
  const [logoutError, setLogoutError] = useState('')

  async function handleLogout() {
    setLogoutError('')

    try {
      await onLogout()
      onClose?.()
    } catch {
      setLogoutError('Could not log out. Try again.')
    }
  }

  return (
    <>
      {isOpen && (
        <div
          className="print:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] md:hidden"
          aria-hidden="true"
          onClick={onClose}
        />
      )}

      <aside
        id="app-sidebar"
        aria-label="Sidebar"
        className={[
          'print:hidden fixed inset-y-0 left-0 z-50 flex w-64 max-w-[80vw] flex-col gap-4 border-r border-foreground/20 bg-surface p-3 shadow-xl transition-transform duration-200 ease-out',
          'md:static md:z-auto md:w-auto md:max-w-none md:translate-x-0 md:bg-surface/60 md:shadow-none',
          isOpen ? 'translate-x-0' : '-translate-x-full',
        ].join(' ')}
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <Link to="/" onClick={onClose} className="px-2 text-xl font-medium">
            // NEXA
          </Link>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={onClose}
            className="grid size-8 cursor-pointer place-items-center rounded-md text-muted hover:bg-foreground/10 hover:text-foreground md:hidden"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="grid gap-1 overflow-y-auto text-sm">
          {NAV_ITEMS.map(({ label, icon: Icon, href }) =>
            href ? (
              <Link
                key={label}
                to={href}
                onClick={onClose}
                aria-current={activePage === href ? 'page' : undefined}
                className="flex items-center gap-2 rounded-md px-3 py-2 text-muted hover:bg-foreground/5 hover:text-foreground aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary"
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {label}
              </Link>
            ) : (
              <span key={label} className="flex items-center gap-2 px-3 py-2 text-muted">
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {label}
              </span>
            ),
          )}
        </nav>

        <div className="mt-auto border-t border-foreground/10 px-2 pt-3 pb-1 md:border-t-0 md:pt-2">
          <div className="flex items-center gap-2">
            <Link
              to="/profile"
              onClick={onClose}
              className="flex min-w-0 flex-1 items-center gap-2 rounded-md hover:text-primary"
            >
              <Avatar initials={profileInitials(displayName)} src={avatarSrc} badgeColor={badgeColor} />
              <span className="min-w-0 text-sm leading-tight">
                <span className="block truncate">{displayName}</span>
                <span className="block text-xs text-muted">{roleLabel}</span>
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
              <LogOut className="size-4" aria-hidden="true" />
            </button>
          </div>
          {logoutError && <p className="mt-2 text-xs text-danger" role="alert">{logoutError}</p>}
        </div>
      </aside>
    </>
  )
}
