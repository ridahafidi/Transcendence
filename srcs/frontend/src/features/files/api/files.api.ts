import { api } from '@/lib/api'
import {
  FILE_EXTENSION_MIME_MAP,
  getFileExtension,
  type GeneralFileItem,
  type ListFilesParams,
  type ListFilesResponse,
} from '../types/files.types'

interface RawFileRecord {
  id: string | number
  ownerId?: string | number
  owner_id?: string | number
  workspaceId?: string | number | null
  workspace_id?: string | number | null
  name?: string
  original_name?: string
  mimeType?: string
  mime_type?: string
  sizeBytes?: string | number
  size_bytes?: string | number
  visibility?: string
  createdAt?: string
  created_at?: string
}

interface RawListFilesEnvelope {
  data?: {
    files?: RawFileRecord[]
    total?: number
    page?: number
    limit?: number
  }
  files?: RawFileRecord[]
  total?: number
  page?: number
  limit?: number
}

interface RawSingleFileEnvelope {
  data?: RawFileRecord
}

function normalizeFile(raw: RawFileRecord): GeneralFileItem {
  const rawWorkspaceId = raw.workspaceId ?? raw.workspace_id ?? null
  const rawSize = Number(raw.sizeBytes ?? raw.size_bytes ?? 0)
  const rawVisibility = (raw.visibility ?? '').toUpperCase()

  return {
    id: String(raw.id),
    ownerId: String(raw.ownerId ?? raw.owner_id ?? ''),
    workspaceId:
      rawWorkspaceId !== null && rawWorkspaceId !== undefined ? String(rawWorkspaceId) : null,
    name: raw.name ?? raw.original_name ?? 'unnamed-file',
    mimeType: raw.mimeType ?? raw.mime_type ?? 'application/octet-stream',
    sizeBytes: Number.isFinite(rawSize) ? rawSize : 0,
    visibility: rawVisibility === 'WORKSPACE' ? 'WORKSPACE' : 'PRIVATE',
    createdAt: raw.createdAt ?? raw.created_at ?? '',
  }
}

function normalizeFileForUpload(file: File): Blob {
  const ext = getFileExtension(file.name)
  const expectedMime = FILE_EXTENSION_MIME_MAP[ext]
  if (expectedMime && file.type.toLowerCase() !== expectedMime) {
    return file.slice(0, file.size, expectedMime)
  }
  return file
}

export const filesApi = {
  async listFiles(
    params: ListFilesParams = {},
    signal?: AbortSignal,
  ): Promise<ListFilesResponse> {
    const scope = params.scope ?? 'all'
    const page = params.page ?? 1
    const limit = params.limit ?? 50
    const query: Record<string, string | number> = { scope, page, limit }

    if (scope === 'workspace' && params.workspaceId) {
      query.workspaceId = params.workspaceId
    }

    const { data } = await api.get<RawListFilesEnvelope>('/files', {
      params: query,
      signal,
    })

    const inner = data?.data ?? data
    const rawFiles = Array.isArray(inner?.files) ? inner.files : []

    return {
      files: rawFiles.map(normalizeFile),
      total: Number(inner?.total ?? rawFiles.length),
      page: Number(inner?.page ?? page),
      limit: Number(inner?.limit ?? limit),
    }
  },

  async uploadFile(
    file: File,
    options: {
      workspaceId?: string
      onProgress?: (percent: number) => void
      signal?: AbortSignal
    } = {},
  ): Promise<GeneralFileItem> {
    const formData = new FormData()
    formData.append('file', normalizeFileForUpload(file), file.name)
    if (options.workspaceId) {
      formData.append('workspaceId', options.workspaceId)
    }

    const { data } = await api.post<RawSingleFileEnvelope | RawFileRecord>('/files', formData, {
      headers: { 'Content-Type': undefined },
      signal: options.signal,
      timeout: 60000,
      onUploadProgress: (event) => {
        if (!options.onProgress) return
        if (event.total && event.total > 0) {
          options.onProgress(Math.min(100, Math.round((event.loaded * 100) / event.total)))
        }
      },
    })

    const raw =
      data && typeof data === 'object' && 'data' in data && data.data ? data.data : (data as RawFileRecord)
    return normalizeFile(raw)
  },

  async fetchFileBlob(
    fileId: string,
    inline = false,
    signal?: AbortSignal,
  ): Promise<Blob> {
    const { data } = await api.get<Blob>(`/files/${encodeURIComponent(fileId)}`, {
      params: { inline: String(inline) },
      responseType: 'blob',
      signal,
      timeout: 60000,
    })
    return data
  },

  async downloadFile(fileId: string, fileName: string): Promise<void> {
    const blob = await this.fetchFileBlob(fileId, false)
    const objectUrl = URL.createObjectURL(blob)
    try {
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = fileName
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    }
  },

  async deleteFile(fileId: string): Promise<void> {
    await api.delete(`/files/${encodeURIComponent(fileId)}`)
  },
}
