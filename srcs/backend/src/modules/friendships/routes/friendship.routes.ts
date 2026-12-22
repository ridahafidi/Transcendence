import { Router } from 'express';
import { authenticate } from '@/modules/auth/middlewares/authenticate';
import { sendFriendRequestController } from '@/modules/friendships/controllers/send-friend-request.controller';
import { cancelFriendRequestController } from '@/modules/friendships/controllers/cancel-friend-request.controller';
import { getOutgoingFriendRequestsController } from '@/modules/friendships/controllers/get-outgoing-friend-request.controller';
import { getIncomingFriendRequestsController } from '@/modules/friendships/controllers/get-incoming-friend-request.controller';
import { getFriendsController } from '@/modules/friendships/controllers/get-friends-request.controller';
import { acceptFriendRequestController } from '../controllers/accept-friend-request.controller';
import { rejectFriendRequestController } from '../controllers/reject-friend-request.controller';
import { removeFriendController } from '../controllers/remove-friend-request.controller';

const friendshipRouter = Router();

friendshipRouter.use(authenticate);

friendshipRouter.post('/', sendFriendRequestController);

friendshipRouter.patch('/accept', acceptFriendRequestController);
friendshipRouter.delete('/reject', rejectFriendRequestController);
friendshipRouter.delete('/cancel', cancelFriendRequestController);

friendshipRouter.delete('/remove', removeFriendController);

friendshipRouter.get('/requests/outgoing', getOutgoingFriendRequestsController);
friendshipRouter.get('/requests/incoming', getIncomingFriendRequestsController);
friendshipRouter.get('/friends', getFriendsController);

export default friendshipRouter;