export type FileScope = 'all' | 'mine' | 'workspace'

export type FileVisibility = 'PRIVATE' | 'WORKSPACE'

export interface GeneralFileItem {
  id: string
  ownerId: string
  workspaceId: string | null
  name: string
  mimeType: string
  sizeBytes: number
  visibility: FileVisibility
  createdAt: string
}

export interface ListFilesParams {
  scope?: FileScope
  workspaceId?: string
  page?: number
  limit?: number
}

export interface ListFilesResponse {
  files: GeneralFileItem[]
  total: number
  page: number
  limit: number
}

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024

export const FILE_EXTENSION_MIME_MAP: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  pdf: 'application/pdf',
  txt: 'text/plain',
  csv: 'text/csv',
  zip: 'application/zip',
}

export const SUPPORTED_FILE_EXTENSIONS = Object.keys(FILE_EXTENSION_MIME_MAP)

export const ACCEPTED_FILE_INPUT = SUPPORTED_FILE_EXTENSIONS.map((ext) => `.${ext}`).join(',')

export const PREVIEWABLE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
])

const EXTENSION_BADGE_COLORS: Record<string, string> = {
  pdf: 'bg-primary',
  png: 'bg-info',
  jpg: 'bg-danger',
  jpeg: 'bg-danger',
  gif: 'bg-info',
  webp: 'bg-info',
  txt: 'bg-success',
  csv: 'bg-emerald-500',
  zip: 'bg-amber-500',
}

export function getFileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.')
  if (dot <= 0 || dot === fileName.length - 1) return ''
  return fileName.slice(dot + 1).toLowerCase()
}

export function getFileBadgeColor(fileName: string): string {
  const ext = getFileExtension(fileName)
  return EXTENSION_BADGE_COLORS[ext] ?? 'bg-foreground/20'
}

export function isPreviewableFile(file: Pick<GeneralFileItem, 'mimeType' | 'name'>): boolean {
  if (PREVIEWABLE_MIME_TYPES.has(file.mimeType.toLowerCase())) {
    return true
  }
  const expectedMime = FILE_EXTENSION_MIME_MAP[getFileExtension(file.name)]
  return Boolean(expectedMime && PREVIEWABLE_MIME_TYPES.has(expectedMime))
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function formatFileDate(isoString: string): string {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function validateClientFile(file: File): string | null {
  const ext = getFileExtension(file.name)
  if (!ext || !Object.hasOwn(FILE_EXTENSION_MIME_MAP, ext)) {
    return 'Unsupported file type. Choose JPG, PNG, GIF, WEBP, PDF, TXT, CSV, or ZIP.'
  }
  if (file.size <= 0) {
    return 'File cannot be empty.'
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'File exceeds the 10 MB limit.'
  }
  return null
}
