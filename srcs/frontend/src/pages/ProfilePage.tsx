import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import axios from 'axios'
import AppShell from '../components/AppShell'
import { Avatar } from '../components/Avatar'
import { useAuth } from '@/features/auth/context/useAuth'
import {
  getAvatarUrl,
  profileApi,
  type PublicUserProfile,
} from '@/features/profile/api/profile.api'
import { parseApiError } from '@/features/auth/api/auth.api'
import type { AuthUser } from '@/features/auth/types/auth.types'
import { profileInitials } from '../features/settings/profile-preview'

const PANEL = 'rounded-xl border border-foreground/10 bg-surface p-4'
const PRIMARY = 'cursor-pointer rounded-md bg-primary px-4 py-2 text-sm font-semibold text-background hover:brightness-110'
const SECONDARY = 'cursor-pointer rounded-md border border-foreground/15 bg-foreground/5 px-4 py-2 text-sm font-medium hover:bg-foreground/10'

type ProfileData = AuthUser | PublicUserProfile

function formatJoinedDate(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

export default function ProfilePage() {
  const { username } = useParams()
  const { user, setUser } = useAuth()
  const isOwnProfile = !username || username === user?.username
  const profileKey = isOwnProfile ? '__me__' : username

  const [fetchState, setFetchState] = useState<{
    key: string
    profile: ProfileData | null
    error: string | null
    notFound: boolean
  } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    if (isOwnProfile) {
      profileApi
        .getMe()
        .then((me) => {
          if (!active) return
          setUser(me)
          setFetchState({ key: profileKey, profile: me, error: null, notFound: false })
        })
        .catch((err) => {
          if (!active) return
          setFetchState({
            key: profileKey,
            profile: null,
            error: parseApiError(err).message,
            notFound: false,
          })
        })
    } else if (username) {
      profileApi
        .getUserByUsername(username, controller.signal)
        .then((publicProfile) => {
          if (!active) return
          setFetchState({
            key: profileKey,
            profile: publicProfile,
            error: null,
            notFound: false,
          })
        })
        .catch((err) => {
          if (!active || controller.signal.aborted) return
          const status = axios.isAxiosError(err) ? err.response?.status : undefined
          setFetchState({
            key: profileKey,
            profile: null,
            error: parseApiError(err).message,
            notFound: status === 404,
          })
        })
    }

    return () => {
      active = false
      controller.abort()
    }
  }, [isOwnProfile, username, profileKey, setUser])

  const isCurrent = fetchState?.key === profileKey
  const profile: ProfileData | null = isCurrent
    ? (fetchState.profile ?? (isOwnProfile ? user : null))
    : isOwnProfile
      ? user
      : null
  const error = isCurrent ? fetchState.error : null
  const notFound = isCurrent ? fetchState.notFound : false
  const isLoading = !isCurrent

  const searchInput = (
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
  )

  if (isLoading && !profile) {
    return (
      <AppShell search={searchInput}>
        <main className="flex flex-1 items-center justify-center p-6 text-sm text-muted" role="status">
          Loading profile…
        </main>
      </AppShell>
    )
  }

  if (notFound) {
    return (
      <AppShell search={searchInput}>
        <main className="flex-1 p-6">
          <div className={`${PANEL} space-y-3`}>
            <h1 className="text-xl font-semibold">User not found</h1>
            <p className="text-sm text-muted">
              No profile was found for <strong>@{username}</strong>.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link to="/friends" className={PRIMARY}>Browse friends</Link>
              <Link to="/profile" className={SECONDARY}>My profile</Link>
            </div>
          </div>
        </main>
      </AppShell>
    )
  }

  if (!profile) {
    return (
      <AppShell search={searchInput}>
        <main className="flex-1 p-6">
          <p className="rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm text-danger" role="alert">
            {error ?? (isOwnProfile ? 'Unable to load your profile.' : `Unable to load @${username}'s profile.`)}
          </p>
        </main>
      </AppShell>
    )
  }

  const displayName = profile.displayName || profile.username
  // /api/v1/me/avatar only serves the authenticated user's own avatar
  const avatarSrc = isOwnProfile ? getAvatarUrl(profile.avatarFileId) : undefined
  const email = 'email' in profile ? profile.email : null
  const isActive = 'isActive' in profile ? profile.isActive : undefined

  return (
    <AppShell search={searchInput}>
      <main className="flex-1 space-y-4 px-4 py-5 sm:px-7">
        <h1 className="text-2xl font-semibold">{isOwnProfile ? 'Profile' : displayName}</h1>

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
                {email && (
                  <span className="rounded-full bg-foreground/5 px-2.5 py-1 text-muted">{email}</span>
                )}
              </div>
            </div>
          </div>

          {isOwnProfile ? (
            <Link to="/settings" className={PRIMARY}>Edit profile</Link>
          ) : (
            <Link to={`/messages?to=${encodeURIComponent(profile.username)}`} className={PRIMARY}>
              Message
            </Link>
          )}
        </section>

        <div className={isOwnProfile ? 'grid gap-4 md:grid-cols-3' : 'grid gap-4 md:grid-cols-2'}>
          <section className={PANEL}>
            <h2 className="mb-2 font-medium">About</h2>
            <p className="text-sm text-muted">{profile.bio || 'No bio yet.'}</p>
          </section>

          {isOwnProfile && (
            <section className={PANEL}>
              <h2 className="mb-2 font-medium">My workspaces</h2>
              <p className="text-sm text-muted">
                View your workspaces on the <Link to="/workspaces" className="text-primary hover:underline">Workspaces</Link> page.
              </p>
            </section>
          )}

          <section className={PANEL}>
            <h2 className="mb-2 font-medium">Account</h2>
            <dl className="grid gap-2 text-sm">
              <div className="flex gap-1 text-muted"><dt>Joined:</dt><dd>{formatJoinedDate(profile.createdAt)}</dd></div>
              {isOwnProfile ? (
                <div className="flex gap-1 text-muted"><dt>Status:</dt><dd>{isActive === false ? 'Inactive' : 'Active'}</dd></div>
              ) : (
                <div className="flex gap-1 text-muted"><dt>Role:</dt><dd>{profile.globalRole}</dd></div>
              )}
            </dl>
          </section>
        </div>
      </main>
    </AppShell>
  )
}
