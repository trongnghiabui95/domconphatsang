'use strict';
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { Room, GAMES, cleanName } = require('./rooms');
const { LiveGame } = require('./games/live');
const { SIZE: CARO_SIZE } = require('./games/caro');
const MAX_ROOMS = 400;
// Bàn cờ tướng cố định có cao thủ máy ngồi sẵn; mã không đổi nên link mời luôn dùng được.
const MASTER = { code: '8888', name: 'NghiaBT', avatar: '🐉' };

// Mã phiên bản của giao diện: băm nội dung thư mục public. Lên bản mới là mã đổi.
const PUBLIC = path.join(__dirname, '..', 'public');
const VERSION = (() => {
  const h = crypto.createHash('sha256');
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) walk(p); else h.update(path.relative(PUBLIC, p)).update(fs.readFileSync(p));
    }
  };
  walk(PUBLIC);
  return h.digest('hex').slice(0, 12);
})();

// Trình duyệt giữ một mã bí mật (key); người khác chỉ thấy pid = băm của key,
// nên biết pid cũng không mạo danh được.
const pidOf = (key) => 'p' + crypto.createHash('sha256').update(String(key)).digest('base64url').slice(0, 20);

// Giới hạn tốc độ đơn giản theo từng kết nối (token bucket).
function bucket(rate, burst) {
  let tokens = burst, last = Date.now();
  return () => {
    const now = Date.now();
    tokens = Math.min(burst, tokens + ((now - last) / 1000) * rate);
    last = now;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}
const CHEERS = ['👏', '🔥', '😂', '😱', '🤔', '💀', '❤️', '😴'];
// Bàn cờ cho khán giả ping và cổ vũ: [số hàng, số cột]
const BOARDS = { cotuong: [10, 9], cothu: [9, 7], caro: [CARO_SIZE, CARO_SIZE] };
const STICKERS = ['sang', 'bzz', 'tatden', 'lixi', 'ganh', 'chay', 'hoa', 'non', 'tinhtu', 'emgi', 'songgio', 'bacphan', 'thienly'];

function createServer({ master = false } = {}) {
  const app = express();
  app.get('/js/version.js', (_req, res) => res.set('Cache-Control', 'no-store').type('js').send(`window.APP_VERSION = '${VERSION}';`));
  app.use(express.static(PUBLIC));
  app.get('/healthz', (_req, res) => res.send('ok'));

  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: false }, maxHttpBufferSize: 16e3 });
  const rooms = new Map();
  const refreshed = new Map(); // mã trình duyệt -> số lần đã nhắc tải lại; tối đa 3 để không bao giờ lặp mãi

  const newCode = () => {
    if (rooms.size >= MAX_ROOMS) throw new Error('Sân chơi đang quá đông, thử lại sau ít phút nhé');
    for (let i = 0; i < 200; i++) {
      const code = String(Math.floor(1000 + Math.random() * 9000));
      if (!rooms.has(code)) return code;
    }
    throw new Error('Chưa tìm được mã phòng trống, thử lại nhé');
  };

  const lobbyList = () => [...rooms.values()].filter((r) => r.masterId || r.humans().length).map((r) => r.summary());
  // Gom các lần cập nhật sảnh sát nhau thành một lần gửi.
  let lobbyTimer = null;
  const broadcastLobby = () => {
    if (lobbyTimer) return;
    lobbyTimer = setTimeout(() => { lobbyTimer = null; io.to('lobby').emit('rooms', lobbyList()); }, 150);
    if (lobbyTimer.unref) lobbyTimer.unref();
  };

  const pushRoom = (room) => {
    for (const s of io.sockets.adapter.rooms.get(`room:${room.code}`) || []) {
      const sock = io.sockets.sockets.get(s);
      if (sock) sock.emit('state', room.viewFor(sock.data.pid));
    }
    broadcastLobby();
  };

  const openMaster = () => {
    const room = new Room(MASTER.code, 'cotuong', pushRoom);
    room.stream = (ev, data) => io.to(`room:${MASTER.code}`).emit(ev, data);
    room.seatMaster(MASTER.name, MASTER.avatar);
    rooms.set(MASTER.code, room);
  };
  if (master) openMaster();

  // Phòng không còn ai: đóng sau 1 phút (hoặc sau khi hết thời gian giữ ghế cho người rớt mạng).
  const cleanup = (room) => {
    if (room.humans().length) return;
    const ms = room.dropTimers.size ? Room.HOLD_MS + 5_000 : 60_000;
    setTimeout(() => {
      if (rooms.get(room.code) !== room || room.humans().length) return;
      if (room.dropTimers.size && ms < Room.HOLD_MS) return cleanup(room);
      room.dispose(); rooms.delete(room.code);
      if (room.masterId) openMaster(); // bàn cao thủ: dọn sạch rồi chờ người mới
      broadcastLobby();
    }, ms).unref();
  };

  io.on('connection', (socket) => {
    const key = String(socket.handshake.auth?.key || '');
    if (!/^[\w-]{16,64}$/.test(key)) { socket.emit('reload'); socket.disconnect(true); return; }
    // Tab mở từ trước khi lên bản mới: giao diện cũ không hiểu dữ liệu mới, nên cho tải lại.
    if (socket.handshake.auth.v !== VERSION && (refreshed.get(key) || 0) < 3) {
      if (refreshed.size > 5000) refreshed.clear();
      refreshed.set(key, (refreshed.get(key) || 0) + 1);
      socket.emit('reload');
    }
    const pid = pidOf(key);
    socket.data.pid = pid;
    socket.join('lobby');
    socket.emit('hello', { pid });
    socket.emit('games', Object.values(GAMES).map((G) => G.meta));
    socket.emit('rooms', lobbyList());

    const allow = { cmd: bucket(15, 30), chat: bucket(1.5, 5), create: bucket(0.1, 4) };

    const leaveCurrent = (dropped = false) => {
      const code = socket.data.room;
      if (!code) return;
      socket.leave(`room:${code}`);
      socket.data.room = null;
      if (!dropped) { socket.join('lobby'); socket.emit('rooms', lobbyList()); }
      const room = rooms.get(code);
      if (!room) return;
      // Người này có thể còn tab khác trong phòng.
      const still = [...(io.sockets.adapter.rooms.get(`room:${code}`) || [])].some((s) => io.sockets.sockets.get(s)?.data.pid === pid);
      if (!still) { if (dropped) room.drop(pid); else room.leave(pid); }
      pushRoom(room);
      cleanup(room);
    };

    const enter = (room) => {
      socket.join(`room:${room.code}`);
      socket.leave('lobby'); // đang trong phòng thì không cần danh sách bàn
      socket.data.room = room.code;
    };

    // Mọi lệnh trả lời qua callback {ok, error}.
    const handler = (fn, kind = 'cmd') => (payload, cb) => {
      const reply = typeof cb === 'function' ? cb : () => {};
      if (!allow.cmd() || (kind !== 'cmd' && !allow[kind]())) { reply({ ok: false, error: 'Từ từ thôi, chậm lại chút nhé' }); return; }
      try {
        const out = fn(payload && typeof payload === 'object' ? payload : {});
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
      if (typeof gameId !== 'string' || !Object.hasOwn(GAMES, gameId)) throw new Error('Trò chơi không tồn tại');
      const code = newCode();
      leaveCurrent();
      const room = new Room(code, gameId, pushRoom);
      room.stream = (ev, data) => io.to(`room:${code}`).emit(ev, data);
      rooms.set(code, room);
      room.join(pid, cleanName(name), String(avatar || '').slice(0, 8));
      enter(room);
      pushRoom(room);
      return { code, rid: room.rid };
    }, 'create'));

    socket.on('join', handler(({ code, name, avatar, watch, rid }) => {
      const room = rooms.get(String(code || '').trim());
      // rid khác nghĩa là máy chủ đã khởi động lại và mã này giờ là bàn khác.
      if (!room || (rid && rid !== room.rid && !room.masterId)) throw new Error('Bàn cũ đã đóng (máy chủ vừa khởi động lại), mời chọn bàn khác nhé');
      if (socket.data.room !== room.code) leaveCurrent();
      room.join(pid, cleanName(name), String(avatar || '').slice(0, 8), !!watch);
      enter(room);
      pushRoom(room);
      return { code: room.code, rid: room.rid };
    }));

    socket.on('leave', handler(() => { leaveCurrent(); }));

    const roomCmd = (fn, kind) => handler((p) => { const room = currentRoom(); const out = fn(room, p); pushRoom(room); return out; }, kind);
    socket.on('start', roomCmd((room) => room.start(pid)));
    socket.on('action', roomCmd((room, p) => room.action(pid, p)));
    socket.on('addBot', roomCmd((room) => room.addBot(pid)));
    socket.on('kick', roomCmd((room, p) => {
      room.kick(pid, String(p.pid));
      for (const s of io.sockets.adapter.rooms.get(`room:${room.code}`) || []) {
        const sock = io.sockets.sockets.get(s);
        if (sock && sock.data.pid === String(p.pid)) { sock.leave(`room:${room.code}`); sock.data.room = null; sock.join('lobby'); sock.emit('kicked'); }
      }
    }));
    socket.on('color', roomCmd((room) => room.changeColor(pid)));
    socket.on('seat', roomCmd((room) => room.toggleSeat(pid)));
    socket.on('refill', roomCmd((room) => room.refill(pid)));
    socket.on('chat', roomCmd((room, p) => {
      const text = String(p.text || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 200);
      if (!text) return;
      room.pushChat({ pid, name: room.nameOf(pid), text }, p.re);
    }, 'chat'));
    socket.on('sticker', roomCmd((room, p) => {
      if (!STICKERS.includes(p.id)) throw new Error('Không có sticker này');
      room.pushChat({ pid, name: room.nameOf(pid), sticker: p.id }, p.re);
    }, 'chat'));
    socket.on('feel', roomCmd((room, p) => room.feel(pid, p.id, p.emoji)));
    socket.on('react', handler(({ emoji }) => {
      const room = currentRoom();
      const allowed = ['🎄', '🎅', '❄️', '🎁', '🧧', '🌸', '🎆', '🔥', '😂', '👏', '✨', '🐉'];
      if (!allowed.includes(emoji)) throw new Error('Không hỗ trợ');
      io.to(`room:${room.code}`).emit('react', { emoji, name: room.nameOf(pid) });
    }, 'chat'));

    // Khán giả tương tác lên bàn cờ (cờ tướng, cờ thú, caro): thả cảm xúc ở nước vừa đi hoặc ping một ô.
    // Người đang ngồi bàn thì không, và chỉ phát thoáng qua, không lưu.
    const allowCheer = bucket(2, 5);
    const fromCrowd = (ev, data) => {
      const room = currentRoom(), m = room.member(pid);
      if (!BOARDS[room.gameId]) throw new Error('Trò này chưa có cổ vũ trên bàn');
      if (!m || m.seat) throw new Error('Chỉ khán giả mới tương tác lên bàn cờ được');
      if (!allowCheer()) throw new Error('Từ từ thôi, để người ta còn nghĩ cờ');
      io.to(`room:${room.code}`).emit(ev, { ...data, name: m.name, color: room.colors.get(pid) });
    };
    socket.on('cheer', handler(({ emoji }) => {
      if (!CHEERS.includes(emoji)) throw new Error('Không có cảm xúc này');
      fromCrowd('cheer', { emoji });
    }));
    socket.on('boardPing', handler(({ r, c }) => {
      const [rows, cols] = BOARDS[currentRoom().gameId] || [0, 0];
      if (rows && !(Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < rows && c >= 0 && c < cols)) throw new Error('Ô này không có trên bàn');
      fromCrowd('boardPing', { r, c });
    }));

    // Trò thời gian thực (live.js): lái, đồng bộ và ảnh mặt. Không gọi pushRoom vì lệnh tới liên tục.
    const liveGame = () => {
      const room = currentRoom();
      if (!(room.game instanceof LiveGame)) throw new Error('Trò này không dùng được lệnh đó');
      return room.game;
    };
    // Lái tối đa 20 lệnh mỗi giây nên có hạn mức riêng, không ăn vào hạn mức lệnh thường.
    const allowSteer = bucket(25, 50);
    socket.on('steer', (p, cb) => {
      if (allowSteer() && p && typeof p === 'object') { try { liveGame().steer(pid, p); } catch { /* vừa rời phòng */ } }
      if (typeof cb === 'function') cb({ ok: true });
    });
    socket.on('liveSync', handler(() => liveGame().sync()));
    let faceAt = 0;
    socket.on('face', handler(({ data }) => {
      const game = liveGame();
      if (Date.now() - faceAt < 700) throw new Error('Đổi ảnh nhanh quá, chờ chút nhé');
      faceAt = Date.now();
      game.setFace(pid, data ?? null);
      io.to(`room:${socket.data.room}`).emit('face', { pid, data: data ?? null });
    }));

    socket.on('disconnect', () => {
      try { leaveCurrent(true); } catch (e) { console.error('disconnect error', e); }
    });
  });

  return { app, server, io, rooms };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createServer({ master: true }).server.listen(port, () => console.log(`🎆 Đóm Con Phát Sáng chạy ở http://localhost:${port}`));
}

module.exports = { createServer, pidOf, VERSION, MASTER };
