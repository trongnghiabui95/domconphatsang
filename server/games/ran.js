'use strict';
// Rắn Đóm: cả phòng cùng bò trên một sân, ăn đốm sáng để dài ra, đâm đầu vào thân rắn khác là tắt đèn.
// Trò này chạy theo thời gian thực: máy chủ tính 20 nhịp mỗi giây và phát thẳng cho cả phòng qua room.stream().
const Core = require('../../public/js/ran-core');
const { TICK, WORLD, START_MASS, BOOST_MIN, radius, bodyLen, wrap, step, pushTrail } = Core;

const ENTRY = 30;
const ROUND_MS = Number(process.env.RAN_ROUND_MS) || 180000;
const RESPAWN = 3000 / TICK;
const SHIELD = 2000 / TICK;
const FOOD = 320;
const MAX_FOOD = 1100;
const MIN_SNAKES = 8; // thiếu người thì thả thêm rắn hoang cho sân đông vui
const LATE_MS = 15000; // sát giờ thì không nhận thêm người
const FACE_MAX = 15000; // phải nhỏ hơn maxHttpBufferSize trong index.js, quá là bị ngắt kết nối
const COLORS = 12;
const WILD = ['Rắn Hổ Mang', 'Rắn Lục', 'Rắn Nước', 'Rắn Ri Cá', 'Rắn Bông Súng', 'Rắn Ráo', 'Rắn Cạp Nong', 'Rắn Mối'];
// Rắn hoang có mặt riêng, ván nào cũng góp mặt. Đổi tên ở đây, đổi ảnh thì thay file trong public/.
const STAR = { name: 'Bạn Đóm', face: 'img/ran/ban.jpg' };
const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;

// Ảnh mặt chỉ nhận JPEG nhỏ dạng data URL; trình duyệt đã cắt và nén sẵn.
function validFace(data) {
  if (typeof data !== 'string' || data.length > FACE_MAX) return false;
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(data)) return false;
  const head = Buffer.from(data.slice(23, 31), 'base64');
  return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
}

class Ran {
  static meta = { id: 'ran', name: 'Rắn Đóm', minPlayers: 1, maxPlayers: 10, bots: false, icon: '🐍' };
  constructor(room, rnd = Math.random) {
    this.room = room; this.rnd = rnd; this.phase = 'waiting';
    this.faces = new Map(); // pid -> data URL, chỉ nằm trong bộ nhớ khi phòng còn mở
    this.snakes = []; this.players = [];
  }

  start() {
    const players = this.room.seats().map((p) => p.id).filter((p) => this.room.coinsOf(p) >= ENTRY);
    if (!players.length) throw new Error(`Cần ít nhất ${ENTRY} xu để vào chơi`);
    this.dispose();
    this.pruneFaces();
    this.players = []; this.pot = 0;
    this.snakes = []; this.food = new Map(); this.foodId = 0;
    this.tickNo = 0; this.result = null; this.results = null; this.winner = null;
    this.clearEvents();
    for (const p of players) this.addPlayer(p);
    this.addSnake(null, STAR.name, STAR.face);
    for (let i = 0; this.snakes.length < MIN_SNAKES; i++) this.addSnake(null, WILD[i % WILD.length]);
    while (this.food.size < FOOD) this.scatterFood();
    this.clearEvents();
    this.endAt = Date.now() + ROUND_MS;
    this.phase = 'playing';
    this.room.log(`Rắn Đóm bắt đầu! ${Math.round(ROUND_MS / 1000)} giây, hũ ${this.pot} xu, ai dài nhất thì ăn.`);
    this.last = Date.now();
    this.timer = setInterval(() => this.loop(), TICK);
    if (this.timer.unref) this.timer.unref();
  }

  dispose() { if (this.timer) clearInterval(this.timer); this.timer = null; }

  clearEvents() { this.ev = { add: [], del: [], born: [], dead: [], fresh: [] }; }

  addPlayer(pid) {
    this.room.addCoins(pid, -ENTRY); this.pot += ENTRY;
    this.players.push(pid);
    return this.addSnake(pid, this.room.nameOf(pid));
  }

  addSnake(pid, name, face) {
    const s = { i: this.snakes.length, pid, name, face, color: this.snakes.length % COLORS, kills: 0, best: START_MASS, alive: false, trail: [] };
    this.snakes.push(s);
    this.spawn(s);
    this.ev.fresh.push(this.describe(s));
    return s;
  }

  spawn(s) {
    // Thử vài chỗ, chọn chỗ xa rắn khác nhất.
    let best = null;
    for (let k = 0; k < 12; k++) {
      const a = this.rnd() * Math.PI * 2, d = Math.sqrt(this.rnd()) * WORLD * 0.75;
      const x = Math.cos(a) * d, y = Math.sin(a) * d;
      let near = Infinity;
      for (const o of this.snakes) if (o.alive) near = Math.min(near, Math.hypot(o.x - x, o.y - y));
      if (!best || near > best.near) best = { x, y, near };
    }
    s.x = best.x; s.y = best.y;
    s.a = s.target = Math.atan2(-s.y, -s.x) + (this.rnd() - 0.5);
    s.m = s.pid ? START_MASS : START_MASS + this.rnd() * 40;
    s.best = Math.max(s.best, s.m);
    s.boost = false; s.alive = true; s.shield = SHIELD;
    s.trail = [];
    // Thân xếp sẵn sau đầu để vừa ra đã có hình con rắn.
    const n = Math.ceil(bodyLen(s.m) / 8);
    for (let k = n; k >= 0; k--) s.trail.push(r1(s.x - Math.cos(s.a) * k * 8), r1(s.y - Math.sin(s.a) * k * 8));
    this.ev.born.push([s.i, r1(s.x), r1(s.y), r3(s.a), r1(s.m)]);
  }

  addFood(x, y, v, color) {
    if (this.food.size >= MAX_FOOD) return;
    const d = Math.hypot(x, y), lim = WORLD - 12;
    if (d > lim) { x *= lim / d; y *= lim / d; }
    const f = { id: ++this.foodId, x: Math.round(x), y: Math.round(y), v: r1(v), c: color };
    this.food.set(f.id, f);
    this.ev.add.push([f.id, f.x, f.y, f.v, f.c]);
  }

  scatterFood() {
    const a = this.rnd() * Math.PI * 2, d = Math.sqrt(this.rnd()) * (WORLD - 30);
    this.addFood(Math.cos(a) * d, Math.sin(a) * d, this.rnd() < 0.12 ? 3 : 1, Math.floor(this.rnd() * COLORS));
  }

  // Người rời phòng thì để máy lái cho tới khi họ quay lại.
  isAuto(s) {
    if (!s.pid) return true;
    const m = this.room.member(s.pid);
    return !m || !m.connected || !!m.autoBot;
  }

  loop() {
    // Hẹn giờ của Node hay trễ vài ms; chạy bù để tốc độ rắn không đổi, nhưng không dồn quá nhiều.
    const now = Date.now();
    let n = Math.floor((now - this.last) / TICK);
    if (n > 5) { this.last = now - 5 * TICK; n = 5; }
    for (; n > 0 && this.phase === 'playing'; n--) {
      this.last += TICK;
      try { this.tickOnce(); } catch (e) { console.error('ran error', e); }
    }
    if (this.phase === 'playing' && now >= this.endAt) { this.finish(); this.room.onChange(this.room); }
  }

  tickOnce() {
    this.tickNo += 1;
    for (const s of this.snakes) {
      if (!s.alive) { if (this.tickNo >= s.backAt) this.spawn(s); continue; }
      if (s.shield > 0) s.shield -= 1;
      if ((this.tickNo + s.i) % 3 === 0 && this.isAuto(s)) this.think(s);
      const fast = s.boost && s.m > BOOST_MIN;
      step(s, s.target, s.boost);
      if (fast) {
        s.m -= 0.35;
        if (this.tickNo % 4 === 0) this.addFood(s.trail[0], s.trail[1], 1, s.color);
      }
      pushTrail(s.trail, s.x, s.y, bodyLen(s.m));
      this.eat(s);
      s.best = Math.max(s.best, s.m);
    }
    this.collide();
    for (let k = 0; k < 4 && this.food.size < FOOD; k++) this.scatterFood();
    this.room.stream('ran', this.snapshot());
    this.clearEvents();
  }

  eat(s) {
    const reach = radius(s.m) * 1.5 + 8;
    for (const f of this.food.values()) {
      const dx = f.x - s.x, dy = f.y - s.y;
      if (dx * dx + dy * dy < reach * reach) {
        this.food.delete(f.id);
        s.m += f.v;
        this.ev.del.push(f.id, s.i);
      }
    }
  }

  collide() {
    const hits = new Map();
    for (const s of this.snakes) {
      if (!s.alive) continue;
      const r = radius(s.m);
      if (Math.hypot(s.x, s.y) > WORLD - r * 0.6) { hits.set(s, null); continue; }
      if (s.shield > 0) continue;
      for (const o of this.snakes) {
        if (o === s || !o.alive || o.shield > 0) continue;
        const reach = radius(o.m) * 0.9 + r * 0.6, rr = reach * reach, t = o.trail;
        let hit = false;
        for (let i = t.length - 2; i >= 0; i -= 2) {
          const dx = t[i] - s.x, dy = t[i + 1] - s.y;
          if (dx * dx + dy * dy < rr) { hit = true; break; }
        }
        if (hit) { hits.set(s, o); break; }
      }
    }
    // Hai đầu húc nhau: con to hơn sống.
    for (const [s, o] of hits) if (o && hits.get(o) === s && s.m > o.m) hits.delete(s);
    for (const [s, o] of hits) this.kill(s, o);
  }

  kill(s, by) {
    s.alive = false;
    s.backAt = this.tickNo + RESPAWN;
    if (by) by.kills += 1;
    this.ev.dead.push([s.i, by ? by.i : -1]);
    // Thân rắn hóa thành đốm sáng cho cả sân giành nhau.
    const n = Math.min(60, Math.max(6, Math.round(s.m / 5)));
    const v = Math.max(1, (s.m * 0.7) / n);
    const pts = s.trail.length / 2;
    for (let k = 0; k < n; k++) {
      const i = Math.floor(((k + 0.5) / n) * pts) * 2;
      this.addFood(s.trail[i] + (this.rnd() - 0.5) * 26, s.trail[i + 1] + (this.rnd() - 0.5) * 26, v, s.color);
    }
    s.trail = [];
  }

  // Rắn máy: tìm đốm gần, né thân rắn khác và mép sân.
  think(s) {
    const r = radius(s.m), look = 190;
    const near = [];
    for (const o of this.snakes) {
      if (o === s || !o.alive) continue;
      const pad = radius(o.m) + r + 12;
      for (let i = o.trail.length - 2; i >= 0; i -= 4) {
        if (Math.abs(o.trail[i] - s.x) < look + pad && Math.abs(o.trail[i + 1] - s.y) < look + pad) near.push(o.trail[i], o.trail[i + 1], pad * pad);
      }
    }
    let goal = null, gs = 0;
    for (const f of this.food.values()) {
      const d = Math.hypot(f.x - s.x, f.y - s.y);
      if (d > 420) continue;
      const turn = Math.abs(wrap(Math.atan2(f.y - s.y, f.x - s.x) - s.a));
      const w = f.v / (30 + d) / (1 + turn);
      if (w > gs) { gs = w; goal = f; }
    }
    const want = goal ? Math.atan2(goal.y - s.y, goal.x - s.x) : s.a + (this.rnd() - 0.5) * 0.6;
    let best = s.a, bs = -Infinity;
    for (let k = 0; k < 14; k++) {
      const a = k === 0 ? want : s.a + (k - 7) * 0.42;
      let score = -Math.abs(wrap(a - want)) - Math.abs(wrap(a - s.a)) * 0.15;
      for (let q = 1; q <= 3; q++) {
        const x = s.x + Math.cos(a) * q * 60, y = s.y + Math.sin(a) * q * 60;
        if (Math.hypot(x, y) > WORLD - r - 25) score -= 24 / q;
        for (let i = 0; i < near.length; i += 3) {
          const dx = near[i] - x, dy = near[i + 1] - y;
          if (dx * dx + dy * dy < near[i + 2]) { score -= 20 / q; break; }
        }
      }
      if (score > bs) { bs = score; best = a; }
    }
    s.target = best;
    s.boost = bs > -1 && s.m > 45 && !!goal && goal.v > 2 && this.rnd() < 0.5;
  }

  // Lệnh lái tới rất dày nên đi đường riêng, không qua handle() để khỏi phát lại cả phòng.
  steer(pid, a, boost) {
    if (this.phase !== 'playing' || typeof a !== 'number' || !Number.isFinite(a)) return;
    const s = this.snakes.find((x) => x.pid === pid);
    if (!s || !s.alive) return;
    s.target = wrap(a); s.boost = !!boost;
  }

  handle(pid, a) {
    if (a.type !== 'enter') throw new Error('Hành động không hợp lệ');
    if (this.phase !== 'playing') throw new Error('Ván chưa bắt đầu');
    if (this.players.includes(pid)) throw new Error('Bạn đang chơi rồi');
    if (this.endAt - Date.now() < LATE_MS) throw new Error('Sắp hết giờ, chờ ván sau nhé');
    if (this.room.coinsOf(pid) < ENTRY) throw new Error(`Cần ít nhất ${ENTRY} xu để vào chơi`);
    const m = this.room.member(pid);
    if (!m) throw new Error('Không ở trong phòng');
    if (!m.seat && this.room.seats().length >= Ran.meta.maxPlayers) throw new Error('Hết chỗ ngồi');
    m.seat = true;
    this.addPlayer(pid);
    this.room.log(`${m.name} bò vào sân 🐍`);
  }

  setFace(pid, data) {
    if (data === null) { this.faces.delete(pid); return; }
    if (!validFace(data)) throw new Error('Ảnh không hợp lệ, thử ảnh khác nhé');
    this.faces.set(pid, data);
  }
  pruneFaces() { for (const p of this.faces.keys()) if (!this.room.member(p)) this.faces.delete(p); }

  describe(s) { return { i: s.i, pid: s.pid, name: s.name, color: s.color, face: s.face }; }

  // Gửi mỗi nhịp: chỉ đầu rắn và phần thay đổi, thân thì trình duyệt tự nối.
  snapshot() {
    const e = this.ev, out = {
      t: this.tickNo, l: Math.max(0, this.endAt - Date.now()),
      s: this.snakes.filter((s) => s.alive).map((s) => [s.i, r1(s.x), r1(s.y), r3(s.a), r1(s.m), (s.boost && s.m > BOOST_MIN ? 1 : 0) | (s.shield > 0 ? 2 : 0)]),
    };
    for (const k of Object.keys(e)) if (e[k].length) out[k] = e[k];
    return out;
  }

  // Gửi đủ một lần cho người mới vào hoặc vừa rớt mạng.
  sync() {
    this.pruneFaces();
    const out = { phase: this.phase, faces: Object.fromEntries(this.faces) };
    if (this.phase !== 'playing') return out;
    return Object.assign(out, {
      t: this.tickNo, l: Math.max(0, this.endAt - Date.now()),
      snakes: this.snakes.map((s) => ({
        ...this.describe(s), alive: s.alive, x: s.x, y: s.y, a: s.a, m: s.m, kills: s.kills, best: s.best,
        trail: s.trail.map(r1),
      })),
      food: [...this.food.values()].map((f) => [f.id, f.x, f.y, f.v, f.c]),
    });
  }

  finish() {
    this.dispose();
    this.phase = 'ended';
    const mine = this.players.map((p) => this.snakes.find((s) => s.pid === p));
    const top = Math.max(...mine.map((s) => Math.round(s.best)));
    const winners = mine.filter((s) => Math.round(s.best) === top).map((s) => s.pid);
    const share = Math.floor(this.pot / winners.length);
    this.results = {};
    for (const p of this.players) {
      const got = winners.includes(p) ? share : 0;
      this.room.addCoins(p, got);
      this.results[p] = got - ENTRY;
    }
    this.winner = winners.length === 1 ? winners[0] : null;
    const rows = this.snakes.map((s) => ({ pid: s.pid, name: s.name, color: s.color, face: s.face, best: Math.round(s.best), kills: s.kills })).sort((a, b) => b.best - a.best);
    this.result = { winners, pot: this.pot, rows };
    this.room.log(`Hết giờ! ${winners.map((p) => this.room.nameOf(p)).join(', ')} dài nhất (${top}), ăn hũ ${this.pot} xu 🐍`);
  }

  view() {
    const base = { phase: this.phase, entry: ENTRY, roundMs: ROUND_MS };
    if (this.phase === 'waiting') return base;
    return { ...base, players: this.players, pot: this.pot, result: this.result, results: this.results, winner: this.winner };
  }
}

module.exports = { Ran, validFace };
