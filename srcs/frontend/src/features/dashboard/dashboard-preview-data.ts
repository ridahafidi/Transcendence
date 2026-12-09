const DAY = 86_400_000

export const DASHBOARD_METRICS = [
  { label: 'Active tasks', value: '128', detail: 'Open tasks' },
  { label: 'Completed', value: '342', detail: 'Completed tasks' },
  { label: 'Online now', value: '14 / 22', detail: 'Workspace members' },
  { label: 'Overdue', value: '9', detail: 'Needs attention' },
]

export const RECENT_ACTIVITY = [
  'Sara completed Inventory check',
  'Youssef joined Kitchen',
  'New file uploaded: menu.pdf',
  'Task assigned to you: Order supplies',
  'Khalid commented on Fix oven timer',
]

export const MY_TASKS = [
  { name: 'Update weekly schedule', status: 'In progress', due: 'Nov 3' },
  { name: 'Order supplies', status: 'To do', due: 'Nov 5' },
  { name: 'Review invoices', status: 'To do', due: 'Nov 9' },
  { name: 'Clean freezer', status: 'Done', due: 'Nov 1' },
]

export function dateBefore(date: string, days: number) {
  return new Date(Date.parse(date) - days * DAY).toISOString().slice(0, 10)
}

export function createDashboardActivity() {
  const today = new Date().toISOString().slice(0, 10)
  return Array.from({ length: 90 }, (_, index) => ({
    date: dateBefore(today, 89 - index),
    activity: 8 + index * 17 % 30,
    completed: 2 + index * 19 % 13,
  }))
}

export type ActivityDay = ReturnType<typeof createDashboardActivity>[number]
export type DateRange = { from: string; to: string }

export function activityInRange(days: ActivityDay[], { from, to }: DateRange) {
  return days.filter(({ date }) => date >= from && date <= to)
}
