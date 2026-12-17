import { pool } from "@/config/database";

import type {
  Notification,
} from "@/modules/notification/types/notification.types";

interface NotificationRow
  extends Omit<Notification, "createdAt"> {
  createdAt: Date;
}

export async function getNotificationsByUserId(
  userId: string,
  limit: number,
  before: string | undefined,
  unreadOnly: boolean,
): Promise<Notification[]> {
  const values: (string | number)[] = [userId]; // 

  const conditions: string[] = [
    "n.user_id = $1",
  ];

  if (before !== undefined) {
    values.push(before);

    conditions.push(
      `n.id < $${values.length}`,
    );
  }

  if (unreadOnly) {
    conditions.push("n.is_read = FALSE");
  }

  values.push(limit);

  const query = `
    SELECT
      n.id::TEXT AS id,
      n.type,
      n.entity_type AS "entityType",
      n.entity_id::TEXT AS "entityId",
      n.message,
      n.is_read AS "isRead",
      n.created_at AS "createdAt"

    FROM notifications n

    WHERE ${conditions.join(" AND ")}

    ORDER BY n.id DESC

    LIMIT $${values.length}
  `;

  const { rows } = await pool.query<NotificationRow>(
    query,
    values,
  );

  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }));
}