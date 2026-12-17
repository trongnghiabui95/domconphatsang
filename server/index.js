'use strict';
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { Room, GAMES, cleanName } = require('./rooms');
const STICKERS = ['sang', 'bzz', 'tatden', 'lixi', 'ganh', 'chay', 'hoa', 'non', 'tinhtu', 'emgi', 'songgio', 'bacphan', 'thienly'];

function createServer() {
  const app = express();
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.get('/healthz', (_req, res) => res.send('ok'));

  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: false } });
  const rooms = new Map();

  const newCode = () => {
    let code;
    do { code = String(Math.floor(1000 + Math.random() * 9000)); } while (rooms.has(code));
    return code;
  };

  const broadcastLobby = () => {
    const list = [...rooms.values()].filter((r) => r.humans().length).map((r) => r.summary());
    io.to('lobby').emit('rooms', list);
  };

  const pushRoom = (room) => {
    for (const s of io.sockets.adapter.rooms.get(`room:${room.code}`) || []) {
      const sock = io.sockets.sockets.get(s);
      if (sock) sock.emit('state', room.viewFor(sock.data.pid));
    }
    broadcastLobby();
  };

  const cleanup = (room) => {
    if (!room.humans().length) {
      setTimeout(() => {
        if (rooms.get(room.code) === room && !room.humans().length) {
          room.dispose(); rooms.delete(room.code); broadcastLobby();
        }
      }, 60_000).unref();
    }
  };

  io.on('connection', (socket) => {
    const pid = String(socket.handshake.auth?.pid || '').slice(0, 40);
    if (!/^[\w-]{8,40}$/.test(pid)) { socket.disconnect(true); return; }
    socket.data.pid = pid;
    socket.join('lobby');
    socket.emit('games', Object.values(GAMES).map((G) => G.meta));
    broadcastLobby();

    const leaveCurrent = () => {
      const code = socket.data.room;
      if (!code) return;
      socket.leave(`room:${code}`);
      socket.data.room = null;
      const room = rooms.get(code);
      if (!room) return;
      // Người này có thể còn tab khác trong phòng.
      const still = [...(io.sockets.adapter.rooms.get(`room:${code}`) || [])].some((s) => io.sockets.sockets.get(s)?.data.pid === pid);
      if (!still) room.leave(pid);
      pushRoom(room);
      cleanup(room);
    };

    // Mọi lệnh trả lời qua callback {ok, error}.
    const handler = (fn) => (payload, cb) => {
      const reply = typeof cb === 'function' ? cb : () => {};
      try {
        const out = fn(payload || {});
        reply({ ok: true, ...(out || {}) });
      } catch (e) {
        reply({ ok: false, error: e.message || 'Lỗi' });
      }
    };

    const currentRoom = () => {
      const room = rooms.get(socket.data.room);
      if (!room) throw new Error('Bạn chưa vào phòng');
      return room;
    };

    socket.on('create', handler(({ gameId, name, avatar }) => {
      if (!GAMES[gameId]) throw new Error('Trò chơi không tồn tại');
      leaveCurrent();
      const code = newCode();
      const room = new Room(code, gameId, pushRoom);
      rooms.set(code, room);
      room.join(pid, cleanName(name), String(avatar || '').slice(0, 8));
      socket.join(`room:${code}`);
      socket.data.room = code;
      pushRoom(room);
      return { code };
    }));

    socket.on('join', handler(({ code, name, avatar, watch }) => {
      const room = rooms.get(String(code || '').trim());
      if (!room) throw new Error('Không tìm thấy phòng này');
      if (socket.data.room !== room.code) leaveCurrent();
      room.join(pid, cleanName(name), String(avatar || '').slice(0, 8), !!watch);
      socket.join(`room:${room.code}`);
      socket.data.room = room.code;
      pushRoom(room);
      return { code: room.code };
    }));

    socket.on('leave', handler(() => { leaveCurrent(); }));

    const roomCmd = (fn) => handler((p) => { const room = currentRoom(); const out = fn(room, p); pushRoom(room); return out; });
    socket.on('start', roomCmd((room) => room.start(pid)));
    socket.on('action', roomCmd((room, p) => room.action(pid, p)));
    socket.on('addBot', roomCmd((room) => room.addBot(pid)));
    socket.on('kick', roomCmd((room, p) => {
      room.kick(pid, String(p.pid));
      for (const s of io.sockets.adapter.rooms.get(`room:${room.code}`) || []) {
        const sock = io.sockets.sockets.get(s);
        if (sock && sock.data.pid === String(p.pid)) { sock.leave(`room:${room.code}`); sock.data.room = null; sock.emit('kicked'); }
      }
    }));
    socket.on('seat', roomCmd((room) => room.toggleSeat(pid)));
    socket.on('refill', roomCmd((room) => room.refill(pid)));
    socket.on('chat', roomCmd((room, p) => {
      const text = String(p.text || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 200);
      if (!text) return;
      room.pushChat({ pid, name: room.nameOf(pid), text });
    }));
    socket.on('sticker', roomCmd((room, p) => {
      if (!STICKERS.includes(p.id)) throw new Error('Không có sticker này');
      room.pushChat({ pid, name: room.nameOf(pid), sticker: p.id });
    }));
    socket.on('react', handler(({ emoji }) => {
      const room = currentRoom();
      const allowed = ['🧧', '🌸', '🎆', '🔥', '😂', '👏', '✨', '🐉'];
      if (!allowed.includes(emoji)) throw new Error('Không hỗ trợ');
      io.to(`room:${room.code}`).emit('react', { emoji, name: room.nameOf(pid) });
    }));

    socket.on('disconnect', leaveCurrent);
  });

  return { app, server, io, rooms };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createServer().server.listen(port, () => console.log(`🎆 Đóm Con Phát Sáng chạy ở http://localhost:${port}`));
}

module.exports = { createServer };
