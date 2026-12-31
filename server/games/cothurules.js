'use strict';
// Luật cờ thú (đấu thú kỳ). Bàn 9 hàng x 7 cột; hàng 0 phía Xanh (trên), hàng 8 phía Đỏ (dưới).
// Quân, mạnh tới yếu: E voi 8, L sư tử 7, T hổ 6, P báo 5, W sói 4, D chó 3, C mèo 2, R chuột 1.
const ROWS = 9, COLS = 7;
const RANK = { E: 8, L: 7, T: 6, P: 5, W: 4, D: 3, C: 2, R: 1 };
const VALUE = { E: 100, L: 95, T: 85, P: 50, W: 40, D: 30, C: 20, R: 55 };
const NAME = { E: 'Voi', L: 'Sư tử', T: 'Hổ', P: 'Báo', W: 'Sói', D: 'Chó', C: 'Mèo', R: 'Chuột' };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const inside = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
const isRiver = (r, c) => r >= 3 && r <= 5 && c !== 0 && c !== 3 && c !== 6;
// Hang và bẫy là của bên nào ('r' | 'b'), không phải thì null.
const denOf = (r, c) => (c !== 3 ? null : r === 8 ? 'r' : r === 0 ? 'b' : null);
const trapOf = (r, c) => {
  if (((r === 8 || r === 0) && (c === 2 || c === 4)) || ((r === 7 || r === 1) && c === 3)) return r > 4 ? 'r' : 'b';
  return null;
};
const other = (col) => (col === 'r' ? 'b' : 'r');

function initialBoard() {
  const b = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  // Phía Xanh; phía Đỏ xoay nửa vòng.
  const set = [['L', 0, 0], ['T', 0, 6], ['D', 1, 1], ['C', 1, 5], ['R', 2, 0], ['P', 2, 2], ['W', 2, 4], ['E', 2, 6]];
  for (const [t, r, c] of set) { b[r][c] = { t, c: 'b' }; b[8 - r][6 - c] = { t, c: 'r' }; }
  return b;
}

// Quân ở [r, c] có ăn được quân địch ở [rr, cc] không (đã đứng cạnh nhau hoặc nhảy sông tới).
function canEat(b, r, c, rr, cc) {
  const p = b[r][c], q = b[rr][cc];
  if (p.c === q.c) return false;
  if (isRiver(r, c) !== isRiver(rr, cc)) return false; // dưới nước và trên bờ không ăn nhau
  if (trapOf(rr, cc) === p.c) return true; // địch sập bẫy của mình thì quân nào cũng ăn được
  if (p.t === 'R' && q.t === 'E') return true;
  if (p.t === 'E' && q.t === 'R') return false;
  return RANK[p.t] >= RANK[q.t];
}

function movesFrom(b, r, c) {
  const p = b[r][c], out = [];
  if (!p) return out;
  for (const [dr, dc] of DIRS) {
    let rr = r + dr, cc = c + dc;
    if (!inside(rr, cc) || denOf(rr, cc) === p.c) continue;
    if (isRiver(rr, cc) && p.t !== 'R') {
      if (p.t !== 'L' && p.t !== 'T') continue;
      // Sư tử, hổ nhảy thẳng qua sông; có chuột (bên nào cũng vậy) trên đường nhảy thì bị chặn.
      let blocked = false;
      while (isRiver(rr, cc)) { if (b[rr][cc]) blocked = true; rr += dr; cc += dc; }
      if (blocked) continue;
    }
    if (!b[rr][cc] || canEat(b, r, c, rr, cc)) out.push([r, c, rr, cc]);
  }
  return out;
}

function legalMoves(b, col) {
  const out = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (b[r][c] && b[r][c].c === col) out.push(...movesFrom(b, r, c));
  return out;
}

// Hang của col sắp bị chiếm: địch đã đứng sát hang.
function inCheck(b, col) {
  const r0 = col === 'r' ? 8 : 0;
  return DIRS.some(([dr, dc]) => { const row = b[r0 + dr], q = row && row[3 + dc]; return !!q && q.c !== col; });
}

function evaluate(b, col) {
  let s = 0;
  for (const row of b) for (const p of row) if (p) s += p.c === col ? VALUE[p.t] : -VALUE[p.t];
  return s;
}

// Biên bản: "Hổ nhảy sông ăn Sói", "Chuột xuống nước", "Voi tiến". Trái phải tính theo người cầm quân.
function notation(b, [fr, fc, tr, tc]) {
  const p = b[fr][fc], q = b[tr][tc], s = p.c === 'r' ? 1 : -1;
  if (denOf(tr, tc)) return `${NAME[p.t]} vào hang`;
  const jump = Math.abs(fr - tr) + Math.abs(fc - tc) > 1;
  const wet = !isRiver(fr, fc) && isRiver(tr, tc), dry = isRiver(fr, fc) && !isRiver(tr, tc);
  const way = jump ? 'nhảy sông' : wet ? 'xuống nước' : dry ? 'lên bờ'
    : tr !== fr ? ((fr - tr) * s > 0 ? 'tiến' : 'lùi') : (tc - fc) * s > 0 ? 'sang phải' : 'sang trái';
  if (!q) return `${NAME[p.t]} ${way}`;
  return `${NAME[p.t]} ${jump ? 'nhảy sông ăn' : 'ăn'} ${NAME[q.t]}`;
}

const keyOf = (b, turn) => turn + b.map((row) => row.map((p) => (!p ? '.' : p.c === 'r' ? p.t : p.t.toLowerCase())).join('')).join('');

module.exports = { ROWS, COLS, RANK, VALUE, NAME, isRiver, denOf, trapOf, other, initialBoard, movesFrom, legalMoves, inCheck, evaluate, notation, keyOf };
