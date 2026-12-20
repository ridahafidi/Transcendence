# Dashboard — Frontend Integration

## Overview

The dashboard opens on **All workspaces** and the **last 30 days**. One REST request loads every section. Socket.IO tells the page when to refresh. The export endpoint downloads the same view as a CSV file.

Use the existing API client's base URL. The paths below are relative to that base.

| Method | Path | Success | Purpose |
|---|---|---|---|
| GET | `/dashboard` | 200 JSON | Load or refresh the dashboard |
| GET | `/dashboard/export` | 200 CSV | Download the current selection |

## Query parameters

Both endpoints accept the same parameters.

| Parameter | Accepted values | Default or rule |
|---|---|---|
| `workspaceId` | Positive BIGINT as a decimal string | Omit for All workspaces. Do not send `all`, `null` or an empty string. |
| `range` | `7d`, `30d`, `90d`, `custom` | Defaults to `30d`. Presets include today in UTC. |
| `from` | `YYYY-MM-DD` | Required only for `custom` |
| `to` | `YYYY-MM-DD` | Required only for `custom` |

Custom dates are inclusive. The start must be on or before the end, the end cannot be in the future, and the range can cover at most 90 calendar days. A single day is valid. Remove both dates when returning to a preset.

| Section | Workspace filter | Date range |
|---|---|---|
| Summary cards | Yes | No |
| Tasks by status | Yes | No |
| Tasks created and messages sent | Yes | Yes |
| My tasks and recent activity | Yes | No |

Populate the workspace selector from the existing workspace list. Changing workspace requires a fresh request because the server applies the workspace filter before limiting the lists. There is no separate task status filter.

## 1. GET — Retrieve the dashboard

```http
GET /dashboard
GET /dashboard?workspaceId=5&range=7d
GET /dashboard?workspaceId=5&range=custom&from=2026-12-17&to=2026-12-18
```

### Success response — 200 OK

Example for the two-day request. Read the dashboard from the JSON body's `data` field. Keep IDs as strings. The backend response type is `DashboardResponse` from `modules/dashboard/types/dashboard.types.ts`; keep the frontend's local type aligned with it.

```json
{
  "data": {
    "summary": {
      "activeTasks": 3,
      "completedTasks": 1,
      "onlineMembers": 2,
      "totalMembers": 4,
      "overdueTasks": 1
    },
    "tasksByStatus": {
      "TODO": 2,
      "IN_PROGRESS": 1,
      "DONE": 5
    },
    "dateRange": {
      "from": "2026-12-17",
      "to": "2026-12-18"
    },
    "tasksCreated": [
      { "date": "2026-12-17", "count": 0 },
      { "date": "2026-12-18", "count": 1 }
    ],
    "messagesSent": [
      { "date": "2026-12-17", "count": 12 },
      { "date": "2026-12-18", "count": 0 }
    ],
    "myTasks": [
      {
        "id": "42",
        "title": "Review dashboard filters",
        "workspaceId": "5",
        "workspaceName": "Backend",
        "status": "IN_PROGRESS",
        "priority": "HIGH",
        "dueDate": "2026-12-22T15:00:00.000Z"
      }
    ],
    "recentActivity": [
      {
        "id": "TASK_CREATED:42",
        "type": "TASK_CREATED",
        "actorId": "3",
        "actorName": "Ali",
        "workspaceId": "5",
        "workspaceName": "Backend",
        "taskId": "42",
        "taskTitle": "Review dashboard filters",
        "occurredAt": "2026-12-18T18:30:00.000Z"
      },
      {
        "id": "MEMBER_JOINED:18",
        "type": "MEMBER_JOINED",
        "actorId": "7",
        "actorName": "Rida",
        "workspaceId": "5",
        "workspaceName": "Backend",
        "taskId": null,
        "taskTitle": null,
        "occurredAt": "2026-12-17T17:15:00.000Z"
      }
    ]
  }
}
```

### Summary cards

| Label | Field under `summary` | Meaning |
|---|---|---|
| Active tasks | `activeTasks` | All TODO and IN_PROGRESS tasks in scope, including unassigned tasks |
| My completed tasks | `completedTasks` | DONE tasks currently assigned to the signed-in user |
| Online members | `onlineMembers` / `totalMembers` | Unique connected members out of all unique members, including the signed-in user |
| Overdue tasks | `overdueTasks` | Unfinished tasks with a deadline in the past. A missing deadline never counts. |

Overdue tasks are already included in active tasks. A member with multiple tabs or shared workspaces counts once. Use the server's online count because the friends presence hook only tracks friends.

### Charts

| Chart | Field | How to render |
|---|---|---|
| Bar | `tasksCreated` | Daily task creations by all members |
| Line | `messagesSent` | Daily workspace messages by all members. Direct messages are excluded. |
| Doughnut | `tasksByStatus` | Current counts for TODO, IN_PROGRESS and DONE across all assignees |

Both daily arrays arrive oldest first, with one point per UTC day. Plot `date` against `count`, keep zeroes and use `dateRange` for the displayed bounds. Treat date-only labels as calendar dates to avoid shifting them by one day during local formatting.

For the doughnut, sum the three counts for the center total. If the sum is zero, show an empty state and skip percentage calculations. In the example, five tasks are done across the workspace and one is assigned to the current user. Both figures are correct.

### My tasks

Show up to **20 unfinished tasks** assigned to the signed-in user. Preserve the server order in a scrollable list. Overdue tasks come first, followed by upcoming deadlines and tasks without a deadline. For equal deadlines, newer tasks appear first.

- Use `workspaceId` and `id` to open the correct task.
- Status is `TODO` or `IN_PROGRESS`. Priority is `LOW`, `MEDIUM`, `HIGH` or `URGENT`.
- Display a null `dueDate` as “No deadline”. Format timestamp values in the user's local time.

### Recent activity

Show up to **10 events** across the selected workspaces, newest first. Use the full activity `id` as the list key. Use `occurredAt` for relative time.

| Type | Display example | Navigation |
|---|---|---|
| `TASK_CREATED` | Ali created “Review dashboard filters” in Backend | Open the task using `workspaceId` and `taskId` |
| `MEMBER_JOINED` | Rida joined Backend | Open the workspace. Both task fields are null. |

The actor ID and name can be null. Use “Someone” when the name is unavailable. Render names and titles as plain text. The feed reflects existing tasks and memberships, so deleted tasks and removed memberships disappear. It does not preserve an audit history.

## 2. GET — Export the dashboard

```http
GET /dashboard/export?workspaceId=5&range=custom&from=2026-12-17&to=2026-12-18
```

Send the same applied parameters as the visible dashboard. Request the response as a file or Blob. On success, download it using the filename from `Content-Disposition` when available. On failure, show the error and skip the download.

```http
Content-Type: text/csv; charset=utf-8
Content-Disposition: attachment; filename="nexa-dashboard-2026-12-17-2026-12-18.csv"
Cache-Control: no-store
```

The UTF-8 CSV includes filter metadata, summary counts, task status counts, both daily series, My tasks and Recent activity. The last two sections retain their 20-task and 10-event limits. The server queries fresh data at export time, so a recent change can appear in the file before the screen refreshes.

## REST errors

| Status | Meaning | Frontend action |
|---|---|---|
| 400 | Invalid workspace ID, range or dates. The controller uses `INVALID_DASHBOARD_PARAMS`. | Keep the selection visible and let the user correct it. |
| 401 | Authentication required | Use the existing session refresh or sign-in flow. |
| 404 | Selected workspace was deleted, is inaccessible or does not exist | Clear its data, refresh the workspace list and reload All workspaces once. For a failed export, let the user choose again. |
| 500 | Server error | Show a retry action. Preserve the last successful view only if it still matches the active filters and access is valid. |

An account with no workspaces can still load All workspaces successfully. Expect zero counts, zero-filled daily arrays and empty lists. Display “No workspaces yet” instead of a percentage based on zero members.

## 3. Socket.IO — Real-time updates

| Direction | Event | Payload | Action |
|---|---|---|---|
| Server → Client | `dashboard:invalidate` | None | Refetch the dashboard with the current filters. |
| Socket lifecycle | `connect` | None | Refresh after connection or reconnection to recover missed updates. |

Reuse the socket provided by `SocketProvider`. The server delivers invalidations through personal rooms. No dashboard subscription, workspace chat join or acknowledgement is required.

Task changes, workspace changes, membership changes, new workspace messages and online/offline transitions can trigger a refresh. The event carries no workspace ID or updated counts. A change in another accessible workspace may therefore leave the selected view unchanged.

## 4. Lifecycle and edge cases

1. Register listeners when the dashboard mounts and fetch the initial view immediately, even if the socket is disconnected.
2. Group invalidations arriving within 300 ms into one refresh. If a request is already running, queue one follow-up refresh so the last change is included.
3. When filters change, cancel or ignore older requests. A slow response for workspace A must never replace workspace B.
4. Refresh about once a minute while the page is visible and when returning to it. Deadlines can pass and UTC dates can change without a socket event.
5. On unmount, clear timers and remove only the dashboard's listeners. Leave the shared socket connected for other features.