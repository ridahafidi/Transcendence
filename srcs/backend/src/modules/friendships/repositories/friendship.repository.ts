import {pool} from '@/config/database';
import type { PoolClient } from 'pg';

export interface Friendship{
    id: string;
    requester_id: string;
    adresse_id: string;
    status: 'PENDING' | 'ACCEPTED';
    created_at: Date;
    updated_at: Date;
}

export interface CreateFriendshipData {
    requesterId: string;
    adresseId: string;
}

export interface FriendshipUser {
    id: string;
    username: string;
    display_name: string | null;
    avatar_file_id: string | null;
}

export interface FriendshipRequest extends FriendshipUser {
    friendship_id: string;
}

export async function findFriendshipBetweenUsers(
    userId: string,
    otherUserId: string,
    client?: PoolClient,
): Promise<Friendship | null> {
    const db = client ?? pool;

    const result = await db.query<Friendship>(
        `
        SELECT
            id::TEXT AS id,
            requester_id,
            adresse_id,
            status,
            created_at,
            updated_at
        FROM friendships
        WHERE (requester_id = $1 AND adresse_id = $2)
           OR (requester_id = $2 AND adresse_id = $1)
        LIMIT 1
        FOR UPDATE
        `,
        [userId, otherUserId]
    );

    return result.rows[0] || null;
}

export async function createFriendshipRequest(
    data: CreateFriendshipData,
    client?: PoolClient,
): Promise<Friendship | null> {
    const db = client ?? pool;

    const result = await db.query<Friendship>(
        `
        INSERT INTO friendships (
            requester_id,
            adresse_id,
            status
        )
        VALUES ($1, $2, $3)
        RETURNING
            id::TEXT AS id,
            requester_id,
            adresse_id,
            status,
            created_at,
            updated_at
        `,
        [data.requesterId, data.adresseId, 'PENDING']
    );

    return result.rows[0] || null;
}


export async function findFriendshipById(
    friendshipId: string,
    client?: PoolClient,
): Promise<Friendship | null> {
    const db = client ?? pool;

    const result = await db.query<Friendship>(
        `
        SELECT
            id::TEXT AS id,
            requester_id,
            adresse_id,
            status,
            created_at,
            updated_at
        FROM friendships
        WHERE id = $1
        FOR UPDATE
        `,
        [friendshipId]
    );

    return result.rows[0] || null;
}

export async function updateFriendshipStatus(
    friendshipId: string,
    acceptingUserId: string,
    client: PoolClient,
): Promise<Friendship | null> {
    const result = await client.query<Friendship>(
        `
        UPDATE friendships
        SET status = 'ACCEPTED',
            updated_at = NOW()
        WHERE id = $1
          AND adresse_id = $2
          AND status = 'PENDING'
        RETURNING
            id::TEXT AS id,
            requester_id,
            adresse_id,
            status,
            created_at,
            updated_at
        `,
        [friendshipId, acceptingUserId]
    );

    return result.rows[0] || null;
}


export async function deleteFriendship(friendshipId: string): Promise<boolean> {
    const result = await pool.query(
        `DELETE FROM friendships
        WHERE id = $1`,
        [friendshipId]
    );
    if (result.rowCount === 0) {
        return false; // Friendship not found, return false
    }
    return true; // Friendship deleted successfully, return true
}

export async function findUserFriends(userId: string): Promise<FriendshipUser[]> {
    const result = await pool.query<FriendshipUser>(
        `SELECT u.id, u.username, u.display_name, u.avatar_file_id
        FROM friendships f
        JOIN users u ON (f.requester_id = u.id OR f.adresse_id = u.id)
        WHERE (f.requester_id = $1 OR f.adresse_id = $1) AND f.status = 'ACCEPTED' AND u.id != $1`,
        [userId]
    );
    return result.rows;
}

export async function findIncomingFriendRequests(userId: string): Promise<FriendshipRequest[]> {

    const result = await pool.query<FriendshipRequest>(
        `SELECT u.id, u.username, u.display_name, u.avatar_file_id, f.id as friendship_id
        FROM friendships f
        JOIN users u ON f.requester_id = u.id
        WHERE f.adresse_id = $1 AND f.status = 'PENDING'
        ORDER BY f.created_at DESC`,
        [userId]
    );
    return result.rows;

}

export async function findOutgoingFriendRequests(userId: string): Promise<FriendshipRequest[]> {

    const result = await pool.query<FriendshipRequest>(
        `SELECT u.id, u.username, u.display_name, u.avatar_file_id, f.id as friendship_id
        FROM friendships f
        JOIN users u ON f.adresse_id = u.id
        WHERE f.requester_id = $1 AND f.status = 'PENDING'
        ORDER BY f.created_at DESC`,
        [userId]
    );
    return result.rows;

}

export async function findAcceptedFriendIds(
  userId: string,
): Promise<string[]> {
  const result = await pool.query<{ id: string }>(
    `
    SELECT
      CASE
        WHEN requester_id = $1::BIGINT
          THEN adresse_id
        ELSE requester_id
      END::TEXT AS id

    FROM friendships

    WHERE status = 'ACCEPTED'
      AND (
        requester_id = $1::BIGINT
        OR adresse_id = $1::BIGINT
      )
    `,
    [userId],
  );

  return result.rows.map((row) => row.id);
}

export async function findFriendshipUserById(
    userId: string,
    client: PoolClient,
): Promise<{ id: string; username: string } | null> {
    const result = await client.query<{ id: string; username: string }>(
        `
        SELECT id::TEXT AS id, username
        FROM users
        WHERE id = $1
        `,
        [userId]
    );

    return result.rows[0] || null;
}