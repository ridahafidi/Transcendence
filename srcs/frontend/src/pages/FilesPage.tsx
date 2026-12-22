import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Download,
  Eye,
  FileText,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { parseApiError } from '@/features/auth/api/auth.api'
import { useAuth } from '@/features/auth/context/useAuth'
import { filesApi } from '@/features/files/api/files.api'
import {
  ACCEPTED_FILE_INPUT,
  formatFileDate,
  formatFileSize,
  getFileBadgeColor,
  getFileExtension,
  isPreviewableFile,
  validateClientFile,
  type FileScope,
  type GeneralFileItem,
} from '@/features/files/types/files.types'
import { workspacesApi } from '@/features/workspaces/api/workspaces.api'
import type { WorkspaceItem } from '@/features/workspaces/types/workspace.types'
import AppShell from '../components/AppShell'
import { Modal } from '../components/Modal'
import { Pagination } from '../components/Pagination'
import { ProgressBar } from '../components/ProgressBar'

const PAGE_LIMIT = 24

const FILTERS: { label: string; value: FileScope }[] = [
  { label: 'All', value: 'all' },
  { label: 'My files', value: 'mine' },
  { label: 'Workspace files', value: 'workspace' },
]

const SECONDARY =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-foreground/15 bg-foreground/5 px-3 py-1.5 text-sm hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-50'
const PRIMARY =
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-medium text-background hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50'
const CONTROL =
  'rounded-md border border-foreground/15 bg-surface px-3 py-1.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary'

interface FilesFetchState {
  key: string
  files: GeneralFileItem[]
  total: number
  error: string | null
}

interface PreviewState {
  entry: GeneralFileItem
  url: string | null
  loading: boolean
  error: string | null
}

export default function FilesPage() {
  const { user } = useAuth()
  const pickerRef = useRef<HTMLInputElement>(null)
  const previewDialogRef = useRef<HTMLDialogElement>(null)
  const deleteDialogRef = useRef<HTMLDialogElement>(null)
  const previewUrlRef = useRef('')
  const previewAbortRef = useRef<AbortController | null>(null)
  const previewTitleId = useId()
  const deleteTitleId = useId()

  const [scope, setScope] = useState<FileScope>('all')
  const [filterWorkspaceId, setFilterWorkspaceId] = useState('')
  const [uploadWorkspaceId, setUploadWorkspaceId] = useState('')
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)

  const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>([])
  const [fetchState, setFetchState] = useState<FilesFetchState>({
    key: '',
    files: [],
    total: 0,
    error: null,
  })

  const [uploadState, setUploadState] = useState<{
    name: string
    progress: number
    inFlight: boolean
  } | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  const [preview, setPreview] = useState<PreviewState | null>(null)
  const [fileToDelete, setFileToDelete] = useState<GeneralFileItem | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const activeWorkspaceFilter = scope === 'workspace' ? filterWorkspaceId : ''
  const requestKey = `${scope}:${activeWorkspaceFilter}:${page}:${reloadKey}`
  const isLoading = fetchState.key !== requestKey
  const files = fetchState.files
  const total = fetchState.total
  const loadError = fetchState.key === requestKey ? fetchState.error : null
  const pageCount = Math.max(1, Math.ceil(total / PAGE_LIMIT))

  const workspaceNameMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const ws of workspaces) {
      map.set(ws.id, ws.name)
    }
    return map
  }, [workspaces])

  // Load user's workspaces for filter/upload selectors and badge labels
  useEffect(() => {
    const controller = new AbortController()
    workspacesApi
      .getWorkspaces({ limit: 50 }, controller.signal)
      .then((res) => {
        setWorkspaces(res.workspaces)
      })
      .catch(() => {
        // Non-fatal: files still work even if workspace names cannot load
      })
    return () => controller.abort()
  }, [])

  // Fetch files from GET /api/v1/files
  useEffect(() => {
    const controller = new AbortController()
    let active = true

    filesApi
      .listFiles(
        {
          scope,
          workspaceId: activeWorkspaceFilter || undefined,
          page,
          limit: PAGE_LIMIT,
        },
        controller.signal,
      )
      .then((res) => {
        if (!active) return
        setFetchState({
          key: requestKey,
          files: res.files,
          total: res.total,
          error: null,
        })
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return
        setFetchState((prev) => ({
          key: requestKey,
          files: prev.files,
          total: prev.total,
          error: parseApiError(err).message,
        }))
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [scope, activeWorkspaceFilter, page, requestKey])

  // Revoke any active object URL on unmount
  useEffect(
    () => () => {
      previewAbortRef.current?.abort()
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current)
      }
    },
    [],
  )

  function triggerReload() {
    setReloadKey((k) => k + 1)
  }

  function handleScopeChange(nextScope: FileScope) {
    setScope(nextScope)
    if (nextScope !== 'workspace') {
      setFilterWorkspaceId('')
    }
    setPage(1)
  }

  async function handleUploadFile(file?: File) {
    if (!file || uploadState?.inFlight) return

    const validationError = validateClientFile(file)
    if (validationError) {
      setActionError(validationError)
      setFeedback(null)
      return
    }

    setActionError(null)
    setFeedback(null)
    setUploadState({ name: file.name, progress: 0, inFlight: true })

    try {
      const targetWorkspaceId = uploadWorkspaceId || undefined
      const uploaded = await filesApi.uploadFile(file, {
        workspaceId: targetWorkspaceId,
        onProgress: (percent) => {
          setUploadState((prev) => (prev ? { ...prev, progress: percent } : prev))
        },
      })

      setUploadState({ name: uploaded.name, progress: 100, inFlight: false })
      setFeedback(
        targetWorkspaceId
          ? `Uploaded "${uploaded.name}" to ${workspaceNameMap.get(targetWorkspaceId) ?? 'workspace'}.`
          : `Uploaded "${uploaded.name}" to your private files.`,
      )

      if (targetWorkspaceId && scope === 'mine') {
        setScope('workspace')
        setFilterWorkspaceId(targetWorkspaceId)
      } else if (!targetWorkspaceId && scope === 'workspace') {
        setScope('mine')
        setFilterWorkspaceId('')
      }
      setPage(1)
      triggerReload()
    } catch (err) {
      const parsed = parseApiError(err)
      setActionError(
        parsed.status === 413
          ? 'File is too large for the server upload limit.'
          : parsed.message,
      )
      setUploadState(null)
    }
  }

  async function openPreview(entry: GeneralFileItem) {
    previewAbortRef.current?.abort()
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = ''
    }

    const canInlinePreview = isPreviewableFile(entry)
    setPreview({
      entry,
      url: null,
      loading: canInlinePreview,
      error: null,
    })
    previewDialogRef.current?.showModal()

    if (!canInlinePreview) return

    const controller = new AbortController()
    previewAbortRef.current = controller

    try {
      const blob = await filesApi.fetchFileBlob(entry.id, true, controller.signal)
      const url = URL.createObjectURL(blob)
      previewUrlRef.current = url
      setPreview((current) =>
        current && current.entry.id === entry.id
          ? { ...current, url, loading: false, error: null }
          : current,
      )
    } catch (err) {
      if (controller.signal.aborted) return
      setPreview((current) =>
        current && current.entry.id === entry.id
          ? { ...current, loading: false, error: parseApiError(err).message }
          : current,
      )
    }
  }

  function closePreview() {
    previewAbortRef.current?.abort()
    previewAbortRef.current = null
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = ''
    }
    setPreview(null)
  }

  async function handleDownload(entry: GeneralFileItem) {
    if (downloadingId === entry.id) return
    setDownloadingId(entry.id)
    setActionError(null)
    try {
      await filesApi.downloadFile(entry.id, entry.name)
    } catch (err) {
      setActionError(parseApiError(err).message)
    } finally {
      setDownloadingId(null)
    }
  }

  function openDeleteModal(entry: GeneralFileItem) {
    setFileToDelete(entry)
    deleteDialogRef.current?.showModal()
  }

  function closeDeleteModal() {
    deleteDialogRef.current?.close()
    setFileToDelete(null)
  }

  async function handleConfirmDelete() {
    if (!fileToDelete || isDeleting) return
    const target = fileToDelete
    setIsDeleting(true)
    setActionError(null)
    setFeedback(null)

    try {
      await filesApi.deleteFile(target.id)
      setFeedback(`Deleted "${target.name}".`)
      closeDeleteModal()
      if (files.length === 1 && page > 1) {
        setPage((p) => p - 1)
      } else {
        triggerReload()
      }
    } catch (err) {
      setActionError(parseApiError(err).message)
      closeDeleteModal()
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <AppShell activePage="/files" search={null}>
      <main className="flex min-h-0 flex-1 flex-col gap-3 p-4 md:p-5 2xl:gap-5 2xl:p-8">
        <header className="flex shrink-0 flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl leading-tight">Files</h1>
            <p className="text-sm text-muted">
              Upload, preview, download, and manage private or workspace documents
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Upload destination"
              value={uploadWorkspaceId}
              onChange={(event) => setUploadWorkspaceId(event.target.value)}
              className={CONTROL}
            >
              <option value="">Upload to: Private (only me)</option>
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  Upload to: {ws.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={isLoading}
              onClick={triggerReload}
              className={SECONDARY}
              aria-label="Refresh files"
            >
              <RefreshCw
                className={`size-4 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
            <button
              type="button"
              disabled={Boolean(uploadState?.inFlight)}
              className={PRIMARY}
              onClick={() => pickerRef.current?.click()}
            >
              <Upload className="size-4" aria-hidden="true" />
              {uploadState?.inFlight ? 'Uploading…' : 'Upload'}
            </button>
            <input
              ref={pickerRef}
              type="file"
              accept={ACCEPTED_FILE_INPUT}
              hidden
              onChange={(event) => {
                void handleUploadFile(event.currentTarget.files?.[0])
                event.currentTarget.value = ''
              }}
            />
          </div>
        </header>

        <div
          className="shrink-0 rounded-lg border border-dashed border-muted/70 bg-surface px-3 py-3 text-center 2xl:py-5"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            void handleUploadFile(event.dataTransfer.files[0])
          }}
        >
          <p>
            Drag and drop a file or{' '}
            <button
              type="button"
              className="cursor-pointer underline underline-offset-3 hover:text-primary"
              onClick={() => pickerRef.current?.click()}
            >
              browse
            </button>
          </p>
          <p className="mt-1 text-sm text-muted">
            JPG, PNG, GIF, WEBP, PDF, TXT, CSV, ZIP · max 10 MB · destination:{' '}
            <span className="text-foreground">
              {uploadWorkspaceId
                ? (workspaceNameMap.get(uploadWorkspaceId) ?? `Workspace #${uploadWorkspaceId}`)
                : 'Private'}
            </span>
          </p>
        </div>

        {feedback && (
          <div
            className="flex shrink-0 items-center justify-between gap-2 rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-sm text-success"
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
            className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
            role="alert"
          >
            <span>{actionError ?? loadError}</span>
            <div className="flex items-center gap-2">
              {loadError && (
                <button
                  type="button"
                  onClick={triggerReload}
                  className="cursor-pointer rounded border border-danger/40 px-2.5 py-0.5 text-xs hover:bg-danger/20"
                >
                  Retry
                </button>
              )}
              {actionError && (
                <button
                  type="button"
                  onClick={() => setActionError(null)}
                  aria-label="Dismiss error"
                  className="cursor-pointer rounded p-0.5 hover:bg-danger/20"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        {uploadState && (
          <div className="shrink-0 rounded-lg border border-foreground/15 bg-surface px-4 py-2">
            <p className="mb-1 flex justify-between gap-3 text-sm" role="status">
              <span className="truncate">
                {uploadState.inFlight ? 'Uploading' : 'Uploaded'} {uploadState.name}
              </span>
              <span className="text-primary">{uploadState.progress}%</span>
            </p>
            <ProgressBar label="File upload progress" value={uploadState.progress} />
          </div>
        )}

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2" aria-label="Filter files" role="group">
            {FILTERS.map(({ label, value }) => (
              <button
                key={value}
                type="button"
                aria-pressed={scope === value}
                onClick={() => handleScopeChange(value)}
                className={`${SECONDARY} aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-background`}
              >
                {label}
              </button>
            ))}

            {scope === 'workspace' && workspaces.length > 0 && (
              <select
                aria-label="Filter by workspace"
                value={filterWorkspaceId}
                onChange={(event) => {
                  setFilterWorkspaceId(event.target.value)
                  setPage(1)
                }}
                className={CONTROL}
              >
                <option value="">All workspaces</option>
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <p className="text-xs text-muted">
            {total} {total === 1 ? 'file' : 'files'}
          </p>
        </div>

        <section aria-label="Files" className="flex flex-1 flex-col gap-4">
          {isLoading && files.length === 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] 2xl:gap-4">
              {Array.from({ length: 6 }, (_, index) => (
                <div
                  key={index}
                  className="h-44 animate-pulse rounded-xl border border-foreground/10 bg-surface p-3"
                />
              ))}
            </div>
          ) : files.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-foreground/10 bg-surface px-6 py-12 text-center">
              <FileText className="mb-2 size-8 text-muted" aria-hidden="true" />
              <p className="font-medium">No files in this view</p>
              <p className="mt-1 text-sm text-muted">
                Upload a document above or switch filters to see your other files.
              </p>
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] 2xl:gap-4">
              {files.map((entry) => {
                const ext = getFileExtension(entry.name) || 'file'
                const canPreview = isPreviewableFile(entry)
                const isWorkspaceFile = entry.visibility === 'WORKSPACE'
                const workspaceLabel = entry.workspaceId
                  ? (workspaceNameMap.get(entry.workspaceId) ?? `Workspace #${entry.workspaceId}`)
                  : 'Workspace'
                const isOwner = Boolean(user?.id && entry.ownerId === String(user.id))

                return (
                  <li
                    key={entry.id}
                    className="flex min-w-0 flex-col rounded-xl border border-foreground/15 bg-surface p-3"
                  >
                    <div
                      className={`grid h-[clamp(2.5rem,8dvh,5rem)] place-items-center rounded-md text-lg font-medium text-background uppercase ${getFileBadgeColor(entry.name)}`}
                    >
                      {ext}
                    </div>
                    <h2 className="mt-2 truncate font-medium" title={entry.name}>
                      {entry.name}
                    </h2>
                    <p className="text-xs text-muted">
                      {formatFileSize(entry.sizeBytes)} · {formatFileDate(entry.createdAt)}
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span
                        className={`truncate rounded-full bg-foreground/5 px-2 py-0.5 text-xs ${
                          isWorkspaceFile ? 'text-primary' : 'text-muted'
                        }`}
                        title={isWorkspaceFile ? workspaceLabel : 'Private'}
                      >
                        {isWorkspaceFile ? workspaceLabel : 'Private'}
                      </span>
                      {isOwner && (
                        <span className="shrink-0 text-[11px] text-muted">Yours</span>
                      )}
                    </div>
                    <div className="mt-3 flex items-center gap-1.5">
                      {canPreview && (
                        <button
                          type="button"
                          className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-md border border-foreground/15 bg-foreground/5 px-2 py-1 text-xs hover:bg-foreground/10"
                          aria-label={`Preview ${entry.name}`}
                          onClick={() => void openPreview(entry)}
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                          Preview
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={downloadingId === entry.id}
                        className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-md border border-foreground/15 bg-foreground/5 px-2 py-1 text-xs hover:bg-foreground/10 disabled:opacity-50"
                        aria-label={`Download ${entry.name}`}
                        onClick={() => void handleDownload(entry)}
                      >
                        <Download className="size-3.5" aria-hidden="true" />
                        {downloadingId === entry.id ? '…' : 'Save'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${entry.name}`}
                        className="inline-flex cursor-pointer items-center justify-center rounded-md border border-danger/50 px-2 py-1 text-xs text-danger hover:bg-danger/10"
                        onClick={() => openDeleteModal(entry)}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          <Pagination
            page={page - 1}
            pageCount={pageCount}
            onChange={(nextZeroBasedPage) => setPage(nextZeroBasedPage + 1)}
          />
        </section>
      </main>

      <Modal
        ref={previewDialogRef}
        onClose={closePreview}
        aria-labelledby={previewTitleId}
        className="max-h-[90dvh] sm:max-w-3xl"
      >
        {preview && (
          <>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id={previewTitleId} className="text-xl font-medium wrap-anywhere">
                  {preview.entry.name}
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  {preview.entry.visibility === 'WORKSPACE'
                    ? (preview.entry.workspaceId
                        ? (workspaceNameMap.get(preview.entry.workspaceId) ?? 'Workspace')
                        : 'Workspace')
                    : 'Private'}{' '}
                  · {formatFileSize(preview.entry.sizeBytes)} ·{' '}
                  {formatFileDate(preview.entry.createdAt)}
                </p>
              </div>
              <form method="dialog">
                <button className={SECONDARY}>
                  <X className="size-4" aria-hidden="true" />
                  Close
                </button>
              </form>
            </div>

            {preview.loading && (
              <div className="grid h-64 place-items-center rounded-lg border border-foreground/10 bg-foreground/5 text-sm text-muted">
                Loading preview…
              </div>
            )}

            {preview.error && (
              <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
                {preview.error}
              </p>
            )}

            {!preview.loading && !preview.error && preview.url && (
              <>
                {preview.entry.mimeType.startsWith('image/') ? (
                  <img
                    src={preview.url}
                    alt={preview.entry.name}
                    className="mx-auto max-h-[65dvh] max-w-full rounded-md object-contain"
                  />
                ) : preview.entry.mimeType === 'application/pdf' ? (
                  <iframe
                    title={preview.entry.name}
                    src={preview.url}
                    className="h-[65dvh] w-full rounded-md border border-foreground/10"
                  />
                ) : null}
              </>
            )}

            {!preview.loading && !preview.error && !preview.url && (
              <p className="rounded-lg border border-foreground/10 bg-foreground/5 px-4 py-6 text-center text-sm text-muted">
                Inline preview is not supported for this file format. Download the file to open it locally.
              </p>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={downloadingId === preview.entry.id}
                onClick={() => void handleDownload(preview.entry)}
                className={PRIMARY}
              >
                <Download className="size-4" aria-hidden="true" />
                {downloadingId === preview.entry.id ? 'Downloading…' : 'Download'}
              </button>
            </div>
          </>
        )}
      </Modal>

      <Modal ref={deleteDialogRef} onClose={() => setFileToDelete(null)} aria-labelledby={deleteTitleId}>
        {fileToDelete && (
          <div className="grid gap-4">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-danger/15 p-2 text-danger">
                <AlertTriangle className="size-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 id={deleteTitleId} className="text-lg font-semibold">
                  Delete file?
                </h2>
                <p className="mt-1 text-sm text-muted wrap-anywhere">
                  Are you sure you want to permanently delete{' '}
                  <span className="font-medium text-foreground">{fileToDelete.name}</span>? This
                  action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={closeDeleteModal}
                className={SECONDARY}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-danger px-4 py-1.5 text-sm font-medium text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 className="size-4" aria-hidden="true" />
                {isDeleting ? 'Deleting…' : 'Delete file'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  )
}
