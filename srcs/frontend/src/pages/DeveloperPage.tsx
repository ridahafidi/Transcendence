import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Check,
  Copy,
  KeyRound,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import AppShell from '../components/AppShell'
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'
import { parseApiError } from '@/features/auth/api/auth.api'
import { apiKeysApi } from '@/features/developer/api/api-keys.api'
import type {
  ApiKeyItem,
  PublicApiTestResult,
} from '@/features/developer/types/api-keys.types'

const PANEL = 'min-w-0 rounded-lg border border-foreground/15 bg-surface p-4'
const CONTROL = 'rounded-md border border-foreground/15 bg-foreground/5 px-3 py-2 text-sm'
const ACTION =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-foreground/15 bg-foreground/5 px-2.5 py-1.5 text-xs font-medium hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-50'
const PRIMARY =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-medium text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50'

function formatDateTime(isoDate: string | null): string {
  if (!isoDate) return 'Never'
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString()
}

export default function DeveloperPage() {
  const [reloadKey, setReloadKey] = useState(0)
  const [fetchState, setFetchState] = useState<{
    key: number
    keys: ApiKeyItem[]
    error: string | null
  } | null>(null)

  const [feedback, setFeedback] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  // Create key modal state
  const [keyName, setKeyName] = useState('')
  const [createdKey, setCreatedKey] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [isCreating, setIsCreating] = useState(false)

  // Revoke confirmation modal state
  const [keyToRevoke, setKeyToRevoke] = useState<ApiKeyItem | null>(null)
  const [isRevoking, setIsRevoking] = useState(false)

  // Live Public API tester state (GET /api/public/v1/me)
  const [testApiKey, setTestApiKey] = useState('')
  const [isTesting, setIsTesting] = useState(false)
  const [testResult, setTestResult] = useState<PublicApiTestResult | null>(null)
  const [testError, setTestError] = useState<string | null>(null)

  const createModalRef = useRef<HTMLDialogElement>(null)
  const revokeModalRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    apiKeysApi
      .listApiKeys(controller.signal)
      .then((list) => {
        if (!active) return
        setFetchState({ key: reloadKey, keys: list, error: null })
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return
        setFetchState({
          key: reloadKey,
          keys: [],
          error: parseApiError(err).message,
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [reloadKey])

  const isLoading = fetchState?.key !== reloadKey
  const keys = fetchState?.keys ?? []
  const loadError = fetchState?.error ?? null
  const activeKeys = keys.filter((k) => !k.revokedAt)
  const revokedKeys = keys.filter((k) => Boolean(k.revokedAt))
  const defaultRateLimit = activeKeys[0]?.rateLimitPerMin ?? keys[0]?.rateLimitPerMin ?? 60

  function triggerReload() {
    setReloadKey((prev) => prev + 1)
  }

  function openCreateModal() {
    setKeyName('')
    setCreatedKey(null)
    setCopied(false)
    setCreateError(null)
    createModalRef.current?.showModal()
  }

  function closeCreateModal() {
    createModalRef.current?.close()
    setCreatedKey(null)
    setCopied(false)
    setCreateError(null)
  }

  function openRevokeModal(item: ApiKeyItem) {
    setKeyToRevoke(item)
    setActionError(null)
    revokeModalRef.current?.showModal()
  }

  function closeRevokeModal() {
    revokeModalRef.current?.close()
    setKeyToRevoke(null)
  }

  async function handleCreateKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = keyName.trim()
    if (!trimmed || isCreating) return

    setCreateError(null)
    setActionError(null)
    setFeedback(null)
    setIsCreating(true)

    try {
      const res = await apiKeysApi.createApiKey(trimmed)
      setCreatedKey(res.apiKey)
      setCopied(false)
      setFeedback(`API key "${trimmed}" created.`)
      triggerReload()
    } catch (err) {
      setCreateError(parseApiError(err).message)
    } finally {
      setIsCreating(false)
    }
  }

  async function handleCopyCreatedKey() {
    if (!createdKey) return
    try {
      await navigator.clipboard.writeText(createdKey)
      setCopied(true)
    } catch {
      setCreateError('Could not copy automatically. Select and copy the key manually.')
    }
  }

  async function handleConfirmRevoke() {
    if (!keyToRevoke) return
    const target = keyToRevoke
    setIsRevoking(true)
    setActionError(null)
    setFeedback(null)

    try {
      await apiKeysApi.revokeApiKey(target.id)
      setFeedback(`Revoked API key "${target.name}".`)
      closeRevokeModal()
      triggerReload()
    } catch (err) {
      setActionError(parseApiError(err).message)
      closeRevokeModal()
    } finally {
      setIsRevoking(false)
    }
  }

  async function handleTestPublicApi(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!testApiKey.trim() || isTesting) return

    setIsTesting(true)
    setTestError(null)
    setTestResult(null)
    try {
      const res = await apiKeysApi.testPublicMe(testApiKey)
      setTestResult(res)
      if (res.status === 200) {
        triggerReload()
      }
    } catch (err) {
      setTestError(parseApiError(err).message)
    } finally {
      setIsTesting(false)
    }
  }

  return (
    <AppShell
      activePage="/developer"
      search={
        <form action="/friends" className="w-full max-w-sm">
          <input
            name="q"
            type="search"
            required
            aria-label="Find a user"
            placeholder="Search people…"
            className={`w-full ${CONTROL} placeholder:text-muted`}
          />
        </form>
      }
    >
      <main className="flex flex-1 flex-col gap-4 px-4 py-5 sm:px-7">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Developer</h1>
            <p className="text-sm text-muted">Personal API keys and public API access</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={triggerReload}
              className={`${ACTION} py-2`}
              aria-label="Refresh API keys"
            >
              <RefreshCw
                className={`size-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
            <button type="button" onClick={openCreateModal} className={PRIMARY}>
              <Plus className="size-4" aria-hidden="true" />
              Create key
            </button>
          </div>
        </header>

        {feedback && (
          <div
            className="flex items-center justify-between gap-2 rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-sm text-success"
            role="status"
          >
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss notification"
              className="cursor-pointer rounded p-0.5 hover:bg-success/20"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {(loadError || actionError) && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
            role="alert"
          >
            <span>{actionError ?? loadError}</span>
            {loadError && (
              <button
                type="button"
                onClick={triggerReload}
                className="cursor-pointer rounded border border-danger/40 px-2.5 py-0.5 text-xs hover:bg-danger/20"
              >
                Retry
              </button>
            )}
          </div>
        )}

        <dl className="grid shrink-0 gap-3 sm:grid-cols-3">
          {[
            { label: 'Active API keys', value: activeKeys.length },
            { label: 'Revoked keys', value: revokedKeys.length },
            { label: 'Rate limit per key', value: `${defaultRateLimit} / min` },
          ].map(({ label, value }) => (
            <div key={label} className={PANEL}>
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="mt-1 text-2xl font-medium">{value}</dd>
            </div>
          ))}
        </dl>

        <section className={PANEL}>
          <h2 className="mb-3 flex items-center gap-2 font-medium">
            <KeyRound className="size-4 text-primary" aria-hidden="true" />
            API keys
          </h2>

          {isLoading && keys.length === 0 ? (
            <p className="py-4 text-sm text-muted" role="status">
              Loading API keys…
            </p>
          ) : keys.length === 0 ? (
            <p className="py-2 text-sm text-muted">
              No API keys yet. Click &quot;Create key&quot; to generate one.
            </p>
          ) : (
            <ul className="grid gap-2 md:gap-0" role="list">
              {keys.map((item) => {
                const isRevoked = Boolean(item.revokedAt)
                return (
                  <li
                    key={item.id}
                    className="grid items-center gap-2 rounded-md border border-foreground/10 p-3 text-sm md:grid-cols-[minmax(0,1.2fr)_minmax(5rem,0.5fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto] md:rounded-none md:border-x-0 md:border-b-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.name}</p>
                      <p className="text-xs text-muted">
                        ID #{item.id} · Created {formatDateTime(item.createdAt)}
                      </p>
                    </div>
                    <div>
                      <Badge>
                        <span className={isRevoked ? 'text-danger' : 'text-emerald-400'}>
                          {isRevoked ? 'Revoked' : 'Active'}
                        </span>
                      </Badge>
                    </div>
                    <span className="text-xs text-muted">
                      Last used: {formatDateTime(item.lastUsedAt)}
                    </span>
                    <span className="text-xs text-muted">{item.rateLimitPerMin} req / min</span>
                    <div className="justify-self-start md:justify-self-end">
                      {isRevoked ? (
                        <span className="text-xs text-muted">
                          Revoked {formatDateTime(item.revokedAt)}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openRevokeModal(item)}
                          aria-label={`Revoke ${item.name}`}
                          className={`${ACTION} border-danger/50 text-danger`}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          Revoke
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <section className={`${PANEL} space-y-4`}>
            <div>
              <h2 className="font-medium">Public API endpoint &amp; live tester</h2>
              <p className="mt-1 text-xs text-muted">
                Test your key directly against the authenticated public endpoint.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-md border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm">
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
                GET
              </span>
              <code className="text-xs wrap-anywhere">/api/public/v1/me</code>
              <span className="text-xs text-muted">— Returns the key owner&apos;s profile</span>
            </div>

            <form onSubmit={handleTestPublicApi} className="flex flex-wrap gap-2">
              <input
                type="password"
                required
                aria-label="X-API-Key header value"
                placeholder="Paste your nexa_… API key to test"
                value={testApiKey}
                onChange={(event) => setTestApiKey(event.target.value)}
                className={`${CONTROL} min-w-0 flex-1`}
              />
              <button
                type="submit"
                disabled={isTesting || !testApiKey.trim()}
                className={PRIMARY}
              >
                <Play className="size-3.5" aria-hidden="true" />
                {isTesting ? 'Testing…' : 'Test endpoint'}
              </button>
            </form>

            {testError && (
              <p className="rounded-md border border-danger/40 bg-danger/10 p-2.5 text-xs text-danger" role="alert">
                {testError}
              </p>
            )}

            {testResult && (
              <div className="space-y-2 rounded-md border border-foreground/15 bg-background/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span
                    className={`rounded-full px-2 py-0.5 font-semibold ${
                      testResult.status >= 200 && testResult.status < 300
                        ? 'bg-success/15 text-success'
                        : 'bg-danger/15 text-danger'
                    }`}
                  >
                    HTTP {testResult.status}
                  </span>
                  {testResult.rateLimit && (
                    <span className="text-muted">
                      Rate limit: {testResult.rateLimitRemaining ?? '—'} / {testResult.rateLimit}{' '}
                      remaining
                    </span>
                  )}
                </div>
                <pre className="max-h-48 overflow-auto text-xs text-foreground">
                  {JSON.stringify(testResult.data, null, 2)}
                </pre>
              </div>
            )}
          </section>

          <section className={`${PANEL} space-y-3`}>
            <h2 className="font-medium">API authentication rules</h2>
            <ul className="grid gap-2.5 text-sm text-muted" role="list">
              <li>
                Send your key in the <code className="text-foreground">X-API-Key</code> HTTP header.
              </li>
              <li>
                The full <code className="text-foreground">nexa_…</code> key is shown once on
                creation and stored on the server as a SHA-256 hash.
              </li>
              <li>
                Rate limits apply per key ({defaultRateLimit} requests/min). Excess requests return
                HTTP <code className="text-foreground">429</code>.
              </li>
              <li>Revoked keys and inactive user accounts are rejected immediately.</li>
            </ul>
            <div className="rounded-md border border-foreground/10 bg-background/60 p-2.5">
              <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted">
                Example cURL
              </p>
              <code className="block text-xs wrap-anywhere text-foreground">
                curl -H &quot;X-API-Key: YOUR_API_KEY&quot; {window.location.origin}/api/public/v1/me
              </code>
            </div>
          </section>
        </div>
      </main>

      {/* Create API Key Modal */}
      <Modal
        ref={createModalRef}
        aria-labelledby="key-dialog-title"
        onClose={() => {
          setCreatedKey(null)
          setCopied(false)
          setCreateError(null)
        }}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 id="key-dialog-title" className="text-lg font-semibold">
              {createdKey ? 'Save your new API key' : 'Create API key'}
            </h2>
            <button
              type="button"
              onClick={closeCreateModal}
              aria-label="Close"
              className="cursor-pointer rounded-md p-1 text-muted hover:bg-foreground/10 hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          {createdKey ? (
            <div className="grid gap-3">
              <p className="text-sm text-muted">
                Copy this key now. For your security, it will <strong>not</strong> be shown again.
              </p>
              <code className={`${CONTROL} select-all wrap-anywhere text-xs`}>{createdKey}</code>
              {createError && (
                <p className="text-xs text-danger" role="alert">
                  {createError}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTestApiKey(createdKey)
                    closeCreateModal()
                  }}
                  className={`${ACTION} px-3 py-2 text-sm`}
                >
                  Use in tester
                </button>
                <button type="button" onClick={() => void handleCopyCreatedKey()} className={PRIMARY}>
                  {copied ? (
                    <>
                      <Check className="size-4" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="size-4" aria-hidden="true" />
                      Copy key
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <form className="grid gap-3" onSubmit={handleCreateKey}>
              <label className="grid gap-1 text-sm">
                Key name
                <input
                  name="name"
                  required
                  autoFocus
                  maxLength={100}
                  value={keyName}
                  onChange={(event) => setKeyName(event.target.value)}
                  placeholder="e.g. Mobile app or CI script"
                  className={CONTROL}
                />
              </label>
              {createError && (
                <p
                  className="rounded-md border border-danger/40 bg-danger/10 p-2 text-xs text-danger"
                  role="alert"
                >
                  {createError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isCreating}
                  onClick={closeCreateModal}
                  className={`${ACTION} px-4 py-2 text-sm`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating || !keyName.trim()}
                  className={PRIMARY}
                >
                  {isCreating ? 'Creating…' : 'Create key'}
                </button>
              </div>
            </form>
          )}
        </div>
      </Modal>

      {/* Revoke API Key Confirmation Modal */}
      <Modal ref={revokeModalRef} aria-labelledby="revoke-key-title">
        <div className="space-y-4">
          <h2 id="revoke-key-title" className="text-lg font-semibold">
            Revoke API key?
          </h2>
          <p className="text-sm text-muted">
            Are you sure you want to revoke <strong>{keyToRevoke?.name ?? ''}</strong>? Any
            integration using this key will immediately stop working.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={isRevoking}
              onClick={closeRevokeModal}
              className={`${ACTION} px-4 py-2 text-sm`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isRevoking}
              onClick={() => void handleConfirmRevoke()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-danger px-4 py-2 text-sm font-semibold text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              {isRevoking ? 'Revoking…' : 'Revoke key'}
            </button>
          </div>
        </div>
      </Modal>
    </AppShell>
  )
}
