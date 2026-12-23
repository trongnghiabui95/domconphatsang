'use strict';
// Húc Đóm: sân tròn co giãn, lấy đà húc người khác văng ra ngoài. Ai húc rơi nhiều nhất thì thắng.
const { Brawl, r1 } = require('./brawl');
const Core = require('../../public/js/huc-core');
const { F, DASH_CD, arena, radius, step, dash } = Core;

const ROUND_MS = Number(process.env.HUC_ROUND_MS) || 120000;
const CREDIT = 80; // rơi trong 4 giây sau cú húc thì tính cho người húc
const ITEMS = ['to', 'ot', 'da']; // cơm nắm khổng lồ, ớt húc mạnh, đá lạnh
const EFFECT = 140, FREEZE = 30, FREEZE_R = 280;

class Huc extends Brawl {
  static meta = { id: 'huc', name: 'Húc Đóm', minPlayers: 1, maxPlayers: 10, bots: false, icon: '🥊' };
  static events = ['bump', 'item', 'take', 'ice'];
  constructor(room, rnd) { super(room, rnd); this.roundMs = ROUND_MS; }

  setup() { this.items = new Map(); this.itemId = 0; }

  place(m) {
    let best = null;
    const lim = arena(this.tickNo) * 0.7;
    for (let k = 0; k < 14; k++) {
      const a = this.rnd() * Math.PI * 2, d = Math.sqrt(this.rnd()) * lim, x = Math.cos(a) * d, y = Math.sin(a) * d;
      const near = Math.min(9999, ...this.men.filter((o) => o !== m && o.alive).map((o) => Math.hypot(o.x - x, o.y - y)));
      if (!best || near > best.near) best = { x, y, near };
    }
    Object.assign(m, { x: best.x, y: best.y, vx: 0, vy: 0, cool: 0, shield: 30, giant: 0, chili: 0, frozen: 0, dashing: 0, hitBy: null, hitAt: -999 });
  }

  flags(m) { return (m.shield > 0 ? F.shield : 0) | (m.giant > 0 ? F.giant : 0) | (m.chili > 0 ? F.chili : 0) | (m.frozen > 0 ? F.frozen : 0) | (m.dashing > 0 ? F.dash : 0); }
  row(m) { return [Math.round(m.vx), Math.round(m.vy), this.flags(m), m.cool]; }
  moreSync() { return { items: [...this.items.values()].map((o) => [o.id, o.x, o.y, o.kind]) }; }

  tickOnce() {
    this.tickNo += 1;
    const men = this.living(), lim = arena(this.tickNo);
    for (const m of men) {
      if (this.isAuto(m.pid)) this.think(m, men, lim);
      for (const k of ['shield', 'giant', 'chili', 'frozen', 'dashing', 'cool']) if (m[k] > 0) m[k] -= 1;
      if (m.trig && m.cool <= 0 && m.frozen <= 0) { dash(m, m.mx, m.my); m.cool = DASH_CD; m.dashing = 9; m.shield = 0; }
      m.trig = false;
      step(m, m.mx, m.my, this.flags(m));
      this.takeItem(m, men);
    }
    for (let k = 0; k < 2; k++) this.bumps(men, k === 0);
    for (const m of men) {
      if (Math.hypot(m.x, m.y) <= lim + radius(this.flags(m)) * 0.3) continue;
      if (m.shield > 0) { const k = lim / Math.hypot(m.x, m.y); m.x *= k; m.y *= k; continue; }
      this.kill(m, m.hitBy && this.tickNo - m.hitAt <= CREDIT ? m.hitBy : null);
    }
    for (const o of this.items.values()) if (Math.hypot(o.x, o.y) > lim) this.dropItem(o, -1);
    if (this.tickNo % 90 === 0 && this.items.size < 3) {
      const a = this.rnd() * Math.PI * 2, d = this.rnd() * lim * 0.75;
      const o = { id: ++this.itemId, x: Math.round(Math.cos(a) * d), y: Math.round(Math.sin(a) * d), kind: ITEMS[Math.floor(this.rnd() * ITEMS.length)] };
      this.items.set(o.id, o); this.ev.item.push([o.id, o.x, o.y, o.kind]);
    }
    this.send();
  }

  bumps(men, first) {
    for (let i = 0; i < men.length; i++) for (let j = i + 1; j < men.length; j++) {
      const a = men[i], b = men[j];
      if (a.shield > 0 || b.shield > 0) continue;
      const need = radius(this.flags(a)) + radius(this.flags(b));
      let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= need) continue;
      if (d < 1e-6) { dx = 1; dy = 0; d = 1; }
      const nx = dx / d, ny = dy / d, ma = a.giant > 0 ? 2.8 : 1, mb = b.giant > 0 ? 2.8 : 1, push = need - d;
      a.x -= nx * push * (mb / (ma + mb)); a.y -= ny * push * (mb / (ma + mb));
      b.x += nx * push * (ma / (ma + mb)); b.y += ny * push * (ma / (ma + mb));
      const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny; // dương là đang lao vào nhau
      if (vn <= 0 || !first) continue;
      // Người lao vào trước khi va mới được tính là húc.
      const va = a.vx * nx + a.vy * ny, vb = -(b.vx * nx + b.vy * ny);
      const imp = (1.85 * vn) / (1 / ma + 1 / mb);
      a.vx -= (imp / ma) * nx; a.vy -= (imp / ma) * ny; b.vx += (imp / mb) * nx; b.vy += (imp / mb) * ny;
      const shove = (m, o, s, mass) => { if (m.dashing > 0) { const p = (m.chili > 0 ? 620 : 260) / mass; o.vx += nx * s * p; o.vy += ny * s * p; m.dashing = 0; } };
      shove(a, b, 1, mb); shove(b, a, -1, ma);
      if (va > 60 || va >= vb) { b.hitBy = a; b.hitAt = this.tickNo; }
      if (vb > 60 || vb > va) { a.hitBy = b; a.hitAt = this.tickNo; }
      if (vn > 120) this.ev.bump.push([Math.round((a.x + b.x) / 2), Math.round((a.y + b.y) / 2), Math.min(9, Math.round(vn / 100))]);
    }
  }

  dropItem(o, who) { this.items.delete(o.id); this.ev.take.push([o.id, who]); }
  takeItem(m, men) {
    for (const o of this.items.values()) {
      if (Math.hypot(o.x - m.x, o.y - m.y) > radius(this.flags(m)) + 18) continue;
      this.dropItem(o, m.i);
      if (o.kind === 'to') m.giant = EFFECT; else if (o.kind === 'ot') m.chili = EFFECT; else {
        this.ev.ice.push([o.x, o.y]);
        for (const e of men) if (e !== m && e.shield <= 0 && Math.hypot(e.x - m.x, e.y - m.y) < FREEZE_R) { e.frozen = FREEZE; e.hitBy = m; e.hitAt = this.tickNo; }
      }
    }
  }

  think(m, men, lim) {
    if ((this.tickNo + m.i) % 3) return;
    const me = Math.hypot(m.x, m.y), b = m.brain;
    if (!b.at || this.tickNo > b.at) { b.at = this.tickNo + 12 + this.rnd() * 20; b.w = (this.rnd() - 0.5) * 1.1; b.brave = this.rnd(); }
    // Vị trí sắp tới nếu cứ trôi: gần mép thì quay vào giữa trước đã.
    const fx = m.x + m.vx * 0.38, fy = m.y + m.vy * 0.38, fr = Math.hypot(fx, fy);
    let tx, ty, foe = null, bs = Infinity;
    for (const o of men) {
      if (o === m || o.shield > 0) continue;
      const s = Math.hypot(o.x - m.x, o.y - m.y) - Math.hypot(o.x, o.y) * 0.4 + (o.giant > 0 && m.giant <= 0 ? 250 : 0);
      if (s < bs) { bs = s; foe = o; }
    }
    let item = null;
    for (const o of this.items.values()) if (Math.hypot(o.x - m.x, o.y - m.y) < 190) item = o;
    if (fr > lim - 45) { tx = -m.x; ty = -m.y; } else if (item) { tx = item.x - m.x; ty = item.y - m.y; } else if (foe) { tx = foe.x + foe.vx * 0.2 - m.x; ty = foe.y + foe.vy * 0.2 - m.y; } else { tx = -m.x; ty = -m.y; }
    const d = Math.hypot(tx, ty) || 1, a = Math.atan2(ty, tx) + (fr > lim - 45 ? 0 : b.w * Math.min(1, d / 200));
    m.mx = Math.cos(a); m.my = Math.sin(a);
    if (m.cool > 0 || m.frozen > 0) return;
    if (fr > lim + 5 && me < lim) m.trig = true; // sắp văng thì lấy đà quay vào
    else if (foe && !item && d < 190 && fr < lim - 45 && b.brave > 0.15) {
      // Chỉ lao khi sau cú húc mình vẫn còn trong sân.
      if (Math.hypot(m.x + m.mx * 130, m.y + m.my * 130) < lim + 25) { m.trig = true; b.brave = 0; }
    }
  }
}
module.exports = { Huc };
