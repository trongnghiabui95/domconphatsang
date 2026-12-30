'use strict';
const SIZE = 20;
const WIN = 5;
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

function checkWin(board, r, c) {
  const p = board[r][c];
  if (p === null || p === undefined) return null;
  const size = board.length;
  for (const [dr, dc] of DIRS) {
    const line = [[r, c]];
    for (const sign of [1, -1]) {
      let rr = r + dr * sign, cc = c + dc * sign;
      while (rr >= 0 && rr < size && cc >= 0 && cc < size && board[rr][cc] === p) {
        line.push([rr, cc]);
        rr += dr * sign; cc += dc * sign;
      }
    }
    if (line.length >= WIN) return line;
  }
  return null;
}

// Điểm heuristic cho bot: đếm chuỗi liên tiếp + số đầu mở.
function scoreCell(board, r, c, p) {
  let total = 0;
  for (const [dr, dc] of DIRS) {
    let count = 1, open = 0;
    for (const sign of [1, -1]) {
      let rr = r + dr * sign, cc = c + dc * sign;
      while (rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && board[rr][cc] === p) {
        count++; rr += dr * sign; cc += dc * sign;
      }
      if (rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && board[rr][cc] === null) open++;
    }
    if (count >= 5) total += 1e6;
    else if (count === 4) total += open === 2 ? 1e5 : open === 1 ? 1e4 : 0;
    else if (count === 3) total += open === 2 ? 5e3 : open === 1 ? 300 : 0;
    else if (count === 2) total += open === 2 ? 200 : open === 1 ? 30 : 0;
    else total += open;
  }
  return total;
}

class Caro {
  static meta = { id: 'caro', name: 'Cờ Caro', minPlayers: 2, maxPlayers: 2, bots: true, icon: '⭕' };
  constructor(room) { this.room = room; this.phase = 'waiting'; }

  start() {
    const seats = this.room.seats();
    this.players = seats.map((p) => p.id);
    // Đổi lượt đi trước sau mỗi ván.
    this.round = (this.round || 0) + 1;
    if (this.round % 2 === 0) this.players.reverse();
    this.board = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
    this.turn = 0;
    this.moves = [];
    this.winLine = null;
    this.winner = null;
    this.phase = 'playing';
  }

  turnPlayer() { return this.phase === 'playing' ? this.players[this.turn] : null; }

  handle(pid, a) {
    if (a.type === 'resign') {
      const idx = this.players.indexOf(pid);
      if (idx < 0 || this.phase !== 'playing') throw new Error('Không thể đầu hàng lúc này');
      return this.finish(this.players[1 - idx], `${this.room.nameOf(pid)} xin thua`);
    }
    if (a.type !== 'move') throw new Error('Hành động không hợp lệ');
    if (this.phase !== 'playing') throw new Error('Ván chưa bắt đầu');
    if (this.players[this.turn] !== pid) throw new Error('Chưa tới lượt bạn');
    const r = a.r | 0, c = a.c | 0;
    if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) throw new Error('Ô không hợp lệ');
    if (this.board[r][c] !== null) throw new Error('Ô đã có quân');
    this.board[r][c] = this.turn;
    this.moves.push([r, c]);
    const line = checkWin(this.board, r, c);
    if (line) {
      this.winLine = line;
      return this.finish(pid, `${this.room.nameOf(pid)} thắng với 5 quân liên tiếp!`);
    }
    if (this.moves.length === SIZE * SIZE) return this.finish(null, 'Hòa cờ!');
    this.turn = 1 - this.turn;
  }

  finish(winnerId, msg) {
    this.phase = 'ended';
    this.winner = winnerId;
    this.result = msg;
    if (winnerId) {
      const loser = this.players.find((p) => p !== winnerId);
      this.room.transfer(loser, winnerId, 50);
    }
    this.room.log(msg);
  }

  botAction(pid) {
    if (this.players[this.turn] !== pid) return null;
    const me = this.turn, op = 1 - me;
    if (this.moves.length === 0) return { type: 'move', r: SIZE / 2, c: SIZE / 2 };
    let best = null, bestScore = -1;
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
      if (this.board[r][c] !== null) continue;
      let near = false;
      for (let dr = -2; dr <= 2 && !near; dr++) for (let dc = -2; dc <= 2; dc++) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && this.board[rr][cc] !== null) { near = true; break; }
      }
      if (!near) continue;
      const s = scoreCell(this.board, r, c, me) * 1.1 + scoreCell(this.board, r, c, op) + Math.random();
      if (s > bestScore) { bestScore = s; best = { r, c }; }
    }
    return best && { type: 'move', ...best };
  }

  view() {
    return {
      phase: this.phase, size: SIZE, board: this.board, players: this.players,
      turn: this.turnPlayer(), last: this.moves ? this.moves[this.moves.length - 1] : null,
      winLine: this.winLine, winner: this.winner, result: this.result,
    };
  }
}

module.exports = { Caro, checkWin, SIZE };
