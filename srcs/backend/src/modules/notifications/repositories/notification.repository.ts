import { pool } from "@/config/database";
import type { Notification } from "@/modules/notifications/types/notification.types";

export async function getNotificationsByUserId(
  userId: string,
  limit: number,
  before?: string,
  unreadOnly: boolean = false,
): Promise<Notification[]> {
  const values: (string | number)[] = [userId];

  let query = `
        SELECT
            id::TEXT AS id,
            user_id::TEXT AS "userId",
            type,
            entity_type AS "entityType",
            entity_id::TEXT AS "entityId",
            message,
            is_read AS "isRead",
            created_at AS "createdAt"
        FROM notifications
        WHERE user_id = $1
    `;

  if (before !== undefined) {
    values.push(before);

    query += ` AND id < $${values.length} `; // values.length is the index of the last element in the values array, which is the "before" parameter
  }

  if (unreadOnly) {
    query += `
            AND is_read = FALSE
        `;
  }

  values.push(limit + 1);

  query += `
        ORDER BY id DESC
        LIMIT $${values.length}
    `;

  const result = await pool.query< 
    Omit<Notification, "createdAt"> & {
      createdAt: Date;
    }
  >(query, values);

  return result.rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function getUnreadNotificationsCount(
    userId: string,
): Promise<number> {
    const result = await pool.query<{ count: number }>(
        `
        SELECT COUNT(*)::INT AS count
        FROM notifications
        WHERE user_id = $1
            AND is_read = FALSE
        `,
        [userId],
    );

    return result.rows[0].count;
}

export async function markNotificationAsRead(
    notificationId: string,
    userId: string,
): Promise<boolean> {
    const result = await pool.query(
        `
        UPDATE notifications
        SET is_read = TRUE
        WHERE id = $1
            AND user_id = $2
        `,
        [notificationId, userId],
    );

    return (result.rowCount ?? 0) > 0;
}

export async function markAllNotificationsAsRead(
    userId: string,
): Promise<number> {
    const result = await pool.query(
        `
        UPDATE notifications
        SET is_read = TRUE
        WHERE user_id = $1
            AND is_read = FALSE
        `,
        [userId],
    );

    return result.rowCount ?? 0;
}

export async function deleteNotification(
    notificationId: string,
    userId: string,
): Promise<boolean> {
    const result = await pool.query(
        `
        DELETE FROM notifications
        WHERE id = $1
            AND user_id = $2
        `,
        [notificationId, userId],
    );

    return (result.rowCount ?? 0) > 0;
}