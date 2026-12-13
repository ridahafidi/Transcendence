export function workspaceRoom(workspaceId: string): string {
  return `workspace:${workspaceId}`;
}

export function userRoom(userId: string): string {
  return `user:${userId}`;
}