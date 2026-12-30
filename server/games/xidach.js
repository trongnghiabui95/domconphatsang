'use strict';
const { makeDeck, shuffle, cardId } = require('./cards');

// Điểm 1 lá theo luật xì dách: 2..10 như số, J Q K = 10, A tính riêng.
const rank = (c) => (c.r === 15 ? 2 : c.r); // trong bộ bài chung, 15 là lá "2"
function baseValue(c) {
  const r = rank(c);
  if (r === 14) return 0; // Át
  if (r >= 11) return 10;
  return r;
}

// Tính điểm tốt nhất ≤ 21. Át: 2 lá = 11 hoặc 10; 3 lá = 10 hoặc 1; từ 4 lá = 1.
function handTotal(cards) {
  const aces = cards.filter((c) => rank(c) === 14).length;
  const base = cards.reduce((s, c) => s + baseValue(c), 0);
  const opts = cards.length <= 2 ? [11, 10, 1] : cards.length === 3 ? [10, 1] : [1];
  let totals = [base];
  for (let i = 0; i < aces; i++) totals = totals.flatMap((t) => opts.map((o) => t + o));
  const ok = totals.filter((t) => t <= 21);
  return ok.length ? Math.max(...ok) : Math.min(...totals);
}

// Phân loại bài: thứ hạng càng lớn càng mạnh.
function classify(cards) {
  const total = handTotal(cards);
  if (cards.length === 2) {
    const a = cards.filter((c) => rank(c) === 14).length;
    if (a === 2) return { kind: 'xiban', label: 'Xì bàn', rank: 5, total: 21, mult: 2 };
    if (a === 1 && cards.some((c) => baseValue(c) === 10)) return { kind: 'xidach', label: 'Xì dách', rank: 4, total: 21, mult: 2 };
  }
  if (total > 21) return { kind: 'quac', label: `Quắc (${total})`, rank: 0, total, mult: 1 };
  if (cards.length === 5) return { kind: 'ngulinh', label: `Ngũ linh (${total})`, rank: 3, total, mult: 2 };
  return { kind: 'diem', label: `${total} điểm`, rank: 1, total, mult: 1 };
}

// So bài người chơi với nhà cái. Trả về hệ số: +n thắng, -n thua, 0 hòa.
function compare(player, dealer) {
  const p = classify(player), d = classify(dealer);
  if (p.kind === 'quac') return d.kind === 'quac' ? 0 : -1;
  if (d.kind === 'quac') return p.mult;
  const pNon = p.kind === 'diem' && p.total < 16;
  const dNon = d.kind === 'diem' && d.total < 15;
  if (pNon && dNon) return 0;
  // Nhà cái xì bàn/xì dách/ngũ linh thì bài non cũng thua đủ hệ số như bài thường.
  if (pNon) return d.kind === 'diem' ? -1 : -d.mult;
  if (dNon) return p.mult;
  if (p.rank !== d.rank) return p.rank > d.rank ? p.mult : -d.mult;
  if (p.kind === 'xiban' || p.kind === 'xidach') return 0;
  if (p.kind === 'ngulinh') return p.total === d.total ? 0 : p.total < d.total ? p.mult : -d.mult; // ngũ linh nhỏ hơn thắng
  return p.total === d.total ? 0 : p.total > d.total ? 1 : -1;
}

// Một trận gồm nhiều ván. Ai cũng vào với cùng số lộc (tiền trong trận, không phải xu), hết lộc là thua.
const ENTRY = 30; // xu góp hũ, người thắng trận ăn cả
const STACKS = [500, 1000, 2000]; // vốn mỗi nhà con; nhà cái cầm bằng tổng các nhà con cộng lại
const RAISE_EVERY = 5; // cứ 5 ván thì cược tối thiểu gấp đôi, để trận nào cũng tới hồi kết
const CAI_MIN = 15; // nhà cái đủ chừng này điểm mới được mở bài hoặc dằn
const BET_MS = 30000, TURN_MS = 40000;
// Nhịp lật bài phải khớp với xdTimeline ở public/js/games.js.
const revealMs = (dealerCards, n) => 1300 * (dealerCards - 1) + 1400 + 2000 * n + 3000;
const BOT_CAI = 'may'; // mã nhà cái khi Đóm máy cầm cái

class XiDach {
  static meta = { id: 'xidach', name: 'Xì Dách', minPlayers: 1, maxPlayers: 6, bots: true, icon: '🃏' };
  constructor(room, rnd = Math.random) {
    this.room = room; this.rnd = rnd; this.phase = 'waiting';
    this.stack = 1000; this.caiMode = 'chu'; // 'chu': chủ phòng làm cái, 'may': Đóm máy làm cái
  }

  nameOf(p) { return p === BOT_CAI ? 'Đóm máy' : this.room.nameOf(p); }

  start() {
    const seats = this.room.seats().map((p) => p.id), host = this.room.hostId;
    if (this.caiMode === 'chu' && !seats.includes(host)) throw new Error('Ngồi vào bàn để làm cái, hoặc chọn Đóm máy làm cái');
    const cai = this.caiMode === 'chu' ? host : BOT_CAI;
    const cons = seats.filter((p) => p !== cai);
    if (!cons.length) throw new Error('Cần thêm người hoặc Đóm máy làm nhà con, hoặc chọn Đóm máy làm cái');
    this.cai = cai;
    this.cons = cons; // mọi nhà con của trận, kể cả người đã hết lộc
    this.buyIn = this.stack;
    this.chips = Object.fromEntries(cons.map((p) => [p, this.stack]));
    this.chips[cai] = this.stack * cons.length;
    this.pot = 0;
    for (const p of [cai, ...cons]) { this.room.addCoins(p, -ENTRY); this.pot += ENTRY; }
    this.round = 0;
    this.lastBets = {};
    this.results = null; // xu được/mất cả trận, chỉ có khi trận kết thúc
    this.result = null;
    this.room.log(`Vào trận xì dách! ${this.nameOf(cai)} làm cái, mỗi nhà con ${this.stack} lộc, hết lộc là thua. Hũ ${this.pot} xu.`);
    this.newRound();
  }

  minBet() { return (this.buyIn / 20) * 2 ** Math.floor((this.round - 1) / RAISE_EVERY); }
  minFor(p) { return Math.min(this.minBet(), this.chips[p]); }
  alive() { return this.cons.filter((p) => this.chips[p] > 0); }
  setDeadline(ms) { this.deadline = Date.now() + ms; this.tickNow = true; }

  newRound() {
    this.round += 1;
    this.phase = 'betting';
    this.players = this.alive();
    this.bets = {};
    this.hands = {};
    this.status = {}; // pid -> 'playing' | 'stand'
    this.dealer = [];
    this.res = null; // kết quả từng nhà trong ván
    this.opened = {}; // nhà đã bị nhà cái mở bài: pid -> { k, net, label }, chốt theo bài nhà cái lúc mở
    this.turn = null;
    if (this.round > 1 && (this.round - 1) % RAISE_EVERY === 0) this.room.log(`Ván ${this.round}: cược tối thiểu tăng lên ${this.minBet()} lộc`);
    this.setDeadline(BET_MS);
    for (const p of this.players) {
      const m = this.room.member(p);
      if (!m || !(m.isBot || m.autoBot)) continue;
      const want = Math.round((this.chips[p] * (0.1 + this.rnd() * 0.15)) / 10) * 10;
      this.bets[p] = Math.min(this.chips[p], Math.max(this.minFor(p), want));
    }
    if (this.players.every((p) => this.bets[p])) this.setDeadline(3000); // toàn máy đặt: chờ một nhịp rồi chia
  }

  turnPlayer() { return this.phase === 'playing' ? this.turn : null; }

  handle(pid, a) {
    const host = pid === this.room.hostId;
    if (a.type === 'opts') {
      if (!host) throw new Error('Chỉ chủ phòng được chỉnh');
      if (this.phase !== 'waiting' && this.phase !== 'ended') throw new Error('Đang trong trận, chờ hết trận mới đổi');
      if (a.stack !== undefined) {
        if (!STACKS.includes(a.stack)) throw new Error('Số vốn không hợp lệ');
        this.stack = a.stack;
      }
      if (a.cai !== undefined) {
        if (a.cai !== 'chu' && a.cai !== 'may') throw new Error('Lựa chọn không hợp lệ');
        this.caiMode = a.cai;
      }
      return;
    }
    if (this.phase === 'waiting' || this.phase === 'ended') throw new Error('Trận chưa bắt đầu');
    if (a.type === 'stop') {
      if (!host) throw new Error('Chỉ chủ phòng được dừng trận');
      return this.stop();
    }
    if (a.type === 'deal') {
      if (this.phase !== 'betting') throw new Error('Đã chia bài rồi');
      if (!host && pid !== this.cai) throw new Error('Chỉ nhà cái hoặc chủ phòng được chia bài');
      return this.deal();
    }
    if (a.type === 'bet') {
      if (pid === this.cai) throw new Error('Nhà cái không đặt cược');
      if (this.cons.includes(pid) && !this.players.includes(pid)) throw new Error('Bạn hết lộc rồi, chờ trận sau nhé');
      if (!this.players.includes(pid)) throw new Error('Bạn đang xem, chờ trận sau nhé');
      if (this.phase !== 'betting') throw new Error('Đã chia bài rồi');
      const amt = Math.floor(Number(a.amount));
      if (!(amt >= this.minFor(pid))) throw new Error(`Cược tối thiểu ${this.minFor(pid)} lộc`);
      if (amt > this.chips[pid]) throw new Error(`Bạn chỉ còn ${this.chips[pid]} lộc`);
      this.bets[pid] = amt;
      if (this.players.every((p) => this.bets[p])) this.deal();
      return;
    }
    if (this.phase !== 'playing') throw new Error('Chưa tới lúc rút bài');
    if (this.turn !== pid) throw new Error('Chưa tới lượt bạn');
    const isCai = pid === this.cai, hand = isCai ? this.dealer : this.hands[pid];
    if (a.type === 'hit') {
      hand.push(this.deck.pop());
      // Quắc thì vẫn úp bài tới lúc lật, nhưng không rút thêm. Đủ 5 lá cũng dừng.
      if (handTotal(hand) > 21 || hand.length === 5) return this.stand(pid);
      this.setDeadline(TURN_MS);
      return;
    }
    if (a.type === 'open') return this.open(pid, a.pid);
    if (a.type === 'stand') {
      const need = isCai ? CAI_MIN : 16;
      if (handTotal(hand) < need) throw new Error(`Chưa đủ tuổi: cần ít nhất ${need} điểm mới được dằn`);
      return this.stand(pid);
    }
    throw new Error('Hành động không hợp lệ');
  }

  // Nhà cái đủ tuổi thì mở bài từng nhà, xong vẫn được rút tiếp để đấu với những nhà còn lại.
  open(pid, target) {
    if (pid !== this.cai) throw new Error('Chỉ nhà cái được mở bài');
    if (handTotal(this.dealer) < CAI_MIN) throw new Error(`Cần ít nhất ${CAI_MIN} điểm mới được mở bài`);
    if (!this.players.includes(target)) throw new Error('Nhà này không có bài để mở');
    if (this.opened[target]) throw new Error('Nhà này đã mở rồi');
    const k = compare(this.hands[target], this.dealer);
    this.opened[target] = { k, net: this.netOf(target, k), label: classify(this.hands[target]).label };
    if (this.unopened().length) this.setDeadline(TURN_MS); else this.settle();
  }

  unopened() { return this.players.filter((p) => !this.opened[p]); }
  netOf(p, k) { return k < 0 ? -Math.min(this.chips[p], -k * this.bets[p]) : k * this.bets[p]; }

  stand(pid) {
    if (pid === this.cai) return this.settle();
    this.status[pid] = 'stand';
    this.next();
  }

  deal() {
    // Ai chưa kịp đặt thì tính cược tối thiểu.
    for (const p of this.players) if (!this.bets[p]) this.bets[p] = this.minFor(p);
    this.lastBets = { ...this.lastBets, ...this.bets };
    this.deck = shuffle(makeDeck(), this.rnd);
    for (let i = 0; i < 2; i++) {
      for (const p of this.players) (this.hands[p] = this.hands[p] || []).push(this.deck.pop());
      this.dealer.push(this.deck.pop());
    }
    const dk = classify(this.dealer).kind;
    if (dk === 'xiban' || dk === 'xidach') {
      this.room.log(`Nhà cái có ${classify(this.dealer).label}!`);
      return this.settle();
    }
    for (const p of this.players) {
      const k = classify(this.hands[p]).kind;
      this.status[p] = k === 'xiban' || k === 'xidach' ? 'stand' : 'playing';
    }
    this.phase = 'playing';
    this.next();
  }

  next() {
    this.turn = this.players.find((p) => this.status[p] === 'playing') || null;
    if (!this.turn) {
      if (this.cai === BOT_CAI) return this.dealerPlay();
      this.turn = this.cai;
    }
    this.setDeadline(TURN_MS);
  }

  dealerPlay() {
    // Nhà cái (máy) rút tới khi ≥ 17 hoặc đủ 5 lá.
    while (this.dealer.length < 5 && handTotal(this.dealer) < 17) this.dealer.push(this.deck.pop());
    this.settle();
  }

  // Xét từng nhà: thu của nhà thua trước rồi mới trả nhà thắng. Nhà cái không đủ thì chia theo phần, và cháy túi.
  settle() {
    this.phase = 'reveal';
    this.turn = null;
    this.res = {};
    const { chips, cai } = this, before = chips[cai];
    const owed = [];
    for (const p of this.players) {
      const net = this.netOf(p, this.opened[p] ? this.opened[p].k : compare(this.hands[p], this.dealer));
      this.res[p] = { net, label: classify(this.hands[p]).label };
      if (net < 0) { chips[p] += net; chips[cai] -= net; } else if (net > 0) owed.push(p);
    }
    const total = owed.reduce((t, p) => t + this.res[p].net, 0), bank = Math.min(total, chips[cai]);
    let left = bank;
    owed.forEach((p, i) => {
      const got = i === owed.length - 1 ? left : Math.floor((this.res[p].net * bank) / total);
      left -= got;
      this.res[p].net = got;
      chips[p] += got;
    });
    chips[cai] -= bank;
    this.res[cai] = { net: chips[cai] - before };
    // Bài nhà cái đã lộ lúc mở từng nhà thì khỏi lật lại, chỉ xét những nhà còn úp.
    this.setDeadline(revealMs(this.shown() ? 1 : this.dealer.length, this.unopened().length));
  }

  shown() { return Object.keys(this.opened).length > 0; }

  tickDelay() {
    if (this.phase === 'waiting' || this.phase === 'ended') return 0;
    return Math.max(50, this.deadline - Date.now());
  }

  tick() {
    if (this.phase === 'waiting' || this.phase === 'ended' || Date.now() < this.deadline) return;
    if (this.phase === 'betting') return this.deal();
    if (this.phase === 'reveal') return this.afterReveal();
    // Nghĩ quá lâu: chưa đủ tuổi thì rút, đủ rồi thì dằn.
    const p = this.turn, total = handTotal(p === this.cai ? this.dealer : this.hands[p]);
    this.handle(p, { type: total < (p === this.cai ? CAI_MIN : 16) ? 'hit' : 'stand' });
  }

  afterReveal() {
    const alive = this.alive();
    const broke = this.players.filter((p) => !this.chips[p]);
    if (broke.length) this.room.log(`${broke.map((p) => this.nameOf(p)).join(', ')} hết lộc, thua trận`);
    if (!this.chips[this.cai]) {
      const top = Math.max(...alive.map((p) => this.chips[p]));
      return this.finish(alive.filter((p) => this.chips[p] === top), `Nhà cái ${this.nameOf(this.cai)} cháy túi`);
    }
    if (!alive.length) return this.finish([this.cai], 'Các nhà con hết sạch lộc');
    // Máy cầm cái thì các nhà con đua nhau: còn một người là người đó thắng.
    if (this.cai === BOT_CAI && this.cons.length > 1 && alive.length === 1) return this.finish(alive, 'Chỉ còn một người trụ lại');
    this.newRound();
  }

  finish(winners, why) {
    this.phase = 'ended';
    const share = Math.floor(this.pot / winners.length);
    this.results = Object.fromEntries([this.cai, ...this.cons].filter((p) => p !== BOT_CAI).map((p) => [p, -ENTRY]));
    for (const p of winners) if (p !== BOT_CAI) { this.room.addCoins(p, share); this.results[p] = share - ENTRY; }
    const text = `${why}. ${winners.map((p) => this.nameOf(p)).join(', ')} thắng trận`;
    this.result = { winners, text };
    this.room.log(`${text}, ${winners.length > 1 ? 'chia' : 'ăn'} hũ ${this.pot} xu 🏆`);
  }

  // Chủ phòng dừng giữa chừng: không ai thắng, trả lại xu góp hũ.
  stop() {
    this.phase = 'ended';
    this.turn = null;
    this.results = Object.fromEntries([this.cai, ...this.cons].filter((p) => p !== BOT_CAI).map((p) => [p, 0]));
    for (const p of Object.keys(this.results)) this.room.addCoins(p, ENTRY);
    this.result = { winners: [], text: 'Chủ phòng dừng trận, hoàn lại xu góp hũ' };
    this.tickNow = true;
    this.room.log(this.result.text);
  }

  botAction(pid) {
    if (this.turnPlayer() !== pid) return null;
    if (pid === this.cai) return { type: handTotal(this.dealer) < 17 ? 'hit' : 'stand' };
    const t = handTotal(this.hands[pid]);
    if (t < 16 || (t < 18 && this.hands[pid].length < 4 && this.rnd() < 0.4)) return { type: 'hit' };
    return { type: 'stand' };
  }

  view(pid) {
    const base = {
      phase: this.phase, stack: this.stack, caiMode: this.caiMode, stacks: STACKS, entry: ENTRY,
    };
    if (this.phase === 'waiting') return base;
    const reveal = this.phase === 'reveal' || this.phase === 'ended';
    const hands = {};
    for (const [p, h] of Object.entries(this.hands)) {
      const show = reveal || p === pid || this.opened[p];
      hands[p] = show
        ? { cards: h.map(cardId), info: classify(h).label, count: h.length }
        : { cards: h.map(() => null), count: h.length };
    }
    const seeDealer = (reveal || this.shown() || pid === this.cai) && this.dealer.length;
    return {
      ...base, players: this.players, cons: this.cons, cai: this.cai, caiName: this.nameOf(this.cai),
      chips: this.chips, round: this.round, minBet: this.minBet(), pot: this.pot,
      myMin: this.players.includes(pid) ? this.minFor(pid) : 0, lastBet: this.lastBets[pid] || 0,
      left: this.phase === 'betting' || this.phase === 'playing' ? Math.max(0, this.deadline - Date.now()) : null,
      bets: this.bets, hands, status: this.status, turn: this.turnPlayer(),
      opened: Object.fromEntries(Object.entries(this.opened).map(([p, { net, label }]) => [p, { net, label }])), unopened: this.unopened(),
      canOpen: this.phase === 'playing' && this.turn === pid && pid === this.cai && handTotal(this.dealer) >= CAI_MIN, caiMin: CAI_MIN,
      res: this.res, results: this.results, result: this.result,
      dealer: seeDealer ? { cards: this.dealer.map(cardId), info: classify(this.dealer).label }
        : { cards: this.dealer.map((c, i) => (i === 0 ? cardId(c) : null)) },
    };
  }
}

module.exports = { XiDach, handTotal, classify, compare };
