import { createServer } from 'node:http';
import app from '@/app';
import { attachAssistantSocket } from '@/modules/assistant/assistant.socket';

const PORT = Number(process.env.PORT ?? 3000);
const httpServer = createServer(app);

attachAssistantSocket(httpServer);

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Backend listening on port ${PORT}`);
});
