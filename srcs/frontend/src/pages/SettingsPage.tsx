import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import AppShell from '../components/AppShell'
import { Avatar } from '../components/Avatar'
import { Tabs } from '../components/Tabs'
import { Toast } from '../components/Toast'
import { useAuth } from '@/features/auth/context/useAuth'
import { parseApiError } from '@/features/auth/api/auth.api'
import type { AuthUser } from '@/features/auth/types/auth.types'
import {
  getAvatarUrl,
  profileApi,
  type ProfileUpdatePayload,
} from '@/features/profile/api/profile.api'
import { prepareAvatar } from '../features/settings/prepare-avatar'
import { profileInitials } from '../features/settings/profile-preview'

const TABS = ['Profile', 'Security'] as const
const PANEL = 'rounded-lg border border-foreground/10 bg-surface p-4 sm:p-5'
const INPUT = 'w-full rounded-md border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm'
const SECONDARY = 'cursor-pointer rounded-md border border-foreground/10 bg-foreground/5 px-4 py-2 text-sm hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-50'
const PRIMARY = 'cursor-pointer rounded-md bg-primary px-4 py-2 text-sm font-semibold text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50'
const ERROR_BOX = 'rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger'

const USERNAME_REGEX = /^[a-zA-Z0-9_]+$/
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface ProfileDraft {
  displayName: string
  username: string
  bio: string
}

function draftFromUser(user: AuthUser | null): ProfileDraft {
  return {
    displayName: user?.displayName ?? '',
    username: user?.username ?? '',
    bio: user?.bio ?? '',
  }
}

function FieldErrorList({ errors }: { errors?: string[] }) {
  if (!errors || errors.length === 0) return null
  return (
    <ul className="mt-1 space-y-0.5 text-xs text-danger">
      {errors.map((message, index) => (
        <li key={index}>{message}</li>
      ))}
    </ul>
  )
}

function ProfileSettingsForm({ onGoToSecurity }: { onGoToSecurity?: () => void }) {
  const { user, setUser } = useAuth()
  const [savedUser, setSavedUser] = useState<AuthUser | null>(user)
  const [draft, setDraft] = useState<ProfileDraft>(() => draftFromUser(user))
  const [isLoadingProfile, setIsLoadingProfile] = useState(!user)

  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [profileStatus, setProfileStatus] = useState('')
  const [profileError, setProfileError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})

  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)
  const [avatarStatus, setAvatarStatus] = useState('')
  const [avatarError, setAvatarError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true
    profileApi
      .getMe()
      .then((me) => {
        if (!active) return
        setSavedUser(me)
        setUser(me)
        setDraft(draftFromUser(me))
      })
      .catch((err) => {
        if (!active) return
        setProfileError(parseApiError(err).message)
      })
      .finally(() => {
        if (active) setIsLoadingProfile(false)
      })

    return () => {
      active = false
    }
  }, [setUser])

  async function pickAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file || isUploadingAvatar) return

    setAvatarError('')
    setAvatarStatus('')
    setIsUploadingAvatar(true)

    try {
      const prepared = await prepareAvatar(file)
      setAvatarPreview(prepared.previewUrl)

      await profileApi.uploadAvatar(prepared.file)
      const freshMe = await profileApi.getMe()
      setSavedUser(freshMe)
      setUser(freshMe)
      setAvatarPreview(null)
      setAvatarStatus('Avatar uploaded successfully.')
    } catch (err) {
      setAvatarPreview(null)
      if (err instanceof Error && !('isAxiosError' in err)) {
        setAvatarError(err.message)
      } else {
        setAvatarError(parseApiError(err).message)
      }
    } finally {
      setIsUploadingAvatar(false)
    }
  }

  async function removeAvatar() {
    if (isUploadingAvatar || !savedUser?.avatarFileId) return

    setAvatarError('')
    setAvatarStatus('')
    setIsUploadingAvatar(true)

    try {
      await profileApi.deleteAvatar()
      const freshMe = await profileApi.getMe()
      setSavedUser(freshMe)
      setUser(freshMe)
      setAvatarPreview(null)
      setAvatarStatus('Avatar removed.')
    } catch (err) {
      setAvatarError(parseApiError(err).message)
    } finally {
      setIsUploadingAvatar(false)
    }
  }

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSavingProfile || !savedUser) return

    setProfileStatus('')
    setProfileError('')
    setFieldErrors({})

    const trimmedUsername = draft.username.trim()
    const trimmedDisplayName = draft.displayName.trim()
    const trimmedBio = draft.bio.trim()

    const nextFieldErrors: Record<string, string[]> = {}
    if (trimmedUsername.length < 3 || trimmedUsername.length > 20) {
      nextFieldErrors.username = ['Username must be between 3 and 20 characters.']
    } else if (!USERNAME_REGEX.test(trimmedUsername)) {
      nextFieldErrors.username = ['Username can only contain letters, numbers, and underscores.']
    }

    if (trimmedDisplayName.length > 100) {
      nextFieldErrors.displayName = ['Display name must not exceed 100 characters.']
    }

    if (trimmedBio.length > 250) {
      nextFieldErrors.bio = ['Bio must not exceed 250 characters.']
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors)
      return
    }

    const payload: ProfileUpdatePayload = {}
    if (trimmedUsername !== savedUser.username) {
      payload.username = trimmedUsername
    }
    if ((trimmedDisplayName || null) !== (savedUser.displayName ?? null)) {
      payload.displayName = trimmedDisplayName || null
    }
    if ((trimmedBio || null) !== (savedUser.bio ?? null)) {
      payload.bio = trimmedBio || null
    }

    if (Object.keys(payload).length === 0) {
      setProfileStatus('No changes to save.')
      return
    }

    setIsSavingProfile(true)
    try {
      const updated = await profileApi.updateProfile(payload)
      setSavedUser(updated)
      setUser(updated)
      setDraft(draftFromUser(updated))
      setProfileStatus('Profile updated successfully.')
    } catch (err) {
      const parsed = parseApiError(err)
      setFieldErrors(parsed.fieldErrors)
      setProfileError(parsed.message)
    } finally {
      setIsSavingProfile(false)
    }
  }

  if (isLoadingProfile) {
    return (
      <section className={PANEL} role="status">
        <p className="text-sm text-muted">Loading profile settings…</p>
      </section>
    )
  }

  const currentAvatarSrc = avatarPreview ?? getAvatarUrl(savedUser?.avatarFileId)
  const initialsLabel = draft.displayName.trim() || draft.username.trim() || savedUser?.username || 'U'

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(12rem,1fr)_minmax(0,2.2fr)]">
      <section className={`${PANEL} flex flex-col items-center gap-4 py-8 text-center`} aria-label="Profile avatar">
        <Avatar
          initials={profileInitials(initialsLabel)}
          src={currentAvatarSrc}
          badgeColor={savedUser?.badgeColor || '#6366F1'}
          large
        />
        <button
          type="button"
          className={SECONDARY}
          disabled={isUploadingAvatar}
          onClick={() => fileInput.current?.click()}
        >
          {isUploadingAvatar ? 'Uploading…' : 'Upload avatar'}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg"
          hidden
          onChange={pickAvatar}
        />
        <p className="text-xs text-muted">PNG or JPEG, up to 5 MB. Cropped to a square.</p>
        {savedUser?.avatarFileId && (
          <button
            type="button"
            className="cursor-pointer text-sm text-muted underline hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isUploadingAvatar}
            onClick={removeAvatar}
          >
            Remove avatar
          </button>
        )}
        {avatarStatus && <Toast>{avatarStatus}</Toast>}
        {avatarError && <p className={`${ERROR_BOX} w-full text-left`} role="alert">{avatarError}</p>}
      </section>

      <form className={`${PANEL} grid gap-4`} aria-label="Profile details" onSubmit={submitProfile} noValidate>
        <label className="grid gap-1.5 text-sm text-muted">
          Display name
          <input
            className={`${INPUT} text-foreground`}
            maxLength={100}
            placeholder="Your display name"
            value={draft.displayName}
            onChange={(event) => setDraft({ ...draft, displayName: event.target.value })}
          />
          <FieldErrorList errors={fieldErrors.displayName} />
        </label>

        <label className="grid gap-1.5 text-sm text-muted">
          Username
          <input
            className={`${INPUT} text-foreground`}
            required
            minLength={3}
            maxLength={20}
            pattern="^[a-zA-Z0-9_]+$"
            title="3–20 characters: letters, numbers, and underscores only."
            value={draft.username}
            onChange={(event) => setDraft({ ...draft, username: event.target.value })}
          />
          <span className="text-xs text-muted">3–20 characters: letters, numbers, and underscores only.</span>
          <FieldErrorList errors={fieldErrors.username} />
        </label>

        <div className="grid gap-1.5 text-sm text-muted">
          <span>Email</span>
          <div className="flex flex-wrap items-center gap-2">
            <input
              className={`${INPUT} flex-1 text-foreground opacity-75`}
              type="email"
              value={savedUser?.email ?? ''}
              readOnly
              aria-label="Current email"
            />
            {onGoToSecurity && (
              <button type="button" className={SECONDARY} onClick={onGoToSecurity}>
                Change email
              </button>
            )}
          </div>
        </div>

        <label className="grid gap-1.5 text-sm text-muted">
          Bio
          <textarea
            className={`${INPUT} text-foreground`}
            rows={3}
            maxLength={250}
            placeholder="Tell people a bit about yourself"
            value={draft.bio}
            onChange={(event) => setDraft({ ...draft, bio: event.target.value })}
          />
          <span className="text-xs text-muted">{draft.bio.length}/250 characters</span>
          <FieldErrorList errors={fieldErrors.bio} />
        </label>

        {profileError && <p className={ERROR_BOX} role="alert">{profileError}</p>}
        {profileStatus && <Toast>{profileStatus}</Toast>}

        <div className="flex flex-wrap gap-2">
          <button type="submit" className={PRIMARY} disabled={isSavingProfile || isUploadingAvatar}>
            {isSavingProfile ? 'Saving…' : 'Save changes'}
          </button>
          <button
            type="button"
            className={SECONDARY}
            disabled={isSavingProfile}
            onClick={() => {
              setDraft(draftFromUser(savedUser))
              setFieldErrors({})
              setProfileError('')
              setProfileStatus('')
            }}
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  )
}

function SecuritySettings({ readOnly = false }: { readOnly?: boolean }) {
  const { user, refreshUser } = useAuth()

  // Change Email state
  const [newEmail, setNewEmail] = useState('')
  const [emailPassword, setEmailPassword] = useState('')
  const [isUpdatingEmail, setIsUpdatingEmail] = useState(false)
  const [emailStatus, setEmailStatus] = useState('')
  const [emailError, setEmailError] = useState('')
  const [emailFieldErrors, setEmailFieldErrors] = useState<Record<string, string[]>>({})

  // Change Password state
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false)
  const [passwordStatus, setPasswordStatus] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [passwordFieldErrors, setPasswordFieldErrors] = useState<Record<string, string[]>>({})

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isUpdatingEmail) return

    setEmailStatus('')
    setEmailError('')
    setEmailFieldErrors({})

    const trimmedEmail = newEmail.trim()
    const nextErrors: Record<string, string[]> = {}

    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail) || trimmedEmail.length > 255) {
      nextErrors.newEmail = ['Please provide a valid email address.']
    } else if (user?.email && trimmedEmail.toLowerCase() === user.email.toLowerCase()) {
      nextErrors.newEmail = ['New email must be different from your current email.']
    }

    if (emailPassword.length < 12 || emailPassword.length > 128) {
      nextErrors.currentPassword = ['Password must be between 12 and 128 characters.']
    }

    if (Object.keys(nextErrors).length > 0) {
      setEmailFieldErrors(nextErrors)
      return
    }

    setIsUpdatingEmail(true)
    try {
      const res = await profileApi.updateEmail({
        currentPassword: emailPassword,
        newEmail: trimmedEmail,
      })
      await refreshUser()
      setNewEmail('')
      setEmailPassword('')
      setEmailStatus(res.message || 'Email updated successfully.')
    } catch (err) {
      const parsed = parseApiError(err)
      setEmailFieldErrors(parsed.fieldErrors)
      setEmailError(parsed.message)
    } finally {
      setIsUpdatingEmail(false)
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isUpdatingPassword) return

    setPasswordStatus('')
    setPasswordError('')
    setPasswordFieldErrors({})

    const nextErrors: Record<string, string[]> = {}

    if (currentPassword.length < 12 || currentPassword.length > 128) {
      nextErrors.currentPassword = ['Password must be between 12 and 128 characters.']
    }
    if (newPassword.length < 12 || newPassword.length > 128) {
      nextErrors.newPassword = ['New password must be between 12 and 128 characters.']
    }
    if (newPassword !== confirmPassword) {
      nextErrors.confirmPassword = ['Passwords do not match.']
    }

    if (Object.keys(nextErrors).length > 0) {
      setPasswordFieldErrors(nextErrors)
      return
    }

    setIsUpdatingPassword(true)
    try {
      const res = await profileApi.updatePassword({
        currentPassword,
        newPassword,
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordStatus(res.message || 'Password updated successfully.')
    } catch (err) {
      const parsed = parseApiError(err)
      setPasswordFieldErrors(parsed.fieldErrors)
      setPasswordError(parsed.message)
    } finally {
      setIsUpdatingPassword(false)
    }
  }

  if (readOnly) {
    return (
      <section className={`${PANEL} w-full max-w-4xl sm:p-8`}>
        <h2 className="text-xl font-medium">Security</h2>
        <p className="mt-2 text-sm text-muted">
          This account signs in with 42. Email and password security are managed by 42 and can’t be changed here.
        </p>
        <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-md border border-foreground/10 bg-foreground/5 p-3">
            <dt className="text-muted">Email changes</dt>
            <dd className="mt-1">Managed by 42</dd>
          </div>
          <div className="rounded-md border border-foreground/10 bg-foreground/5 p-3">
            <dt className="text-muted">Password changes</dt>
            <dd className="mt-1">Managed by 42</dd>
          </div>
        </dl>
      </section>
    )
  }

  return (
    <div className="grid max-w-4xl gap-5">
      <section className={`${PANEL} w-full sm:p-8`}>
        <h2 className="text-xl font-medium">Change email</h2>
        <p className="mt-1 text-sm text-muted">
          Current email: <span className="text-foreground">{user?.email ?? '—'}</span>
        </p>

        <form className="mt-5 grid gap-4" onSubmit={handleEmailSubmit} noValidate>
          <label className="grid gap-1 text-sm text-muted">
            New email
            <input
              type="email"
              autoComplete="email"
              className={`${INPUT} min-h-11 text-foreground`}
              value={newEmail}
              onChange={(event) => setNewEmail(event.target.value)}
              placeholder="new@example.com"
              required
            />
            <FieldErrorList errors={emailFieldErrors.newEmail} />
          </label>

          <label className="grid gap-1 text-sm text-muted">
            Current password
            <input
              type="password"
              autoComplete="current-password"
              className={`${INPUT} min-h-11 text-foreground`}
              value={emailPassword}
              onChange={(event) => setEmailPassword(event.target.value)}
              required
            />
            <FieldErrorList errors={emailFieldErrors.currentPassword} />
          </label>

          {emailError && <p className={ERROR_BOX} role="alert">{emailError}</p>}
          {emailStatus && <Toast>{emailStatus}</Toast>}

          <button type="submit" disabled={isUpdatingEmail} className={`${PRIMARY} min-h-11 justify-self-start`}>
            {isUpdatingEmail ? 'Updating email…' : 'Update email'}
          </button>
        </form>
      </section>

      <section className={`${PANEL} w-full sm:p-8`}>
        <h2 className="text-xl font-medium">Change password</h2>
        <p className="mt-1 text-sm text-muted">
          Use a strong password of at least 12 characters. Changing your password revokes all existing refresh sessions.
        </p>

        <form className="mt-5 grid gap-4" onSubmit={handlePasswordSubmit} noValidate>
          <label className="grid gap-1 text-sm text-muted">
            Current password
            <input
              type="password"
              autoComplete="current-password"
              className={`${INPUT} min-h-11 text-foreground`}
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
            />
            <FieldErrorList errors={passwordFieldErrors.currentPassword} />
          </label>

          <label className="grid gap-1 text-sm text-muted">
            New password
            <input
              type="password"
              autoComplete="new-password"
              className={`${INPUT} min-h-11 text-foreground`}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
            />
            <FieldErrorList errors={passwordFieldErrors.newPassword} />
          </label>

          <label className="grid gap-1 text-sm text-muted">
            Confirm new password
            <input
              type="password"
              autoComplete="new-password"
              className={`${INPUT} min-h-11 text-foreground`}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
            />
            <FieldErrorList errors={passwordFieldErrors.confirmPassword} />
          </label>

          {passwordError && <p className={ERROR_BOX} role="alert">{passwordError}</p>}
          {passwordStatus && <Toast>{passwordStatus}</Toast>}

          <button type="submit" disabled={isUpdatingPassword} className={`${PRIMARY} min-h-11 justify-self-start`}>
            {isUpdatingPassword ? 'Updating password…' : 'Update password'}
          </button>
        </form>
      </section>
    </div>
  )
}

export default function SettingsPage() {
  const [tab, setTab] = useState<typeof TABS[number]>('Profile')
  const { user } = useAuth()
  const canManageSecurity = user?.hasPassword !== false

  return (
    <AppShell activePage="/settings" search={
      <form action="/friends" className="w-full max-w-sm">
        <input name="q" type="search" required aria-label="Find a user" placeholder="Search people…" className={INPUT} />
      </form>
    }>
      <main className="flex-1 space-y-5 px-4 py-5 sm:px-7">
        <header>
          <h1 className="text-2xl font-semibold">Settings</h1>
          <p className="text-sm text-muted">Manage your account</p>
        </header>
        <Tabs label="Settings views" options={TABS} value={tab} onChange={setTab} />
        {tab === 'Profile' && <ProfileSettingsForm onGoToSecurity={canManageSecurity ? () => setTab('Security') : undefined} />}
        {tab === 'Security' && <SecuritySettings readOnly={!canManageSecurity} />}
        <nav aria-label="Legal" className="flex gap-3 text-xs text-muted">
          <a href="/privacy" className="hover:underline">Privacy Policy</a>
          <a href="/terms" className="hover:underline">Terms of Service</a>
        </nav>
      </main>
    </AppShell>
  )
}
