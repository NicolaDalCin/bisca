import cors from 'cors';
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import { ClientToServerEvents, ServerToClientEvents } from '@bisca/shared';
import { RoomManager } from './rooms/RoomManager';

export function createBiscaServer() {
  const app = express();
  app.use(cors({ origin: '*' }));
  app.use(express.json());

  const httpServer = http.createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    pingInterval: 15000,
    pingTimeout: 25000,
  });

  const roomManager = new RoomManager(io);

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'bisca-online-server',
      activeRooms: roomManager.getActiveRoomCount(),
      timestamp: Date.now(),
    });
  });

  io.on('connection', (socket) => {
    roomManager.registerSocket(socket);
  });

  return { app, httpServer, io, roomManager };
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 4000);
  const { httpServer } = createBiscaServer();
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`[Bisca Online Server] listening on http://0.0.0.0:${port}`);
  });
}
