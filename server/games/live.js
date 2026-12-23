'use strict';
// Khung chung cho các trò thời gian thực (Rắn Đóm, Đấu Súng Đóm): nhịp máy chủ, tiền vào cửa, ảnh mặt.
// Trò con cần có: static meta, static label, begin(), addPlayer(pid), tickOnce(), snapshot(), syncBody(), finish(), steer().
const TICK = 50; // ms mỗi nhịp
const ENTRY = 30;
const LATE_MS = 15000; // sát giờ thì không nhận thêm người
const FACE_MAX = 15000; // phải nhỏ hơn maxHttpBufferSize trong index.js, quá là bị ngắt kết nối

// Ảnh mặt chỉ nhận JPEG nhỏ dạng data URL; trình duyệt đã cắt và nén sẵn.
function validFace(data) {
  if (typeof data !== 'string' || data.length > FACE_MAX) return false;
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(data)) return false;
  const head = Buffer.from(data.slice(23, 31), 'base64');
  return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
}

class LiveGame {
  constructor(room, rnd = Math.random) {
    this.room = room; this.rnd = rnd; this.phase = 'waiting';
    this.faces = new Map(); // pid -> data URL, chỉ nằm trong bộ nhớ khi phòng còn mở
    this.players = [];
  }

  start() {
    const players = this.room.seats().map((p) => p.id).filter((p) => this.room.coinsOf(p) >= ENTRY);
    if (!players.length) throw new Error(`Cần ít nhất ${ENTRY} xu để vào chơi`);
    this.dispose();
    this.pruneFaces();
    this.players = []; this.pot = 0; this.tickNo = 0;
    this.result = null; this.results = null; this.winner = null;
    this.begin(players);
    this.endAt = Date.now() + this.roundMs;
    this.phase = 'playing';
    this.last = Date.now();
    this.schedule();
  }

  // Hẹn theo mốc nhịp kế tiếp. setInterval mỗi lần trễ ~1ms rồi cộng dồn, gói tin tới lúc sớm lúc muộn cả một nhịp.
  schedule() {
    this.timer = setTimeout(() => { this.loop(); if (this.phase === 'playing' && this.timer) this.schedule(); }, Math.max(1, this.last + TICK - Date.now()));
    if (this.timer.unref) this.timer.unref();
  }

  dispose() { if (this.timer) clearTimeout(this.timer); this.timer = null; }

  payIn(pid) {
    this.room.addCoins(pid, -ENTRY); this.pot += ENTRY;
    this.players.push(pid);
  }

  // Chia hũ cho người thắng; không có người thật nào thắng thì trả lại tiền vào cửa.
  payOut(winners) {
    const get = winners.length ? winners : this.players;
    const share = Math.floor(this.pot / get.length);
    this.results = {};
    for (const p of this.players) {
      const got = get.includes(p) ? share : 0;
      this.room.addCoins(p, got);
      this.results[p] = got - ENTRY;
    }
    this.winner = winners.length === 1 ? winners[0] : null;
  }

  // Người rời phòng thì để máy lái cho tới khi họ quay lại.
  isAuto(pid) {
    if (!pid) return true;
    const m = this.room.member(pid);
    return !m || !m.connected || !!m.autoBot;
  }

  loop() {
    // Hẹn giờ của Node hay trễ vài ms; chạy bù để tốc độ không đổi, nhưng không dồn quá nhiều.
    const now = Date.now();
    let n = Math.floor((now - this.last) / TICK);
    if (n > 5) { this.last = now - 5 * TICK; n = 5; }
    for (; n > 0 && this.phase === 'playing'; n--) {
      this.last += TICK;
      try { this.tickOnce(); } catch (e) { console.error('live game error', e); }
    }
    if (this.phase === 'playing' && now >= this.endAt) {
      this.dispose();
      this.phase = 'ended';
      this.finish();
      this.room.onChange(this.room);
    }
  }

  handle(pid, a) {
    if (a.type !== 'enter') throw new Error('Hành động không hợp lệ');
    if (this.phase !== 'playing') throw new Error('Ván chưa bắt đầu');
    if (this.players.includes(pid)) throw new Error('Bạn đang chơi rồi');
    if (this.endAt - Date.now() < LATE_MS) throw new Error('Sắp hết giờ, chờ ván sau nhé');
    if (this.room.coinsOf(pid) < ENTRY) throw new Error(`Cần ít nhất ${ENTRY} xu để vào chơi`);
    const m = this.room.member(pid);
    if (!m) throw new Error('Không ở trong phòng');
    if (!m.seat && this.room.seats().length >= this.constructor.meta.maxPlayers) throw new Error('Hết chỗ ngồi');
    m.seat = true;
    this.addPlayer(pid);
    this.room.log(`${m.name} vào sân ${this.constructor.meta.icon}`);
  }

  setFace(pid, data) {
    if (data === null) { this.faces.delete(pid); return; }
    if (!validFace(data)) throw new Error('Ảnh không hợp lệ, thử ảnh khác nhé');
    this.faces.set(pid, data);
  }
  pruneFaces() { for (const p of this.faces.keys()) if (!this.room.member(p)) this.faces.delete(p); }

  timeLeft() { return Math.max(0, this.endAt - Date.now()); }

  // Gửi đủ một lần cho người mới vào hoặc vừa rớt mạng.
  sync() {
    this.pruneFaces();
    const out = { phase: this.phase, faces: Object.fromEntries(this.faces) };
    return this.phase === 'playing' ? Object.assign(out, { t: this.tickNo, l: this.timeLeft() }, this.syncBody()) : out;
  }

  view() {
    const base = { phase: this.phase, entry: ENTRY, roundMs: this.roundMs };
    if (this.phase === 'waiting') return base;
    return { ...base, players: this.players, pot: this.pot, result: this.result, results: this.results, winner: this.winner };
  }
}

module.exports = { LiveGame, validFace, TICK, ENTRY };
