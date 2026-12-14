import { pool } from "@/config/database";
import type {
  DirectChatAccess,
  DirectMessage,
} from "@/modules/direct-chat/types/direct-chat.types";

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
export async function getDirectChatAccess(
  userId: string,
  friendId: string,
): Promise<DirectChatAccess | null> {
  const result = await pool.query<DirectChatAccess>(
    `
    SELECT
      f.id::TEXT AS "friendshipId",
      c.id::TEXT AS "conversationId"

    FROM friendships f

    LEFT JOIN conversations c
      ON c.friendship_id = f.id
      AND c.type = 'DIRECT'

    WHERE f.status = 'ACCEPTED'
      AND (
        (
          f.requester_id = $1::BIGINT
          AND f.adresse_id = $2::BIGINT
        )
        OR
        (
          f.requester_id = $2::BIGINT
          AND f.adresse_id = $1::BIGINT
        )
      )
    `,
    [userId, friendId],
  );

  return result.rows[0] ?? null;
}
export async function getDirectMessages(
  conversationId: string,
  userId: string,
  friendId: string,
  limit: number,
  before?: string,
): Promise<DirectMessage[]> {
  const result = await pool.query<DirectMessage>(
    `
    SELECT
      m.id::TEXT AS id,
      m.conversation_id::TEXT AS "conversationId",
      m.content,

      JSON_BUILD_OBJECT(
        'id', u.id::TEXT,
        'username', u.username,
        'displayName', u.display_name,
        'badgeColor', u.badge_color
      ) AS sender,

      m.created_at AS "createdAt"

    FROM messages m

    JOIN users u
      ON u.id = m.sender_id

    JOIN conversations c
      ON c.id = m.conversation_id

    JOIN friendships f
      ON f.id = c.friendship_id

    WHERE m.conversation_id = $1::BIGINT
      AND c.type = 'DIRECT'
      AND f.status = 'ACCEPTED'
      AND (
        (
          f.requester_id = $2::BIGINT
          AND f.adresse_id = $3::BIGINT
        )
        OR
        (
          f.requester_id = $3::BIGINT
          AND f.adresse_id = $2::BIGINT
        )
      )
      AND (
        $5::BIGINT IS NULL
        OR m.id < $5::BIGINT
      )

    ORDER BY m.id DESC
    LIMIT $4
    `,
    [conversationId, userId, friendId, limit, before ?? null],
  );

  return result.rows.map((row) => ({
    ...row,
    createdAt: new Date(row.createdAt).toISOString(),
  }));
}
