'use strict';
const { makeDeck, shuffle, cardId, parseCard, cardValue, sortCards } = require('./cards');

// Phân loại một bộ bài đánh ra. Trả null nếu không hợp lệ.
function classify(cards) {
  const cs = sortCards(cards);
  const n = cs.length;
  if (!n) return null;
  const top = cardValue(cs[n - 1]);
  const sameRank = cs.every((c) => c.r === cs[0].r);
  if (n === 1) return { type: 'single', n, top };
  if (sameRank) {
    if (n === 2) return { type: 'pair', n, top };
    if (n === 3) return { type: 'triple', n, top };
    if (n === 4) return { type: 'quad', n, top };
  }
  // Sảnh: ≥3 lá liên tiếp, không có heo (2).
  if (n >= 3 && cs[n - 1].r !== 15 && cs.every((c, i) => i === 0 || c.r === cs[i - 1].r + 1)) {
    return { type: 'straight', n, top };
  }
  // Đôi thông: ≥3 đôi liên tiếp, không có heo.
  if (n >= 6 && n % 2 === 0 && cs[n - 1].r !== 15) {
    let ok = true;
    for (let i = 0; i < n; i += 2) {
      if (cs[i].r !== cs[i + 1].r) ok = false;
      if (i > 0 && cs[i].r !== cs[i - 2].r + 1) ok = false;
    }
    if (ok) return { type: 'pairseq', n, top };
  }
  return null;
}

// cur có chặn được prev không?
function beats(prev, cur) {
  if (!prev) return true;
  if (prev.type === cur.type && prev.n === cur.n) return cur.top > prev.top;
  const prevIsPig = (prev.type === 'single' || prev.type === 'pair') && Math.floor(prev.top / 4) === 15;
  // Chặt heo / chặt hàng.
  if (prev.type === 'single' && prevIsPig) {
    return cur.type === 'quad' || (cur.type === 'pairseq' && cur.n >= 6);
  }
  if (prev.type === 'pair' && prevIsPig) {
    return cur.type === 'quad' || (cur.type === 'pairseq' && cur.n >= 8);
  }
  if (prev.type === 'pairseq' && prev.n === 6) return cur.type === 'quad' || (cur.type === 'pairseq' && cur.n >= 8);
  if (prev.type === 'quad') return cur.type === 'pairseq' && cur.n >= 8;
  return false;
}

function combinations(arr, k) {
  const out = [];
  const rec = (start, acc) => {
    if (acc.length === k) { out.push(acc.slice()); return; }
    for (let i = start; i < arr.length; i++) { acc.push(arr[i]); rec(i + 1, acc); acc.pop(); }
  };
  rec(0, []);
  return out;
}

// Liệt kê các bộ có thể đánh từ bài trên tay (dùng cho bot và gợi ý).
function candidates(hand) {
  const cs = sortCards(hand);
  const byRank = {};
  for (const c of cs) (byRank[c.r] = byRank[c.r] || []).push(c);
  const out = [];
  for (const c of cs) out.push([c]);
  for (const g of Object.values(byRank)) {
    for (const k of [2, 3, 4]) if (g.length >= k) out.push(...combinations(g, k));
  }
  // Sảnh: từ mỗi rank bắt đầu, kéo dài tối đa; lá cuối thử mọi chất.
  for (let start = 3; start <= 12; start++) {
    for (let end = start + 2; end <= 14; end++) {
      let ok = true;
      for (let r = start; r <= end; r++) if (!byRank[r]) { ok = false; break; }
      if (!ok) break;
      const body = [];
      for (let r = start; r < end; r++) body.push(byRank[r][0]);
      for (const last of byRank[end]) out.push([...body, last]);
    }
  }
  // Đôi thông.
  for (let start = 3; start <= 12; start++) {
    for (let end = start + 2; end <= 14; end++) {
      let ok = true;
      for (let r = start; r <= end; r++) if (!byRank[r] || byRank[r].length < 2) { ok = false; break; }
      if (!ok) break;
      const body = [];
      for (let r = start; r < end; r++) body.push(byRank[r][0], byRank[r][1]);
      for (const pair of combinations(byRank[end], 2)) out.push([...body, ...pair]);
    }
  }
  return out.map((cards) => ({ cards, info: classify(cards) })).filter((x) => x.info);
}

class TienLen {
  static meta = { id: 'tienlen', name: 'Tiến Lên Miền Nam', minPlayers: 2, maxPlayers: 4, bots: true, icon: '♠' };
  constructor(room, rnd = Math.random) { this.room = room; this.rnd = rnd; this.phase = 'waiting'; this.lastWinner = null; }

  start() {
    this.players = this.room.seats().map((p) => p.id);
    const deck = shuffle(makeDeck(), this.rnd);
    this.hands = {};
    this.players.forEach((p, i) => { this.hands[p] = sortCards(deck.slice(i * 13, i * 13 + 13)); });
    this.played = {}; // số lá đã đánh, để xét "cóng"
    for (const p of this.players) this.played[p] = 0;
    let first = this.players.indexOf(this.lastWinner);
    if (first < 0) {
      // Ván đầu: ai cầm 3 bích đi trước.
      first = this.players.findIndex((p) => this.hands[p].some((c) => c.r === 3 && c.s === 0));
      if (first < 0) first = 0;
    }
    this.turnIdx = first;
    this.table = null; // { pid, cards, info }
    this.passed = new Set();
    this.result = null;
    this.phase = 'playing';
    this.room.log(`${this.room.nameOf(this.players[first])} đi trước`);
  }

  turnPlayer() { return this.phase === 'playing' ? this.players[this.turnIdx] : null; }

  advance() {
    const n = this.players.length;
    for (let k = 1; k <= n; k++) {
      const idx = (this.turnIdx + k) % n;
      const p = this.players[idx];
      if (this.table && p === this.table.pid) {
        // Mọi người đã bỏ lượt: người đánh cuối được ra bài mới.
        this.table = null; this.passed.clear(); this.turnIdx = idx; return;
      }
      if (!this.passed.has(p)) { this.turnIdx = idx; return; }
    }
  }

  handle(pid, a) {
    if (this.phase !== 'playing') throw new Error('Ván chưa bắt đầu');
    if (this.turnPlayer() !== pid) throw new Error('Chưa tới lượt bạn');
    if (a.type === 'pass') {
      if (!this.table) throw new Error('Bạn đang được ra bài mới, không thể bỏ lượt');
      this.passed.add(pid);
      return this.advance();
    }
    if (a.type !== 'play') throw new Error('Hành động không hợp lệ');
    const ids = Array.isArray(a.cards) ? [...new Set(a.cards)] : [];
    const hand = this.hands[pid];
    const cards = ids.map((id) => {
      const c = parseCard(String(id));
      const h = c && hand.find((x) => x.r === c.r && x.s === c.s);
      if (!h) throw new Error('Bạn không có lá này');
      return h;
    });
    const info = classify(cards);
    if (!info) throw new Error('Bộ bài không hợp lệ');
    if (this.table && !beats(this.table.info, info)) throw new Error('Bài không chặn được');
    const chop = this.table && info.type !== this.table.info.type;
    this.hands[pid] = hand.filter((c) => !cards.includes(c));
    this.played[pid] += cards.length;
    this.table = { pid, cards: sortCards(cards).map(cardId), info };
    if (chop) this.room.log(`${this.room.nameOf(pid)} chặt!`);
    if (!this.hands[pid].length) return this.finish(pid);
    this.advance();
  }

  finish(winner) {
    this.phase = 'ended';
    this.lastWinner = winner;
    const unit = 10;
    const lines = [];
    let pot = 0;
    for (const p of this.players) {
      if (p === winner) continue;
      const left = this.hands[p].length;
      const cong = this.played[p] === 0;
      const pigs = this.hands[p].filter((c) => c.r === 15).length;
      const pay = (cong ? 26 : left + pigs * 2) * unit;
      pot += this.room.transfer(p, winner, pay);
      lines.push({ pid: p, left, cong, pigs, pay: -pay });
    }
    this.result = { winner, lines, pot };
    this.room.log(`${this.room.nameOf(winner)} về nhất, ăn ${pot} xu!`);
  }

  botAction(pid) {
    if (this.turnPlayer() !== pid) return null;
    const cands = candidates(this.hands[pid]);
    if (!this.table) {
      // Ra bài mới: ưu tiên bộ dài chứa lá nhỏ nhất.
      const low = sortCards(this.hands[pid])[0];
      const withLow = cands.filter((x) => x.cards.includes(low) && x.info.type !== 'quad');
      withLow.sort((x, y) => y.cards.length - x.cards.length);
      return { type: 'play', cards: withLow[0].cards.map(cardId) };
    }
    const ok = cands.filter((x) => beats(this.table.info, x.info));
    if (!ok.length) return { type: 'pass' };
    // Chặn bằng bộ nhỏ nhất; giữ heo/hàng nếu đối thủ còn nhiều bài.
    ok.sort((x, y) => x.info.top - y.info.top);
    const minLeft = Math.min(...this.players.filter((p) => p !== pid).map((p) => this.hands[p].length));
    const cheap = ok.filter((x) => Math.floor(x.info.top / 4) !== 15 && x.info.type === this.table.info.type);
    const choice = cheap[0] || (minLeft <= 4 || this.hands[pid].length <= 4 ? ok[0] : null);
    return choice ? { type: 'play', cards: choice.cards.map(cardId) } : { type: 'pass' };
  }

  view(pid) {
    const counts = {};
    for (const p of this.players || []) counts[p] = this.hands[p].length;
    const reveal = this.phase === 'ended';
    const allHands = reveal ? Object.fromEntries(this.players.map((p) => [p, this.hands[p].map(cardId)])) : null;
    return {
      phase: this.phase, players: this.players || [], turn: this.turnPlayer(), counts,
      hand: this.hands && this.hands[pid] ? this.hands[pid].map(cardId) : [],
      table: this.table ? { pid: this.table.pid, cards: this.table.cards, type: this.table.info.type } : null,
      passed: this.passed ? [...this.passed] : [], result: this.result, allHands,
    };
  }
}

module.exports = { TienLen, classify, beats, candidates };
