import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { verifyAccessToken } from '@/modules/auth/services/jwt.service';
import { getMemberRole } from '@/modules/workspace/repositories/members.repository';
import { askAssistant } from '@/modules/assistant/assistant.service';

const MAX_MESSAGE_LENGTH = 4000;
const TOKEN_SAFETY_MARGIN_MS = 60_000;

interface AssistantMessage {
    id: string;
    text: string;
    workspaceId: string | null;
}

function readCookie(header: string | undefined, name: string): string | null {
    if (!header) return null;
    for (const part of header.split(';')) {
        const [key, ...rest] = part.trim().split('=');
        if (key !== name) continue;
        try {
            return decodeURIComponent(rest.join('='));
        } catch {
            return null;
        }
    }
    return null;
}

function parseMessage(payload: unknown): AssistantMessage | null {
    if (typeof payload !== 'object' || payload === null) return null;
    const { id, text, workspaceId } = payload as Record<string, unknown>;

    if (typeof id !== 'string' || id.length === 0 || id.length > 100) return null;
    if (typeof text !== 'string') return null;
    const trimmed = text.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_MESSAGE_LENGTH) return null;
    if (workspaceId !== undefined && workspaceId !== null &&
        (typeof workspaceId !== 'string' || !/^\d{1,18}$/.test(workspaceId))) return null;

    return { id, text: trimmed, workspaceId: typeof workspaceId === 'string' ? workspaceId : null };
}

export function createSocketServer(httpServer: HttpServer): Server {
    const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
        .split(',').map((origin) => origin.trim()).filter(Boolean);

    const io = new Server(httpServer, {
        allowRequest: (req, callback) => {
            const origin = req.headers.origin;
            callback(null, allowedOrigins.length === 0 || !origin || allowedOrigins.includes(origin));
        },
    });

    io.use(async (socket, next) => {
        try {
            const token = readCookie(socket.handshake.headers.cookie, 'access_token');
            if (!token) return next(new Error('AUTH_REQUIRED'));

            const payload = await verifyAccessToken(token);
            socket.data.userId = String(payload.sub);
            socket.data.token = token;
            socket.data.expiresAt = (payload.exp ?? 0) * 1000;
            next();
        } catch {
            next(new Error('AUTH_REQUIRED'));
        }
    });

    io.on('connection', (socket) => {
        const msUntilDrop = socket.data.expiresAt - TOKEN_SAFETY_MARGIN_MS - Date.now();
        const expiryTimer = setTimeout(() => socket.disconnect(true), Math.max(msUntilDrop, 0));
        socket.on('disconnect', () => clearTimeout(expiryTimer));

        let busy = false;

        socket.on('assistant:message', async (payload: unknown) => {
            const request = parseMessage(payload);
            if (!request) {
                socket.emit('assistant:error', { id: null, message: 'Invalid message.' });
                return;
            }
            if (busy) {
                socket.emit('assistant:error', { id: request.id, message: 'Please wait for the previous answer.' });
                return;
            }

            busy = true;
            try {
                if (request.workspaceId !== null) {
                    const role = await getMemberRole(request.workspaceId, socket.data.userId);
                    if (!role) {
                        socket.emit('assistant:error', { id: request.id, message: 'You are not a member of this workspace.' });
                        return;
                    }
                }

                socket.emit('assistant:typing', { id: request.id });
                const result = await askAssistant({
                    userId: socket.data.userId,
                    workspaceId: request.workspaceId,
                    message: request.text,
                    accessToken: socket.data.token,
                });
                socket.emit('assistant:reply', { id: request.id, text: result.reply, toolsUsed: result.toolsUsed });
            } catch (error) {
                console.error('Assistant request failed:', error);
                socket.emit('assistant:error', { id: request.id, message: 'The assistant could not answer. Please try again.' });
            } finally {
                busy = false;
            }
        });
    });

    return io;
}
