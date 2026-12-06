import type {CreateFriendshipData, Friendship, FriendshipRequest, FriendshipUser} from '@/modules/friendships/repositories/friendship.repository';
import {updateFriendshipStatus, findFriendshipBetweenUsers, createFriendshipRequest, findFriendshipById, deleteFriendship, findUserFriends, findIncomingFriendRequests, findOutgoingFriendRequests} from '@/modules/friendships/repositories/friendship.repository';
import { AppError }  from '@repo/shared/errors/app-error';

export async function sendFriendRequest(data: CreateFriendshipData): Promise<Friendship | null> {

    if (data.requesterId === data.adresseId) {
        throw new AppError('Cannot send a friend request to yourself.', 400);
    }

    const friendship = await findFriendshipBetweenUsers(data.requesterId, data.adresseId);

    if (!friendship) {
        return await createFriendshipRequest(data);
    }

    if (friendship.status === 'ACCEPTED') {
        throw new AppError('Friendship already exists between these users.', 409);
    }

    if (friendship.status === 'PENDING') {

        if (friendship.requester_id === data.adresseId) {
            const updatedFriendship = await updateFriendshipStatus(friendship.id, 'ACCEPTED');

            if (!updatedFriendship) {
                throw new AppError('Failed to autoaccept the friend request.', 500);
            }

            return updatedFriendship;
        }

        throw new AppError('Friend request already sent.', 409);
    }
    return friendship;
}

export async function acceptFriendRequest(friendshipId: string, userId: string): Promise<Friendship | null> {

    const friendship = await findFriendshipById(friendshipId);
    
    if (!friendship) {
        throw new AppError('Friend request not found.', 404);
    }
    if(friendship.status !== 'PENDING') {
        throw new AppError('Friend request is not pending.', 409);
    }
    if (friendship.adresse_id !== userId) {
        throw new AppError('You are not authorized to accept this friend request.', 403);
    }
    const updatedFriendship = await updateFriendshipStatus(friendshipId, 'ACCEPTED');

    if (!updatedFriendship) {
        throw new AppError('Failed to accept the friend request.', 500);
    }
    
    return updatedFriendship;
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