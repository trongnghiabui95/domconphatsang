'use strict';
// Phần chung của các trò hỗn chiến (Húc Đóm, Đặt Bom Đóm): nhân vật, máy cho đủ quân, tính lần hạ, chia hũ.
// Trò con cần có: setup(), place(m), tickOnce(), row(m), và tùy chọn moreSync().
const { LiveGame, TICK } = require('./live');
const RESPAWN = 2500 / TICK;
const BOTS = ['Đóm Mập', 'Đóm Lì', 'Đóm Quậy', 'Đóm Ngố', 'Đóm Tăng Động', 'Đóm Ngủ Gật', 'Đóm Hóng Hớt'];
const r1 = (v) => Math.round(v * 10) / 10;

class Brawl extends LiveGame {
  static minMen = 6;
  static events = []; // tên các sự kiện riêng của từng trò

  constructor(room, rnd) { super(room, rnd); this.men = []; this.stream = this.constructor.meta.id; }

  begin(players) {
    this.men = [];
    this.clearEvents();
    this.setup();
    for (const p of players) this.addPlayer(p);
    for (let i = 0; this.men.length < this.constructor.minMen; i++) this.addMan(null, BOTS[i % BOTS.length]);
    this.clearEvents();
    this.room.log(this.hello());
  }
  hello() { return `${this.constructor.meta.name} bắt đầu! ${Math.round(this.roundMs / 1000)} giây, hũ ${this.pot} xu.`; }

  clearEvents() {
    this.ev = { fresh: [], born: [], dead: [] };
    for (const k of this.constructor.events) this.ev[k] = [];
  }

  addPlayer(pid) { this.payIn(pid); this.addMan(pid, this.room.nameOf(pid)); }

  addMan(pid, name) {
    const m = { i: this.men.length, pid, name, kills: 0, deaths: 0, alive: false, x: 0, y: 0 };
    this.men.push(m);
    this.spawn(m);
    this.ev.fresh.push(this.describe(m));
  }

  spawn(m) {
    Object.assign(m, { alive: true, mx: 0, my: 0, trig: false, brain: {} });
    this.place(m);
    this.ev.born.push([m.i, r1(m.x), r1(m.y)]);
  }

  steer(pid, { b, x, y, n }) {
    if (this.phase !== 'playing' || ![x, y].every((v) => typeof v === 'number' && Number.isFinite(v))) return;
    const m = this.men.find((o) => o.pid === pid);
    if (!m || !m.alive || this.isAuto(pid)) return;
    const d = Math.max(1, Math.hypot(x, y));
    m.mx = x / d; m.my = y / d;
    if (b) m.trig = true;
    if (Number.isSafeInteger(n)) m.ack = n; // lệnh mới nhất đã nhận, để trình duyệt biết phải dự đoán tiếp từ đâu
  }

  // Trả về những ai còn sống, và cho người hết giờ chờ vào lại.
  living() {
    for (const m of this.men) if (!m.alive && this.tickNo >= m.backAt) this.spawn(m);
    return this.men.filter((m) => m.alive);
  }

  kill(m, by) {
    m.alive = false; m.deaths += 1; m.backAt = this.tickNo + RESPAWN;
    if (by && by !== m) by.kills += 1;
    this.ev.dead.push([m.i, by ? by.i : -1]);
  }

  send() { this.room.stream(this.stream, this.snapshot()); this.clearEvents(); }

  describe(m) { return { i: m.i, pid: m.pid, name: m.name }; }
  snapshot() {
    const out = { t: this.tickNo, l: this.timeLeft(), p: this.men.filter((m) => m.alive).map((m) => [m.i, r1(m.x), r1(m.y), ...this.row(m)]), ack: this.men.filter((m) => m.alive && m.ack).map((m) => [m.i, m.ack]) };
    for (const k of Object.keys(this.ev)) if (this.ev[k].length) out[k] = this.ev[k];
    return out;
  }
  syncBody() {
    return {
      men: this.men.map((m) => ({ ...this.describe(m), kills: m.kills, deaths: m.deaths, alive: m.alive, x: m.x, y: m.y, row: m.alive ? this.row(m) : null })),
      ...this.moreSync(),
    };
  }
  moreSync() { return {}; }

  finish() {
    const val = (m) => m.kills * 1000 - m.deaths, real = this.men.filter((m) => m.pid);
    const top = Math.max(...real.map(val)), winners = real.filter((m) => val(m) === top).map((m) => m.pid);
    this.payOut(winners);
    const rows = this.men.map((m) => ({ ...this.describe(m), kills: m.kills, deaths: m.deaths })).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    this.result = { winners, rows };
    this.room.log(`Hết giờ! ${winners.map((p) => this.room.nameOf(p)).join(', ')} hạ nhiều nhất, ăn hũ ${this.pot} xu ${this.constructor.meta.icon}`);
  }
}

module.exports = { Brawl, r1 };
