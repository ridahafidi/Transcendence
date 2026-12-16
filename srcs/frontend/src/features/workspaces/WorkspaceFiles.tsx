import { DataTable } from '../../components/DataTable'
import { Modal } from '../../components/Modal'
import { useEffect, useId, useRef, useState } from 'react'
import type { SharedFile } from './workspace-preview-data'
import { PANEL, PRIMARY } from './workspace-styles'

const fileTypes = new Map([
  ['pdf', 'application/pdf'],
  ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['png', 'image/png'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['gif', 'image/gif'],
  ['webp', 'image/webp'],
  ['avif', 'image/avif'],
])

const acceptedFiles = [...fileTypes.keys()].map((extension) => `.${extension}`).join(',')
const secondary = 'cursor-pointer rounded-md border border-foreground/15 px-3 py-1 text-sm hover:bg-foreground/10'

function fileType(name: string) {
  const dot = name.lastIndexOf('.')
  return dot >= 0 ? fileTypes.get(name.slice(dot + 1).toLowerCase()) : undefined
}

export function WorkspaceFiles({ name, files, onUpload }: {
  name: string; files: SharedFile[]; onUpload: (file: SharedFile) => void
}) {
  const picker = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const previewUrl = useRef('')
  const previewTitle = useId()
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<{ name: string; mime: string; url: string } | null>(null)

  useEffect(() => () => URL.revokeObjectURL(previewUrl.current), [])

  function addFile(file?: File) {
    if (!file) return
    if (!fileType(file.name) || file.size > 10 * 1024 * 1024) {
      setError('Choose a PDF, DOCX, or supported image up to 10 MB.')
      return
    }
    setError('')
    const size = file.size < 1024 * 1024
      ? `${Math.max(1, Math.round(file.size / 1024))} KB`
      : `${(file.size / (1024 * 1024)).toFixed(1)} MB`
    onUpload({ name: file.name, author: 'You', size, updated: 'Just now', file })
  }

  function openFile(file: File) {
    const mime = fileType(file.name)
    if (!mime || !dialog.current) return

    URL.revokeObjectURL(previewUrl.current)
    const url = URL.createObjectURL(file.slice(0, file.size, mime))
    previewUrl.current = url
    setPreview({ name: file.name, mime, url })
    dialog.current.showModal()
  }

  function closePreview() {
    URL.revokeObjectURL(previewUrl.current)
    previewUrl.current = ''
    setPreview(null)
  }

  return (
    <div className="grid gap-4">
      <section className={PANEL} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
        event.preventDefault()
        addFile(event.dataTransfer.files[0])
      }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-medium">Share files with the {name} team</h2>
            <p className="mt-1 text-sm text-muted">Drag and drop or choose a PDF, DOCX, or image up to 10 MB.</p>
          </div>
          <button type="button" className={PRIMARY} onClick={() => picker.current?.click()}>+ Upload file</button>
          <input ref={picker} type="file" accept={acceptedFiles} hidden onChange={(event) => {
            addFile(event.target.files?.[0])
            event.target.value = ''
          }} />
        </div>
        {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
      </section>
      <section className={PANEL}>
        <h2 className="mb-3 font-medium">Workspace files ({files.length})</h2>
        {files.length === 0 ? <p className="text-sm text-muted">No files yet.</p> : (
          <DataTable className="min-w-100">
              <thead className="text-xs uppercase text-muted">
                <tr><th className="pb-2">File name</th><th>Uploaded by</th><th>Size</th><th>Updated</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {files.map(({ name, author, size, updated, file }, index) => (
                  <tr key={index} className="border-t border-foreground/10">
                    <td className="py-3 pr-3 wrap-anywhere">{name}</td><td className="text-muted">{author}</td><td className="text-muted">{size}</td><td className="text-muted">{updated}</td>
                    <td className="text-right">
                      {file ? (
                        <button type="button" className={secondary} aria-label={`Open ${name}`} onClick={() => openFile(file)}>Open</button>
                      ) : (
                        <span className="text-xs text-muted">Preview unavailable</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
          </DataTable>
        )}
      </section>
      <Modal ref={dialog} onClose={closePreview} aria-labelledby={previewTitle} className="max-h-[90dvh] sm:max-w-3xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 id={previewTitle} className="min-w-0 text-xl wrap-anywhere">{preview?.name ?? 'File preview'}</h2>
          <form method="dialog"><button className={secondary}>Close</button></form>
        </div>
        {preview && (
          <>
            {preview.mime.startsWith('image/') ? (
              <img src={preview.url} alt={preview.name} className="mx-auto max-h-[65dvh] max-w-full object-contain" />
            ) : preview.mime === 'application/pdf' ? (
              <iframe src={preview.url} title={preview.name} className="h-[65dvh] w-full rounded-md" />
            ) : (
              <p className="text-sm text-muted">Download this document to open it in a word processor.</p>
            )}
            <a href={preview.url} download={preview.name} className="mt-3 inline-block text-primary underline">Download</a>
          </>
        )}
      </Modal>
    </div>
  )
}
