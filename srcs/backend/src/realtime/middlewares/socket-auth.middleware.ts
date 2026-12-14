import { parseCookie } from "cookie"; 

import { verifyAccessToken } from
  "@/modules/auth/services/jwt.service";

import type { AppSocket } from
  "@/realtime/socket.types";

import { pool } from "@/config/database";

export async function socketAuthenticate(
  socket: AppSocket,
  next: (err?: Error) => void,
) {
  try {
    const cookies = parseCookie(
      socket.handshake.headers.cookie ?? "",
    );

    const token = cookies.access_token;

    if (!token) {
      return next(new Error("UNAUTHORIZED"));
    }

    const payload = await verifyAccessToken(token);

    if (!payload.sub || !payload.exp) {
      return next(new Error("UNAUTHORIZED"));
    }

    if (payload.exp * 1000 <= Date.now()) {
      return next(new Error("UNAUTHORIZED"));
    }

    const result = await pool.query(
      `
        SELECT id
        FROM users
        WHERE id = $1
          AND is_active = TRUE
      `,
      [payload.sub],
    );

    if (result.rowCount === 0) {
      return next(new Error("UNAUTHORIZED"));
    }

    socket.data.userId = payload.sub;
    socket.data.expiresAt = payload.exp * 1000;

    next();
  } catch {
    next(new Error("UNAUTHORIZED"));
  }
}