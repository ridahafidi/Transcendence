import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import PublicLayout from '../../../components/PublicLayout'
import { authApi } from '../api/auth.api'
import { useAuth } from '../context/useAuth'

export default function FortyTwoCallbackPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { setUser } = useAuth()

  const queryError = params.get('error')
  const code = params.get('code')
  const state = params.get('state')

  const [sessionError, setSessionError] = useState<string | null>(null)
  const error = queryError ?? sessionError

  useEffect(() => {
    if (queryError) return

    // If 42 redirects directly to /auth/42/callback?code=...&state=..., hand off to backend callback
    if (code && state) {
      window.location.replace(`/api/v1/auth/42/callback${window.location.search}`)
      return
    }

    let active = true
    authApi
      .getMe()
      .then((me) => {
        if (!active) return
        setUser(me)
        navigate('/dashboard', { replace: true })
      })
      .catch(() => {
        if (!active) return
        setSessionError('session_failed')
      })

    return () => {
      active = false
    }
  }, [queryError, code, state, navigate, setUser])

  const title = error ? 'Could not sign in with 42' : 'Signing you in with 42…'
  const details =
    error === 'access_denied'
      ? '42 sign-in was cancelled. Return to login to try again.'
      : error
        ? 'Could not complete 42 sign-in. Return to login to try again.'
        : 'Nexa is connecting your 42 account.'

  return (
    <PublicLayout>
      <main className="grid flex-1 place-items-center px-4 py-8">
        <section aria-labelledby="callback-title" className="w-full max-w-lg rounded-xl bg-surface px-6 py-8 text-center sm:px-12 sm:py-10">
          <p className="text-5xl font-medium text-primary" aria-hidden="true">42</p>
          <h1 id="callback-title" className="mt-5 text-2xl font-medium">{title}</h1>
          <p className="mt-2 text-sm text-muted">{details}</p>

          {!error && (
            <div className="mt-7 h-1.5 overflow-hidden rounded-full bg-foreground/10" aria-hidden="true">
              <div className="h-full w-1/2 rounded-full bg-primary motion-safe:animate-pulse" />
            </div>
          )}

          <Link to="/login" className="mt-6 inline-block rounded text-sm text-muted underline hover:text-foreground">
            Return to login
          </Link>
        </section>
      </main>
    </PublicLayout>
  )
}
