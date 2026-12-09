import { useEffect, useRef, useState } from 'react'
import AppShell from '../components/AppShell'
import { ProgressBar } from '../components/ProgressBar'

type Scope = 'Private' | 'Workspace'
type FileFilter = 'All' | Scope
type FileEntry = {
  id: string
  name: string
  size: string
  scope: Scope
  file?: File
}

const sampleFiles: FileEntry[] = [
  { id: 'menu', name: 'menu.pdf', size: '1.2 MB', scope: 'Workspace' },
  { id: 'logo', name: 'logo.png', size: '240 KB', scope: 'Private' },
  { id: 'invoice', name: 'invoice.docx', size: '86 KB', scope: 'Workspace' },
  { id: 'photo', name: 'photo.jpg', size: '2.1 MB', scope: 'Private' },
  { id: 'schedule', name: 'schedule.pdf', size: '640 KB', scope: 'Workspace' },
  { id: 'floorplan', name: 'floorplan.png', size: '1.8 MB', scope: 'Workspace' },
  { id: 'contract', name: 'contract.docx', size: '120 KB', scope: 'Private' },
  { id: 'team', name: 'team.jpg', size: '3.4 MB', scope: 'Workspace' },
]

const filters: { label: string; value: FileFilter }[] = [
  { label: 'All', value: 'All' },
  { label: 'My files', value: 'Private' },
  { label: 'Workspace files', value: 'Workspace' },
]

const fileTypes: Record<string, { mime: string; color: string }> = {
  pdf: { mime: 'application/pdf', color: 'bg-primary' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', color: 'bg-success' },
  png: { mime: 'image/png', color: 'bg-info' },
  jpg: { mime: 'image/jpeg', color: 'bg-danger' },
  jpeg: { mime: 'image/jpeg', color: 'bg-danger' },
  gif: { mime: 'image/gif', color: 'bg-info' },
  webp: { mime: 'image/webp', color: 'bg-info' },
  avif: { mime: 'image/avif', color: 'bg-info' },
}

const maxBytes = 10 * 1024 * 1024
const secondary = 'cursor-pointer rounded-md border border-foreground/15 bg-foreground/5 px-3 py-1 text-sm hover:bg-foreground/10'

function extension(name: string) {
  return name.slice(name.lastIndexOf('.') + 1).toLowerCase()
}

function formatSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function FilesPage() {
  const picker = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const reader = useRef<FileReader | null>(null)
  const previewUrl = useRef('')
  const [files, setFiles] = useState(sampleFiles)
  const [filter, setFilter] = useState<FileFilter>('All')
  const [preview, setPreview] = useState<{ entry: FileEntry; url: string } | null>(null)
  const [upload, setUpload] = useState<{ name: string; progress: number } | null>(null)
  const [error, setError] = useState('')
  const visibleFiles = files.filter((file) => filter === 'All' || file.scope === filter)

  useEffect(() => () => {
    reader.current?.abort()
    URL.revokeObjectURL(previewUrl.current)
  }, [])

  function addFile(file?: File) {
    if (!file || reader.current) return
    const type = extension(file.name)
    if (!file.name.includes('.') || !Object.hasOwn(fileTypes, type) || file.size === 0 || file.size > maxBytes) {
      setError('Choose a non-empty image, PDF, or DOCX up to 10 MB.')
      return
    }

    setError('')
    setUpload({ name: file.name, progress: 0 })
    const nextReader = new FileReader()
    reader.current = nextReader
    nextReader.onprogress = ({ loaded, total }) => {
      if (total) setUpload({ name: file.name, progress: Math.round(loaded / total * 100) })
    }
    nextReader.onload = () => {
      const entry: FileEntry = {
        id: crypto.randomUUID(),
        name: file.name,
        size: formatSize(file.size),
        scope: 'Private',
        file,
      }
      setFiles((current) => [entry, ...current])
      setFilter((current) => current === 'Workspace' ? 'Private' : current)
      setUpload({ name: file.name, progress: 100 })
    }
    nextReader.onerror = () => {
      setError('Could not read this file. Try again.')
      setUpload(null)
    }
    nextReader.onloadend = () => { reader.current = null }
    nextReader.readAsArrayBuffer(file)
  }

  function openPreview(entry: FileEntry) {
    const mime = fileTypes[extension(entry.name)].mime
    if (entry.file) previewUrl.current = URL.createObjectURL(entry.file.slice(0, entry.file.size, mime))
    setPreview({ entry, url: previewUrl.current })
    dialog.current?.showModal()
  }

  function closePreview() {
    URL.revokeObjectURL(previewUrl.current)
    previewUrl.current = ''
    setPreview(null)
  }

  return (
    <AppShell activePage="/files" search={null}>
      <main className="flex min-h-0 flex-1 flex-col gap-3 p-4 md:p-5 2xl:gap-5 2xl:p-8">
        <header className="flex shrink-0 flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl leading-tight">Files</h1>
            <p className="text-sm text-muted">Upload and manage documents</p>
          </div>
          <button type="button" disabled={upload !== null && upload.progress < 100} className="min-w-28 cursor-pointer rounded-md bg-primary px-6 py-2 text-sm font-medium text-background hover:brightness-110 disabled:opacity-50" onClick={() => picker.current?.click()}>Upload</button>
          <input ref={picker} type="file" accept={Object.keys(fileTypes).map((type) => `.${type}`).join(',')} hidden onChange={(event) => {
            addFile(event.currentTarget.files?.[0])
            event.currentTarget.value = ''
          }} />
        </header>

        <div className="shrink-0 rounded-lg border border-dashed border-muted/70 bg-surface px-3 py-3 text-center 2xl:py-5" onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
          event.preventDefault()
          addFile(event.dataTransfer.files[0])
        }}>
          <p>Drag and drop a file or <button type="button" className="cursor-pointer underline underline-offset-3 hover:text-primary" onClick={() => picker.current?.click()}>browse</button></p>
          <p className="mt-1 text-sm text-muted">Images, PDF, DOCX · max 10 MB</p>
        </div>

        {error && <p className="shrink-0 text-sm text-danger" role="alert">{error}</p>}
        {upload && (
          <div className="shrink-0 rounded-lg border border-foreground/15 bg-surface px-4 py-2">
            <p className="mb-1 flex justify-between gap-3 text-sm" role="status">
              <span className="truncate">{upload.progress === 100 ? 'Added' : 'Reading'} {upload.name}</span>
              <span className="text-primary">{upload.progress}%</span>
            </p>
            <ProgressBar label="File progress" value={upload.progress} />
          </div>
        )}

        <div className="flex shrink-0 flex-wrap gap-2" aria-label="Filter files" role="group">
          {filters.map(({ label, value }) => (
            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}
              className={`${secondary} aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-background`}>{label}</button>
          ))}
        </div>

        <section aria-label="Files">
          {visibleFiles.length === 0 && <p className="py-3 text-muted">No files in this view.</p>}
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] 2xl:gap-4">
              {visibleFiles.map((entry) => {
                const type = extension(entry.name)
                return (
                  <li key={entry.id} className="min-w-0 rounded-xl border border-foreground/15 bg-surface p-3">
                    <div className={`grid h-[clamp(2.5rem,8dvh,5rem)] place-items-center rounded-md text-lg font-medium text-background uppercase ${fileTypes[type].color}`}>{type}</div>
                    <h2 className="mt-2 truncate" title={entry.name}>{entry.name}</h2>
                    <p className="text-xs text-muted">{entry.size}</p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span className={`mr-auto rounded-full bg-foreground/5 px-2 py-1 text-xs ${entry.scope === 'Workspace' ? 'text-primary' : 'text-muted'}`}>{entry.scope}</span>
                      <button type="button" className="cursor-pointer rounded-md border border-foreground/15 bg-foreground/5 px-2 py-1 text-sm hover:bg-foreground/10" aria-label={`Preview ${entry.name}`} onClick={() => openPreview(entry)}>Preview</button>
                      <button type="button" aria-label={`Delete ${entry.name}`} className="cursor-pointer rounded-md border border-danger px-2 py-1 text-sm text-danger hover:bg-danger/10" onClick={() => setFiles((current) => current.filter(({ id }) => id !== entry.id))}>Del</button>
                    </div>
                  </li>
                )
              })}
          </ul>
        </section>
      </main>

      <dialog ref={dialog} onClose={closePreview} aria-labelledby="file-preview-title" className="m-auto max-h-[90dvh] w-[min(90vw,48rem)] rounded-xl border border-foreground/15 bg-surface p-4 text-foreground backdrop:bg-black/70">
        {preview && (
          <>
            <div className="mb-4 flex items-start justify-between gap-3">
              <h2 id="file-preview-title" className="min-w-0 text-xl wrap-anywhere">{preview.entry.name}</h2>
              <form method="dialog"><button className={secondary}>Close</button></form>
            </div>
            {preview.url && fileTypes[extension(preview.entry.name)].mime.startsWith('image/') && (
              <img src={preview.url} alt={preview.entry.name} className="mx-auto max-h-[65dvh] max-w-full object-contain" />
            )}
            {preview.url && extension(preview.entry.name) === 'pdf' && (
              <iframe title={preview.entry.name} src={preview.url} className="h-[65dvh] w-full rounded-md" />
            )}
            <p className="mt-2 text-sm text-muted">{preview.entry.scope} · {preview.entry.size}</p>
            {preview.url && <a href={preview.url} download={preview.entry.name} className="mt-2 inline-block text-primary underline">Download</a>}
          </>
        )}
      </dialog>
    </AppShell>
  )
}
