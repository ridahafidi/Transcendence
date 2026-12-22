import type {CreateFriendshipData, Friendship, FriendshipRequest, FriendshipUser} from '@/modules/friendships/repositories/friendship.repository';
import {
    updateFriendshipStatus,
    findFriendshipBetweenUsers,
    createFriendshipRequest,
    findFriendshipById,
    deleteFriendship,
    findUserFriends,
    findIncomingFriendRequests,
    findOutgoingFriendRequests,
    findFriendshipUserById,
} from '@/modules/friendships/repositories/friendship.repository';
import { AppError } from '@/errors/app-error';
import { pool } from '@/config/database';
import { createNotification } from '@/modules/notifications/services/notification.service';
import { emitNewNotification } from '@/realtime/emitters/notification.emitter';
import type { Notification } from '@/modules/notifications/types/notification.types';

function isUniqueViolation(error: unknown): boolean {
    return (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        typeof error.code === 'string' &&
        error.code === '23505'
    );
}

export async function sendFriendRequest(data: CreateFriendshipData): Promise<Friendship | null> {
    if (data.requesterId === data.adresseId) {
        throw new AppError('Cannot send a friend request to yourself.', 400);
    }

    const client = await pool.connect();
    let result: Friendship | null = null;
    let notification: Notification | null = null;

    try {
        await client.query('BEGIN');

        const friendship = await findFriendshipBetweenUsers(
            data.requesterId,
            data.adresseId,
            client
        );

        if (!friendship) {
            result = await createFriendshipRequest(data, client);

            if (!result) {
                throw new AppError('Failed to create the friend request.', 500);
            }

            const requester = await findFriendshipUserById(data.requesterId, client);

            if (!requester) {
                throw new AppError('Requester not found.', 404);
            }

            notification = await createNotification({
                userId: data.adresseId,
                actorId: data.requesterId,
                type: 'FRIEND_REQUEST',
                entityType: 'FRIENDSHIP',
                entityId: result.id,
                message: `${requester.username} sent you a friend request.`,
            }, client);
        } else if (friendship.status === 'ACCEPTED') {
            throw new AppError('Friendship already exists between these users.', 409);
        } else if (friendship.status === 'PENDING') {
            if (friendship.requester_id === data.adresseId) {
                result = await updateFriendshipStatus(
                    friendship.id,
                    data.requesterId,
                    client
                );

                if (!result) {
                    throw new AppError('Failed to autoaccept the friend request.', 500);
                }

                const acceptingUser = await findFriendshipUserById(data.requesterId, client);

                if (!acceptingUser) {
                    throw new AppError('Accepting user not found.', 404);
                }

                notification = await createNotification({
                    userId: friendship.requester_id,
                    actorId: data.requesterId,
                    type: 'FRIEND_REQUEST_ACCEPTED',
                    entityType: 'FRIENDSHIP',
                    entityId: result.id,
                    message: `${acceptingUser.username} accepted your friend request.`,
                }, client);
            } else {
                throw new AppError('Friend request already sent.', 409);
            }
        } else {
            result = friendship;
        }

        await client.query('COMMIT');
    } catch (error) {
    try {
        await client.query('ROLLBACK');
    } catch (rollbackError) {
        console.error('Failed to rollback friendship transaction:', rollbackError);
    }
    if (isUniqueViolation(error)) {
        throw new AppError('Friend request already exists.', 409);
    }
        throw error;
    } finally {
        client.release();
    }

    emitNewNotification(notification);
    return result;
}

export async function acceptFriendRequest(
    friendshipId: string,
    userId: string
): Promise<Friendship | null> {
    const client = await pool.connect();
    let result: Friendship | null = null;
    let notification: Notification | null = null;

    try {
        await client.query('BEGIN');

        const friendship = await findFriendshipById(friendshipId, client);

        if (!friendship) {
            throw new AppError('Friend request not found.', 404);
        }

        if (friendship.status !== 'PENDING') {
            throw new AppError('Friend request is not pending.', 409);
        }

        if (friendship.adresse_id !== userId) {
            throw new AppError('You are not authorized to accept this friend request.', 403);
        }

        result = await updateFriendshipStatus(friendshipId, userId, client);

        if (!result) {
            throw new AppError('Failed to accept the friend request.', 500);
        }

        const acceptingUser = await findFriendshipUserById(userId, client);

        if (!acceptingUser) {
            throw new AppError('Accepting user not found.', 404);
        }

        notification = await createNotification({
            userId: friendship.requester_id,
            actorId: userId,
            type: 'FRIEND_REQUEST_ACCEPTED',
            entityType: 'FRIENDSHIP',
            entityId: result.id,
            message: `${acceptingUser.username} accepted your friend request.`,
        }, client);

        await client.query('COMMIT');
    } catch (error) {
    try {
        await client.query('ROLLBACK');
    } catch (rollbackError) {
        console.error('Failed to rollback friendship transaction:', rollbackError);
    }
    if (isUniqueViolation(error)) {
        throw new AppError('Friend request already exists.', 409);
    }
        throw error;
    } finally {
        client.release();
    }

    emitNewNotification(notification);
    return result;
}
export async function rejectFriendRequest(friendshipId: string, userId: string): Promise<void> {

    const friendship = await findFriendshipById(friendshipId);

    if (!friendship) {
        throw new AppError('Friend request not found.', 404);
    }
    if(friendship.status !== 'PENDING') {
        throw new AppError('Friend request is not pending.', 409);
    }
    if (friendship.adresse_id !== userId) {
        throw new AppError('You are not authorized to reject this friend request.', 403);
    }

    const deleted = await deleteFriendship(friendshipId);
    
    if (!deleted) {
        throw new AppError('Failed to reject the friend request.', 500);
    }
}


export async function cancelFriendRequest(friendshipId: string, userId: string): Promise<void> {

    const friendship = await findFriendshipById(friendshipId);

    if (!friendship) {
        throw new AppError('Friend request not found.', 404);
    }
    if(friendship.status !== 'PENDING') {
        throw new AppError('Friend request is not pending.', 409);
    }
    if (friendship.requester_id !== userId) {
        throw new AppError('You are not authorized to cancel this friend request.', 403);
    }

    const deleted = await deleteFriendship(friendshipId);

    if (!deleted) {
        throw new AppError('Failed to cancel the friend request.', 500);
    }
}

export async function removeFriend(friendshipId: string, userId: string): Promise<void> {

    const friendship = await findFriendshipById(friendshipId);

    if (!friendship) {
        throw new AppError('Friendship not found.', 404);
    }
    if(friendship.status !== 'ACCEPTED') {
        throw new AppError('Friendship is not accepted.', 409);
    }
    if (friendship.requester_id !== userId && friendship.adresse_id !== userId) {
        throw new AppError('You are not authorized to remove this friend.', 403);
    }
    
    const deleted = await deleteFriendship(friendshipId);

    if (!deleted) {
        throw new AppError('Failed to remove the friend.', 500);
    }
}



export async function getUserFriends(userId: string): Promise<FriendshipUser[]> {
    const friends = await findUserFriends(userId);

    return friends;
}


export async function getIncomingFriendRequests(userId: string): Promise<FriendshipRequest[]> {
    const friendRequests = await findIncomingFriendRequests(userId);

    return friendRequests;
}

export async function getOutgoingFriendRequests(userId: string): Promise<FriendshipRequest[]> {
    const friendRequests = await findOutgoingFriendRequests(userId);

    return friendRequests;
}

