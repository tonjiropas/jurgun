import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import next from 'next';
import { Server, type Socket } from 'socket.io';
import { RoomManager, type Room } from './lib/game';
import type { Ack, Settings } from './lib/types';

const dev = process.env.NODE_ENV !== 'production';
const port = Number(process.env.PORT) || 3000;

interface SocketData {
  code?: string;
  playerId?: string;
}

async function main() {
  const app = next({ dev, hostname: '0.0.0.0', port });
  const handle = app.getRequestHandler();
  await app.prepare();

  const lanAddresses = () =>
    Object.values(networkInterfaces())
      .flat()
      .filter((n) => n && n.family === 'IPv4' && !n.internal)
      .map((n) => n!.address);

  const httpServer = createServer((req, res) => {
    // lets the lobby build a QR code phones can open when the host is on localhost
    if (req.url === '/lan-info') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ addresses: lanAddresses(), port }));
      return;
    }
    handle(req, res);
  });
  const io = new Server(httpServer);

  const broadcast = (room: Room) => {
    const sockets = io.sockets.adapter.rooms.get(room.code);
    if (!sockets) return;
    for (const sid of sockets) {
      const s = io.sockets.sockets.get(sid) as Socket | undefined;
      const pid = (s?.data as SocketData | undefined)?.playerId;
      if (s && pid) s.emit('state', room.viewFor(pid));
    }
  };

  const manager = new RoomManager(broadcast);

  io.on('connection', (socket) => {
    const data = socket.data as SocketData;
    const reply = (ack: unknown, result: Ack) => typeof ack === 'function' && ack(result);
    const currentRoom = () => (data.code ? manager.get(data.code) : undefined);

    const enter = (room: Room, playerId: string, name: string, ack: unknown) => {
      if (typeof playerId !== 'string' || playerId.length < 8 || playerId.length > 64) {
        return reply(ack, { ok: false, error: 'รหัสผู้เล่นไม่ถูกต้อง' });
      }
      // leaving any previous room on this socket
      if (data.code && data.code !== room.code) {
        socket.leave(data.code);
        manager.get(data.code)?.disconnect(data.playerId!);
      }
      data.code = room.code;
      data.playerId = playerId;
      socket.join(room.code);
      const result = room.join(playerId, name);
      if (!result.ok) {
        socket.leave(room.code);
        data.code = undefined;
        if (room.players.size === 0) manager.rooms.delete(room.code);
      }
      reply(ack, result);
    };

    socket.on('create', ({ name, playerId } = {}, ack) => {
      enter(manager.create(), playerId, name, ack);
    });

    socket.on('join', ({ code, name, playerId } = {}, ack) => {
      const room = manager.get(code);
      if (!room) return reply(ack, { ok: false, error: `ไม่พบห้อง "${String(code ?? '').toUpperCase()}"` });
      enter(room, playerId, name, ack);
    });

    const withRoom = (fn: (room: Room, pid: string) => Ack) => (payload: unknown, ack: unknown) => {
      const room = currentRoom();
      if (!room || !data.playerId) return reply(ack, { ok: false, error: 'คุณยังไม่ได้อยู่ในห้อง' });
      reply(ack, fn(room, data.playerId));
    };

    socket.on('settings', (p: Partial<Settings>, ack) => withRoom((r, id) => r.updateSettings(id, p ?? {}))(p, ack));
    socket.on('start', (_p, ack) => withRoom((r, id) => r.start(id))(_p, ack));
    socket.on('advance', (_p, ack) => withRoom((r, id) => r.advance(id))(_p, ack));
    socket.on('answer', (p: { text?: string }, ack) => withRoom((r, id) => r.submitAnswer(id, p?.text ?? ''))(p, ack));
    socket.on('vote', (p: { optionId?: string }, ack) => withRoom((r, id) => r.vote(id, String(p?.optionId ?? '')))(p, ack));
    socket.on('react', (p: { optionId?: string; emoji?: string }, ack) =>
      withRoom((r, id) => r.react(id, String(p?.optionId ?? ''), String(p?.emoji ?? '')))(p, ack),
    );
    socket.on('kick', (p: { playerId?: string }, ack) => withRoom((r, id) => r.kick(id, String(p?.playerId ?? '')))(p, ack));

    socket.on('leave', (_p, ack) => {
      const room = currentRoom();
      if (room && data.playerId) {
        socket.leave(room.code);
        room.remove(data.playerId);
        if (room.players.size === 0) {
          room.dispose();
          manager.rooms.delete(room.code);
        }
      }
      data.code = undefined;
      reply(ack, { ok: true });
    });

    socket.on('disconnect', () => {
      const room = currentRoom();
      if (!room || !data.playerId) return;
      // another tab of the same player may still be connected
      const stillHere = [...(io.sockets.adapter.rooms.get(room.code) ?? [])].some(
        (sid) => (io.sockets.sockets.get(sid)?.data as SocketData)?.playerId === data.playerId,
      );
      if (!stillHere) room.disconnect(data.playerId);
    });
  });

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`\n  Jurgun is running (${dev ? 'dev' : 'production'})`);
    console.log(`  On this computer:   http://localhost:${port}`);
    for (const nets of Object.values(networkInterfaces())) {
      for (const n of nets ?? []) {
        if (n.family === 'IPv4' && !n.internal) console.log(`  On your Wi-Fi:      http://${n.address}:${port}`);
      }
    }
    console.log('');
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
