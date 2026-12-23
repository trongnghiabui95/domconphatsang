'use strict';
// Đặt Bom Đóm: phá thùng nhặt đồ, đặt bom bẫy nhau trong mê cung. Ai hạ nhiều nhất thì thắng.
const { Brawl } = require('./brawl');
const Core = require('../../public/js/bom-core');
const { COLS, ROWS, N, F, FUSE, hard, at, cell, xy, step, blast } = Core;

const ROUND_MS = Number(process.env.BOM_ROUND_MS) || 180000;
const FLAME = 8; // lửa cháy 0,4 giây
const CRATES = 70;
const DIZZY = 100;
const DROPS = ['bom', 'bom', 'lua', 'lua', 'lua', 'giay', 'giay', 'khien', 'say'];
const OPEN = Array.from({ length: N }, (_, i) => i).filter((i) => !hard(i % COLS, Math.floor(i / COLS)));
const NEAR = OPEN.reduce((o, i) => {
  const c = i % COLS, r = Math.floor(i / COLS);
  o[i] = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => !hard(c + a, r + b)).map(([a, b]) => at(c + a, r + b));
  return o;
}, {});
const gap = (i, j) => Math.abs((i % COLS) - (j % COLS)) + Math.abs(Math.floor(i / COLS) - Math.floor(j / COLS));

class Bom extends Brawl {
  static meta = { id: 'bom', name: 'Đặt Bom Đóm', minPlayers: 1, maxPlayers: 8, bots: false, icon: '💣' };
  static events = ['bomb', 'bang', 'flame', 'crate', 'broke', 'item', 'noitem', 'save'];
  static minMen = 5;
  constructor(room, rnd) { super(room, rnd); this.roundMs = ROUND_MS; }

  setup() {
    this.crates = new Set(); this.bombs = new Map(); this.items = new Map(); this.flames = new Map(); this.bombId = 0;
    const list = [...OPEN];
    while (this.crates.size < CRATES) this.crates.add(list[Math.floor(this.rnd() * list.length)]);
  }
  bombAt(i) { for (const b of this.bombs.values()) if (b.c === i) return b; return null; }
  solid(i) { return this.crates.has(i) || !!this.bombAt(i); }

  place(m) {
    const danger = this.danger();
    let best = null;
    for (let k = 0; k < 30; k++) {
      const c = OPEN[Math.floor(this.rnd() * OPEN.length)];
      if (danger.has(c) || this.bombAt(c)) continue;
      const near = Math.min(99, ...this.men.filter((o) => o !== m && o.alive).map((o) => gap(cell(o.x, o.y), c)));
      if (!best || near > best.near) best = { c, near };
    }
    const c = best ? best.c : 0;
    // Dọn thùng quanh chỗ đứng: ít nhất hai hướng, mỗi hướng hai ô, để có lối thoát bom đầu tiên.
    const clear = (i) => { if (this.crates.delete(i)) this.ev.broke.push(i); };
    clear(c);
    for (const n of NEAR[c]) { clear(n); const far = NEAR[n].find((q) => q !== c); if (far !== undefined) clear(far); }
    const [x, y] = xy(c);
    Object.assign(m, { x, y, shield: 40, armor: 0, dizzy: 0, max: 1, range: 2, spd: 0 });
  }

  flags(m) { return (m.shield > 0 ? F.shield : 0) | (m.armor > 0 ? F.armor : 0) | (m.dizzy > 0 ? F.dizzy : 0); }
  row(m) { return [this.flags(m), m.spd, m.max, m.range]; }
  moreSync() {
    return { crates: [...this.crates], items: [...this.items], bombs: [...this.bombs.values()].map((b) => [b.id, b.c, b.by.i, this.tickNo - b.born]) };
  }

  tickOnce() {
    this.tickNo += 1;
    for (const [i, f] of this.flames) if (this.tickNo >= f.until) this.flames.delete(i);
    const men = this.living();
    for (const m of men) {
      if (this.isAuto(m.pid)) this.think(m, men);
      if (m.shield > 0) m.shield -= 1;
      if (m.dizzy > 0) m.dizzy -= 1;
      if (m.trig) this.drop(m);
      m.trig = false;
      const k = m.dizzy > 0 && !this.isAuto(m.pid) ? -1 : 1; // say thì đi ngược
      step(m, m.mx * k, m.my * k, m.spd, (i) => this.solid(i));
      const c = cell(m.x, m.y), it = this.items.get(c);
      if (it) { this.items.delete(c); this.ev.noitem.push([c, m.i]); this.gain(m, it); }
    }
    for (const b of [...this.bombs.values()]) if (this.bombs.has(b.id) && this.tickNo - b.born >= FUSE) this.explode(b);
    for (const m of men) {
      const f = this.flames.get(cell(m.x, m.y));
      if (!f || m.shield > 0) continue;
      if (m.armor > 0) { m.armor = 0; m.shield = 24; this.ev.save.push(m.i); continue; }
      this.scatter(m);
      this.kill(m, f.by);
    }
    // Thùng mọc lại dần cho sân khỏi trống.
    if (this.tickNo % 30 === 0 && this.crates.size < CRATES * 0.7) {
      const c = OPEN[Math.floor(this.rnd() * OPEN.length)];
      if (!this.solid(c) && !this.items.has(c) && !this.flames.has(c) && men.every((m) => gap(cell(m.x, m.y), c) > 2)) { this.crates.add(c); this.ev.crate.push(c); }
    }
    this.send();
  }

  gain(m, it) {
    if (it === 'bom') m.max = Math.min(6, m.max + 1); else if (it === 'lua') m.range = Math.min(8, m.range + 1);
    else if (it === 'giay') m.spd = Math.min(4, m.spd + 1); else if (it === 'khien') m.armor = 1; else m.dizzy = DIZZY;
  }
  addItem(c, kind) { if (this.items.has(c) || this.solid(c)) return; this.items.set(c, kind); this.ev.item.push([c, kind]); }
  // Bị hạ thì rơi lại một ít đồ quanh đó.
  scatter(m) {
    const bag = [...Array(m.max - 1).fill('bom'), ...Array(m.range - 2).fill('lua'), ...Array(m.spd).fill('giay')];
    const spots = OPEN.filter((c) => gap(c, cell(m.x, m.y)) <= 3 && !this.flames.has(c));
    for (let k = 0; k < 3 && bag.length && spots.length; k++) {
      this.addItem(spots.splice(Math.floor(this.rnd() * spots.length), 1)[0], bag.splice(Math.floor(this.rnd() * bag.length), 1)[0]);
    }
  }

  drop(m) {
    const c = cell(m.x, m.y);
    if (this.bombAt(c) || this.crates.has(c) || [...this.bombs.values()].filter((b) => b.by === m).length >= m.max) return;
    const b = { id: ++this.bombId, c, by: m, range: m.range, born: this.tickNo };
    this.bombs.set(b.id, b); m.shield = Math.min(m.shield, 10);
    this.ev.bomb.push([b.id, c, m.i]);
  }

  explode(first) {
    const q = [first], broke = new Set();
    this.bombs.delete(first.id);
    while (q.length) {
      const b = q.pop();
      this.ev.bang.push(b.id);
      for (const c of blast(b.c, b.range, (i) => this.crates.has(i))) {
        if (this.crates.has(c)) broke.add(c);
        if (this.items.delete(c)) this.ev.noitem.push([c, -1]);
        this.flames.set(c, { until: this.tickNo + FLAME, by: b.by });
        this.ev.flame.push(c);
        const o = this.bombAt(c);
        if (o) { this.bombs.delete(o.id); q.push(o); } // nổ dây chuyền
      }
    }
    for (const c of broke) {
      this.crates.delete(c); this.ev.broke.push(c);
      if (this.rnd() < 0.42) this.addItem(c, DROPS[Math.floor(this.rnd() * DROPS.length)]);
    }
  }

  /* ----- Máy chơi ----- */
  // skip: bom chưa để ý tới (máy cũng có lúc lơ đễnh)
  danger(extra, skip) {
    const out = new Set(this.flames.keys());
    for (const b of [...this.bombs.values(), ...(extra ? [extra] : [])]) if (!skip || !skip(b)) for (const c of blast(b.c, b.range, (i) => this.crates.has(i))) out.add(c);
    return out;
  }
  // Loang tìm ô gần nhất thỏa điều kiện; trả về đường đi (danh sách ô), [] nếu đang đứng đúng chỗ, null nếu không có.
  seek(from, want, avoid, max = 40) {
    const prev = new Map([[from, -1]]), q = [from];
    for (let k = 0; k < q.length; k++) {
      const c = q[k];
      if (want(c)) { const path = []; for (let i = c; i !== from; i = prev.get(i)) path.unshift(i); return path.length <= max ? path : null; }
      for (const n of NEAR[c]) if (!prev.has(n) && !this.solid(n) && !this.flames.has(n) && !(avoid && avoid.has(n))) { prev.set(n, c); q.push(n); }
    }
    return null;
  }
  think(m, men) {
    const here = cell(m.x, m.y), b = m.brain;
    const danger = this.danger(null, (q) => q.by !== m && this.tickNo - q.born < 10 + ((q.id * 7 + m.i * 5) % 26));
    const go = (path) => {
      let to = path && path.length ? path[0] : here;
      // Chưa đứng giữa ô thì canh cho ngay rồi mới rẽ.
      const [hx, hy] = xy(here), [tx, ty] = xy(to);
      if (to !== here && (tx === hx ? Math.abs(m.x - hx) : Math.abs(m.y - hy)) > 6 && this.solid(to)) to = here;
      const [gx, gy] = xy(to), dx = gx - m.x, dy = gy - m.y;
      if (Math.hypot(dx, dy) < 4) { m.mx = m.my = 0; return; }
      if (to === here || Math.abs(dx) >= Math.abs(dy)) { m.mx = Math.abs(dx) > 3 ? Math.sign(dx) : 0; m.my = m.mx ? 0 : Math.sign(dy); } else { m.mx = 0; m.my = Math.sign(dy); }
    };
    if (danger.has(here)) return go(this.seek(here, (c) => !danger.has(c)));
    if (b.wait && this.tickNo < b.wait) return go(null);
    const foes = men.filter((o) => o !== m && o.shield <= 0).map((o) => cell(o.x, o.y));
    const mineN = [...this.bombs.values()].filter((q) => q.by === m).length;
    if (mineN < m.max && !this.bombAt(here) && this.tickNo >= (b.next || 0)) {
      const zone = blast(here, m.range, (i) => this.crates.has(i));
      const hit = zone.some((c) => foes.includes(c)), box = zone.some((c) => this.crates.has(c)) && NEAR[here].some((n) => this.crates.has(n));
      if (hit || box) {
        const all = this.danger({ c: here, range: m.range });
        const out = this.seek(here, (c) => !all.has(c), null, 6); // chỉ đặt khi chắc chắn chạy kịp
        if (out && out.length && this.rnd() < (hit ? 0.8 : 0.35)) { m.trig = true; b.next = this.tickNo + 8 + this.rnd() * (hit ? 12 : 36); return go(out); }
      }
    }
    // Đi nhặt đồ gần, không thì phá thùng, không thì đi tìm người.
    const good = (c) => this.items.has(c) && this.items.get(c) !== 'say';
    let path = this.seek(here, good, danger, 7);
    if (!path && (b.hunt === undefined || this.tickNo > b.huntAt)) { b.hunt = this.rnd() < 0.8; b.huntAt = this.tickNo + 80; }
    if (!path && b.hunt) path = this.seek(here, (c) => foes.some((f) => gap(f, c) <= 2 && blast(c, m.range, (i) => this.crates.has(i)).includes(f)), danger);
    if (!path) path = this.seek(here, (c) => NEAR[c].some((n) => this.crates.has(n)), danger);
    if (path && !path.length && this.rnd() < 0.03) b.wait = this.tickNo + 10;
    go(path);
  }
}
module.exports = { Bom };
