import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import { refreshSession } from '@/lib/api';
import type { ClientToServerEvents, ServerToClientEvents } from './socket.types';

export type AppClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export const socket: AppClientSocket = io({ autoConnect: false });
const MAX_CONSECUTIVE_RENEWALS = 3;

let renewals = 0;

let renewing = false;

async function renewSessionAndReconnect(): Promise<void> {
    if (renewing || renewals >= MAX_CONSECUTIVE_RENEWALS) return;
    renewing = true;
    renewals += 1;
    try {
        await refreshSession();
        socket.connect();
    } catch {
        // Leave the socket disconnected if session refresh fails.
    } finally {
        renewing = false;
    }
}

socket.on('connect', () => {
    renewals = 0;
});

socket.on('connect_error', (error) => {
    if (error.message === 'AUTH_REQUIRED') void renewSessionAndReconnect();
});

socket.on('disconnect', (reason) => {
    if (reason === 'io server disconnect') void renewSessionAndReconnect();
});
