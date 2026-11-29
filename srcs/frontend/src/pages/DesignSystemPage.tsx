import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import AppShell from '../components/AppShell'
import Button from '../components/Button'
import Input from '../components/Input'
import { Avatar } from '../components/Avatar'
import { Badge } from '../components/Badge'
import { Card } from '../components/Card'
import { DataTable } from '../components/DataTable'
import { Dropdown } from '../components/Dropdown'
import { Modal } from '../components/Modal'
import { Pagination } from '../components/Pagination'
import { ProgressBar } from '../components/ProgressBar'
import { Select } from '../components/Select'
import { Tabs } from '../components/Tabs'
import { Toast } from '../components/Toast'

const PALETTE = [
  { name: 'Primary', color: 'bg-primary', hex: '#FBBF24' },
  { name: 'Background', color: 'bg-background', hex: '#0D111A' },
  { name: 'Surface', color: 'bg-surface', hex: '#1C2131' },
  { name: 'Page text', color: 'bg-page', hex: '#8591AB' },
  { name: 'Foreground', color: 'bg-foreground', hex: '#E8EDF5' },
  { name: 'Success', color: 'bg-success', hex: '#38CEA0' },
  { name: 'Danger', color: 'bg-danger', hex: '#FF6B76' },
  { name: 'Info', color: 'bg-info', hex: '#608DEE' },
]

const SAMPLE_TABS = ['Overview', 'Details'] as const

function Example({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="grid content-start gap-3">
      <h3 className="text-sm font-medium text-muted">{title}</h3>
      {children}
    </Card>
  )
}

export default function DesignSystemPage() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [tab, setTab] = useState<typeof SAMPLE_TABS[number]>('Overview')
  const [page, setPage] = useState(0)
  const [showToast, setShowToast] = useState(false)
  const [showDropdown, setShowDropdown] = useState(false)

  return (
    <AppShell search={
      <form action="/friends" className="w-full max-w-sm">
        <Input name="q" type="search" required aria-label="Find a user" placeholder="Search people…" />
      </form>
    }>
      <main className="flex-1 space-y-4 px-4 py-5 sm:px-7">
        <header>
          <h1 className="text-2xl font-semibold">Design System</h1>
          <p className="text-sm text-muted">Nexa’s colors, typography, and reusable components</p>
        </header>

        <Card>
          <h2 className="mb-3 font-medium">Palette</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8" role="list">
            {PALETTE.map(({ name, color, hex }) => (
              <li key={name} className="text-xs">
                <div className={`mb-1 h-8 rounded-lg border border-foreground/10 ${color}`} aria-hidden="true" />
                <span className="block">{name}</span>
                <code className="text-muted">{hex}</code>
              </li>
            ))}
          </ul>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <h2 className="mb-2 font-medium">Typography</h2>
            <p className="text-2xl font-semibold">Heading</p>
            <p className="text-lg font-medium">Subheading</p>
            <p className="text-sm">Body text in Akshar</p>
            <p className="text-xs text-muted">Caption</p>
          </Card>
          <Card>
            <h2 className="mb-2 font-medium">Icons and tokens</h2>
            <p className="text-sm text-muted">Navigation uses consistent 16 px outline icons. The sidebar shows how they look in the app.</p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div><dt>Spacing</dt><dd className="text-muted">4, 8, 12, and 16 px</dd></div>
              <div><dt>Corner radius</dt><dd className="text-muted">6, 8, and 12 px</dd></div>
            </dl>
          </Card>
        </div>

        <section aria-labelledby="component-examples">
          <h2 id="component-examples" className="mb-3 font-medium">14 reusable components</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <Example title="Button">
              <div className="flex flex-wrap gap-2"><Button variant="primary">Primary</Button><Button variant="secondary">Secondary</Button></div>
            </Example>
            <Example title="Input"><Input aria-label="Example input" placeholder="Login or email" /></Example>
            <Example title="Select"><Select aria-label="Example priority"><option>Medium</option><option>High</option><option>Low</option></Select></Example>
            <Example title="Modal">
              <Button variant="primary" onClick={() => dialog.current?.showModal()}>Open modal</Button>
              <Modal ref={dialog} aria-labelledby="example-modal-title">
                <h2 id="example-modal-title" className="mb-3 text-lg font-semibold">Example modal</h2>
                <form method="dialog"><Button type="submit" variant="primary">Close</Button></form>
              </Modal>
            </Example>
            <Example title="Avatar"><div className="flex gap-2"><Avatar initials="SM" /><Avatar initials="FD" color="bg-info" /><Avatar initials="RB" color="bg-primary" /></div></Example>
            <Example title="Badge"><div className="flex flex-wrap gap-2"><Badge tone="success">Done</Badge><Badge tone="accent">In progress</Badge></div></Example>
            <Example title="Table">
              <DataTable><thead className="text-xs text-muted"><tr><th>Name</th><th>Role</th></tr></thead><tbody><tr><td>Sara</td><td>Member</td></tr></tbody></DataTable>
            </Example>
            <Example title="Tabs"><Tabs label="Example tabs" options={SAMPLE_TABS} value={tab} onChange={setTab} /><p className="text-xs text-muted">{tab} selected</p></Example>
            <Example title="Toast">
              <Button onClick={() => setShowToast(!showToast)}>{showToast ? 'Hide toast' : 'Show toast'}</Button>
              {showToast && <Toast>Changes saved.</Toast>}
            </Example>
            <Example title="Dropdown">
              <Button aria-expanded={showDropdown} aria-controls="example-dropdown" onClick={() => setShowDropdown(!showDropdown)}>Open menu</Button>
              <Dropdown id="example-dropdown" hidden={!showDropdown}><a className="hover:text-primary" href="/profile">Profile</a></Dropdown>
            </Example>
            <Example title="Pagination"><Pagination page={page} pageCount={3} onChange={setPage} /></Example>
            <Example title="Progress bar"><ProgressBar value={64} label="Example progress" /><span className="text-xs text-muted">64%</span></Example>
            <Example title="Sidebar"><p className="text-sm text-muted">The app sidebar highlights the current page.</p><a href="/workspaces" className="text-sm text-primary hover:underline">Open Workspaces</a></Example>
            <Example title="Card"><p className="text-sm text-muted">Each example sits inside a shared Card component.</p></Example>
          </div>
        </section>
      </main>
    </AppShell>
  )
}
