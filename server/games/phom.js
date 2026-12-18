'use strict';
const { makeDeck, shuffle, cardId, parseCard } = require('./cards');

// Phỏm (tá lả). Dùng bộ bài chung (r 3..15), quy đổi: A = 1, 2 = 2, 3..K giữ nguyên.
const rank = (c) => (c.r === 14 ? 1 : c.r === 15 ? 2 : c.r);
const points = (c) => rank(c);
const same = (a, b) => a.r === b.r && a.s === b.s;
const sortPhom = (cs) => cs.slice().sort((a, b) => rank(a) - rank(b) || a.s - b.s);

function isMeld(cs) {
  if (cs.length < 3) return false;
  if (cs.every((c) => rank(c) === rank(cs[0]))) return cs.length <= 4;
  if (!cs.every((c) => c.s === cs[0].s)) return false;
  const rs = cs.map(rank).sort((a, b) => a - b);
  return rs.every((r, i) => i === 0 || r === rs[i - 1] + 1);
}

// Mọi phỏm có thể tạo từ bộ bài (bộ ba/bốn cùng số, sảnh cùng chất ≥ 3).
function allMelds(cards) {
  const out = [];
  const byRank = {};
  for (const c of cards) (byRank[rank(c)] = byRank[rank(c)] || []).push(c);
  for (const g of Object.values(byRank)) {
    if (g.length >= 3) {
      for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) for (let k = j + 1; k < g.length; k++) out.push([g[i], g[j], g[k]]);
      if (g.length === 4) out.push(g.slice());
    }
  }
  for (let s = 0; s < 4; s++) {
    const suit = cards.filter((c) => c.s === s).sort((a, b) => rank(a) - rank(b));
    for (let i = 0; i < suit.length; i++) {
      const run = [suit[i]];
      for (let j = i + 1; j < suit.length && rank(suit[j]) === rank(run[run.length - 1]) + 1; j++) {
        run.push(suit[j]);
        if (run.length >= 3) out.push(run.slice());
      }
    }
  }
  return out;
}

// Xếp phỏm tốt nhất: ít điểm rác nhất (ưu tiên nhiều lá trong phỏm).
function bestArrangement(cards) {
  const melds = allMelds(cards);
  let best = { melds: [], left: cards.slice(), score: cards.reduce((t, c) => t + points(c), 0) };
  const rec = (start, used, chosen) => {
    const left = cards.filter((c) => !used.has(c));
    const score = left.reduce((t, c) => t + points(c), 0);
    if (score < best.score || (score === best.score && left.length < best.left.length)) best = { melds: chosen.slice(), left, score };
    for (let i = start; i < melds.length; i++) {
      if (melds[i].some((c) => used.has(c))) continue;
      melds[i].forEach((c) => used.add(c));
      chosen.push(melds[i]);
      rec(i + 1, used, chosen);
      chosen.pop();
      melds[i].forEach((c) => used.delete(c));
    }
  };
  rec(0, new Set(), []);
  return best;
}

class Phom {
  static meta = { id: 'phom', name: 'Phỏm (Tá Lả)', minPlayers: 2, maxPlayers: 4, bots: true, icon: '🂡' };
  constructor(room, rnd = Math.random) { this.room = room; this.rnd = rnd; this.phase = 'waiting'; this.lastWinner = null; }

  start() {
    this.players = this.room.seats().map((p) => p.id);
    let first = this.players.indexOf(this.lastWinner);
    if (first < 0) first = Math.floor(this.rnd() * this.players.length);
    this.deck = shuffle(makeDeck(), this.rnd);
    this.hands = {}; this.locked = {}; this.discards = {}; this.eaten = {}; this.ndisc = {};
    this.players.forEach((p, i) => {
      this.hands[p] = this.deck.splice(0, i === first ? 10 : 9);
      this.locked[p] = []; this.discards[p] = []; this.eaten[p] = 0; this.ndisc[p] = 0;
    });
    this.turnIdx = first;
    this.stage = 'discard'; // người đi đầu có 10 lá, đánh luôn
    this.lastDiscard = null; // { pid, card }
    this.result = null;
    this.phase = 'playing';
    this.room.log(`${this.room.nameOf(this.players[first])} cầm cái, đánh trước`);
  }

  turnPlayer() { return this.phase === 'playing' ? this.players[this.turnIdx] : null; }
  prevPlayer() { const n = this.players.length; return this.players[(this.turnIdx - 1 + n) % n]; }
  free(pid) { const lk = this.locked[pid].flat(); return this.hands[pid].filter((c) => !lk.includes(c)); }

  // Các cách ăn lá vừa đánh: lá đó + ≥2 lá tự do trên tay thành phỏm.
  eatOptions(pid) {
    if (!this.lastDiscard || this.lastDiscard.pid !== this.prevPlayer()) return [];
    const card = this.lastDiscard.card;
    return allMelds([...this.free(pid), card]).filter((m) => m.includes(card));
  }

  canU(pid) {
    // Ù: bài trên tay (10 lá) chừa 1 lá đánh, 9 lá còn lại toàn phỏm.
    const hand = this.hands[pid];
    if (hand.length !== 10) return false;
    for (const drop of hand) {
      if (this.locked[pid].flat().includes(drop)) continue;
      const rest = hand.filter((c) => c !== drop && !this.locked[pid].flat().includes(c));
      if (bestArrangement(rest).left.length === 0) return true;
    }
    return false;
  }

  handle(pid, a) {
    if (this.phase !== 'playing') throw new Error('Ván chưa bắt đầu');
    if (this.turnPlayer() !== pid) throw new Error('Chưa tới lượt bạn');
    const hand = this.hands[pid];
    if (a.type === 'draw') {
      if (this.stage !== 'take') throw new Error('Bạn đã bốc hoặc ăn rồi, giờ đánh 1 lá');
      if (!this.deck.length) throw new Error('Hết nọc');
      hand.push(this.deck.pop());
      this.stage = 'discard';
      return;
    }
    if (a.type === 'eat') {
      if (this.stage !== 'take') throw new Error('Bạn đã bốc hoặc ăn rồi');
      const opts = this.eatOptions(pid);
      if (!opts.length) throw new Error('Lá này không ghép được phỏm, không ăn được');
      const ids = Array.isArray(a.with) ? a.with.map(String) : null;
      let meld = opts[0];
      if (ids) {
        const m = opts.find((o) => o.length === ids.length + 1 && ids.every((id) => o.some((c) => cardId(c) === id)));
        if (!m) throw new Error('Các lá chọn không tạo thành phỏm với lá ăn');
        meld = m;
      }
      const card = this.lastDiscard.card;
      const from = this.lastDiscard.pid;
      this.discards[from] = this.discards[from].filter((c) => c !== card);
      hand.push(card);
      this.locked[pid].push(meld);
      this.eaten[pid]++;
      const chot = this.ndisc[from] >= 4;
      const paid = this.room.transfer(from, pid, chot ? 40 : 10);
      this.room.log(`${this.room.nameOf(pid)} ăn ${chot ? 'chốt ' : ''}của ${this.room.nameOf(from)} (+${paid} xu)`);
      this.lastDiscard = null;
      this.stage = 'discard';
      return;
    }
    if (a.type === 'u') {
      if (this.stage !== 'discard' || !this.canU(pid)) throw new Error('Chưa ù được đâu');
      return this.finish(pid);
    }
    if (a.type === 'discard') {
      if (this.stage !== 'discard') throw new Error('Phải bốc hoặc ăn trước khi đánh');
      const c = parseCard(String(a.card));
      const card = c && hand.find((x) => same(x, c));
      if (!card) throw new Error('Bạn không có lá này');
      if (this.locked[pid].flat().includes(card)) throw new Error('Lá này đã nằm trong phỏm ăn, không được đánh');
      this.hands[pid] = hand.filter((x) => x !== card);
      this.discards[pid].push(card);
      this.ndisc[pid]++;
      this.lastDiscard = { pid, card };
      if (this.players.every((p) => this.ndisc[p] >= 4)) return this.finish(null);
      this.turnIdx = (this.turnIdx + 1) % this.players.length;
      this.stage = 'take';
      return;
    }
    throw new Error('Hành động không hợp lệ');
  }

  arrangeFor(p) {
    const fixed = this.locked[p];
    const best = bestArrangement(this.free(p));
    const melds = [...fixed, ...best.melds];
    return { melds, left: best.left, score: best.score, mom: melds.length === 0 };
  }

  finish(uPid) {
    this.phase = 'ended';
    const unit = 10;
    const rows = this.players.map((p) => ({ pid: p, ...this.arrangeFor(p) }));
    if (uPid) {
      let pot = 0;
      for (const r of rows) if (r.pid !== uPid) pot += this.room.transfer(r.pid, uPid, 5 * unit);
      this.lastWinner = uPid;
      this.result = { u: uPid, pot, rows: this.viewRows(rows, uPid) };
      this.room.log(`${this.room.nameOf(uPid)} Ù! Ăn trọn ${pot} xu 🎉`);
      return;
    }
    // Xếp hạng: không móm trước, điểm thấp hơn đứng trên.
    rows.sort((x, y) => (x.mom - y.mom) || (x.score - y.score));
    const winner = rows[0].pid;
    let pot = 0;
    rows.forEach((r, i) => {
      r.rank = i + 1;
      if (i === 0) return;
      const pay = r.mom ? 4 * unit : i * unit;
      r.pay = this.room.transfer(r.pid, winner, pay);
      pot += r.pay;
    });
    this.lastWinner = winner;
    this.result = { winner, pot, rows: this.viewRows(rows) };
    this.room.log(`${this.room.nameOf(winner)} về nhất (${rows[0].score} điểm), ăn ${pot} xu`);
  }

  viewRows(rows, uPid) {
    return rows.map((r) => ({
      pid: r.pid, rank: r.rank || (r.pid === uPid ? 1 : null), score: r.score, mom: r.mom, pay: r.pay || 0,
      melds: r.melds.map((m) => sortPhom(m).map(cardId)), left: sortPhom(r.left).map(cardId),
    }));
  }

  botAction(pid) {
    if (this.turnPlayer() !== pid) return null;
    if (this.stage === 'take') {
      if (this.eatOptions(pid).length) return { type: 'eat' };
      return { type: 'draw' };
    }
    if (this.canU(pid)) return { type: 'u' };
    // Đánh lá rác có điểm cao và ít liên kết nhất.
    const free = this.free(pid);
    const best = bestArrangement(free);
    const pool = best.left.length ? best.left : free;
    let pick = pool[0], worst = -Infinity;
    for (const c of pool) {
      const links = free.filter((o) => o !== c && (rank(o) === rank(c) || (o.s === c.s && Math.abs(rank(o) - rank(c)) <= 2))).length;
      const v = points(c) - links * 6 + this.rnd();
      if (v > worst) { worst = v; pick = c; }
    }
    return { type: 'discard', card: cardId(pick) };
  }

  view(pid) {
    const players = this.players || [];
    const mine = this.phase === 'playing' && this.turnPlayer() === pid;
    return {
      phase: this.phase, players, turn: this.turnPlayer(), stage: this.stage,
      hand: this.hands && this.hands[pid] ? sortPhom(this.hands[pid]).map(cardId) : [],
      locked: this.locked && this.locked[pid] ? this.locked[pid].map((m) => sortPhom(m).map(cardId)) : [],
      counts: Object.fromEntries(players.map((p) => [p, this.hands[p].length])),
      discards: Object.fromEntries(players.map((p) => [p, this.discards[p].map(cardId)])),
      eatenMelds: Object.fromEntries(players.map((p) => [p, this.locked[p].map((m) => sortPhom(m).map(cardId))])),
      ndisc: this.ndisc || {}, deck: this.deck ? this.deck.length : 0,
      lastDiscard: this.lastDiscard ? { pid: this.lastDiscard.pid, card: cardId(this.lastDiscard.card) } : null,
      canEat: mine && this.stage === 'take' && this.eatOptions(pid).length > 0,
      suggest: this.hands && this.hands[pid] && this.phase === 'playing' ? bestArrangement(this.free(pid)).melds.map((m) => m.map(cardId)) : [],
      canU: mine && this.stage === 'discard' && this.canU(pid),
      result: this.result,
    };
  }
}

module.exports = { Phom, isMeld, allMelds, bestArrangement, rank };
