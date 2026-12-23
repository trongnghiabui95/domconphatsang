'use strict';
// Đấu Súng Đóm: nhìn từ trên xuống, chạy né sau tường và bắn đạn sáng. Loạn đấu hoặc chia hai đội, ai hạ nhiều hơn thì thắng.
// Nhịp máy chủ, tiền vào cửa và ảnh mặt nằm ở live.js.
const { LiveGame } = require('./live');
const Core = require('../../public/js/sung-core');
const { TICK, DT, HW, HH, R, HIT, MUZZLE, GUNS, GUN_PADS, MED_PADS, wrap, free, move, castWall, castCircle, sees } = Core;

const ROUND_MS = Number(process.env.SUNG_ROUND_MS) || 180000;
const RESPAWN = 3000 / TICK;
const SHIELD = 1500 / TICK;
const GUN_BACK = 9000 / TICK;
const MED_BACK = 10000 / TICK;
const HP = 100, MED = 50;
const MIN_FIGHTERS = 6;
const SPECIAL = ['lien', 'chum', 'ngam', 'phao'];
const BOTS = ['Đóm Lính Chì', 'Đóm Cao Bồi', 'Đóm Ninja', 'Đóm Hải Tặc', 'Đóm Thám Tử', 'Đóm Phi Công'];
const TEAMS = ['Đội Xanh', 'Đội Đỏ'];
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

/* ----- Lưới tìm đường cho máy ----- */
const CELL = 40, GW = Math.ceil((HW * 2) / CELL), GH = Math.ceil((HH * 2) / CELL);
const cellXY = (c) => [((c % GW) + 0.5) * CELL - HW, (Math.floor(c / GW) + 0.5) * CELL - HH];
const OPEN = Array.from({ length: GW * GH }, (_, c) => free(...cellXY(c), R + 1));
const cellOf = (x, y) => Math.max(0, Math.min(GW - 1, Math.floor((x + HW) / CELL))) + GW * Math.max(0, Math.min(GH - 1, Math.floor((y + HH) / CELL)));
function openCell(x, y) {
  const c = cellOf(x, y);
  if (OPEN[c]) return c;
  let best = c, bd = Infinity;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const gx = (c % GW) + dx, gy = Math.floor(c / GW) + dy, k = gx + gy * GW;
    if (gx < 0 || gy < 0 || gx >= GW || gy >= GH || !OPEN[k]) continue;
    const [px, py] = cellXY(k), d = Math.hypot(px - x, py - y);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}
// Loang từ đích; trả về các điểm cần đi qua từ chỗ đứng.
function pathTo(x, y, tx, ty) {
  const from = openCell(x, y), goal = openCell(tx, ty), next = new Int32Array(GW * GH).fill(-1), q = [goal];
  next[goal] = goal;
  for (let i = 0; i < q.length && next[from] < 0; i++) {
    const c = q[i], gx = c % GW;
    for (const [d, ok] of [[1, gx < GW - 1], [-1, gx > 0], [GW, true], [-GW, true]]) {
      const n = c + d;
      if (ok && n >= 0 && n < OPEN.length && OPEN[n] && next[n] < 0) { next[n] = c; q.push(n); }
    }
  }
  if (next[from] < 0) return [];
  const out = [];
  for (let c = from; c !== goal && out.length < 200;) { c = next[c]; out.push(cellXY(c)); }
  return out;
}

class Sung extends LiveGame {
  static meta = { id: 'sung', name: 'Đấu Súng Đóm', minPlayers: 1, maxPlayers: 10, bots: false, icon: '🔫' };
  constructor(room, rnd) { super(room, rnd); this.roundMs = ROUND_MS; this.mode = 'solo'; this.men = []; }

  begin(players) {
    this.winTeam = null;
    this.men = []; this.bullets = []; this.shotId = 0; this.score = [0, 0];
    this.clearEvents();
    this.pads = [
      ...GUN_PADS.map(([x, y]) => ({ x, y, kind: this.randomGun(), backAt: 0 })),
      ...MED_PADS.map(([x, y]) => ({ x, y, kind: 'mau', med: true, backAt: 0 })),
    ];
    for (const p of players) this.addPlayer(p);
    for (let i = 0; this.men.length < MIN_FIGHTERS || (this.mode === 'team' && this.men.length % 2); i++) this.addMan(null, BOTS[i % BOTS.length]);
    this.clearEvents();
    this.room.log(`Đấu Súng Đóm bắt đầu! ${this.mode === 'team' ? 'Hai đội' : 'Loạn đấu'}, ${Math.round(ROUND_MS / 1000)} giây, hũ ${this.pot} xu.`);
  }

  clearEvents() { this.ev = { fire: [], end: [], hit: [], boom: [], dead: [], born: [], fresh: [], pad: [] }; }
  randomGun() { return SPECIAL[Math.floor(this.rnd() * SPECIAL.length)]; }

  addPlayer(pid) { this.payIn(pid); this.addMan(pid, this.room.nameOf(pid)); }

  addMan(pid, name) {
    // Chia đội: vào đội ít người thật hơn, rồi tới đội ít quân hơn.
    const count = (t, real) => this.men.filter((m) => m.team === t && (!real || m.pid)).length;
    let team = null;
    if (this.mode === 'team') {
      const d = (pid ? count(0, true) - count(1, true) : 0) || count(0) - count(1);
      team = d > 0 ? 1 : 0;
    }
    const m = { i: this.men.length, pid, name, team, kills: 0, deaths: 0, x: 0, y: 0, a: 0, mx: 0, my: 0, fire: false, alive: false, brain: {} };
    this.men.push(m);
    this.spawn(m);
    this.ev.fresh.push(this.describe(m));
  }

  foes(a, b) { return a !== b && (a.team === null || a.team !== b.team); }

  spawn(m) {
    let best = null;
    for (let k = 0; k < 40; k++) {
      let x = (this.rnd() * 2 - 1) * (HW - 40);
      const y = (this.rnd() * 2 - 1) * (HH - 40);
      if (m.team !== null) x = (HW - 40 - this.rnd() * 260) * (m.team ? 1 : -1); // mỗi đội một đầu sân
      if (!free(x, y, R + 4)) continue;
      let near = 2000;
      for (const o of this.men) if (o.alive && this.foes(m, o)) near = Math.min(near, Math.hypot(o.x - x, o.y - y));
      if (!best || near > best.near) best = { x, y, near };
    }
    best = best || { x: HW - 40, y: HH - 40 };
    Object.assign(m, { x: best.x, y: best.y, a: Math.atan2(-best.y, -best.x), mx: 0, my: 0, fire: false, trig: false, hp: HP, gun: 'luc', ammo: GUNS.luc.ammo, cool: 0, shield: SHIELD, alive: true });
    m.brain = {};
    this.ev.born.push([m.i, r1(m.x), r1(m.y), r2(m.a)]);
  }

  steer(pid, { a, b, x, y, n }) {
    if (this.phase !== 'playing' || ![a, x, y].every((v) => typeof v === 'number' && Number.isFinite(v))) return;
    const m = this.men.find((o) => o.pid === pid);
    if (!m || !m.alive || this.isAuto(pid)) return;
    const d = Math.max(1, Math.hypot(x, y));
    m.a = wrap(a); m.mx = x / d; m.my = y / d; m.fire = !!b;
    if (b) m.trig = true; // bấm rất nhanh vẫn ra một phát
    if (Number.isSafeInteger(n)) m.ack = n; // lệnh mới nhất đã nhận, để trình duyệt biết phải dự đoán tiếp từ đâu
  }

  tickOnce() {
    this.tickNo += 1;
    for (const p of this.pads) {
      if (p.backAt && this.tickNo >= p.backAt) { p.backAt = 0; if (!p.med) p.kind = this.randomGun(); this.ev.pad.push([this.pads.indexOf(p), p.kind]); }
    }
    for (const m of this.men) {
      if (!m.alive) { if (this.tickNo >= m.backAt) this.spawn(m); continue; }
      if (this.isAuto(m.pid)) this.think(m);
      if (m.shield > 0) m.shield -= 1;
      if (m.cool > 0) m.cool -= 1;
      move(m, m.mx, m.my);
      this.pickUp(m);
      if ((m.fire || m.trig) && m.cool <= 0) this.shoot(m);
      m.trig = false;
    }
    this.fly();
    this.room.stream('sung', this.snapshot());
    this.clearEvents();
  }

  pickUp(m) {
    for (const p of this.pads) {
      if (p.backAt || Math.hypot(p.x - m.x, p.y - m.y) > R + 20) continue;
      if (p.med) { if (m.hp >= HP) continue; m.hp = Math.min(HP, m.hp + MED); } else if (m.gun === p.kind) {
        if (m.ammo >= GUNS[p.kind].ammo) continue;
        m.ammo = GUNS[p.kind].ammo;
      } else { m.gun = p.kind; m.ammo = GUNS[p.kind].ammo; m.cool = Math.min(m.cool, 4); }
      p.backAt = this.tickNo + (p.med ? MED_BACK : GUN_BACK);
      this.ev.pad.push([this.pads.indexOf(p), null, m.i]);
    }
  }

  shoot(m) {
    const g = GUNS[m.gun];
    m.cool = g.cd; m.shield = 0;
    for (let k = 0; k < g.n; k++) {
      const a = wrap(m.a + (g.fan ? (k - (g.n - 1) / 2) * g.fan : 0) + (this.rnd() - 0.5) * 2 * g.spread);
      const b = { id: ++this.shotId, by: m, gun: m.gun, x: m.x, y: m.y, dx: Math.cos(a), dy: Math.sin(a), left: g.range, first: true };
      this.bullets.push(b);
      this.ev.fire.push([b.id, m.i, m.gun, r1(m.x), r1(m.y), Math.round(a * 1000) / 1000]);
    }
    m.ammo -= 1;
    if (m.ammo <= 0) { m.gun = 'luc'; m.ammo = GUNS.luc.ammo; }
  }

  // Đạn đi theo đoạn thẳng mỗi nhịp, nên nhanh tới đâu cũng không xuyên qua người hay tường.
  fly() {
    this.bullets = this.bullets.filter((b) => {
      const g = GUNS[b.gun], len = Math.min(b.left, g.speed * DT + (b.first ? MUZZLE : 0));
      b.first = false;
      const dx = b.dx * len, dy = b.dy * len;
      let t = castWall(b.x, b.y, dx, dy), who = null, stop = t < 1;
      for (const m of this.men) {
        if (!m.alive || !this.foes(b.by, m)) continue;
        const q = castCircle(b.x, b.y, dx, dy, m.x, m.y, HIT);
        if (q >= 0 && q <= t) { t = q; who = m; stop = true; }
      }
      b.x += dx * t; b.y += dy * t; b.left -= len;
      if (!stop && b.left > 0) return true;
      this.ev.end.push([b.id, r1(b.x), r1(b.y), who ? who.i : -1]);
      if (g.blast) this.blast(b, g); else if (who) this.hurt(who, g.dmg, b.by, b.gun);
      return false;
    });
  }

  blast(b, g) {
    this.ev.boom.push([r1(b.x), r1(b.y)]);
    // Lùi điểm nổ ra khỏi tường một chút để tính che chắn cho đúng.
    const ox = b.x - b.dx * 3, oy = b.y - b.dy * 3;
    for (const m of this.men) {
      const d = Math.hypot(m.x - b.x, m.y - b.y);
      if (!m.alive || d > g.blast + R || !(this.foes(b.by, m) || m === b.by) || !sees(ox, oy, m.x, m.y)) continue;
      this.hurt(m, Math.round(g.dmg * (1 - 0.6 * Math.max(0, d - R) / g.blast) * (m === b.by ? 0.5 : 1)), b.by, b.gun);
    }
  }

  hurt(m, dmg, by, gun) {
    if (!m.alive || m.shield > 0) return;
    m.hp -= dmg;
    m.brain.angry = by;
    this.ev.hit.push([m.i, dmg, by.i]);
    if (m.hp > 0) return;
    m.alive = false; m.hp = 0; m.deaths += 1;
    m.backAt = this.tickNo + RESPAWN;
    if (by !== m) { by.kills += 1; if (by.team !== null) this.score[by.team] += 1; }
    this.ev.dead.push([m.i, by.i, gun]);
  }

  /* ----- Máy chơi ----- */
  think(m) {
    const b = m.brain;
    if ((this.tickNo + m.i) % 4) { if (b.go) this.walk(m); return; }
    let foe = null, fd = Infinity, any = null, ad = Infinity;
    for (const o of this.men) {
      if (!o.alive || !this.foes(m, o)) continue;
      const d = Math.hypot(o.x - m.x, o.y - m.y);
      if (d < ad) { ad = d; any = o; }
      if (d < fd && d < 640 && o.shield <= 0 && sees(m.x, m.y, o.x, o.y)) { fd = d; foe = o; }
    }
    const g = GUNS[m.gun];
    m.fire = false;
    if (foe) {
      // Ngắm đón đầu nhưng lệch tay, mới thấy thì phản xạ chậm một nhịp.
      if (b.seen !== foe) { b.seen = foe; b.ready = this.tickNo + 6 + Math.floor(this.rnd() * 8); }
      const lead = Math.min(0.5, fd / g.speed) * 0.7;
      const ax = foe.x + foe.mx * Core.SPEED * lead, ay = foe.y + foe.my * Core.SPEED * lead;
      m.a = wrap(Math.atan2(ay - m.y, ax - m.x) + (this.rnd() - 0.5) * 0.26);
      m.fire = this.tickNo >= b.ready && fd < g.range * 0.95 && !(g.blast && fd < g.blast) && this.rnd() < 0.75;
    } else b.seen = null;

    // Đi đâu: yếu máu thì tìm hộp máu, súng cùi thì tìm súng, không thì đi săn.
    if (!b.go || this.tickNo >= b.replan) {
      const want = this.pads.filter((p) => !p.backAt && (p.med ? m.hp < 45 : m.gun === 'luc'));
      want.sort((p, q) => Math.hypot(p.x - m.x, p.y - m.y) - Math.hypot(q.x - m.x, q.y - m.y));
      const med = want.find((p) => p.med), goal = med || (want[0] && Math.hypot(want[0].x - m.x, want[0].y - m.y) < 500 ? want[0] : null) || any;
      b.go = goal ? pathTo(m.x, m.y, goal.x, goal.y) : [];
      b.chase = !!goal && goal === any;
      b.replan = this.tickNo + 14 + Math.floor(this.rnd() * 10);
      b.side = this.rnd() < 0.5 ? 1 : -1;
    }
    this.walk(m);
    if (foe && b.chase) {
      // Đấu mặt đối mặt thì chạy ngang né đạn, giữ khoảng cách hợp với súng.
      const keep = Math.min(320, g.range * 0.55), dir = Math.atan2(foe.y - m.y, foe.x - m.x);
      const f = fd > keep + 60 ? 0.7 : fd < keep - 60 ? -0.7 : 0;
      m.mx = Math.cos(dir) * f - Math.sin(dir) * b.side * 0.8; m.my = Math.sin(dir) * f + Math.cos(dir) * b.side * 0.8;
      if (!free(m.x + m.mx * 45, m.y + m.my * 45)) b.side *= -1;
    } else if (!foe && (m.mx || m.my)) m.a = Math.atan2(m.my, m.mx);
  }

  walk(m) {
    const go = m.brain.go;
    while (go.length && Math.hypot(go[0][0] - m.x, go[0][1] - m.y) < 24) go.shift();
    if (!go.length) { if (!m.brain.seen) { m.mx = 0; m.my = 0; } return; }
    if (m.brain.seen && m.brain.chase) return;
    const d = Math.hypot(go[0][0] - m.x, go[0][1] - m.y);
    m.mx = (go[0][0] - m.x) / d; m.my = (go[0][1] - m.y) / d;
  }

  /* ----- Gửi cho trình duyệt ----- */
  describe(m) { return { i: m.i, pid: m.pid, name: m.name, team: m.team }; }

  snapshot() {
    const out = {
      t: this.tickNo, l: this.timeLeft(),
      p: this.men.filter((m) => m.alive).map((m) => [m.i, r1(m.x), r1(m.y), r2(m.a), m.hp, m.gun, m.ammo === Infinity ? -1 : m.ammo, m.shield > 0 ? 1 : 0]),
      ack: this.men.filter((m) => m.alive && m.ack).map((m) => [m.i, m.ack]),
    };
    for (const k of Object.keys(this.ev)) if (this.ev[k].length) out[k] = this.ev[k];
    return out;
  }

  syncBody() {
    return {
      mode: this.mode,
      men: this.men.map((m) => ({ ...this.describe(m), alive: m.alive, x: m.x, y: m.y, a: m.a, hp: m.hp, gun: m.gun, ammo: m.ammo === Infinity ? -1 : m.ammo, kills: m.kills, deaths: m.deaths })),
      pads: this.pads.map((p) => [p.x, p.y, p.backAt ? null : p.kind]),
    };
  }

  handle(pid, a) {
    if (a.type !== 'mode') return super.handle(pid, a);
    if (pid !== this.room.hostId) throw new Error('Chỉ chủ phòng được đổi kiểu chơi');
    if (this.phase === 'playing') throw new Error('Đang chơi, chờ hết ván');
    if (a.mode !== 'solo' && a.mode !== 'team') throw new Error('Kiểu chơi không hợp lệ');
    this.mode = a.mode;
  }

  finish() {
    const real = this.men.filter((m) => m.pid);
    let winners, text;
    if (this.playMode() === 'team') {
      const [a, b] = this.score, win = a === b ? null : a > b ? 0 : 1;
      winners = win === null ? [] : real.filter((m) => m.team === win).map((m) => m.pid);
      text = win === null ? `Hòa ${a}–${b}` : `${TEAMS[win]} thắng ${Math.max(a, b)}–${Math.min(a, b)}`;
      text += winners.length ? `, chia hũ ${this.pot} xu` : ', trả lại tiền vào cửa';
      this.winTeam = win;
    } else {
      const val = (m) => m.kills * 1000 - m.deaths, top = Math.max(...real.map(val));
      winners = real.filter((m) => val(m) === top).map((m) => m.pid);
      text = `${winners.map((p) => this.room.nameOf(p)).join(', ')} hạ nhiều nhất, ăn hũ ${this.pot} xu`;
    }
    this.payOut(winners);
    const rows = this.men.map((m) => ({ ...this.describe(m), kills: m.kills, deaths: m.deaths })).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    this.result = { winners, rows, mode: this.playMode(), score: this.score, winTeam: this.winTeam ?? null };
    this.room.log(`Hết giờ! ${text} 🔫`);
    this.bullets = [];
  }
  // Kiểu chơi của ván vừa rồi (chủ phòng có thể đã đổi cho ván sau).
  playMode() { return this.men.length && this.men[0].team !== null ? 'team' : 'solo'; }

  view() { return { ...super.view(), mode: this.mode }; }
}

module.exports = { Sung, pathTo };
