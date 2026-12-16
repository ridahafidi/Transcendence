import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import AppShell from '../components/AppShell'
import { Avatar } from '../components/Avatar'
import { useAuth } from '@/features/auth/context/useAuth'
import { getAvatarUrl, profileApi } from '@/features/profile/api/profile.api'
import { parseApiError } from '@/features/auth/api/auth.api'
import type { AuthUser } from '@/features/auth/types/auth.types'
import { profileInitials } from '../features/settings/profile-preview'

const PANEL = 'rounded-xl border border-foreground/10 bg-surface p-4'
const PRIMARY = 'cursor-pointer rounded-md bg-primary px-4 py-2 text-sm font-semibold text-background hover:brightness-110'

function formatJoinedDate(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

export default function ProfilePage() {
  const { username } = useParams()
  const { user, setUser } = useAuth()
  const isOwnProfile = !username || username === user?.username

  const [profile, setProfile] = useState<AuthUser | null>(isOwnProfile ? user : null)
  const [isLoading, setIsLoading] = useState(isOwnProfile)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOwnProfile) return

    let active = true
    profileApi
      .getMe()
      .then((me) => {
        if (!active) return
        setProfile(me)
        setUser(me)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        setError(parseApiError(err).message)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [isOwnProfile, setUser])

  if (!isOwnProfile) {
    return (
      <AppShell search={<span />}>
        <main className="flex-1 p-6">
          <div className={PANEL}>
            <h1 className="text-xl font-semibold">@{username}</h1>
            <p className="mt-2 text-sm text-muted">
              Public user profiles are not connected yet (<code>GET /api/v1/users/:username</code> is not implemented on the backend yet).
            </p>
          </div>
        </main>
      </AppShell>
    )
  }

  if (isLoading && !profile) {
    return (
      <AppShell search={<span />}>
        <main className="flex flex-1 items-center justify-center p-6 text-sm text-muted" role="status">
          Loading profile…
        </main>
      </AppShell>
    )
  }

  if (!profile) {
    return (
      <AppShell search={<span />}>
        <main className="flex-1 p-6">
          <p className="rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm text-danger" role="alert">
            {error ?? 'Unable to load your profile.'}
          </p>
        </main>
      </AppShell>
    )
  }

  const displayName = profile.displayName || profile.username
  const avatarSrc = getAvatarUrl(profile.avatarFileId)

  return (
    <AppShell
      search={
        <form action="/friends" className="w-full max-w-sm">
          <input
            name="q"
            type="search"
            required
            aria-label="Find a user"
            placeholder="Search people…"
            className="w-full rounded-md border border-foreground/15 bg-foreground/5 px-3 py-2 text-sm placeholder:text-muted"
          />
        </form>
      }
    >
      <main className="flex-1 space-y-4 px-4 py-5 sm:px-7">
        <h1 className="text-2xl font-semibold">Profile</h1>

        {error && (
          <p className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">
            {error}
          </p>
        )}

        <section className={`${PANEL} flex flex-wrap items-center justify-between gap-5 sm:p-6`} aria-labelledby="profile-name">
          <div className="flex items-center gap-4">
            <Avatar
              initials={profileInitials(displayName)}
              src={avatarSrc}
              badgeColor={profile.badgeColor || '#6366F1'}
              className="size-16 text-xl sm:size-20"
            />
            <div>
              <h2 id="profile-name" className="text-2xl font-medium">{displayName}</h2>
              <p className="text-sm text-muted">@{profile.username}</p>
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-foreground/5 px-2.5 py-1 text-info">{profile.globalRole}</span>
                <span className="rounded-full bg-foreground/5 px-2.5 py-1 text-muted">{profile.email}</span>
              </div>
            </div>
          </div>

          <Link to="/settings" className={PRIMARY}>Edit profile</Link>
        </section>

        <div className="grid gap-4 md:grid-cols-3">
          <section className={PANEL}>
            <h2 className="mb-2 font-medium">About</h2>
            <p className="text-sm text-muted">{profile.bio || 'No bio yet.'}</p>
          </section>

          <section className={PANEL}>
            <h2 className="mb-2 font-medium">My workspaces</h2>
            <p className="text-sm text-muted">
              View your workspaces on the <Link to="/workspaces" className="text-primary hover:underline">Workspaces</Link> page.
            </p>
          </section>

          <section className={PANEL}>
            <h2 className="mb-2 font-medium">Account</h2>
            <dl className="grid gap-2 text-sm">
              <div className="flex gap-1 text-muted"><dt>Joined:</dt><dd>{formatJoinedDate(profile.createdAt)}</dd></div>
              <div className="flex gap-1 text-muted"><dt>Status:</dt><dd>{profile.isActive === false ? 'Inactive' : 'Active'}</dd></div>
            </dl>
          </section>
        </div>
      </main>
    </AppShell>
  )
}
