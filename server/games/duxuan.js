'use strict';
// Đóm Du Xuân: đổ xúc xắc đi vòng quanh bàn 20 ô, mua đất du lịch, thu tiền ghé chơi.
// Bản đơn giản: không xây nhà, không đấu giá, không thế chấp; hết số vòng thì ai giàu nhất thắng.
const ENTRY = 30; // xu góp hũ, người giàu nhất ăn cả
const START_CASH = 1500; // lộc khởi đầu (tiền trong ván, không phải xu)
const PASS_BONUS = 200;
const MAX_ROUNDS = 10;
const TURN_MS = Number(process.env.DX_TURN_MS) || 30000;
// Nhịp chơi chậm cho dễ theo dõi: xúc xắc lăn, quân đi từng ô, dừng lại xem kết quả rồi mới qua lượt.
const DICE_MS = 1000, STEP_MS = 300, ARRIVE_MS = 500;
const SHOW_MS = Number(process.env.DX_SHOW_MS) || 2400;

// type: start | land | card | tax | jam | market | pagoda
const BOARD = [
  { type: 'start', name: 'Giao Thừa', icon: '🎆' },
  { type: 'land', name: 'Sa Pa', icon: '🏔️', price: 60, group: 0 },
  { type: 'card', name: 'Bao Lì Xì', icon: '🧧' },
  { type: 'land', name: 'Mộc Châu', icon: '🌸', price: 80, group: 0 },
  { type: 'tax', name: 'Tiền Điện Tết', icon: '💡', amount: 100 },
  { type: 'jam', name: 'Kẹt Xe Về Quê', icon: '🚗' },
  { type: 'land', name: 'Phố Cổ Hà Nội', icon: '🏮', price: 100, group: 1 },
  { type: 'land', name: 'Hồ Gươm', icon: '🐢', price: 120, group: 1 },
  { type: 'card', name: 'Bao Lì Xì', icon: '🧧' },
  { type: 'land', name: 'Cố Đô Huế', icon: '🏯', price: 140, group: 2 },
  { type: 'market', name: 'Chợ Hoa Tết', icon: '💐' },
  { type: 'land', name: 'Hội An', icon: '🏮', price: 160, group: 2 },
  { type: 'land', name: 'Đà Nẵng', icon: '🌉', price: 180, group: 3 },
  { type: 'land', name: 'Nha Trang', icon: '🏖️', price: 200, group: 3 },
  { type: 'card', name: 'Bao Lì Xì', icon: '🧧' },
  { type: 'pagoda', name: 'Đi Lễ Chùa', icon: '🛕' },
  { type: 'land', name: 'Đà Lạt', icon: '🌲', price: 220, group: 4 },
  { type: 'land', name: 'Phú Quốc', icon: '🏝️', price: 240, group: 4 },
  { type: 'land', name: 'Chợ Bến Thành', icon: '🛍️', price: 280, group: 5 },
  { type: 'land', name: 'Phố Đi Bộ Nguyễn Huệ', icon: '🌃', price: 320, group: 5 },
];
const JAM = BOARD.findIndex((c) => c.type === 'jam');
const rentOf = (cell) => Math.round(cell.price / 4 / 5) * 5;

// Thẻ lì xì vui: v = lộc cộng/trừ, go = đi tới ô, each = mỗi người đưa/nhận.
const CARDS = [
  { text: 'Lì xì đầu năm của ông bà', v: 100 },
  { text: 'Trúng thưởng tất niên công ty', v: 150 },
  { text: 'Nhặt được bao lì xì rơi trước ngõ', v: 50 },
  { text: 'Sếp phát thưởng nóng ngày khai xuân', v: 120 },
  { text: 'Bán hết chậu quất ngày 30 Tết', v: 80 },
  { text: 'Vé xe Tết tăng giá gấp đôi', v: -80 },
  { text: 'Sắm Tết quá tay, ví mỏng dính', v: -100 },
  { text: 'Luộc bánh chưng quên canh nước, khét nồi', v: -50 },
  { text: 'Mua nhầm cành đào giả', v: -60 },
  { text: 'Thức đón giao thừa, bay về ô Giao Thừa', go: 0 },
  { text: 'Kẹt xe về quê, nghỉ một lượt', go: JAM },
  { text: 'Đi chúc Tết cả bàn, lì xì mỗi người 20', each: -20 },
  { text: 'Cả bàn mừng tuổi bạn, mỗi người 20', each: 20 },
];

const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

class DuXuan {
  static meta = { id: 'duxuan', name: 'Cờ Tỷ Phú', minPlayers: 2, maxPlayers: 4, bots: true, icon: '🎲' };
  constructor(room, rnd = Math.random) { this.room = room; this.rnd = rnd; this.phase = 'waiting'; }

  start() {
    const seats = this.room.seats().map((p) => p.id);
    this.players = seats.filter((p) => this.room.coinsOf(p) >= ENTRY);
    if (this.players.length < 2) throw new Error(`Cần ít nhất 2 người có từ ${ENTRY} xu`);
    this.pot = 0;
    for (const p of this.players) { this.room.addCoins(p, -ENTRY); this.pot += ENTRY; }
    this.cash = Object.fromEntries(this.players.map((p) => [p, START_CASH]));
    this.pos = Object.fromEntries(this.players.map((p) => [p, 0]));
    this.skip = Object.fromEntries(this.players.map((p) => [p, false]));
    this.out = [];
    this.owner = BOARD.map(() => null);
    this.deck = shuffle(CARDS.map((_, i) => i), this.rnd);
    this.jar = 0; // hũ Chợ Hoa: tiền phạt dồn vào, ai đến ô Chợ Hoa thì hốt
    this.turn = 0;
    this.round = 1;
    this.stage = 'roll';
    this.dice = null;
    this.move = null; // {seq, pid, from, steps}
    this.seq = 0;
    this.events = [];
    this.card = null;
    this.result = null; this.results = null; this.winner = null;
    this.phase = 'playing';
    this.room.log(`Cờ Tỷ Phú (Đóm Du Xuân) bắt đầu! Mỗi người ${START_CASH} lộc, chơi ${MAX_ROUNDS} vòng, hũ ${this.pot} xu.`);
    this.beginTurn();
  }

  turnPlayer() { return this.phase === 'playing' ? this.players[this.turn] : null; }
  alive() { return this.players.filter((p) => !this.out.includes(p)); }
  isBot(p) { const m = this.room.member(p); return m && (m.isBot || m.autoBot); }
  name(p) { return this.room.nameOf(p); }
  say(text) { this.events.push({ t: Date.now(), text, seq: this.seq }); if (this.events.length > 8) this.events.shift(); }
  worth(p) { return this.cash[p] + BOARD.reduce((t, c, i) => t + (this.owner[i] === p ? c.price : 0), 0); }
  ownsGroup(p, g) { return BOARD.every((c, i) => c.group !== g || this.owner[i] === p); }

  beginTurn() {
    this.stageAt = Date.now();
    this.deadline = Date.now() + TURN_MS;
    this.tickNow = true;
  }

  // Chuyển lượt, bỏ qua người đã phá sản; Kẹt xe thì mất lượt.
  nextTurn() {
    if (this.alive().length <= 1) return this.finish();
    for (let guard = 0; guard < 20; guard++) {
      const prev = this.turn;
      do { this.turn = (this.turn + 1) % this.players.length; } while (this.out.includes(this.players[this.turn]));
      if (this.turn <= prev) {
        this.round += 1;
        if (this.round > MAX_ROUNDS) return this.finish();
      }
      const p = this.players[this.turn];
      if (this.skip[p]) { this.skip[p] = false; this.say(`${this.name(p)} còn kẹt xe, mất lượt này 🚗`); continue; }
      break;
    }
    this.stage = 'roll';
    this.beginTurn();
  }

  // Trả tiền; thiếu thì bán đất cho ngân hàng nửa giá, vẫn thiếu thì phá sản.
  pay(p, amount, to = null) {
    if (this.cash[p] < amount) this.liquidate(p, amount);
    const paid = Math.min(amount, this.cash[p]);
    this.cash[p] -= paid;
    if (to === 'jar') this.jar += paid;
    else if (to) this.cash[to] += paid;
    if (paid < amount) this.bankrupt(p);
    return paid;
  }

  liquidate(p, need) {
    const mine = BOARD.map((c, i) => i).filter((i) => this.owner[i] === p).sort((a, b) => BOARD[a].price - BOARD[b].price);
    for (const i of mine) {
      if (this.cash[p] >= need) break;
      this.owner[i] = null;
      this.cash[p] += BOARD[i].price / 2;
      this.say(`${this.name(p)} bán ${BOARD[i].name} lấy ${BOARD[i].price / 2} lộc`);
    }
  }

  bankrupt(p) {
    if (this.out.includes(p)) return;
    this.out.push(p);
    this.cash[p] = 0;
    this.owner = this.owner.map((o) => (o === p ? null : o));
    this.say(`${this.name(p)} cháy túi, dừng cuộc du xuân 😵`);
    this.room.log(`${this.name(p)} cháy túi trong Cờ Tỷ Phú`);
  }

  roll(p) {
    const a = 1 + Math.floor(this.rnd() * 6), b = 1 + Math.floor(this.rnd() * 6);
    this.dice = { a, b, seq: ++this.seq };
    const from = this.pos[p];
    const steps = a + b;
    const to = (from + steps) % BOARD.length;
    this.move = { seq: this.seq, pid: p, from, steps };
    this.pos[p] = to;
    this.card = null;
    this.say(`${this.name(p)} đổ ${a} + ${b} = ${steps}, đi tới ${BOARD[to].name}`);
    // Chờ xúc xắc lăn và quân đi hết từng ô rồi mới tính ô đến.
    this.stage = 'moving';
    this.wait(DICE_MS + steps * STEP_MS + ARRIVE_MS);
  }

  wait(ms) { this.waitUntil = Date.now() + ms; this.tickNow = true; }

  arrive(p) {
    const m = this.move;
    if (m && m.from + m.steps >= BOARD.length) {
      this.cash[p] += PASS_BONUS;
      this.say(`${this.name(p)} qua Giao Thừa, nhận ${PASS_BONUS} lộc 🎆`);
    }
    this.land(p);
  }

  land(p) {
    const i = this.pos[p];
    const cell = BOARD[i];
    switch (cell.type) {
      case 'land': {
        const o = this.owner[i];
        if (o === null) {
          if (this.cash[p] >= cell.price) { this.stage = 'buy'; this.beginTurn(); return; }
          this.say(`${this.name(p)} chưa đủ lộc mua ${cell.name}`);
        } else if (o !== p) {
          const rent = rentOf(cell) * (this.ownsGroup(o, cell.group) ? 2 : 1);
          const paid = this.pay(p, rent, o);
          this.say(`${this.name(p)} ghé ${cell.name}, trả ${this.name(o)} ${paid} lộc tiền du lịch`);
        }
        break;
      }
      case 'card': return this.drawCard(p);
      case 'tax': {
        const paid = this.pay(p, cell.amount, 'jar');
        this.say(`${this.name(p)} đóng ${paid} lộc tiền điện Tết, bỏ vào hũ Chợ Hoa`);
        break;
      }
      case 'jam':
        this.skip[p] = true;
        this.say(`${this.name(p)} kẹt xe về quê, nghỉ lượt sau`);
        break;
      case 'market':
        if (this.jar) { this.say(`${this.name(p)} hốt hũ Chợ Hoa ${this.jar} lộc 💐`); this.cash[p] += this.jar; this.jar = 0; }
        else this.say(`${this.name(p)} dạo Chợ Hoa, hũ đang trống`);
        break;
      case 'pagoda': {
        const v = 50 + Math.floor(this.rnd() * 11) * 10;
        this.cash[p] += v;
        this.say(`${this.name(p)} đi lễ chùa, hái lộc đầu năm ${v} lộc 🌿`);
        break;
      }
      default: break;
    }
    this.endMove(p);
  }

  drawCard(p) {
    if (!this.deck.length) this.deck = shuffle(CARDS.map((_, i) => i), this.rnd);
    const c = CARDS[this.deck.pop()];
    this.card = { pid: p, text: c.text, v: c.v || (c.each ? c.each * (this.alive().length - 1) : 0), seq: this.seq };
    this.say(`🧧 ${this.name(p)}: ${c.text}`);
    if (c.v > 0) this.cash[p] += c.v;
    else if (c.v < 0) this.pay(p, -c.v, 'jar');
    else if (c.each) {
      for (const q of this.alive()) {
        if (q === p) continue;
        if (c.each > 0) this.pay(q, c.each, p); else this.pay(p, -c.each, q);
      }
    } else if (c.go !== undefined) {
      if (c.go === 0) { this.cash[p] += PASS_BONUS; }
      this.move = { seq: ++this.seq, pid: p, from: this.pos[p], steps: (c.go - this.pos[p] + BOARD.length) % BOARD.length, jump: true };
      this.card.seq = this.seq;
      this.pos[p] = c.go;
      if (c.go === JAM) this.skip[p] = true;
    }
    this.endMove(p);
  }

  // Dừng lại cho cả bàn xem chuyện gì vừa xảy ra rồi mới qua lượt.
  endMove() {
    this.stage = 'show';
    this.wait(SHOW_MS + (this.card && this.card.seq === this.seq ? 1200 : 0) + (this.move && this.move.jump && this.move.seq === this.seq ? 1000 : 0));
  }

  finish() {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this.stage = 'over';
    const alive = this.alive();
    const best = Math.max(...alive.map((p) => this.worth(p)));
    const winners = alive.filter((p) => this.worth(p) === best);
    const share = Math.floor(this.pot / winners.length);
    this.results = {};
    for (const p of this.players) this.results[p] = -ENTRY;
    for (const p of winners) { this.room.addCoins(p, share); this.results[p] = share - ENTRY; }
    this.winner = winners.length === 1 ? winners[0] : null;
    this.result = { winners, worth: Object.fromEntries(this.players.map((p) => [p, this.out.includes(p) ? 0 : this.worth(p)])), pot: this.pot };
    const names = winners.map((p) => this.name(p)).join(', ');
    this.say(`Hết cuộc du xuân! ${names} giàu nhất với ${best} lộc 🏆`);
    this.room.log(`${names} thắng Cờ Tỷ Phú, ${winners.length > 1 ? 'chia' : 'ăn'} hũ ${this.pot} xu 🎉`);
  }

  handle(pid, a) {
    if (this.phase !== 'playing') throw new Error('Ván chưa bắt đầu');
    if (!this.players.includes(pid)) throw new Error('Bạn không chơi ván này');
    if (a.type === 'resign') { this.bankrupt(pid); if (this.turnPlayer() === pid) this.nextTurn(); else if (this.alive().length <= 1) this.finish(); this.tickNow = true; return; }
    if (this.turnPlayer() !== pid) throw new Error('Chưa tới lượt bạn');
    if (a.type === 'roll') {
      if (this.stage !== 'roll') throw new Error('Đã đổ xúc xắc rồi');
      this.roll(pid);
    } else if (a.type === 'buy' || a.type === 'skip') {
      if (this.stage !== 'buy') throw new Error('Không có đất để mua');
      const i = this.pos[pid];
      const cell = BOARD[i];
      if (a.type === 'buy') {
        if (this.cash[pid] < cell.price) throw new Error('Không đủ lộc');
        this.cash[pid] -= cell.price;
        this.owner[i] = pid;
        this.say(`${this.name(pid)} mua ${cell.name} giá ${cell.price} lộc${this.ownsGroup(pid, cell.group) ? ', gom đủ cặp, tiền ghé chơi x2!' : ''}`);
      } else this.say(`${this.name(pid)} không mua ${cell.name}`);
      this.endMove(pid);
    } else throw new Error('Hành động không hợp lệ');
    this.tickNow = true;
  }

  botPace() { return this.stage === 'buy' ? 1.8 : this.stage === 'roll' ? 1.4 : 1; }

  botAction(pid) {
    // Máy cũng "ngẫm" một chút cho người xem kịp theo dõi.
    if (Date.now() - (this.stageAt || 0) < (this.stage === 'buy' ? 1500 : 1200)) return null;
    if (this.stage === 'roll') return { type: 'roll' };
    if (this.stage === 'buy') {
      const cell = BOARD[this.pos[pid]];
      const keep = this.round >= MAX_ROUNDS - 1 ? 0 : 150;
      return { type: this.cash[pid] - cell.price >= keep ? 'buy' : 'skip' };
    }
    return null;
  }

  // Người chơi ngồi im quá lâu thì tự đổ / bỏ qua mua.
  tickDelay() {
    if (this.phase !== 'playing') return 0;
    if (this.stage === 'moving' || this.stage === 'show') return Math.max(50, this.waitUntil - Date.now());
    if (this.isBot(this.turnPlayer())) return 0;
    return Math.max(200, this.deadline - Date.now());
  }

  tick() {
    if (this.phase !== 'playing') return;
    const p = this.turnPlayer();
    if (this.stage === 'moving' || this.stage === 'show') {
      if (Date.now() < this.waitUntil - 30) return;
      if (this.stage === 'moving') this.arrive(p); else this.nextTurn();
      return;
    }
    if (Date.now() < this.deadline - 50 || this.isBot(p)) return;
    if (this.stage === 'roll') { this.say(`${this.name(p)} ngủ quên, Đóm đổ giùm`); this.roll(p); }
    else if (this.stage === 'buy') { this.say(`${this.name(p)} suy nghĩ lâu quá, bỏ qua lượt mua`); this.endMove(p); }
  }

  view() {
    return {
      phase: this.phase, players: this.players || [], pot: this.pot || 0, entry: ENTRY,
      board: BOARD.map((c, i) => ({ ...c, rent: c.price ? rentOf(c) : undefined, owner: this.owner ? this.owner[i] : null })),
      cash: this.cash || {}, pos: this.pos || {}, skip: this.skip || {}, out: this.out || [],
      worth: this.players ? Object.fromEntries(this.players.map((p) => [p, this.out.includes(p) ? 0 : this.worth(p)])) : {},
      turn: this.turnPlayer(), stage: this.stage, seq: this.seq, timing: { dice: DICE_MS, step: STEP_MS }, dice: this.dice, move: this.move, card: this.card,
      round: this.round, maxRounds: MAX_ROUNDS, jar: this.jar || 0, events: this.events || [],
      left: this.deadline ? Math.max(0, this.deadline - Date.now()) : 0, turnMs: TURN_MS, startCash: START_CASH, passBonus: PASS_BONUS,
      result: this.result, results: this.results, winner: this.winner,
    };
  }
}

module.exports = { DuXuan, BOARD, CARDS, rentOf };
