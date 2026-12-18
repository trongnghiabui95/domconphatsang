'use strict';
// Đoán Giá Tết: mọi người cùng đoán giá một món đồ, ai gần nhất mà không vượt giá thì ăn điểm.
const { ITEMS } = require('./quizdata');
const { pickFresh } = require('./tracnghiem');
const ENTRY = 30;
const ROUNDS = 5;
const GUESS_MS = Number(process.env.DOANGIA_GUESS_MS) || 25000;
const REVEAL_MS = Number(process.env.DOANGIA_REVEAL_MS) || 6500;
const MAX_PRICE = 100000000;

class DoanGia {
  static meta = { id: 'doangia', name: 'Đoán Giá Tết', minPlayers: 1, maxPlayers: 8, bots: true, icon: '🏷️' };
  constructor(room, rnd = Math.random) { this.room = room; this.rnd = rnd; this.phase = 'waiting'; this.used = new Set(); }

  start() {
    this.players = this.room.seats().map((p) => p.id).filter((p) => this.room.coinsOf(p) >= ENTRY);
    if (!this.players.length) throw new Error(`Cần ít nhất ${ENTRY} xu để vào chơi`);
    this.pot = 0;
    for (const p of this.players) { this.room.addCoins(p, -ENTRY); this.pot += ENTRY; }
    this.points = Object.fromEntries(this.players.map((p) => [p, 0]));
    this.queue = pickFresh(ITEMS.map((x, i) => i), ROUNDS, this.used, this.rnd);
    this.round = -1;
    this.history = [];
    this.result = null; this.results = null; this.winner = null;
    this.phase = 'playing';
    this.room.log(`Đoán Giá Tết bắt đầu! ${ROUNDS} món đồ, hũ ${this.pot} xu.`);
    this.nextItem();
  }

  isBot(p) { const m = this.room.member(p); return m && (m.isBot || m.autoBot); }

  nextItem() {
    this.round += 1;
    const [emoji, name, note, price] = ITEMS[this.queue[this.round]];
    this.item = { emoji, name, note, price };
    this.stage = 'guess';
    this.guesses = {};
    this.deadline = Date.now() + GUESS_MS;
    this.roundResult = null;
    // Đóm máy đoán ngay, lệch giá thật một khoảng ngẫu nhiên.
    for (const p of this.players) {
      if (this.isBot(p)) this.guesses[p] = roundPrice(price * (0.6 + this.rnd() * 0.6));
    }
  }

  tickDelay() {
    if (this.phase !== 'playing') return 0;
    if (this.stage === 'reveal') return REVEAL_MS;
    if (this.players.every((p) => p in this.guesses)) return 900;
    return Math.max(200, this.deadline - Date.now());
  }

  tick() {
    if (this.phase !== 'playing') return;
    if (this.stage === 'reveal') {
      if (this.round + 1 >= ROUNDS) return this.finish();
      return this.nextItem();
    }
    if (!this.players.every((p) => p in this.guesses) && Date.now() < this.deadline - 50) return;
    this.reveal();
  }

  reveal() {
    const price = this.item.price;
    const valid = Object.entries(this.guesses).filter(([, v]) => v <= price);
    let winners = [];
    if (valid.length) {
      const best = Math.max(...valid.map(([, v]) => v));
      winners = valid.filter(([, v]) => v === best).map(([p]) => p);
    }
    const exact = winners.length && this.guesses[winners[0]] === price;
    for (const p of winners) this.points[p] += exact ? 3 : 1;
    this.stage = 'reveal';
    this.roundResult = { price, guesses: { ...this.guesses }, winners, exact: !!exact };
    this.history.push({ item: this.item, winners, exact: !!exact });
    const who = winners.map((p) => this.room.nameOf(p)).join(', ');
    this.room.log(winners.length
      ? `${this.item.name}: giá ${price.toLocaleString('vi-VN')}đ. ${who} ${exact ? 'đoán TRÚNG PHÓC, +3 điểm 🎯' : 'gần nhất, +1 điểm'}`
      : `${this.item.name}: giá ${price.toLocaleString('vi-VN')}đ. Ai cũng đoán vượt giá, không ai có điểm 😅`);
  }

  finish() {
    this.phase = 'ended';
    const best = Math.max(...this.players.map((p) => this.points[p]));
    const winners = best > 0 ? this.players.filter((p) => this.points[p] === best) : [];
    this.results = {};
    if (!winners.length) {
      for (const p of this.players) { this.room.addCoins(p, ENTRY); this.results[p] = 0; }
      this.room.log('Không ai ghi điểm, trả lại tiền vào cửa');
    } else {
      const share = Math.floor(this.pot / winners.length);
      for (const p of this.players) {
        const got = winners.includes(p) ? share : 0;
        this.room.addCoins(p, got);
        this.results[p] = got - ENTRY;
      }
      this.room.log(`${winners.map((p) => this.room.nameOf(p)).join(', ')} đoán giá giỏi nhất (${best} điểm), ăn hũ ${this.pot} xu 🏷️`);
    }
    this.winner = winners.length === 1 ? winners[0] : null;
    this.result = { winners, pot: this.pot, points: { ...this.points } };
  }

  handle(pid, a) {
    if (this.phase !== 'playing') throw new Error('Ván chưa bắt đầu');
    if (!this.players.includes(pid)) throw new Error('Bạn không chơi ván này');
    if (a.type !== 'guess') throw new Error('Hành động không hợp lệ');
    if (this.stage !== 'guess') throw new Error('Đang công bố giá, chờ món tiếp theo');
    const v = Math.round(Number(a.value));
    if (!Number.isFinite(v) || v < 1000 || v > MAX_PRICE) throw new Error('Giá phải từ 1.000đ tới 100 triệu');
    this.guesses[pid] = v;
    // Mọi người đã đoán thì công bố sớm.
    if (this.players.every((p) => p in this.guesses)) this.tickNow = true;
  }

  view(pid) {
    if (this.phase === 'waiting') return { phase: 'waiting', entry: ENTRY, rounds: ROUNDS };
    const showAll = this.stage === 'reveal' || this.phase === 'ended';
    return {
      phase: this.phase, players: this.players, entry: ENTRY, rounds: ROUNDS, round: this.round, pot: this.pot,
      stage: this.stage, left: Math.max(0, this.deadline - Date.now()), guessMs: GUESS_MS,
      item: { emoji: this.item.emoji, name: this.item.name, note: this.item.note },
      submitted: Object.keys(this.guesses), myGuess: this.guesses[pid] || null,
      points: this.points, roundResult: showAll ? this.roundResult : null, history: this.history,
      result: this.result, results: this.results, winner: this.winner,
    };
  }
}

function roundPrice(v) {
  const step = v >= 1000000 ? 50000 : v >= 100000 ? 5000 : 1000;
  return Math.max(1000, Math.round(v / step) * step);
}

module.exports = { DoanGia, roundPrice };
