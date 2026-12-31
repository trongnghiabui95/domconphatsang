'use strict';
// Cờ tướng. Bàn 10 hàng x 9 cột; hàng 0 phía Đen (trên), hàng 9 phía Đỏ (dưới).
// Quân: K tướng, A sĩ, E tượng, H mã, R xe, C pháo, P tốt.
const { think, LEVELS } = require('./xqengine');
const { askPro, warm } = require('./xqpro');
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
function askWorker(engine, board, turn, opts) {
  try {
    if (!worker) {
      const { Worker } = require('worker_threads');
      worker = new Worker(require('path').join(__dirname, 'xqworker.js'));
      worker.on('message', ({ id, res, error }) => {
        const p = pending.get(id); if (!p) return;
        pending.delete(id);
        if (error) p.reject(new Error(error)); else p.resolve(res);
      });
      const fail = (e) => { for (const p of pending.values()) p.reject(e || new Error('worker stopped')); pending.clear(); worker = null; };
      worker.on('error', fail);
      worker.on('exit', () => fail());
      worker.unref(); // gọi sau khi gắn 'message', vì gắn sự kiện đó sẽ giữ tiến trình lại
    }
    const id = ++reqId;
    return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); worker.postMessage({ id, engine, board, turn, opts }); });
  } catch (e) {
    return Promise.resolve((engine === 'cothu' ? require('./cothuengine').think : think)(board, turn, opts));
  }
}

// Ghi nước đi kiểu Việt: "Pháo 2 bình 5", "Mã 8 tiến 7", "Xe trước tiến 1".
const VI_NAME = { K: 'Tướng', A: 'Sĩ', E: 'Tượng', H: 'Mã', R: 'Xe', C: 'Pháo', P: 'Tốt' };
function notation(b, m) {
  const [fr, fc, tr, tc] = m;
  const p = b[fr][fc];
  const file = (c) => (p.c === 'r' ? 9 - c : c + 1); // cột đếm từ tay phải mỗi bên
  // Hai quân cùng loại trên một cột thì gọi "trước/sau".
  let name = `${VI_NAME[p.t]} ${file(fc)}`;
  const same = [];
  for (let r = 0; r < ROWS; r++) { const q = b[r][fc]; if (q && q.c === p.c && q.t === p.t) same.push(r); }
  if (same.length === 2 && p.t !== 'K' && p.t !== 'A' && p.t !== 'E') {
    const front = p.c === 'r' ? Math.min(...same) : Math.max(...same);
    name = `${VI_NAME[p.t]} ${fr === front ? 'trước' : 'sau'}`;
  }
  const fwd = p.c === 'r' ? fr - tr : tr - fr;
  if (fwd === 0) return `${name} bình ${file(tc)}`;
  const diag = p.t === 'A' || p.t === 'E' || p.t === 'H';
  return `${name} ${fwd > 0 ? 'tiến' : 'thoái'} ${diag ? file(tc) : Math.abs(fwd)}`;
}

// Đồng hồ: người chơi chọn tổng số phút mỗi bên (0 = không giới hạn). Mỗi nước cũng có hạn riêng,
// bằng một phần mười tổng giờ: 5 phút thì 30 giây, 10 phút thì 60 giây, 15 phút thì 90 giây.
const CLOCKS = [5, 10, 15, 0];
const MAX_UNDO = 3; // mỗi bên mỗi ván
const moveLimit = (minutes) => minutes * 6000;

// Lớp này lo phần chung của cờ hai người: lượt đi, đồng hồ, xin đi lại, cầu hòa, tỷ số, Đóm máy.
// Trò khác dùng lại thì kế thừa, thay `rules`, `engine` và `judge` (xem cothu.js).
class Xiangqi {
  static meta = { id: 'cotuong', name: 'Cờ Tướng', minPlayers: 2, maxPlayers: 2, bots: true, icon: '帥' };
  static engine = 'xq';
  static rules = { initialBoard, legalMoves, inCheck, notation, evaluate };
  get rules() { return this.constructor.rules; }
  constructor(room) { this.room = room; this.phase = 'waiting'; this.level = 'kho'; this.minutes = 10; this.scores = new Map(); }

  start() {
    this.players = this.room.seats().map((p) => p.id); // [đỏ, đen]
    this.round = (this.round || 0) + 1;
    if (this.round % 2 === 0) this.players.reverse();
    this.board = this.rules.initialBoard();
    this.turn = 'r';
    this.last = null;
    this.history = [];
    this.winner = null;
    this.result = null;
    this.phase = 'playing';
    this.legal = this.rules.legalMoves(this.board, this.turn);
    this.check = false;
    this.offer = null; // lời xin đang chờ: { type: 'undo' | 'draw', from }
    this.asked = {}; // nước thứ mấy đã xin, để không xin dồn dập
    this.undos = { r: 0, b: 0 };
    this.rev = 0; // số lần đã đi lại
    this.clock = this.minutes ? { r: this.minutes * 60000, b: this.minutes * 60000 } : null;
    this.limitOf = this.minutes;
    this.turnStart = Date.now();
    if (this.players.includes(this.room.masterId)) warm();
  }

  // Thời gian còn lại của mỗi bên tính tới lúc này.
  timeLeft() {
    if (!this.clock) return null;
    const t = { ...this.clock };
    if (this.phase === 'playing') t[this.turn] = Math.max(0, t[this.turn] - (Date.now() - this.turnStart));
    return t;
  }

  // Thời gian còn lại cho nước đang nghĩ.
  moveLeft() {
    if (!this.clock || this.phase !== 'playing') return null;
    return Math.max(0, moveLimit(this.limitOf) - (Date.now() - this.turnStart));
  }

  // Tỷ số giữa đúng hai người đang ngồi, giữ tới khi phòng đóng. Đổi người thì tính cặp mới, cặp cũ gặp lại thì nối tiếp.
  score() {
    const key = [...this.players].sort().join('|');
    if (!this.scores.has(key)) this.scores.set(key, { ...Object.fromEntries(this.players.map((p) => [p, 0])), draws: 0, ids: [...this.players] });
    return this.scores.get(key);
  }

  tickDelay() {
    if (this.phase !== 'playing' || !this.clock) return 0;
    return Math.max(100, Math.min(this.timeLeft()[this.turn], this.moveLeft()) + 50);
  }

  tick() {
    if (this.phase !== 'playing' || !this.clock) return;
    const total = this.timeLeft()[this.turn];
    if (total > 0 && this.moveLeft() > 0) return;
    this.clock[this.turn] = total;
    const loser = this.turnPlayer();
    this.finish(this.players[this.turn === 'r' ? 1 : 0], `${this.room.nameOf(loser)} ${total > 0 ? `nghĩ quá ${moveLimit(this.limitOf) / 1000} giây một nước` : 'hết giờ'}, thua ván!`);
  }

  colorOf(pid) { const i = this.players.indexOf(pid); return i === 0 ? 'r' : i === 1 ? 'b' : null; }
  turnPlayer() { return this.phase === 'playing' ? this.players[this.turn === 'r' ? 0 : 1] : null; }

  handle(pid, a) {
    if (a && a.type === 'level' && this.phase !== 'playing') return this.setLevel(pid, a.level);
    if (a && a.type === 'clock' && this.phase !== 'playing') return this.setClock(pid, a.minutes);
    if (this.phase !== 'playing') throw new Error('Ván chưa bắt đầu');
    const col = this.colorOf(pid);
    if (!col) throw new Error('Bạn đang xem, không phải người chơi');
    if (a.type === 'level' || a.type === 'clock') throw new Error('Đang chơi, chờ hết ván mới đổi');
    if (a.type === 'resign') {
      return this.finish(this.players[col === 'r' ? 1 : 0], `${this.room.nameOf(pid)} xin thua`);
    }
    if (a.type === 'ask') return this.ask(pid, col, a.what);
    if (a.type === 'answer') return this.answer(pid, !!a.ok);
    if (a.type === 'cancelAsk') {
      if (this.offer && this.offer.from === pid) { this.offer = null; this.room.log(`${this.room.nameOf(pid)} rút lại lời xin`); }
      return;
    }
    if (a.type !== 'move') throw new Error('Hành động không hợp lệ');
    if (col !== this.turn) throw new Error('Chưa tới lượt bạn');
    const m = [a.fr, a.fc, a.tr, a.tc].map((x) => x | 0);
    if (!this.legal.some((x) => x.every((v, i) => v === m[i]))) throw new Error('Nước đi không hợp lệ');
    if (this.clock) {
      const left = this.timeLeft()[col];
      if (left <= 0 || this.moveLeft() <= 0) { this.tick(); return; }
      this.clock[col] = left;
      this.turnStart = Date.now();
      this.tickNow = true;
    }
    this.offer = null; // đã đi tiếp thì lời xin cũ hết hiệu lực
    const text = this.rules.notation(this.board, m);
    const piece = this.board[m[0]][m[1]];
    const cap = applyMove(this.board, m);
    this.last = m;
    this.history.push({ m, cap, text, c: piece.c });
    this.turn = this.turn === 'r' ? 'b' : 'r';
    this.legal = this.rules.legalMoves(this.board, this.turn);
    this.check = this.rules.inCheck(this.board, this.turn);
    this.judge(pid);
  }

  // Xét thắng, hòa sau nước vừa đi của pid.
  judge(pid) {
    if (this.legal.length === 0) {
      return this.finish(pid, `${this.room.nameOf(pid)} ${this.check ? 'chiếu bí' : 'vây hết nước'}, thắng ván!`);
    }
    if (this.history.length >= 300) return this.finish(null, 'Hòa cờ (quá 300 nước)');
  }

  // Lý do chưa xin được, hoặc null nếu xin được.
  askBlock(pid, what) {
    const col = this.colorOf(pid);
    if (this.phase !== 'playing' || !col) return 'Ván chưa bắt đầu';
    if (this.offer) return 'Đang có lời xin chờ trả lời';
    const mine = this.history.filter((h) => h.c === col).length;
    if (!mine) return 'Bạn chưa đi nước nào';
    if (what === 'undo' && this.undos[col] >= MAX_UNDO) return `Mỗi ván chỉ được đi lại ${MAX_UNDO} lần`;
    if (this.asked[what + col] === mine) return 'Vừa xin rồi, đi thêm một nước nữa mới xin tiếp được';
    return null;
  }

  // Xin đi lại hoặc cầu hòa: đối thủ đồng ý mới có hiệu lực. Đồng hồ vẫn chạy trong lúc chờ.
  ask(pid, col, what) {
    if (what !== 'undo' && what !== 'draw') throw new Error('Hành động không hợp lệ');
    const block = this.askBlock(pid, what);
    if (block) throw new Error(block);
    this.asked[what + col] = this.history.filter((h) => h.c === col).length;
    this.offer = { type: what, from: pid };
    this.room.log(`${this.room.nameOf(pid)} ${what === 'undo' ? 'xin đi lại' : 'cầu hòa'}`);
    const foe = this.players[col === 'r' ? 1 : 0], m = this.room.member(foe);
    if (!m || !(m.isBot || m.autoBot)) return;
    // Máy luôn cho đi lại; chỉ nhận hòa khi ván đã dài và nó không hơn quân.
    this.answer(foe, what === 'undo' || (this.history.length >= 40 && this.rules.evaluate(this.board, col === 'r' ? 'b' : 'r') <= 15));
  }

  answer(pid, ok) {
    const o = this.offer;
    if (!o) throw new Error('Lời xin này không còn nữa');
    if (o.from === pid) throw new Error('Chờ đối thủ trả lời');
    this.offer = null;
    if (!ok) { this.room.log(`${this.room.nameOf(pid)} không đồng ý ${o.type === 'undo' ? 'cho đi lại' : 'hòa'}`); return; }
    if (this.clock && (this.timeLeft()[this.turn] <= 0 || this.moveLeft() <= 0)) { this.tick(); return; }
    if (o.type === 'draw') return this.finish(null, `${this.room.nameOf(o.from)} và ${this.room.nameOf(pid)} đồng ý hòa`);
    this.takeBack(this.colorOf(o.from));
    this.room.log(`${this.room.nameOf(pid)} cho ${this.room.nameOf(o.from)} đi lại`);
  }

  // Lùi về ngay trước nước gần nhất của bên xin (lùi cả nước đáp trả nếu có). Giờ đã dùng không hoàn lại.
  takeBack(col) {
    if (this.clock) this.clock = this.timeLeft();
    this.board = this.board.map((row) => [...row]); // bàn mới, để nước máy đang nghĩ dở bị bỏ
    let h;
    do { h = this.history.pop(); undoMove(this.board, h.m, h.cap); } while (h.c !== col);
    this.undos[col] += 1;
    this.rev += 1;
    this.asked = {};
    this.turn = col;
    this.last = this.history.length ? this.history[this.history.length - 1].m : null;
    this.legal = this.rules.legalMoves(this.board, col);
    this.check = this.rules.inCheck(this.board, col);
    this.turnStart = Date.now();
    this.tickNow = true;
  }

  finish(winnerId, msg) {
    this.phase = 'ended';
    this.offer = null;
    this.winner = winnerId;
    this.result = msg;
    if (winnerId) this.room.transfer(this.players.find((p) => p !== winnerId), winnerId, 100);
    this.tickNow = true; // bỏ hẹn giờ của ván này, kẻo ván sau dùng nhầm
    const s = this.score(), [a, b] = s.ids;
    if (winnerId) s[winnerId] += 1; else s.draws += 1;
    this.room.log(msg);
    this.room.log(`Tỷ số: ${this.room.nameOf(a)} ${s[a]} – ${s[b]} ${this.room.nameOf(b)}${s.draws ? `, hòa ${s.draws}` : ''}`);
  }

  setClock(pid, minutes) {
    if (pid !== this.room.hostId && !this.room.seats().some((m) => m.id === pid)) throw new Error('Chỉ người ngồi bàn được chọn giờ');
    minutes = Number(minutes);
    if (!CLOCKS.includes(minutes)) throw new Error('Giờ không hợp lệ');
    this.minutes = minutes;
    this.room.log(minutes ? `${this.room.nameOf(pid)} chọn cờ ${minutes} phút: mỗi bên tổng ${minutes} phút, mỗi nước tối đa ${moveLimit(minutes) / 1000} giây` : `${this.constructor.meta.name}: không giới hạn giờ`);
  }

  setLevel(pid, level) {
    if (pid !== this.room.hostId) throw new Error('Chỉ chủ phòng chọn mức máy');
    if (this.room.masterId) throw new Error('Bàn này có cao thủ ngồi sẵn, không chỉnh mức được');
    if (!LEVELS[level]) throw new Error('Mức không hợp lệ');
    this.level = level;
    this.room.log(`Đóm máy ${this.constructor.meta.name.toLowerCase()} chuyển sang mức ${LEVELS[level].name}`);
  }

  botOpts() { return { level: this.level, history: this.history.map((h) => h.m), legal: this.legal }; }

  // Cao thủ nghĩ tối đa 4 giây, còn ít giờ thì nghĩ nhanh lại để không thua vì đồng hồ.
  masterMove() {
    const t = this.timeLeft();
    const timeMs = t ? Math.round(Math.max(200, Math.min(4000, t[this.turn] / 25, this.moveLeft() / 4))) : 4000;
    return askPro(this.history.map((h) => h.m), timeMs).then((move) => ({ move }));
  }

  // Trả về Promise: phòng chờ máy nghĩ xong rồi mới đi.
  botAction(pid) {
    if (this.turnPlayer() !== pid) return null;
    const ply = this.history.length, board = this.board;
    const fallback = () => (this.board === board && this.history.length === ply ? askWorker(this.constructor.engine, this.board, this.turn, this.botOpts()) : null);
    const asked = pid === this.room.masterId
      ? this.masterMove().catch((e) => { console.error('Cao thủ cờ tướng lỗi, Đóm máy đi thay:', e.message); return fallback(); })
      : fallback();
    return asked.then((r) => {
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
      offer: this.phase === 'playing' ? this.offer : null, rev: this.rev || 0,
      canAsk: this.phase === 'playing' && this.colorOf(pid) ? { undo: this.askBlock(pid, 'undo'), draw: this.askBlock(pid, 'draw'), undoLeft: MAX_UNDO - this.undos[this.colorOf(pid)] } : null,
      legal: mine ? this.legal : [], level: this.level,
      minutes: this.minutes, clocks: CLOCKS.map((m) => ({ minutes: m, move: moveLimit(m) / 1000 })),
      timeLeft: this.timeLeft(), moveLeft: this.moveLeft(), score: this.players ? this.score() : null,
      moves: (this.history || []).map((h) => ({ text: h.text, c: h.c })),
      captured: (this.history || []).filter((h) => h.cap).map((h) => h.cap),
      lastCap: this.history && this.history.length ? this.history[this.history.length - 1].cap : null,
      ply: this.history ? this.history.length : 0,
      levels: this.room.masterId ? null : Object.fromEntries(Object.entries(LEVELS).map(([k, v]) => [k, v.name])),
    };
  }
}

module.exports = { notation, Xiangqi, initialBoard, legalMoves, inCheck, bestMove, applyMove };
