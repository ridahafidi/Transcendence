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
import { filesApi } from '@/features/files/api/files.api'
import {
  ACCEPTED_FILE_INPUT,
  formatFileDate,
  formatFileSize,
  isPreviewableFile,
  validateClientFile,
  type GeneralFileItem,
} from '@/features/files/types/files.types'
import { DataTable } from '../../components/DataTable'
import { Modal } from '../../components/Modal'
import { Pagination } from '../../components/Pagination'
import { ProgressBar } from '../../components/ProgressBar'
import type { WorkspaceMember } from './types/workspace.types'
import { PANEL, PRIMARY } from './workspace-styles'

const PAGE_LIMIT = 25
const SECONDARY =
  'inline-flex cursor-pointer items-center gap-1 rounded-md border border-foreground/15 px-2.5 py-1 text-xs hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-50'

interface WorkspaceFilesFetchState {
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

export function WorkspaceFiles({
  workspaceId,
  name,
  members,
  currentUserId,
  onActivity,
}: {
  workspaceId: string
  name: string
  members: WorkspaceMember[]
  currentUserId?: string
  onActivity?: (text: string, detail: string) => void
}) {
  const pickerRef = useRef<HTMLInputElement>(null)
  const previewDialogRef = useRef<HTMLDialogElement>(null)
  const deleteDialogRef = useRef<HTMLDialogElement>(null)
  const previewUrlRef = useRef('')
  const previewAbortRef = useRef<AbortController | null>(null)
  const previewTitleId = useId()
  const deleteTitleId = useId()

  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [fetchState, setFetchState] = useState<WorkspaceFilesFetchState>({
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

  const requestKey = `${workspaceId}:${page}:${reloadKey}`
  const isLoading = fetchState.key !== requestKey
  const files = fetchState.files
  const total = fetchState.total
  const loadError = fetchState.key === requestKey ? fetchState.error : null
  const pageCount = Math.max(1, Math.ceil(total / PAGE_LIMIT))

  const memberNameMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const member of members) {
      map.set(member.id, member.displayName || `@${member.username}`)
    }
    return map
  }, [members])

  const currentMemberRole = useMemo(() => {
    if (!currentUserId) return null
    return members.find((member) => member.id === String(currentUserId))?.role ?? null
  }, [members, currentUserId])

  const canModerateFiles = currentMemberRole === 'OWNER' || currentMemberRole === 'MODERATOR'

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    filesApi
      .listFiles(
        {
          scope: 'workspace',
          workspaceId,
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
  }, [workspaceId, page, requestKey])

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

  function resolveUploader(ownerId: string): string {
    if (currentUserId && ownerId === String(currentUserId)) return 'You'
    return memberNameMap.get(ownerId) ?? `User #${ownerId}`
  }

  function canDeleteFile(entry: GeneralFileItem): boolean {
    if (canModerateFiles) return true
    return Boolean(currentUserId && entry.ownerId === String(currentUserId))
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
      const uploaded = await filesApi.uploadFile(file, {
        workspaceId,
        onProgress: (percent) => {
          setUploadState((prev) => (prev ? { ...prev, progress: percent } : prev))
        },
      })
      setUploadState({ name: uploaded.name, progress: 100, inFlight: false })
      setFeedback(`Uploaded "${uploaded.name}".`)
      onActivity?.(`You uploaded ${uploaded.name}`, 'Workspace files')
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
      onActivity?.(`You deleted ${target.name}`, 'Workspace files')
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
    <div className="grid gap-4">
      <section
        className={PANEL}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault()
          void handleUploadFile(event.dataTransfer.files[0])
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-medium">Share files with the {name} team</h2>
            <p className="mt-1 text-sm text-muted">
              Drag and drop or choose a JPG, PNG, GIF, WEBP, PDF, TXT, CSV, or ZIP up to 10 MB.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={triggerReload}
              className={`${SECONDARY} py-1.5`}
              aria-label="Refresh workspace files"
            >
              <RefreshCw
                className={`size-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
            <button
              type="button"
              disabled={Boolean(uploadState?.inFlight)}
              className={`${PRIMARY} inline-flex items-center gap-1.5 disabled:opacity-50`}
              onClick={() => pickerRef.current?.click()}
            >
              <Upload className="size-4" aria-hidden="true" />
              {uploadState?.inFlight ? 'Uploading…' : 'Upload file'}
            </button>
          </div>
          <input
            ref={pickerRef}
            type="file"
            accept={ACCEPTED_FILE_INPUT}
            hidden
            onChange={(event) => {
              void handleUploadFile(event.target.files?.[0])
              event.target.value = ''
            }}
          />
        </div>

        {uploadState && (
          <div className="mt-3 rounded-lg border border-foreground/15 bg-background/40 px-3 py-2">
            <p className="mb-1 flex justify-between gap-3 text-xs" role="status">
              <span className="truncate">
                {uploadState.inFlight ? 'Uploading' : 'Uploaded'} {uploadState.name}
              </span>
              <span className="text-primary">{uploadState.progress}%</span>
            </p>
            <ProgressBar label="Workspace file upload progress" value={uploadState.progress} />
          </div>
        )}

        {feedback && (
          <div
            className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-sm text-success"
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
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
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
      </section>

      <section className={PANEL}>
        <h2 className="mb-3 font-medium">Workspace files ({total})</h2>
        {isLoading && files.length === 0 ? (
          <p className="text-sm text-muted">Loading workspace files…</p>
        ) : files.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center text-muted">
            <FileText className="mb-2 size-7" aria-hidden="true" />
            <p className="text-sm">No files uploaded to this workspace yet.</p>
          </div>
        ) : (
          <>
            <DataTable className="min-w-100">
              <thead className="text-xs uppercase text-muted">
                <tr>
                  <th className="pb-2">File name</th>
                  <th>Uploaded by</th>
                  <th>Size</th>
                  <th>Uploaded</th>
                  <th scope="col" className="text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {files.map((entry) => {
                  const canPreview = isPreviewableFile(entry)
                  const deletable = canDeleteFile(entry)

                  return (
                    <tr key={entry.id} className="border-t border-foreground/10">
                      <td className="py-3 pr-3 wrap-anywhere">{entry.name}</td>
                      <td className="pr-3 text-sm text-muted">{resolveUploader(entry.ownerId)}</td>
                      <td className="pr-3 text-sm text-muted">{formatFileSize(entry.sizeBytes)}</td>
                      <td className="pr-3 text-sm text-muted">{formatFileDate(entry.createdAt)}</td>
                      <td className="text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canPreview && (
                            <button
                              type="button"
                              className={SECONDARY}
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
                            className={SECONDARY}
                            aria-label={`Download ${entry.name}`}
                            onClick={() => void handleDownload(entry)}
                          >
                            <Download className="size-3.5" aria-hidden="true" />
                            {downloadingId === entry.id ? '…' : 'Download'}
                          </button>
                          {deletable && (
                            <button
                              type="button"
                              aria-label={`Delete ${entry.name}`}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-danger/50 px-2 py-1 text-xs text-danger hover:bg-danger/10"
                              onClick={() => openDeleteModal(entry)}
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </DataTable>

            <div className="mt-4">
              <Pagination
                page={page - 1}
                pageCount={pageCount}
                onChange={(nextZeroBasedPage) => setPage(nextZeroBasedPage + 1)}
              />
            </div>
          </>
        )}
      </section>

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
                  Uploaded by {resolveUploader(preview.entry.ownerId)} ·{' '}
                  {formatFileSize(preview.entry.sizeBytes)} ·{' '}
                  {formatFileDate(preview.entry.createdAt)}
                </p>
              </div>
              <form method="dialog">
                <button className={SECONDARY}>
                  <X className="size-3.5" aria-hidden="true" />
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
              <p
                className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
                role="alert"
              >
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
                    src={preview.url}
                    title={preview.entry.name}
                    className="h-[65dvh] w-full rounded-md border border-foreground/10"
                  />
                ) : null}
              </>
            )}

            {!preview.loading && !preview.error && !preview.url && (
              <p className="rounded-lg border border-foreground/10 bg-foreground/5 px-4 py-6 text-center text-sm text-muted">
                Inline preview is not available for this format. Download the file to open it locally.
              </p>
            )}

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                disabled={downloadingId === preview.entry.id}
                onClick={() => void handleDownload(preview.entry)}
                className={`${PRIMARY} inline-flex items-center gap-1.5 disabled:opacity-50`}
              >
                <Download className="size-4" aria-hidden="true" />
                {downloadingId === preview.entry.id ? 'Downloading…' : 'Download'}
              </button>
            </div>
          </>
        )}
      </Modal>

      <Modal
        ref={deleteDialogRef}
        onClose={() => setFileToDelete(null)}
        aria-labelledby={deleteTitleId}
      >
        {fileToDelete && (
          <div className="grid gap-4">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-danger/15 p-2 text-danger">
                <AlertTriangle className="size-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 id={deleteTitleId} className="text-lg font-semibold">
                  Delete workspace file?
                </h2>
                <p className="mt-1 text-sm text-muted wrap-anywhere">
                  Are you sure you want to permanently delete{' '}
                  <span className="font-medium text-foreground">{fileToDelete.name}</span> from{' '}
                  {name}?
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={closeDeleteModal}
                className={`${SECONDARY} py-1.5`}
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
    </div>
  )
}
