'use strict';
// Máy tính cờ tướng cho Đóm máy: alpha-beta có bảng nhớ (transposition table), tìm sâu dần theo thời gian,
// xét hết các pha đổi quân (quiescence), chiếu thì tính thêm một nước, sắp nước theo ăn quân to / nước sát thủ.
// Bàn phẳng 90 ô (r*9+c). Quân: 1 tướng, 2 sĩ, 3 tượng, 4 mã, 5 xe, 6 pháo, 7 tốt; Đỏ dương, Đen âm.
const K = 1, A = 2, E = 3, H = 4, R = 5, C = 6, P = 7;
const CODE = { K, A, E, H, R, C, P };
const LETTER = ['', 'K', 'A', 'E', 'H', 'R', 'C', 'P'];
const VAL = [0, 0, 120, 120, 270, 600, 285, 30];
const MATE = 30000;

const row = (i) => (i / 9) | 0;
const col = (i) => i % 9;
const inPalace = (r, c, side) => c >= 3 && c <= 5 && (side > 0 ? r >= 7 && r <= 9 : r >= 0 && r <= 2);
const ownHalf = (r, side) => (side > 0 ? r >= 5 : r <= 4);

/* ---------- Bảng điểm vị trí (nhìn từ phía Đỏ, hàng 0 là đáy bên Đen) ---------- */
function pst(fn) { const t = new Int16Array(90); for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) t[r * 9 + c] = fn(r, c); return t; }
const center = (c) => 4 - Math.abs(4 - c);
const PST = [];
PST[K] = pst((r, c) => (c === 4 ? 6 : 0) - (r < 9 ? (9 - r) * 6 : 0));
PST[A] = pst((r, c) => (r === 8 && c === 4 ? 6 : 0));
PST[E] = pst((r, c) => (r === 7 && c === 4 ? 8 : r === 9 && c === 4 ? -2 : 0));
PST[H] = pst((r, c) => {
  let v = center(c) * 4 + (9 - r) * 3;
  if (c === 0 || c === 8) v -= 14;
  if (r === 9) v -= 10;
  if (r <= 2 && c >= 2 && c <= 6) v += 12; // mã áp sát cung tướng
  return v;
});
PST[R] = pst((r, c) => {
  let v = (9 - r) * 2;
  if (c === 3 || c === 5) v += 8; // xe ra lộ sườn
  if (r === 9 && (c === 0 || c === 8)) v -= 8; // xe chưa ra
  if (r === 1 || r === 2) v += 10;
  return v;
});
PST[C] = pst((r, c) => {
  let v = 0;
  if (c === 4) v += 12; // pháo đầu
  if (r === 7 || r === 8) v += 2;
  if (r === 0 && (c === 3 || c === 5)) v -= 4;
  if (r <= 2 && c === 4) v += 10;
  return v;
});
PST[P] = pst((r, c) => {
  if (r >= 5) return (r === 6 && c === 4) ? 4 : (r === 5 && (c === 2 || c === 4 || c === 6)) ? 6 : 0;
  let v = 40 + (4 - r) * 8 + center(c) * 6; // qua sông rồi tiến dần vào cung
  if (r === 0) v -= 40; // tốt chạm đáy hết sức
  return v;
});
const pstOf = (p, i) => (p > 0 ? PST[p][i] : PST[-p][89 - i]);

/* ---------- Zobrist ---------- */
let seed = 0x9e3779b9;
const rnd32 = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed >>> 0; };
const Z1 = [], Z2 = [];
for (let k = 0; k < 15; k++) { Z1.push(new Uint32Array(90).map(rnd32)); Z2.push(new Uint32Array(90).map(rnd32)); }
const SIDE1 = rnd32(), SIDE2 = rnd32();
const zi = (p) => p + 7;

class Pos {
  constructor(board, side) {
    this.sq = new Int8Array(90);
    for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) {
      const q = board[r][c];
      if (q) this.sq[r * 9 + c] = (q.c === 'r' ? 1 : -1) * CODE[q.t];
    }
    this.side = side === 'r' ? 1 : -1;
    this.h1 = 0; this.h2 = 0; this.score = 0; // điểm theo phía Đỏ
    for (let i = 0; i < 90; i++) {
      const p = this.sq[i];
      if (!p) continue;
      this.h1 ^= Z1[zi(p)][i]; this.h2 ^= Z2[zi(p)][i];
      this.score += Math.sign(p) * (VAL[Math.abs(p)] + pstOf(p, i));
    }
    if (this.side < 0) { this.h1 ^= SIDE1; this.h2 ^= SIDE2; }
    this.kings = [this.find(1), this.find(-1)];
  }
  find(p) { return this.sq.indexOf(p); }
  king(side) { return this.kings[side > 0 ? 0 : 1]; }

  make(from, to) {
    const p = this.sq[from], cap = this.sq[to];
    this.sq[to] = p; this.sq[from] = 0;
    const s = Math.sign(p);
    this.score += s * (pstOf(p, to) - pstOf(p, from));
    this.h1 ^= Z1[zi(p)][from] ^ Z1[zi(p)][to] ^ SIDE1;
    this.h2 ^= Z2[zi(p)][from] ^ Z2[zi(p)][to] ^ SIDE2;
    if (cap) {
      this.score += s * (VAL[Math.abs(cap)] + pstOf(cap, to));
      this.h1 ^= Z1[zi(cap)][to]; this.h2 ^= Z2[zi(cap)][to];
    }
    if (p === K) this.kings[0] = to; else if (p === -K) this.kings[1] = to;
    this.side = -this.side;
    return cap;
  }
  unmake(from, to, cap) {
    const p = this.sq[to];
    this.side = -this.side;
    this.sq[from] = p; this.sq[to] = cap;
    const s = Math.sign(p);
    this.score -= s * (pstOf(p, to) - pstOf(p, from));
    this.h1 ^= Z1[zi(p)][from] ^ Z1[zi(p)][to] ^ SIDE1;
    this.h2 ^= Z2[zi(p)][from] ^ Z2[zi(p)][to] ^ SIDE2;
    if (cap) {
      this.score -= s * (VAL[Math.abs(cap)] + pstOf(cap, to));
      this.h1 ^= Z1[zi(cap)][to]; this.h2 ^= Z2[zi(cap)][to];
    }
    if (p === K) this.kings[0] = from; else if (p === -K) this.kings[1] = from;
  }

  // Ô k của phía side có đang bị đối phương tấn công không (nhìn ngược từ ô tướng).
  attacked(k, side) {
    const sq = this.sq, r = row(k), c = col(k), opp = -side;
    // Xe, pháo, tướng đối mặt theo hàng dọc / ngang.
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let rr = r + dr, cc = c + dc, screen = false;
      while (rr >= 0 && rr < 10 && cc >= 0 && cc < 9) {
        const q = sq[rr * 9 + cc];
        if (q) {
          if (!screen) {
            if (q === opp * R || (q === opp * K && dc === 0)) return true;
            if (q === opp * P && rr === r + (side > 0 ? -1 : 1) && cc === c) return true;
            screen = true;
          } else { if (q === opp * C) return true; break; }
        }
        rr += dr; cc += dc;
      }
    }
    // Tốt bên cạnh (tốt địch đã qua sông đi ngang).
    for (const dc of [-1, 1]) {
      const cc = c + dc;
      if (cc >= 0 && cc < 9 && sq[r * 9 + cc] === opp * P) return true;
    }
    // Mã: chân mã nằm sát ô của mã (nhìn từ phía mã).
    for (const [dr, dc, lr, lc] of HORSE_FROM) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || rr > 9 || cc < 0 || cc > 8) continue;
      if (sq[rr * 9 + cc] === opp * H && !sq[(r + lr) * 9 + (c + lc)]) return true;
    }
    return false;
  }
  inCheck(side = this.side) { return this.attacked(this.king(side), side); }

  // Nước giả hợp lệ dạng số from*90+to; capsOnly cho quiescence.
  gen(capsOnly = false) {
    const sq = this.sq, side = this.side, out = [];
    for (let i = 0; i < 90; i++) {
      const p = sq[i] * side;
      if (p <= 0) continue;
      const r = row(i), c = col(i);
      const push = (rr, cc) => {
        const j = rr * 9 + cc, q = sq[j] * side;
        if (q > 0) return;
        if (capsOnly && !q) return;
        out.push(i * 90 + j);
      };
      switch (p) {
        case K: for (const [dr, dc] of ORTH) { const rr = r + dr, cc = c + dc; if (inPalace(rr, cc, side)) push(rr, cc); } break;
        case A: for (const [dr, dc] of DIAG) { const rr = r + dr, cc = c + dc; if (inPalace(rr, cc, side)) push(rr, cc); } break;
        case E: for (const [dr, dc] of DIAG) {
          const rr = r + 2 * dr, cc = c + 2 * dc;
          if (rr >= 0 && rr < 10 && cc >= 0 && cc < 9 && ownHalf(rr, side) && !sq[(r + dr) * 9 + c + dc]) push(rr, cc);
        } break;
        case H: for (const [dr, dc, lr, lc] of HORSE) {
          const rr = r + dr, cc = c + dc;
          if (rr >= 0 && rr < 10 && cc >= 0 && cc < 9 && !sq[(r + lr) * 9 + c + lc]) push(rr, cc);
        } break;
        case R: case C:
          for (const [dr, dc] of ORTH) {
            let rr = r + dr, cc = c + dc, jumped = false;
            while (rr >= 0 && rr < 10 && cc >= 0 && cc < 9) {
              const q = sq[rr * 9 + cc];
              if (p === R) { if (!q) { if (!capsOnly) out.push(i * 90 + rr * 9 + cc); } else { if (q * side < 0) out.push(i * 90 + rr * 9 + cc); break; } }
              else if (!jumped) { if (!q) { if (!capsOnly) out.push(i * 90 + rr * 9 + cc); } else jumped = true; }
              else if (q) { if (q * side < 0) out.push(i * 90 + rr * 9 + cc); break; }
              rr += dr; cc += dc;
            }
          }
          break;
        case P: {
          const rr = r - side;
          if (rr >= 0 && rr < 10) push(rr, c);
          if (!ownHalf(r, side)) { if (c > 0) push(r, c - 1); if (c < 8) push(r, c + 1); }
          break;
        }
        default: break;
      }
    }
    return out;
  }

  // Sau nước đi: tướng mình không bị chiếu và hai tướng không đối mặt.
  legalAfter(side) {
    if (this.attacked(this.king(side), side)) return false;
    return true;
  }
}
const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const HORSE = [[2, 1, 1, 0], [2, -1, 1, 0], [-2, 1, -1, 0], [-2, -1, -1, 0], [1, 2, 0, 1], [-1, 2, 0, 1], [1, -2, 0, -1], [-1, -2, 0, -1]];
// Mã ở ô (r+dr, c+dc) đá tới (r, c): chân mã là ô cạnh mã theo hướng về (r, c).
const HORSE_FROM = HORSE.map(([dr, dc]) => [dr, dc, Math.abs(dr) === 2 ? dr / 2 : dr, Math.abs(dc) === 2 ? dc / 2 : dc]);

/* ---------- Tìm kiếm ---------- */
const TT_SIZE = 1 << 20;
class Searcher {
  constructor() {
    this.ttKey = new Uint32Array(TT_SIZE); this.ttMove = new Int32Array(TT_SIZE);
    this.ttVal = new Int32Array(TT_SIZE); this.ttDepth = new Int8Array(TT_SIZE); this.ttFlag = new Int8Array(TT_SIZE);
    this.history = new Int32Array(8100);
  }

  search(pos, { timeMs = 1000, maxDepth = 20, rnd = Math.random, noise = 0, seen = [] } = {}) {
    this.pos = pos; this.nodes = 0; this.stop = false;
    this.deadline = Date.now() + timeMs;
    this.killers = Array.from({ length: 64 }, () => [0, 0]);
    this.history.fill(0);
    this.seen = new Set(seen); // vị trí đã có trong ván, tránh đi lặp
    this.path = [];
    const root = this.legalMoves();
    if (!root.length) return null;
    let best = root[0], bestVal = -MATE;
    for (let d = 1; d <= maxDepth; d++) {
      const [m, v] = this.root(d, root, noise, rnd);
      if (this.stop && d > 1) break;
      best = m; bestVal = v;
      // Đưa nước tốt nhất lên đầu cho vòng sau.
      root.splice(root.indexOf(m), 1); root.unshift(m);
      this.depth = d;
      if (Math.abs(v) > MATE - 100) break;
      if (Date.now() > this.deadline - timeMs * 0.45) break; // vòng sau chắc không kịp
    }
    return { move: best, value: bestVal, depth: this.depth, nodes: this.nodes };
  }

  legalMoves() {
    const pos = this.pos, side = pos.side, out = [];
    for (const m of pos.gen()) {
      const f = (m / 90) | 0, t = m % 90;
      const cap = pos.make(f, t);
      if (pos.legalAfter(side)) out.push(m);
      pos.unmake(f, t, cap);
    }
    return out;
  }

  root(depth, moves, noise, rnd) {
    const pos = this.pos, side = pos.side;
    let alpha = -MATE - 1, best = moves[0];
    for (const m of moves) {
      const f = (m / 90) | 0, t = m % 90;
      const cap = pos.make(f, t);
      let v;
      if (this.seen.has(pos.h1)) v = -20; // lặp lại thế cờ cũ: coi như hơi kém
      else v = -this.ab(depth - 1, -MATE - 1, -alpha + noise, 1, true);
      if (noise) v += Math.floor(rnd() * noise);
      pos.unmake(f, t, cap);
      if (this.stop && depth > 1) return [best, alpha];
      if (v > alpha) { alpha = v; best = m; }
    }
    void side;
    return [best, alpha];
  }

  ab(depth, alpha, beta, ply, allowNull) {
    const pos = this.pos;
    if ((++this.nodes & 2047) === 0 && Date.now() > this.deadline) this.stop = true;
    if (this.stop) return 0;
    const side = pos.side;
    const check = pos.inCheck(side);
    if (check) depth += 1; // bị chiếu thì tính thêm
    if (depth <= 0 || ply > 48) return this.qs(alpha, beta, ply);
    if (ply > 0 && this.path.includes(pos.h1)) return 0;

    const idx = pos.h1 & (TT_SIZE - 1);
    let ttm = 0;
    if (this.ttKey[idx] === pos.h2) {
      ttm = this.ttMove[idx];
      if (this.ttDepth[idx] >= depth) {
        const v = this.ttVal[idx], fl = this.ttFlag[idx];
        if (fl === 0 || (fl === 1 && v >= beta) || (fl === 2 && v <= alpha)) return v;
      }
    }

    // Nước trống (null move): bỏ lượt mà vẫn hơn thì cắt luôn.
    if (allowNull && !check && depth >= 3 && this.material(side) > 900) {
      pos.side = -pos.side; pos.h1 ^= SIDE1; pos.h2 ^= SIDE2;
      const v = -this.ab(depth - 3, -beta, -beta + 1, ply + 1, false);
      pos.side = -pos.side; pos.h1 ^= SIDE1; pos.h2 ^= SIDE2;
      if (this.stop) return 0;
      if (v >= beta) return beta;
    }

    const moves = pos.gen();
    const killers = this.killers[ply] || [0, 0];
    const sc = new Int32Array(moves.length);
    for (let k = 0; k < moves.length; k++) {
      const m = moves[k], t = m % 90, f = (m / 90) | 0;
      const cap = pos.sq[t];
      sc[k] = m === ttm ? 1e8 : cap ? 1e6 + VAL[Math.abs(cap)] * 10 - VAL[Math.abs(pos.sq[f])] : m === killers[0] ? 9e5 : m === killers[1] ? 8e5 : this.history[f * 90 + t];
    }
    let best = -MATE + ply, bestMove = 0, legal = 0;
    const a0 = alpha;
    this.path.push(pos.h1);
    for (let n = 0; n < moves.length; n++) {
      let bi = n;
      for (let k = n + 1; k < moves.length; k++) if (sc[k] > sc[bi]) bi = k;
      const m = moves[bi]; moves[bi] = moves[n]; moves[n] = m; const s = sc[bi]; sc[bi] = sc[n]; sc[n] = s;
      const f = (m / 90) | 0, t = m % 90;
      const cap = pos.make(f, t);
      if (!pos.legalAfter(side)) { pos.unmake(f, t, cap); continue; }
      legal++;
      let v;
      // Nước muộn, êm thì tìm nông trước (LMR).
      if (legal > 4 && depth >= 3 && !cap && !check && s < 8e5) {
        v = -this.ab(depth - 2, -alpha - 1, -alpha, ply + 1, true);
        if (v > alpha) v = -this.ab(depth - 1, -beta, -alpha, ply + 1, true);
      } else if (legal > 1) {
        v = -this.ab(depth - 1, -alpha - 1, -alpha, ply + 1, true);
        if (v > alpha && v < beta) v = -this.ab(depth - 1, -beta, -alpha, ply + 1, true);
      } else v = -this.ab(depth - 1, -beta, -alpha, ply + 1, true);
      pos.unmake(f, t, cap);
      if (this.stop) { this.path.pop(); return 0; }
      if (v > best) { best = v; bestMove = m; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (!cap) {
          if (this.killers[ply] && this.killers[ply][0] !== m) { this.killers[ply][1] = this.killers[ply][0]; this.killers[ply][0] = m; }
          this.history[f * 90 + t] += depth * depth;
        }
        break;
      }
    }
    this.path.pop();
    if (!legal) return -MATE + ply; // cờ tướng: hết nước đi là thua
    this.ttKey[idx] = pos.h2; this.ttMove[idx] = bestMove; this.ttVal[idx] = best; this.ttDepth[idx] = depth;
    this.ttFlag[idx] = best >= beta ? 1 : best <= a0 ? 2 : 0;
    return best;
  }

  material(side) {
    let s = 0;
    for (let i = 0; i < 90; i++) { const p = this.pos.sq[i] * side; if (p > 1) s += VAL[p]; }
    return s;
  }

  // Xét tiếp các pha ăn quân cho tới khi êm.
  qs(alpha, beta, ply) {
    const pos = this.pos;
    if ((++this.nodes & 2047) === 0 && Date.now() > this.deadline) this.stop = true;
    if (this.stop) return 0;
    const stand = pos.score * pos.side;
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (ply > 40) return stand;
    const side = pos.side;
    const moves = pos.gen(true);
    moves.sort((x, y) => (VAL[Math.abs(pos.sq[y % 90])] * 10 - VAL[Math.abs(pos.sq[(y / 90) | 0])]) - (VAL[Math.abs(pos.sq[x % 90])] * 10 - VAL[Math.abs(pos.sq[(x / 90) | 0])]));
    for (const m of moves) {
      const f = (m / 90) | 0, t = m % 90;
      if (Math.abs(pos.sq[t]) === K) return MATE - ply; // ăn được tướng
      const cap = pos.make(f, t);
      if (!pos.legalAfter(side)) { pos.unmake(f, t, cap); continue; }
      const v = -this.qs(-beta, -alpha, ply + 1);
      pos.unmake(f, t, cap);
      if (this.stop) return 0;
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }
}

/* ---------- Khai cuộc ---------- */
// Một vài thế quen thuộc: pháo đầu, bình phong mã, thuận pháo, khởi mã, phi tượng. [hàng, cột] từ -> tới.
const BOOK_LINES = [
  // Pháo đầu đối bình phong mã
  [[7, 7, 7, 4], [0, 7, 2, 6], [9, 7, 7, 6], [0, 1, 2, 2], [9, 8, 9, 7], [0, 8, 0, 7], [6, 6, 5, 6], [3, 6, 4, 6]],
  [[7, 1, 7, 4], [0, 1, 2, 2], [9, 1, 7, 2], [0, 7, 2, 6], [9, 0, 9, 1], [0, 0, 0, 1], [6, 2, 5, 2], [3, 2, 4, 2]],
  // Pháo đầu đối thuận pháo
  [[7, 7, 7, 4], [2, 7, 2, 4], [9, 7, 7, 6], [0, 7, 2, 6], [9, 8, 9, 7], [0, 8, 0, 7]],
  [[7, 1, 7, 4], [2, 1, 2, 4], [9, 1, 7, 2], [0, 1, 2, 2], [9, 0, 9, 1], [0, 0, 0, 1]],
  // Pháo đầu đối nghịch pháo
  [[7, 7, 7, 4], [2, 1, 2, 4], [9, 7, 7, 6], [0, 1, 2, 2], [9, 8, 9, 7], [0, 0, 0, 1]],
  // Khởi mã cục
  [[9, 7, 7, 6], [0, 1, 2, 2], [6, 6, 5, 6], [3, 6, 4, 6], [9, 1, 7, 2], [0, 7, 2, 6]],
  [[9, 1, 7, 2], [0, 7, 2, 6], [6, 2, 5, 2], [3, 2, 4, 2], [9, 7, 7, 6], [0, 1, 2, 2]],
  // Tiên nhân chỉ lộ (tiến tốt 3)
  [[6, 6, 5, 6], [3, 6, 4, 6], [9, 7, 7, 6], [0, 7, 2, 6], [9, 1, 7, 2], [0, 1, 2, 2]],
  [[6, 2, 5, 2], [2, 7, 2, 4], [9, 1, 7, 2], [0, 7, 2, 6], [9, 7, 7, 6], [0, 1, 2, 2]],
  // Phi tượng cục
  [[9, 2, 7, 4], [2, 7, 2, 4], [9, 1, 7, 2], [0, 7, 2, 6], [9, 7, 7, 6], [0, 1, 2, 2]],
  [[9, 6, 7, 4], [0, 1, 2, 2], [9, 7, 7, 6], [0, 7, 2, 6], [9, 1, 7, 2], [3, 2, 4, 2]],
];
const key4 = (m) => m.join(',');
function bookMove(history, legal, rnd = Math.random) {
  const played = history.map(key4);
  const cands = [];
  for (const line of BOOK_LINES) {
    if (line.length <= played.length) continue;
    if (played.every((m, i) => key4(line[i]) === m)) cands.push(line[played.length]);
  }
  const ok = cands.filter((m) => legal.some((x) => key4(x) === key4(m)));
  return ok.length ? ok[Math.floor(rnd() * ok.length)] : null;
}

/* ---------- Các mức ---------- */
const LEVELS = {
  de: { name: 'Dễ', timeMs: 150, maxDepth: 2, noise: 60, book: false },
  vua: { name: 'Vừa', timeMs: 500, maxDepth: 4, noise: 12, book: true },
  kho: { name: 'Khó', timeMs: 1800, maxDepth: 30, noise: 0, book: true },
};

let shared = null;
// board: mảng 10x9 như trong game; history: các nước [fr,fc,tr,tc]; seen: hash các thế đã qua.
function think(board, turn, { level = 'kho', history = [], legal = null, rnd = Math.random, timeMs } = {}) {
  const L = LEVELS[level] || LEVELS.kho;
  if (L.book && legal && history.length < 10) {
    const b = bookMove(history, legal, rnd);
    if (b) return { move: b, book: true };
  }
  const pos = new Pos(board, turn);
  if (!shared) shared = new Searcher();
  const res = shared.search(pos, { timeMs: timeMs || L.timeMs, maxDepth: L.maxDepth, noise: L.noise, rnd });
  if (!res) return null;
  const f = (res.move / 90) | 0, t = res.move % 90;
  return { move: [row(f), col(f), row(t), col(t)], value: res.value, depth: res.depth, nodes: res.nodes };
}

module.exports = { think, LEVELS, Pos, Searcher, bookMove, BOOK_LINES, LETTER };
