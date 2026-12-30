import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import next from 'next';
import { Server, type Socket } from 'socket.io';
import { DreamRoom } from './lib/dream';
import { isGame, Room, RoomManager } from './lib/game';
import type { BaseRoom } from './lib/room';
import { SpyRoom } from './lib/spy';
import type { Ack } from './lib/types';
import { TeaRoom } from './lib/tea';
import { WordRoom } from './lib/word';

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
    const photo = /^\/photo\/(\w+)\/([\w-]+)\.jpg$/.exec(req.url ?? '');
    if (photo) {
      const data = manager.get(photo[1])?.photoData(photo[2]);
      if (!data) {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=86400, immutable', 'x-content-type-options': 'nosniff' });
      res.end(data);
      return;
    }
    handle(req, res);
  });
  const io = new Server(httpServer);

  const broadcast = (room: BaseRoom) => {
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

    const enter = (room: BaseRoom, playerId: string, name: string, photo: unknown, ack: unknown) => {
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
      } else if (photo !== undefined) room.setPhoto(playerId, photo); // a bad photo never blocks joining
      reply(ack, result);
    };

    socket.on('create', ({ name, playerId, photo, game } = {}, ack) => {
      enter(manager.create(isGame(game) ? game : 'jurgun'), playerId, name, photo, ack);
    });

    socket.on('join', ({ code, name, playerId, photo } = {}, ack) => {
      const room = manager.get(code);
      if (!room) return reply(ack, { ok: false, error: `ไม่พบห้อง "${String(code ?? '').toUpperCase()}"` });
      enter(room, playerId, name, photo, ack);
    });

    const withRoom = (fn: (room: BaseRoom, pid: string) => Ack) => (payload: unknown, ack: unknown) => {
      const room = currentRoom();
      if (!room || !data.playerId) return reply(ack, { ok: false, error: 'คุณยังไม่ได้อยู่ในห้อง' });
      reply(ack, fn(room, data.playerId));
    };

    const withGame = <R extends BaseRoom>(kind: new (...args: never[]) => R, fn: (room: R, pid: string) => Ack) =>
      withRoom((r, id) => (r instanceof kind ? fn(r, id) : { ok: false, error: 'เกมนี้ทำแบบนั้นไม่ได้' }));

    socket.on('settings', (p: object, ack) => withRoom((r, id) => r.updateSettings(id, p ?? {}))(p, ack));
    socket.on('start', (_p, ack) => withRoom((r, id) => r.start(id))(_p, ack));
    socket.on('advance', (_p, ack) => withRoom((r, id) => r.advance(id))(_p, ack));
    socket.on('answer', (p: { text?: string }, ack) => withGame(Room, (r, id) => r.submitAnswer(id, p?.text ?? ''))(p, ack));
    socket.on('vote', (p: { optionId?: string }, ack) => withRoom((r, id) => r.vote(id, String(p?.optionId ?? '')))(p, ack));
    socket.on('ready', (_p, ack) => withGame(SpyRoom, (r, id) => r.toggleReady(id))(_p, ack));
    socket.on('next', (p: { turn?: number }, ack) => withGame(SpyRoom, (r, id) => r.nextAsker(id, Number(p?.turn)))(p, ack));
    socket.on('guess', (p: { place?: string }, ack) => withGame(SpyRoom, (r, id) => r.guess(id, String(p?.place ?? '')))(p, ack));
    socket.on('tell', (p: { card?: number; clue?: string }, ack) => withGame(DreamRoom, (r, id) => r.tell(id, Number(p?.card), String(p?.clue ?? '')))(p, ack));
    socket.on('pick', (p: { card?: number }, ack) => withGame(DreamRoom, (r, id) => r.pick(id, Number(p?.card)))(p, ack));
    socket.on('claim', (p: { targetId?: string }, ack) => withGame(WordRoom, (r, id) => r.claim(id, String(p?.targetId ?? '')))(p, ack));
    socket.on('judge', (p: { targetId?: string; claimId?: number; yes?: boolean }, ack) =>
      withGame(WordRoom, (r, id) => r.judge(id, String(p?.targetId ?? ''), Number(p?.claimId), p?.yes === true))(p, ack),
    );
    socket.on('go', (_p, ack) => withGame(TeaRoom, (r, id) => r.go(id))(_p, ack));
    socket.on('solve', (p: { wordNo?: number; got?: boolean }, ack) => withGame(TeaRoom, (r, id) => r.solve(id, Number(p?.wordNo), p?.got === true))(p, ack));
    socket.on('topic', (_p, ack) => withGame(WordRoom, (r, id) => r.newTopic(id))(_p, ack));
    socket.on('card', (p: { card?: string }, ack) => withGame(Room, (r, id) => r.playCard(id, String(p?.card ?? '')))(p, ack));
    socket.on('react', (p: { optionId?: string; emoji?: string }, ack) =>
      withGame(Room, (r, id) => r.react(id, String(p?.optionId ?? ''), String(p?.emoji ?? '')))(p, ack),
    );
    socket.on('photo', (p: { photo?: string }, ack) => withRoom((r, id) => r.setPhoto(id, p?.photo))(p, ack));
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
