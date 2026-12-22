import PublicLayout from '../components/PublicLayout'
import { Badge } from '../components/Badge'
import { Outlet, useLocation } from 'react-router'

const FEATURES = [
  { title: 'Workspaces', description: 'Give each team or project its own space.' },
  { title: 'Tasks', description: 'Assign work and see what still needs doing.' },
  { title: 'Chat and files', description: 'Keep conversations and documents near the work.' },
  { title: 'Dashboard', description: 'See tasks and activity at a glance.' },
]

const STAGES = ['Plan work', 'Share updates', 'Review progress'] as const

const WALKTHROUGH = {
  'Plan work': {
    title: 'Give everyone a clear next step',
    description: 'Create a workspace for the launch, invite the team, and assign each task to the person who owns it.',
    panel: 'Launch tasks',
    rows: [
      { title: 'Write the announcement', detail: 'Sara', status: 'In progress', tone: 'accent' },
      { title: 'Confirm the release date', detail: 'Youssef', status: 'Done', tone: 'success' },
      { title: 'Review the launch checklist', detail: 'Hajar', status: 'To do', tone: 'neutral' },
    ],
  },
  'Share updates': {
    title: 'Keep the handoff in one place',
    description: 'Post an update in the workspace and put the files the team needs beside the conversation.',
    panel: 'Workspace updates',
    rows: [
      { title: 'The announcement is ready for review', detail: 'Sara', status: 'Chat', tone: 'neutral' },
      { title: 'launch-checklist.pdf', detail: 'Youssef', status: 'File', tone: 'accent' },
      { title: 'I’ll review the checklist this afternoon', detail: 'Hajar', status: 'Chat', tone: 'neutral' },
    ],
  },
  'Review progress': {
    title: 'See what’s ready for launch',
    description: 'Use the dashboard to see finished work and spot anything that still needs attention before release.',
    panel: 'Launch overview',
    rows: [
      { title: 'Release date confirmed', detail: 'Planning', status: 'Done', tone: 'success' },
      { title: 'Announcement review', detail: 'Marketing', status: 'In progress', tone: 'accent' },
      { title: 'Launch checklist review', detail: 'Operations', status: 'To do', tone: 'neutral' },
    ],
  },
} as const

const PREVIEW_BARS = ['h-[44%]', 'h-[73%]', 'h-[56%]', 'h-full', 'h-[69%]', 'h-[37%]', 'h-[86%]']
const PREVIEW_STATS = [
  { label: 'Active', value: 128 },
  { label: 'Done', value: 342 },
]

const ACTION = 'inline-flex min-h-10 items-center justify-center rounded-md border px-3.5 py-1.5 font-bold hover:brightness-110'
const PRIMARY_ACTION = `${ACTION} border-transparent bg-primary text-background`

function DashboardPreview() {
  return (
    <figure className="rounded-lg border border-foreground/15 bg-surface p-3 sm:p-5 lg:p-8 [@media(max-height:600px)]:p-3">
      <figcaption className="mb-3 text-sm text-muted">Dashboard preview</figcaption>
      <div className="grid grid-cols-[2fr_1fr] items-end gap-3 sm:gap-6">
        <div className="grid h-[clamp(5rem,20dvh,10rem)] grid-cols-7 grid-rows-1 items-end gap-1 sm:gap-2" aria-hidden="true">
          {PREVIEW_BARS.map((height) => (
            <span key={height} className={`rounded-t-sm bg-primary ${height}`} />
          ))}
        </div>
        <dl className="grid gap-2.5">
          {PREVIEW_STATS.map(({ label, value }) => (
            <div key={label} className="rounded-md bg-foreground/5 px-3 py-[clamp(0.25rem,1.4dvh,0.625rem)]">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="text-lg leading-tight">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </figure>
  )
}

export function LandingPage() {
  const { pathname } = useLocation()
  return (
    <PublicLayout scrollable={pathname === '/'}>
      <Outlet />
    </PublicLayout>
  )
}

function WorkspaceWalkthrough() {
  return (
    <section id="how-it-works" className="scroll-mt-36 border-t border-foreground/15 pt-8 sm:scroll-mt-20 sm:pt-12" aria-labelledby="walkthrough-title">
      <h2 id="walkthrough-title" className="text-3xl font-bold text-primary">How a team uses Nexa</h2>
      <p className="mt-2 max-w-prose text-muted">Follow an example team as they get a product launch ready.</p>
      <div className="mt-6 grid gap-5 sm:gap-8">
        {STAGES.map((stage) => {
          const { title, description, panel, rows } = WALKTHROUGH[stage]

          return (
            <section key={stage} className="grid items-center gap-5 rounded-xl border border-foreground/15 bg-surface/70 p-4 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:p-8" aria-label={stage}>
              <div>
                <p className="mb-2 text-sm font-semibold text-primary">{stage}</p>
                <h3 className="text-2xl font-semibold">{title}</h3>
                <p className="mt-2 max-w-sm text-muted">{description}</p>
              </div>
              <div className="min-w-0 rounded-lg border border-foreground/15 bg-background p-3 sm:p-4">
                <h4 className="mb-2 text-sm font-semibold text-primary">{panel}</h4>
                <ul className="divide-y divide-foreground/10">
                  {rows.map((row) => (
                    <li key={row.title} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                      <div className="min-w-0">
                        <p className="text-sm wrap-anywhere">{row.title}</p>
                        <p className="text-xs text-muted">{row.detail}</p>
                      </div>
                      <Badge tone={row.tone}>{row.status}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )
        })}
      </div>
    </section>
  )
}

export function MainContent() {
  return (
    <main className="mx-auto flex w-full max-w-320 flex-1 flex-col gap-8 px-4 py-8 sm:gap-12 sm:px-8 sm:py-12 lg:px-12 lg:py-16">
      <section className="grid items-center gap-6 md:grid-cols-[1fr_1.05fr] lg:gap-12" aria-labelledby="landing-title">
        <div>
          <h1 className="text-[clamp(2rem,4vw,4rem)] leading-[1.1] font-bold" id="landing-title">
            Give your team
            <span className="block text-primary">one place to work.</span>
          </h1>
          <p className="mt-[clamp(0.5rem,2dvh,1rem)] mb-[clamp(0.75rem,3dvh,1.5rem)] max-w-104 text-muted">
            Nexa helps small teams organize projects, assign tasks, and keep conversations and files together so everyone knows what to do next.
          </p>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <a className={`${PRIMARY_ACTION} min-w-31`} href="/register">Get started</a>
            <a className={`${ACTION} min-w-31 border-foreground/15 bg-surface`} href="#how-it-works">See how it works</a>
          </div>
        </div>

        <DashboardPreview />
      </section>

      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:gap-4" id="features" aria-label="Nexa features" role="list">
        {FEATURES.map(({ title, description }) => (
          <li key={title} className="rounded-lg border border-foreground/15 bg-surface px-3 py-[clamp(0.5rem,2.5dvh,1.25rem)] sm:px-5">
            <h2 className="text-[0.95rem] font-bold">{title}</h2>
            <p className="text-sm text-muted">{description}</p>
          </li>
        ))}
      </ul>
      <WorkspaceWalkthrough />
    </main>
  )
}
