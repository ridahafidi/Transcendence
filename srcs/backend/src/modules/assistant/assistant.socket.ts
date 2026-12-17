import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { verifyAccessToken } from '@/modules/auth/services/jwt.service';
import { pool } from '@/config/database';

interface AssistantMessagePayload {
  message: string;
  workspaceId?: string | null;
}

interface AssistantMessageSuccess {
  ok: true;
  reply: string;
  toolsUsed: string[];
}

interface AssistantMessageFailure {
  ok: false;
  error: string;
}

type AssistantMessageResponse = AssistantMessageSuccess | AssistantMessageFailure;
type Acknowledge = (response: AssistantMessageResponse) => void;

interface ClientToServerEvents {
  'assistant:message': (payload: unknown, acknowledge: Acknowledge) => void;
}

type ServerToClientEvents = Record<never, never>
type InterServerEvents = Record<never, never>

interface AssistantSocketData {
  userId: string;
  accessToken: string;
  processing: boolean;
}

type AssistantSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  AssistantSocketData
>;

interface AssistantApiResponse {
  reply?: unknown;
  tools_used?: unknown;
}

const assistantUrl = (process.env.ASSISTANT_INTERNAL_URL).replace(/\/+$/, '');
const configuredTimeoutMs = Number(process.env.ASSISTANT_TIMEOUT_MS ?? 120_000);
const assistantTimeoutMs = Number.isFinite(configuredTimeoutMs)
  ? Math.max(1_000, configuredTimeoutMs)
  : 120_000;

function readCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;

  for (const item of cookieHeader.split(';')) {
    const separator = item.indexOf('=');
    if (separator < 0 || item.slice(0, separator).trim() !== name) continue;

    try {
      return decodeURIComponent(item.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }

  return undefined;
}

function parsePayload(input: unknown):
  | { ok: true; message: string; workspaceId: string | null }
  | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Invalid message payload.' };
  }

  const payload = input as Partial<AssistantMessagePayload>;
  const message = typeof payload.message === 'string' ? payload.message.trim() : '';

  if (!message || message.length > 4_000) {
    return { ok: false, error: 'Message must contain between 1 and 4000 characters.' };
  }

  if (payload.workspaceId == null || payload.workspaceId === '') {
    return { ok: true, message, workspaceId: null };
  }

  if (
    typeof payload.workspaceId !== 'string' ||
    !/^[1-9]\d*$/.test(payload.workspaceId) ||
    !Number.isSafeInteger(Number(payload.workspaceId))
  ) {
    return { ok: false, error: 'Invalid workspace.' };
  }

  return { ok: true, message, workspaceId: payload.workspaceId };
}

function positiveSafeInteger(value: string): number | null {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

async function handleAssistantMessage(
  socket: AssistantSocket,
  input: unknown,
  acknowledge: Acknowledge,
): Promise<void> {
  if (typeof acknowledge !== 'function') return;

  const payload = parsePayload(input);
  if (!payload.ok) {
    acknowledge({ ok: false, error: payload.error });
    return;
  }

  if (socket.data.processing) {
    acknowledge({ ok: false, error: 'Please wait for the current response to finish.' });
    return;
  }

  // Set this before the first await so concurrent messages cannot race through.
  socket.data.processing = true;

  try {
    try {
      await verifyAccessToken(socket.data.accessToken);
    } catch {
      acknowledge({ ok: false, error: 'Your session has expired. Please reconnect.' });
      socket.disconnect(true);
      return;
    }

    const userId = positiveSafeInteger(socket.data.userId);
    const workspaceId = payload.workspaceId
      ? positiveSafeInteger(payload.workspaceId)
      : null;

    if (userId === null || (payload.workspaceId !== null && workspaceId === null)) {
      acknowledge({ ok: false, error: 'Your account or workspace identifier is invalid.' });
      return;
    }

    if (workspaceId !== null) {
      const membership = await pool.query(
        `SELECT 1 FROM workspace_members WHERE workspace_id = $1 AND user_id = $2 LIMIT 1`,
        [workspaceId, userId],
      );

      if (membership.rows.length === 0) {
        acknowledge({ ok: false, error: 'You do not have access to this workspace.' });
        return;
      }
    }

    const response = await fetch(`${assistantUrl}/chat`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `access_token=${encodeURIComponent(socket.data.accessToken)}`,
      },
      body: JSON.stringify({
        user_id: userId,
        workspace_id: workspaceId,
        message: payload.message,
      }),
      signal: AbortSignal.timeout(assistantTimeoutMs),
    });

    if (!response.ok) {
      console.error(`Assistant service returned HTTP ${response.status}.`);
      acknowledge({ ok: false, error: 'The assistant could not process your message. Please try again.' });
      return;
    }

    const result = await response.json() as AssistantApiResponse;
    if (typeof result.reply !== 'string' || !result.reply.trim()) {
      throw new Error('Assistant service returned an invalid response.');
    }

    acknowledge({
      ok: true,
      reply: result.reply,
      toolsUsed: Array.isArray(result.tools_used)
        ? result.tools_used.filter((tool): tool is string => typeof tool === 'string')
        : [],
    });
  } catch (error) {
    console.error('Assistant socket request failed:', error);
    acknowledge({ ok: false, error: 'Unable to reach the assistant. Please try again.' });
  } finally {
    socket.data.processing = false;
  }
}

export function attachAssistantSocket(httpServer: HttpServer): Server {
  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    AssistantSocketData
  >(httpServer, {
    path: '/socket.io',
    maxHttpBufferSize: 64 * 1024,
  });

  io.use(async (socket, next) => {
    try {
      const token = readCookie(socket.handshake.headers.cookie, 'access_token');
      if (!token) throw new Error('Missing access token');

      const claims = await verifyAccessToken(token);
      if (!claims.sub || positiveSafeInteger(claims.sub) === null) {
        throw new Error('Invalid user identifier');
      }

      socket.data.userId = claims.sub;
      socket.data.accessToken = token;
      socket.data.processing = false;
      next();
    } catch {
      next(new Error('Authentication required'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('assistant:message', (payload, acknowledge) => {
      void handleAssistantMessage(socket, payload, acknowledge);
    });
  });

  return io;
}
