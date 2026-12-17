import { createServer } from "node:http";

import app from "./app";
import { initializeSocket } from "@/realtime/socket";

const PORT = Number(process.env.PORT ?? 3000);
const httpServer = createServer(app);

const httpServer = createServer(app);

initializeSocket(httpServer);

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`HTTP server listening on port ${PORT}`);
  console.log("Socket.IO initialized");
});
