'use strict';
// Đóm máy cờ thú: tìm kiếm alpha-beta sâu dần trên bàn 63 ô, có bảng nhớ thế cờ.
// Quân là số có dấu: dương là Đỏ, âm là Xanh, độ lớn là cấp (1 chuột … 8 voi).
const { ROWS, COLS, RANK, isRiver, denOf, trapOf, keyOf } = require('./cothurules');
const N = ROWS * COLS, MATE = 1e6;
const VAL = [0, 550, 200, 300, 400, 500, 850, 950, 1000];
const LETTER = Object.fromEntries(Object.entries(RANK).map(([t, v]) => [v, t]));
const row = (i) => (i / COLS) | 0, col = (i) => i % COLS;

const WATER = new Uint8Array(N), DEN = new Int8Array(N), TRAP = new Int8Array(N);
const STEPS = [], JUMPS = []; // STEPS[i]: ô kề; JUMPS[i]: [ô tới, các ô sông phải trống]
for (let i = 0; i < N; i++) {
  const r = row(i), c = col(i), sign = (s) => (s === 'r' ? 1 : s === 'b' ? -1 : 0);
  WATER[i] = isRiver(r, c) ? 1 : 0; DEN[i] = sign(denOf(r, c)); TRAP[i] = sign(trapOf(r, c));
  STEPS[i] = []; JUMPS[i] = [];
  for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let rr = r + dr, cc = c + dc;
    if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) continue;
    STEPS[i].push(rr * COLS + cc);
    if (isRiver(r, c) || !isRiver(rr, cc)) continue;
    const mid = [];
    while (isRiver(rr, cc)) { mid.push(rr * COLS + cc); rr += dr; cc += dc; }
    JUMPS[i].push([rr * COLS + cc, mid]);
  }
}
// Điểm vị trí: càng gần hang địch càng tốt, quân mạnh được khuyến khích tiến hơn; voi, chuột quý nên bớt liều.
const PULL = [0, 9, 5, 6, 8, 11, 15, 15, 9];
const PST = PULL.map((w, k) => Int32Array.from({ length: N }, (_, i) => {
  const d = row(i) + Math.abs(col(i) - 3); // khoảng cách tới hang Xanh, nhìn từ phía Đỏ
  return k ? VAL[k] + w * (11 - d) + (d <= 2 ? 25 : 0) + (k === 1 && WATER[i] ? 12 : 0) : 0;
}));
const pst = (p, i) => (p > 0 ? PST[p][i] : -PST[-p][N - 1 - i]);

const rand32 = (() => { let s = 0x2f6b1d; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s | 0; }; })();
const Z1 = Array.from({ length: 17 }, () => Int32Array.from({ length: N }, rand32));
const Z2 = Array.from({ length: 17 }, () => Int32Array.from({ length: N }, rand32));
const S1 = rand32(), S2 = rand32();
const TT_SIZE = 1 << 18;

class Search {
  constructor(board, turn) {
    this.sq = new Int8Array(N);
    this.side = turn === 'r' ? 1 : -1;
    this.score = 0; this.h1 = 0; this.h2 = 0; this.count = [0, 0]; // [Xanh, Đỏ]
    for (let i = 0; i < N; i++) {
      const p = board[row(i)][col(i)];
      if (p) this.put(i, RANK[p.t] * (p.c === 'r' ? 1 : -1));
    }
    if (this.side < 0) { this.h1 ^= S1; this.h2 ^= S2; }
    this.key = new Int32Array(TT_SIZE); this.val = new Int32Array(TT_SIZE); this.mv = new Int16Array(TT_SIZE);
    this.dep = new Int8Array(TT_SIZE).fill(-1); this.flag = new Int8Array(TT_SIZE);
    this.hist = new Int32Array(N * N);
    this.path = []; this.nodes = 0; this.stop = false;
  }
  put(i, p) { this.sq[i] = p; this.score += pst(p, i); this.h1 ^= Z1[p + 8][i]; this.h2 ^= Z2[p + 8][i]; this.count[p > 0 ? 1 : 0]++; }
  take(i) { const p = this.sq[i]; this.sq[i] = 0; this.score -= pst(p, i); this.h1 ^= Z1[p + 8][i]; this.h2 ^= Z2[p + 8][i]; this.count[p > 0 ? 1 : 0]--; }
  flip() { this.side = -this.side; this.h1 ^= S1; this.h2 ^= S2; }
  make(f, t) { const p = this.sq[f], cap = this.sq[t]; if (cap) this.take(t); this.take(f); this.put(t, p); this.flip(); return cap; }
  unmake(f, t, cap) { const p = this.sq[t]; this.flip(); this.take(t); this.put(f, p); if (cap) this.put(t, cap); }

  ok(f, t, p) {
    const q = this.sq[t];
    if (!q) return true;
    if ((q > 0) === (p > 0) || WATER[f] !== WATER[t]) return false;
    if (TRAP[t] === this.side) return true;
    const a = Math.abs(p), b = Math.abs(q);
    if (a === 1 && b === 8) return true;
    if (a === 8 && b === 1) return false;
    return a >= b;
  }
  gen(capsOnly) {
    const out = [], sq = this.sq, side = this.side;
    for (let f = 0; f < N; f++) {
      const p = sq[f];
      if (!p || (p > 0) !== (side > 0)) continue;
      const k = Math.abs(p);
      for (const t of STEPS[f]) {
        if ((WATER[t] && k !== 1) || DEN[t] === side || (capsOnly && !sq[t] && !DEN[t])) continue;
        if (this.ok(f, t, p)) out.push(f * N + t);
      }
      if (k === 6 || k === 7) for (const [t, mid] of JUMPS[f]) {
        if ((capsOnly && !sq[t]) || mid.some((m) => sq[m])) continue;
        if (this.ok(f, t, p)) out.push(f * N + t);
      }
    }
    return out;
  }
  tick() { if ((++this.nodes & 1023) === 0 && Date.now() > this.deadline) this.stop = true; return this.stop; }

  order(moves, first) {
    const sc = moves.map((m) => {
      const t = m % N, cap = this.sq[t];
      return m === first ? 1e9 : DEN[t] ? 9e8 : cap ? 1e7 + VAL[Math.abs(cap)] * 10 - Math.abs(this.sq[(m / N) | 0]) : this.hist[m];
    });
    return moves.map((m, i) => [sc[i], m]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
  }

  ab(depth, alpha, beta, ply) {
    if (this.tick()) return 0;
    if (!this.count[this.side > 0 ? 1 : 0]) return -MATE + ply;
    if (this.path.includes(this.h1)) return 0;
    if (depth <= 0) return this.qs(alpha, beta, ply, 6);
    const idx = this.h1 & (TT_SIZE - 1);
    let first = -1;
    if (this.dep[idx] >= 0 && this.key[idx] === this.h2) {
      first = this.mv[idx];
      const v = this.val[idx], fl = this.flag[idx];
      if (this.dep[idx] >= depth && Math.abs(v) < MATE - 200 && (fl === 0 || (fl === 1 && v >= beta) || (fl === 2 && v <= alpha))) return v;
    }
    const moves = this.order(this.gen(false), first);
    if (!moves.length) return -MATE + ply; // hết nước đi là thua
    if (moves.some((m) => DEN[m % N])) return MATE - ply - 1;
    let best = -Infinity, bm = moves[0];
    const a0 = alpha;
    this.path.push(this.h1);
    for (let n = 0; n < moves.length; n++) {
      const m = moves[n], f = (m / N) | 0, t = m % N, cap = this.make(f, t);
      let v;
      if (n === 0) v = -this.ab(depth - 1, -beta, -alpha, ply + 1);
      else {
        const late = n > 5 && depth >= 3 && !cap ? 2 : 1; // nước muộn, êm thì tìm nông trước
        v = -this.ab(depth - late, -alpha - 1, -alpha, ply + 1);
        if (v > alpha && (late > 1 || v < beta)) v = -this.ab(depth - 1, -beta, -alpha, ply + 1);
      }
      this.unmake(f, t, cap);
      if (this.stop) { this.path.pop(); return 0; }
      if (v > best) { best = v; bm = m; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) { if (!cap) this.hist[m] += depth * depth; break; }
    }
    this.path.pop();
    this.key[idx] = this.h2; this.val[idx] = best; this.mv[idx] = bm; this.dep[idx] = depth;
    this.flag[idx] = best >= beta ? 1 : best <= a0 ? 2 : 0;
    return best;
  }

  // Xét tiếp các pha ăn quân cho tới khi êm.
  qs(alpha, beta, ply, left) {
    if (this.tick()) return 0;
    if (!this.count[this.side > 0 ? 1 : 0]) return -MATE + ply;
    const moves = this.gen(true);
    if (moves.some((m) => DEN[m % N])) return MATE - ply - 1;
    const stand = this.score * this.side;
    if (stand >= beta || !left) return stand;
    if (stand > alpha) alpha = stand;
    for (const m of this.order(moves, -1)) {
      const f = (m / N) | 0, t = m % N, cap = this.make(f, t);
      const v = -this.qs(-beta, -alpha, ply + 1, left - 1);
      this.unmake(f, t, cap);
      if (this.stop) return 0;
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }

  // again(m): số lần thế cờ sau nước m đã xuất hiện trong ván.
  run({ timeMs, maxDepth, noise, rnd, again }) {
    this.deadline = Date.now() + timeMs;
    let moves = this.order(this.gen(false), -1);
    if (!moves.length) return null;
    const jitter = new Map(moves.map((m) => [m, Math.floor(rnd() * noise)]));
    const reps = new Map(moves.map((m) => [m, again(m)]));
    let best = { move: moves[0], value: 0, depth: 0 };
    for (let d = 1; d <= maxDepth; d++) {
      let alpha = -Infinity, bm = null;
      const root = this.h1;
      for (const m of moves) {
        const f = (m / N) | 0, t = m % N;
        let v;
        if (DEN[t]) v = MATE - 1;
        else {
          const cap = this.make(f, t);
          this.path = [root];
          v = reps.get(m) >= 2 ? 0 : -this.ab(d - 1, -MATE, noise || alpha === -Infinity ? MATE : -alpha, 1);
          this.path = [];
          this.unmake(f, t, cap);
          if (this.stop) break;
          if (Math.abs(v) < MATE - 200) v += jitter.get(m) - (reps.get(m) === 1 ? 40 : 0); // đang hơn thì đừng đi vòng vòng
        }
        if (v > alpha) { alpha = v; bm = m; }
      }
      if (bm !== null && (!this.stop || d === 1 || bm !== moves[0])) best = { move: bm, value: alpha, depth: d };
      if (this.stop || Math.abs(best.value) > MATE - 200) break;
      moves = [best.move, ...moves.filter((m) => m !== best.move)];
    }
    return { ...best, nodes: this.nodes };
  }
}

const LEVELS = {
  de: { timeMs: 200, maxDepth: 2, noise: 90 },
  vua: { timeMs: 500, maxDepth: 4, noise: 15 },
  kho: { timeMs: 1500, maxDepth: 30, noise: 0 },
};

function think(board, turn, { level = 'kho', seen = [], rnd = Math.random, timeMs } = {}) {
  const L = LEVELS[level] || LEVELS.kho;
  const s = new Search(board, turn);
  const again = (m) => {
    if (!seen.length) return 0;
    const b = board.map((x) => [...x]), f = (m / N) | 0, t = m % N;
    b[row(t)][col(t)] = b[row(f)][col(f)]; b[row(f)][col(f)] = null;
    const k = keyOf(b, turn === 'r' ? 'b' : 'r');
    return seen.filter((x) => x === k).length;
  };
  const res = s.run({ ...L, timeMs: timeMs || L.timeMs, rnd, again });
  if (!res) return null;
  const f = (res.move / N) | 0, t = res.move % N;
  return { move: [row(f), col(f), row(t), col(t)], value: res.value, depth: res.depth, nodes: res.nodes };
}

module.exports = { think, LEVELS, Search, LETTER, N };
