'use strict';
// Cờ tướng. Bàn 10 hàng x 9 cột; hàng 0 phía Đen (trên), hàng 9 phía Đỏ (dưới).
// Quân: K tướng, A sĩ, E tượng, H mã, R xe, C pháo, P tốt.
const { think, LEVELS } = require('./xqengine');
const ROWS = 10, COLS = 9;
const VALUE = { K: 10000, R: 90, C: 45, H: 40, E: 20, A: 20, P: 10 };

function initialBoard() {
  const b = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  const back = ['R', 'H', 'E', 'A', 'K', 'A', 'E', 'H', 'R'];
  back.forEach((t, c) => { b[0][c] = { t, c: 'b' }; b[9][c] = { t, c: 'r' }; });
  for (const c of [1, 7]) { b[2][c] = { t: 'C', c: 'b' }; b[7][c] = { t: 'C', c: 'r' }; }
  for (const c of [0, 2, 4, 6, 8]) { b[3][c] = { t: 'P', c: 'b' }; b[6][c] = { t: 'P', c: 'r' }; }
  return b;
}

const inside = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
const inPalace = (r, c, col) => c >= 3 && c <= 5 && (col === 'r' ? r >= 7 : r <= 2);
const ownSide = (r, col) => (col === 'r' ? r >= 5 : r <= 4);

// Nước đi giả hợp lệ (chưa xét tự chiếu).
function pseudoMoves(b, r, c) {
  const p = b[r][c];
  if (!p) return [];
  const out = [];
  const add = (rr, cc) => {
    if (!inside(rr, cc)) return;
    const q = b[rr][cc];
    if (!q || q.c !== p.c) out.push([rr, cc]);
  };
  switch (p.t) {
    case 'K':
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (inPalace(r + dr, c + dc, p.c)) add(r + dr, c + dc);
      }
      break;
    case 'A':
      for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (inPalace(r + dr, c + dc, p.c)) add(r + dr, c + dc);
      }
      break;
    case 'E':
      for (const [dr, dc] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
        const rr = r + dr, cc = c + dc;
        if (inside(rr, cc) && ownSide(rr, p.c) && !b[r + dr / 2][c + dc / 2]) add(rr, cc);
      }
      break;
    case 'H':
      for (const [dr, dc, lr, lc] of [[2, 1, 1, 0], [2, -1, 1, 0], [-2, 1, -1, 0], [-2, -1, -1, 0],
        [1, 2, 0, 1], [-1, 2, 0, 1], [1, -2, 0, -1], [-1, -2, 0, -1]]) {
        if (inside(r + lr, c + lc) && !b[r + lr][c + lc]) add(r + dr, c + dc);
      }
      break;
    case 'R':
    case 'C':
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let rr = r + dr, cc = c + dc, jumped = false;
        while (inside(rr, cc)) {
          const q = b[rr][cc];
          if (p.t === 'R') {
            if (!q) out.push([rr, cc]);
            else { if (q.c !== p.c) out.push([rr, cc]); break; }
          } else if (!jumped) {
            if (!q) out.push([rr, cc]); else jumped = true;
          } else if (q) {
            if (q.c !== p.c) out.push([rr, cc]);
            break;
          }
          rr += dr; cc += dc;
        }
      }
      break;
    case 'P': {
      const fwd = p.c === 'r' ? -1 : 1;
      add(r + fwd, c);
      if (!ownSide(r, p.c)) { add(r, c - 1); add(r, c + 1); }
      break;
    }
  }
  return out;
}

function findKing(b, col) {
  for (let r = 0; r < ROWS; r++) for (let c = 3; c <= 5; c++) {
    const p = b[r][c];
    if (p && p.t === 'K' && p.c === col) return [r, c];
  }
  return null;
}

function inCheck(b, col) {
  const k = findKing(b, col);
  if (!k) return true;
  const other = col === 'r' ? 'b' : 'r';
  // Lộ mặt tướng.
  const ok = findKing(b, other);
  if (ok && ok[1] === k[1]) {
    let blocked = false;
    for (let r = Math.min(k[0], ok[0]) + 1; r < Math.max(k[0], ok[0]); r++) if (b[r][k[1]]) { blocked = true; break; }
    if (!blocked) return true;
  }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const p = b[r][c];
    if (p && p.c === other && p.t !== 'K') {
      for (const [rr, cc] of pseudoMoves(b, r, c)) if (rr === k[0] && cc === k[1]) return true;
    }
  }
  return false;
}

function applyMove(b, m) {
  const captured = b[m[2]][m[3]];
  b[m[2]][m[3]] = b[m[0]][m[1]];
  b[m[0]][m[1]] = null;
  return captured;
}
function undoMove(b, m, captured) {
  b[m[0]][m[1]] = b[m[2]][m[3]];
  b[m[2]][m[3]] = captured;
}

function legalMoves(b, col) {
  const out = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const p = b[r][c];
    if (!p || p.c !== col) continue;
    for (const [rr, cc] of pseudoMoves(b, r, c)) {
      const m = [r, c, rr, cc];
      const cap = applyMove(b, m);
      if (!inCheck(b, col)) out.push(m);
      undoMove(b, m, cap);
    }
  }
  return out;
}

function evaluate(b, col) {
  let s = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const p = b[r][c];
    if (!p) continue;
    let v = VALUE[p.t];
    if (p.t === 'P' && !ownSide(r, p.c)) v += 10 - Math.abs(4 - c);
    if (p.t === 'H' || p.t === 'C' || p.t === 'R') v += 4 - Math.abs(4 - c) / 2;
    s += p.c === col ? v : -v;
  }
  return s;
}

function search(b, col, depth, alpha, beta) {
  if (depth === 0) return evaluate(b, col);
  const other = col === 'r' ? 'b' : 'r';
  const moves = legalMoves(b, col);
  if (moves.length === 0) return -50000 - depth;
  moves.sort((x, y) => (b[y[2]][y[3]] ? VALUE[b[y[2]][y[3]].t] : 0) - (b[x[2]][x[3]] ? VALUE[b[x[2]][x[3]].t] : 0));
  let best = -Infinity;
  for (const m of moves) {
    const cap = applyMove(b, m);
    const v = -search(b, other, depth - 1, -beta, -alpha);
    undoMove(b, m, cap);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

function bestMove(b, col, depth = 3) {
  const other = col === 'r' ? 'b' : 'r';
  const moves = legalMoves(b, col);
  let best = null, bestV = -Infinity;
  for (const m of moves) {
    const cap = applyMove(b, m);
    const v = -search(b, other, depth - 1, -Infinity, Infinity) + Math.random() * 3;
    undoMove(b, m, cap);
    if (v > bestV) { bestV = v; best = m; }
  }
  return best;
}

// Đóm máy suy nghĩ trong luồng riêng (worker) để các bàn khác không bị khựng.
let worker = null, reqId = 0;
const pending = new Map();
function askWorker(board, turn, opts) {
  try {
    if (!worker) {
      const { Worker } = require('worker_threads');
      worker = new Worker(require('path').join(__dirname, 'xqworker.js'));
      worker.unref();
      worker.on('message', ({ id, res, error }) => {
        const p = pending.get(id); if (!p) return;
        pending.delete(id);
        if (error) p.reject(new Error(error)); else p.resolve(res);
      });
      const fail = (e) => { for (const p of pending.values()) p.reject(e || new Error('worker stopped')); pending.clear(); worker = null; };
      worker.on('error', fail);
      worker.on('exit', () => fail());
    }
    const id = ++reqId;
    return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); worker.postMessage({ id, board, turn, opts }); });
  } catch (e) {
    return Promise.resolve(think(board, turn, opts));
  }
}

class Xiangqi {
  static meta = { id: 'cotuong', name: 'Cờ Tướng', minPlayers: 2, maxPlayers: 2, bots: true, icon: '帥' };
  constructor(room) { this.room = room; this.phase = 'waiting'; this.level = 'kho'; }

  start() {
    this.players = this.room.seats().map((p) => p.id); // [đỏ, đen]
    this.round = (this.round || 0) + 1;
    if (this.round % 2 === 0) this.players.reverse();
    this.board = initialBoard();
    this.turn = 'r';
    this.last = null;
    this.history = [];
    this.winner = null;
    this.result = null;
    this.phase = 'playing';
    this.legal = legalMoves(this.board, this.turn);
  }

  colorOf(pid) { const i = this.players.indexOf(pid); return i === 0 ? 'r' : i === 1 ? 'b' : null; }
  turnPlayer() { return this.phase === 'playing' ? this.players[this.turn === 'r' ? 0 : 1] : null; }

  handle(pid, a) {
    if (a && a.type === 'level' && this.phase !== 'playing') return this.setLevel(pid, a.level);
    if (this.phase !== 'playing') throw new Error('Ván chưa bắt đầu');
    const col = this.colorOf(pid);
    if (!col) throw new Error('Bạn đang xem, không phải người chơi');
    if (a.type === 'level') throw new Error('Đang chơi, chờ hết ván mới đổi mức');
    if (a.type === 'resign') {
      return this.finish(this.players[col === 'r' ? 1 : 0], `${this.room.nameOf(pid)} xin thua`);
    }
    if (a.type !== 'move') throw new Error('Hành động không hợp lệ');
    if (col !== this.turn) throw new Error('Chưa tới lượt bạn');
    const m = [a.fr, a.fc, a.tr, a.tc].map((x) => x | 0);
    if (!this.legal.some((x) => x.every((v, i) => v === m[i]))) throw new Error('Nước đi không hợp lệ');
    const cap = applyMove(this.board, m);
    this.last = m;
    this.history.push({ m, cap });
    this.turn = this.turn === 'r' ? 'b' : 'r';
    this.legal = legalMoves(this.board, this.turn);
    this.check = inCheck(this.board, this.turn);
    if (this.legal.length === 0) {
      return this.finish(pid, `${this.room.nameOf(pid)} ${this.check ? 'chiếu bí' : 'vây hết nước'}, thắng ván!`);
    }
    if (this.history.length >= 300) return this.finish(null, 'Hòa cờ (quá 300 nước)');
  }

  finish(winnerId, msg) {
    this.phase = 'ended';
    this.winner = winnerId;
    this.result = msg;
    if (winnerId) this.room.transfer(this.players.find((p) => p !== winnerId), winnerId, 100);
    this.room.log(msg);
  }

  setLevel(pid, level) {
    if (pid !== this.room.hostId) throw new Error('Chỉ chủ phòng chọn mức máy');
    if (!LEVELS[level]) throw new Error('Mức không hợp lệ');
    this.level = level;
    this.room.log(`Đóm máy cờ tướng chuyển sang mức ${LEVELS[level].name}`);
  }

  botOpts() { return { level: this.level, history: this.history.map((h) => h.m), legal: this.legal }; }

  // Trả về Promise: phòng chờ máy nghĩ xong rồi mới đi.
  botAction(pid) {
    if (this.turnPlayer() !== pid) return null;
    const ply = this.history.length, board = this.board;
    return askWorker(this.board, this.turn, this.botOpts()).then((r) => {
      if (!r || this.phase !== 'playing' || this.turnPlayer() !== pid || this.history.length !== ply || this.board !== board) return null;
      const m = r.move;
      return { type: 'move', fr: m[0], fc: m[1], tr: m[2], tc: m[3] };
    });
  }

  // Máy nghĩ ngay trong luồng chính (dùng cho test).
  botActionSync(pid, opts = {}) {
    const r = think(this.board, this.turn, { ...this.botOpts(), ...opts });
    return r && { type: 'move', fr: r.move[0], fc: r.move[1], tr: r.move[2], tc: r.move[3] };
  }

  botPace() { return this.level === 'kho' ? 0.3 : 0.6; }

  view(pid) {
    const mine = this.phase === 'playing' && this.turnPlayer() === pid;
    return {
      phase: this.phase, board: this.board, players: this.players, turn: this.turnPlayer(),
      turnColor: this.turn, last: this.last, check: this.check, winner: this.winner, result: this.result,
      legal: mine ? this.legal : [], level: this.level,
      levels: Object.fromEntries(Object.entries(LEVELS).map(([k, v]) => [k, v.name])),
    };
  }
}

module.exports = { Xiangqi, initialBoard, legalMoves, inCheck, bestMove, applyMove };
