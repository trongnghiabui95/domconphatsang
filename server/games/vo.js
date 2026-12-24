'use strict';
// Võ Đài Đóm: đấu tay đôi nhìn ngang, thắng 2 hiệp là thắng trận. Thiếu người thì máy vào thế,
// ai tới sau có thể nhảy vào thay máy.
const { Brawl, r1 } = require('./brawl');
const Core = require('../../public/js/vo-core');
const { HALF, COST, ROUND, WINS, HEROES, total, moveOf, step, choose } = Core;

const MAX_ROUNDS = 5;
const INTRO = 44, OVER = 56; // nhịp chờ trước và sau mỗi hiệp
const BODY = 50; // hai người đứng sát nhau nhất
const BUFFER = 5; // bấm sớm chừng này nhịp vẫn được nhớ
const ACTS = ['p', 'k', 's'];
const KEYS = Object.keys(HEROES);

class Vo extends Brawl {
  static meta = { id: 'vo', name: 'Võ Đài Đóm', minPlayers: 1, maxPlayers: 2, bots: false, icon: '🥋' };
  static minMen = 2;
  static events = ['hit', 'swap', 'poof'];
  constructor(room, rnd) {
    super(room, rnd);
    this.roundMs = MAX_ROUNDS * (ROUND + INTRO + OVER) * 50 + 5000; // chỉ là chặn trên, trận xong thì kết thúc ngay
    this.picks = new Map(); // pid -> võ sĩ đã chọn, giữ cho các ván sau
  }

  setup() { this.balls = []; this.ballId = 0; this.wins = [0, 0]; this.round = 0; this.stage = 'intro'; this.left = INTRO; }

  begin(players) {
    super.begin(players.slice(0, 2));
    this.newRound();
  }

  hello() { return `${this.men.map((m) => m.name).join(' đấu ')}! Thắng ${WINS} hiệp là thắng trận, hũ ${this.pot} xu.`; }
  heroFor(pid) { return (pid && this.picks.get(pid)) || KEYS[Math.floor(this.rnd() * KEYS.length)]; }
  place(m) { m.hero = m.hero || this.heroFor(m.pid); this.ready(m); }
  describe(m) { return { ...super.describe(m), hero: m.hero }; }

  ready(m) {
    const f = m.i ? -1 : 1;
    Object.assign(m, { x: -150 * f, y: 0, vx: 0, vy: 0, f, hp: 100, guard: 100, st: 'idle', t: 0, lock: 0, inv: 0, hitAt: -99, landed: false, combo: 0, want: null, wantAt: -99, brain: {}, mx: 0, my: 0 });
    m.en = this.round <= 1 ? 25 : Math.max(m.en || 0, 25); // nội lực còn thừa được mang sang hiệp sau
  }

  newRound() {
    this.round += 1; this.balls = []; this.stage = 'intro'; this.left = INTRO; this.roundWin = null;
    for (const m of this.men) this.ready(m);
  }

  // Người mới vào giữa trận thì thế chỗ máy và đánh lại từ đầu.
  addPlayer(pid) {
    const bot = this.phase === 'playing' && this.men.find((m) => !m.pid);
    if (!bot) return super.addPlayer(pid);
    this.payIn(pid);
    Object.assign(bot, { pid, name: this.room.nameOf(pid), hero: this.heroFor(pid) });
    this.wins = [0, 0]; this.round = 0; this.endAt = Date.now() + this.roundMs;
    this.newRound();
    this.ev.swap.push(bot.i);
  }

  handle(pid, a) {
    if (a.type === 'pick') {
      if (!HEROES[a.hero] || !Object.hasOwn(HEROES, a.hero)) throw new Error('Không có võ sĩ này');
      if (this.phase === 'playing' && this.players.includes(pid)) throw new Error('Đang đấu, hết trận mới đổi được');
      this.picks.set(pid, a.hero);
      return;
    }
    if (a.type === 'enter' && this.phase === 'playing' && !this.men.some((m) => !m.pid)) throw new Error('Võ đài đủ hai người rồi, chờ trận sau nhé');
    super.handle(pid, a);
  }

  steer(pid, o) {
    super.steer(pid, { ...o, b: false });
    if (this.phase !== 'playing' || !ACTS.includes(o.b) || this.isAuto(pid)) return;
    const m = this.men.find((q) => q.pid === pid);
    if (m) { m.want = o.b; m.wantAt = this.tickNo + 1; }
  }

  tickOnce() {
    this.tickNo += 1;
    const [a, b] = this.men, fight = this.stage === 'fight';
    this.left -= 1;
    for (const m of this.men) {
      const o = m === a ? b : a;
      if (fight && this.isAuto(m.pid)) this.think(m, o);
      if (m.inv > 0) m.inv -= 1;
      if (m.guard < 100 && m.st !== 'guard') m.guard = Math.min(100, m.guard + 1);
      m.t += 1;
      if (fight) this.act(m); else m.want = null;
      if (m.lock <= 0) this.pose(m, o, fight);
      const v = moveOf(m.st, m.hero);
      if (v && v.rush && m.t >= v.su && m.t < v.su + v.ac) m.vx = m.f * v.rush;
      step(m, fight ? m.mx : 0, fight ? m.my : 0);
      if (m.st === 'ak' && m.y >= 0) { m.st = 'idle'; m.lock = 0; m.t = 0; } // chạm đất là hết cú đá bay
    }
    this.apart(a, b);
    if (fight) {
      // Tính cả hai bên trước rồi mới trừ máu, để hai người ra đòn cùng lúc thì cùng trúng.
      const due = this.men.map((m) => this.striking(m, m === a ? b : a));
      due.forEach((v, i) => { if (v) this.strike(this.men[i], this.men[1 - i], v); });
      this.flyBalls();
    }
    this.referee();
    this.send();
  }

  // Tư thế khi rảnh tay: quay mặt vào nhau, giữ xuống là thủ.
  pose(m, o, fight) {
    if (m.y >= 0) m.f = Math.sign(o.x - m.x) || m.f;
    const st = this.stage === 'over' && m.st === 'win' ? 'win' : m.y < 0 ? 'air' : fight && m.my > 0.5 ? 'guard' : 'idle';
    if (st !== m.st) { m.st = st; m.t = 0; }
  }

  act(m) {
    if (!m.want || this.tickNo - m.wantAt > BUFFER) { m.want = null; return; }
    // Đấm trúng thì nối được cú tiếp theo mà không cần thu tay về.
    const chain = m.want === 'p' && m.landed && (m.st === 'p1' || m.st === 'p2') && m.t >= 3;
    if (m.lock > 0 && !chain) return;
    let st = choose(m, m.want, m.my, m.en);
    if (chain) st = m.st === 'p1' ? 'p2' : 'p3';
    m.want = null;
    if (!st) return;
    const v = moveOf(st, m.hero);
    if (st === 's') m.en -= COST;
    Object.assign(m, { st, t: 0, lock: total(v), landed: false, hitAt: -99 });
    if (v.lunge) m.vx = m.f * v.lunge;
  }

  striking(m, o) {
    const v = moveOf(m.st, m.hero);
    if (!v || m.t < v.su || m.t >= v.su + v.ac) return null;
    if (m.st === 's' && m.hero === 'lua') {
      if (m.t === v.su) this.balls.push({ id: ++this.ballId, x: m.x + m.f * 56, y: -66, f: m.f, by: m });
      return null;
    }
    if (v.every ? this.tickNo - m.hitAt < v.every : m.landed) return null;
    const dx = (o.x - m.x) * m.f;
    if (v.round ? Math.abs(dx) > v.reach : dx < -18 || dx > v.reach) return null;
    if (Math.abs(o.y - m.y) > 92 || (v.low && o.y < -28)) return null;
    return v;
  }

  strike(m, o, v, dir = Math.sign(o.x - m.x) || m.f, x = (m.x + o.x) / 2, y = Math.min(m.y, o.y) - (v.low ? 20 : 84)) {
    m.landed = true; m.hitAt = this.tickNo;
    if (o.inv > 0) return;
    const say = (dmg, kind) => this.ev.hit.push([o.i, m.i, Math.round(dmg), Math.round(x), Math.round(y), kind, m.combo]);
    let dmg = v.dmg * HEROES[m.hero].power * HEROES[o.hero].tough;
    if (o.st === 'guard' && o.f === -dir) {
      m.combo = 0; o.guard -= v.gd; o.hp = Math.max(1, o.hp - dmg * 0.12);
      m.en = Math.min(100, m.en + 3); o.en = Math.min(100, o.en + 4);
      if (o.guard > 0) { o.lock = 3; o.vx = dir * 190; say(dmg * 0.12, 1); return; }
      Object.assign(o, { guard: 60, st: 'hurt', t: 0, lock: 24, vx: dir * 260 });
      say(0, 2);
      return;
    }
    m.combo = o.st === 'hurt' && o.lock > 0 ? m.combo + 1 : 1;
    dmg *= Math.max(0.5, 1 - 0.09 * (m.combo - 1)); // chuỗi dài thì đòn sau nhẹ dần
    o.hp -= dmg;
    m.en = Math.min(100, m.en + dmg * 1.3); o.en = Math.min(100, o.en + dmg * 0.9);
    const last = v.every && m.t + v.every >= v.su + v.ac, up = v.up || (last ? 520 : 0);
    Object.assign(o, { st: 'hurt', t: 0, lock: v.stun, vx: dir * v.kb, want: null });
    if (up || o.y < 0) o.vy = -(up || 260);
    if (up) { if (o.y >= 0) o.y = -0.01; o.st = 'down'; o.lock = 19; o.inv = 23; }
    say(dmg, 0);
  }

  flyBalls() {
    this.balls = this.balls.filter((b) => {
      const o = this.men[1 - b.by.i], x0 = b.x, v = Core.MOVES.s_lua;
      b.x += b.f * 34;
      if (Math.abs(b.x) > HALF + 60) return false;
      if (o.inv <= 0 && o.y > -80 && (o.x - x0) * b.f > -20 && (o.x - b.x) * b.f < 24) { this.strike(b.by, o, v, b.f, b.x, b.y); return false; }
      return true;
    });
    const [p, q] = this.balls;
    if (p && q && p.f !== q.f && (q.x - p.x) * p.f < 40) { this.ev.poof.push([Math.round((p.x + q.x) / 2), -66]); this.balls = []; }
  }

  apart(a, b) {
    const rush = (m) => m.st === 's' && m.hero === 'ninja';
    if (rush(a) || rush(b) || Math.abs(a.y - b.y) > 84 || a.st === 'down' || b.st === 'down') return;
    const d = b.x - a.x, lack = BODY - Math.abs(d);
    if (lack <= 0) return;
    const s = Math.sign(d) || (a.i ? -1 : 1);
    a.x = Math.max(-HALF, Math.min(HALF, a.x - s * lack / 2)); b.x = Math.max(-HALF, Math.min(HALF, b.x + s * lack / 2));
    if (Math.abs(b.x - a.x) < BODY) { if (Math.abs(a.x) === HALF) b.x = a.x + s * BODY; else a.x = b.x - s * BODY; }
  }

  referee() {
    const [a, b] = this.men;
    if (this.stage === 'intro') { if (this.left <= 0) { this.stage = 'fight'; this.left = ROUND; } return; }
    if (this.stage === 'over') {
      if (this.left > 0) return;
      if (Math.max(...this.wins) >= WINS || this.round >= MAX_ROUNDS) this.endAt = Date.now(); else this.newRound();
      return;
    }
    const ko = a.hp <= 0 || b.hp <= 0;
    if (!ko && this.left > 0) return;
    const d = Math.max(0, a.hp) - Math.max(0, b.hp), win = Math.abs(d) < 0.5 ? null : d > 0 ? 0 : 1;
    if (win !== null) this.wins[win] += 1;
    this.stage = 'over'; this.left = OVER; this.how = ko ? 'ko' : 'gio'; this.roundWin = win;
    this.balls = [];
    for (const m of this.men) {
      m.want = null; m.mx = m.my = 0;
      if (m.hp <= 0) { Object.assign(m, { hp: 0, st: 'down', t: 0, lock: 999, inv: 999 }); if (m.y >= 0) { m.y = -0.01; m.vy = -420; } }
      else if (m.i === win) Object.assign(m, { st: 'win', t: 0, lock: 0 });
    }
  }

  /* ----- Máy chơi: có tính toán nhưng hay hớ ----- */
  think(m, o) {
    const b = m.brain, d = Math.abs(o.x - m.x), f = Math.sign(o.x - m.x) || 1;
    const foe = moveOf(o.st, o.hero), danger = foe && o.t < foe.su + foe.ac && (d < foe.reach + 40 || o.st === 's');
    const ball = this.balls.find((q) => q.by === o && (m.x - q.x) * q.f > 0 && Math.abs(m.x - q.x) < 190);
    // Mỗi đòn của đối thủ chỉ quyết định một lần là có đỡ hay không.
    const key = ball ? `b${ball.id}` : danger ? `${o.st}${this.tickNo - o.t}` : null;
    if (key && b.key !== key) { b.key = key; b.react = this.rnd() < 0.42 ? (this.rnd() < 0.25 ? 'jump' : 'guard') : null; }
    if (key && b.react) { m.mx = b.react === 'jump' ? f : 0; m.my = b.react === 'jump' ? -1 : 1; return; }
    if (this.tickNo < (b.next || 0)) return;
    b.next = this.tickNo + 3 + Math.floor(this.rnd() * 6);
    m.my = 0;
    const r = this.rnd(), hit = (k) => { m.want = k; m.wantAt = this.tickNo; };
    if (m.en >= COST && r < 0.3) {
      const good = { lua: d > 170, vat: d < 200 && o.y > -20, ninja: d > 90 && d < 330, bep: d < 100 }[m.hero];
      if (good) { hit('s'); return; }
    }
    if (d < 98) {
      if (m.landed && (m.st === 'p1' || m.st === 'p2')) { if (r < 0.75) { hit('p'); b.next = this.tickNo + 3; } return; }
      if (r < 0.34) hit('p'); else if (r < 0.52) hit('k'); else if (r < 0.62) { m.my = 1; hit('k'); } else m.mx = r < 0.85 ? -f : 0;
    } else {
      m.mx = r < 0.72 ? f : r < 0.86 ? 0 : -f;
      if (d < 230 && d > 120 && r > 0.6 && r < 0.72) { m.my = -1; b.next = this.tickNo + 8; b.kick = true; } // nhảy vào đá
    }
    if (m.y < -60 && b.kick) { b.kick = false; hit('k'); }
  }

  /* ----- Gửi cho trình duyệt ----- */
  row(m) { return [Math.round(m.vx), Math.round(m.vy), m.f, m.st, m.t, r1(Math.max(0, m.lock)), Math.ceil(m.hp), Math.floor(m.en), Math.max(0, Math.round(m.guard)), m.inv > 0 ? 1 : 0]; }
  state() { return { s: this.stage, left: Math.max(0, this.left), n: this.round, w: this.wins, win: this.stage === 'over' ? this.roundWin : null, how: this.how }; }
  moreSync() { return { rd: this.state(), balls: this.balls.map((b) => [b.id, r1(b.x), b.y, b.f]) }; }
  snapshot() {
    const out = { ...super.snapshot(), rd: this.state() };
    if (this.balls.length) out.balls = this.balls.map((b) => [b.id, r1(b.x), b.y, b.f]);
    return out;
  }
  view() { return { ...super.view(), picks: Object.fromEntries([...this.picks].filter(([p]) => this.room.member(p))) }; }

  finish() {
    const [a, b] = this.men, [x, y] = this.wins;
    const win = x === y ? null : x > y ? a : b;
    this.payOut(win && win.pid ? [win.pid] : []);
    if (win) { win.kills += 1; (win === a ? b : a).deaths += 1; }
    this.result = { winners: win && win.pid ? [win.pid] : [], win: win ? win.i : null, wins: [x, y], rows: this.men.map((m) => this.describe(m)) };
    const end = win && win.pid && this.players.length > 1 ? `, ăn hũ ${this.pot} xu` : '';
    this.room.log(win ? `${win.name} thắng ${Math.max(x, y)}–${Math.min(x, y)}${end} 🥋` : `Hòa ${x}–${y}, trả lại tiền vào cửa 🥋`);
  }
}
module.exports = { Vo };
