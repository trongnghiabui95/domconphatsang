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

class XiDach {
  static meta = { id: 'xidach', name: 'Xì Dách', minPlayers: 1, maxPlayers: 6, bots: true, icon: '🃏' };
  constructor(room, rnd = Math.random) { this.room = room; this.rnd = rnd; this.phase = 'waiting'; }

  start() {
    this.phase = 'betting';
    this.players = this.room.seats().map((p) => p.id);
    this.bets = {};
    this.hands = {};
    this.status = {}; // pid -> 'playing' | 'stand'
    this.dealer = [];
    this.results = null;
    this.turnIdx = -1;
    for (const p of this.room.seats()) if (p.isBot) this.bets[p.id] = Math.min(50, p.coins);
  }

  turnPlayer() { return this.phase === 'playing' ? this.players[this.turnIdx] : null; }

  handle(pid, a) {
    // Chủ phòng đứng dậy xem vẫn được chia bài cho cả bàn.
    if (a.type === 'deal' && pid === this.room.hostId) {
      if (this.phase !== 'betting') throw new Error('Đã chia bài rồi');
      if (!Object.keys(this.bets).length) throw new Error('Chưa ai đặt cược');
      return this.deal();
    }
    if (!this.players.includes(pid)) throw new Error('Bạn đang xem, chờ ván sau nhé');
    if (a.type === 'bet') {
      if (this.phase !== 'betting') throw new Error('Đã chia bài rồi');
      const amt = Math.floor(Number(a.amount));
      if (!(amt >= 10)) throw new Error('Cược tối thiểu 10 xu');
      if (amt > this.room.coinsOf(pid)) throw new Error('Không đủ xu lì xì');
      this.bets[pid] = amt;
      return;
    }
    if (a.type === 'deal') {
      if (this.phase !== 'betting') throw new Error('Đã chia bài rồi');
      if (pid !== this.room.hostId) throw new Error('Chỉ chủ phòng được chia bài');
      if (!Object.keys(this.bets).length) throw new Error('Chưa ai đặt cược');
      return this.deal();
    }
    if (this.phase !== 'playing') throw new Error('Chưa tới lúc rút bài');
    if (this.turnPlayer() !== pid) throw new Error('Chưa tới lượt bạn');
    const hand = this.hands[pid];
    if (a.type === 'hit') {
      if (hand.length >= 5) throw new Error('Tối đa 5 lá');
      hand.push(this.deck.pop());
      if (handTotal(hand) > 21 && hand.length >= 2) {
        // Quắc vẫn được giữ bài (úp) tới lúc lật, nhưng không rút thêm.
        this.status[pid] = 'stand';
        return this.next();
      }
      if (hand.length === 5) { this.status[pid] = 'stand'; return this.next(); }
      return;
    }
    if (a.type === 'stand') {
      if (handTotal(hand) < 16) throw new Error('Chưa đủ tuổi: cần ít nhất 16 điểm mới được dằn');
      this.status[pid] = 'stand';
      return this.next();
    }
    throw new Error('Hành động không hợp lệ');
  }

  deal() {
    this.deck = shuffle(makeDeck(), this.rnd);
    // Chỉ người đã đặt cược mới được chia bài.
    this.players = this.players.filter((p) => this.bets[p]);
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
    this.turnIdx = -1;
    this.next();
  }

  next() {
    do { this.turnIdx++; } while (this.turnIdx < this.players.length && this.status[this.players[this.turnIdx]] !== 'playing');
    if (this.turnIdx >= this.players.length) this.dealerPlay();
  }

  dealerPlay() {
    // Nhà cái (máy) rút tới khi ≥ 17 hoặc đủ 5 lá.
    while (this.dealer.length < 5 && handTotal(this.dealer) < 17) this.dealer.push(this.deck.pop());
    this.settle();
  }

  settle() {
    this.phase = 'ended';
    this.turnIdx = -1;
    this.results = {};
    for (const p of this.players) {
      if (!this.hands[p]) continue;
      const k = compare(this.hands[p], this.dealer);
      const net = k * this.bets[p];
      this.results[p] = { net, label: classify(this.hands[p]).label };
      this.room.addCoins(p, net);
    }
    this.room.log('Nhà cái lật bài, đi xét từng nhà… 👀');
  }

  botAction(pid) {
    if (this.turnPlayer() !== pid) return null;
    const t = handTotal(this.hands[pid]);
    if (t < 16 || (t < 18 && this.hands[pid].length < 4 && this.rnd() < 0.4)) return { type: 'hit' };
    return { type: 'stand' };
  }

  view(pid) {
    const reveal = this.phase === 'ended';
    const hands = {};
    for (const [p, h] of Object.entries(this.hands || {})) {
      const show = reveal || p === pid;
      hands[p] = show
        ? { cards: h.map(cardId), info: classify(h).label, count: h.length }
        : { cards: h.map(() => null), count: h.length };
    }
    return {
      phase: this.phase, players: this.players, bets: this.bets, hands, status: this.status,
      turn: this.turnPlayer(), results: this.results,
      dealer: reveal ? { cards: this.dealer.map(cardId), info: classify(this.dealer).label }
        : { cards: (this.dealer || []).map((c, i) => (i === 0 ? cardId(c) : null)) },
    };
  }
}

module.exports = { XiDach, handTotal, classify, compare };
