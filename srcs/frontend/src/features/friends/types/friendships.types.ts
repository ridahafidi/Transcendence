export type FriendshipStatus = 'PENDING' | 'ACCEPTED'

export interface FriendshipRecord {
  id: string
  requesterId: string
  addresseeId: string
  status: FriendshipStatus
  createdAt?: string
  updatedAt?: string
}

export interface FriendUser {
  id: string
  username: string
  displayName: string | null
  avatarFileId: string | null
  badgeColor: string | null
  friendshipId: string | null
}

export interface FriendRequestItem {
  id: string
  username: string
  displayName: string | null
  avatarFileId: string | null
  badgeColor: string | null
  friendshipId: string
}

export interface UserLookupProfile {
  id: string
  username: string
  displayName: string | null
  globalRole: string
  createdAt: string
  badgeColor: string
  bio: string | null
  avatarFileId: string | null
}

export interface SendFriendRequestResult {
  message: string
  friendship: FriendshipRecord
  autoAccepted: boolean
}
