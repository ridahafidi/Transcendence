import { pool } from "@/config/database";
import type { DirectConversation } from "@/modules/direct-chat/types/direct-chat.types";

export async function getConversationsByUserId(
  userId: string,
): Promise<DirectConversation[]> {
  const result = await pool.query<DirectConversation>(
    `
    SELECT
      c.id::TEXT AS id,

      JSON_BUILD_OBJECT(
        'id', u.id::TEXT,
        'username', u.username,
        'displayName', u.display_name,
        'badgeColor', u.badge_color,
        'avatarFileId', u.avatar_file_id::TEXT
      ) AS friend,

      JSON_BUILD_OBJECT(
        'id', lm.id::TEXT,
        'content', lm.content,
        'senderId', lm.sender_id::TEXT,
        'createdAt', lm.created_at
      ) AS "lastMessage"

    FROM conversations c

    JOIN friendships f
      ON f.id = c.friendship_id

    JOIN users u
      ON u.id = CASE
        WHEN f.requester_id = $1::BIGINT
          THEN f.adresse_id
        ELSE f.requester_id
      END

    JOIN LATERAL (
      SELECT
        m.id,
        m.content,
        m.sender_id,
        m.created_at
      FROM messages m
      WHERE m.conversation_id = c.id
      ORDER BY m.id DESC
      LIMIT 1
    ) lm ON TRUE

    WHERE c.type = 'DIRECT'
      AND f.status = 'ACCEPTED'
      AND (
        f.requester_id = $1::BIGINT
        OR f.adresse_id = $1::BIGINT
      )

    ORDER BY lm.id DESC
    `,
    [userId],
  );

  return result.rows.map((row) => ({
    ...row,
    lastMessage: {
      ...row.lastMessage,
      createdAt: new Date(row.lastMessage.createdAt).toISOString(),
    },
  }));
}
