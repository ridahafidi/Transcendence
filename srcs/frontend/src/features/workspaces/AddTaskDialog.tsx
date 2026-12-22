import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { parseApiError } from '@/features/auth/api/auth.api'
import { Modal } from '../../components/Modal'
import { Select } from '../../components/Select'
import type {
  CreateTaskPayload,
  TaskPriority,
  WorkspaceMember,
} from './types/workspace.types'
import { CONTROL, PRIMARY } from './workspace-styles'

const PRIORITY_OPTIONS: { value: TaskPriority; label: string }[] = [
  { value: 'URGENT', label: 'Urgent' },
  { value: 'HIGH', label: 'High' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'LOW', label: 'Low' },
]

export default function AddTaskDialog({
  members,
  onAdd,
}: {
  members: WorkspaceMember[]
  onAdd: (task: CreateTaskPayload) => Promise<void>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) return

    const fields = new FormData(event.currentTarget)
    const title = String(fields.get('title') ?? '').trim()
    const description = String(fields.get('description') ?? '').trim()
    const rawPriority = String(fields.get('priority') ?? 'MEDIUM')
    const priority = PRIORITY_OPTIONS.find((opt) => opt.value === rawPriority)?.value ?? 'MEDIUM'
    const rawAssigneeId = String(fields.get('assigneeId') ?? '').trim()
    const rawDueDate = String(fields.get('dueDate') ?? '').trim()

    if (!title) {
      setError('Task name is required.')
      return
    }

    let dueDate: string | null = null
    if (rawDueDate) {
      const parsed = new Date(rawDueDate)
      if (Number.isNaN(parsed.getTime())) {
        setError('Please enter a valid due date.')
        return
      }
      dueDate = parsed.toISOString()
    }

    setError(null)
    setIsSubmitting(true)
    try {
      await onAdd({
        title,
        description: description || null,
        priority,
        assigneeId: rawAssigneeId || null,
        dueDate,
      })
      form.current?.reset()
      dialog.current?.close()
    } catch (err) {
      setError(parseApiError(err).message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className={`inline-flex cursor-pointer items-center gap-1.5 ${PRIMARY}`}
        onClick={() => {
          setError(null)
          dialog.current?.showModal()
        }}
      >
        <Plus className="size-4" aria-hidden="true" />
        Add task
      </button>
      <Modal
        ref={dialog}
        aria-labelledby="add-task-title"
        onClose={() => {
          form.current?.reset()
          setError(null)
        }}
        className="sm:p-6"
      >
        <form ref={form} className="grid gap-4" onSubmit={submit} noValidate>
          <h2 id="add-task-title" className="text-xl font-semibold">Add task</h2>

          <label className="grid gap-1 text-sm">
            Task name
            <input
              name="title"
              required
              maxLength={200}
              pattern={'.*\\S.*'}
              className={CONTROL}
              disabled={isSubmitting}
            />
          </label>

          <label className="grid gap-1 text-sm">
            Description
            <textarea
              name="description"
              rows={4}
              maxLength={5000}
              className={CONTROL}
              disabled={isSubmitting}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              Priority
              <Select name="priority" defaultValue="MEDIUM" disabled={isSubmitting}>
                {PRIORITY_OPTIONS.map(({ value, label }) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </Select>
            </label>

            <label className="grid gap-1 text-sm">
              Assignee
              <Select name="assigneeId" defaultValue="" disabled={isSubmitting}>
                <option value="">Unassigned</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.displayName || member.username} (@{member.username})
                  </option>
                ))}
              </Select>
            </label>
          </div>

          <label className="grid gap-1 text-sm">
            Due date (optional)
            <input
              name="dueDate"
              type="datetime-local"
              className={CONTROL}
              disabled={isSubmitting}
            />
          </label>

          {error && (
            <p className="rounded-md border border-danger/40 bg-danger/10 p-2 text-sm text-danger" role="alert">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              className={`cursor-pointer ${CONTROL}`}
              onClick={() => dialog.current?.close()}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={`cursor-pointer ${PRIMARY}`}
            >
              {isSubmitting ? 'Creating…' : 'Create task'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  )
}
