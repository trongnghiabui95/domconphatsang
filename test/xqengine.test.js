'use strict';
const test = require('node:test');
const assert = require('node:assert');
const xq = require('../server/games/xiangqi');
const { think, Pos, Searcher, BOOK_LINES } = require('../server/games/xqengine');

const empty = () => Array.from({ length: 10 }, () => Array(9).fill(null));

test('bộ sinh nước mới khớp luật cũ trên nhiều ván ngẫu nhiên', () => {
  for (let g = 0; g < 20; g++) {
    const b = xq.initialBoard();
    let turn = 'r';
    for (let k = 0; k < 120; k++) {
      const old = xq.legalMoves(b, turn);
      const s = new Searcher(); s.pos = new Pos(b, turn);
      assert.equal(s.legalMoves().length, old.length);
      assert.equal(s.pos.inCheck(), xq.inCheck(b, turn));
      if (!old.length) break;
      xq.applyMove(b, old[Math.floor(Math.random() * old.length)]);
      turn = turn === 'r' ? 'b' : 'r';
    }
  }
});

test('các thế khai cuộc trong sách đều là nước hợp lệ', () => {
  for (const line of BOOK_LINES) {
    const b = xq.initialBoard();
    let turn = 'r';
    for (const m of line) {
      assert.ok(xq.legalMoves(b, turn).some((x) => x.join() === m.join()), `${line[0]} ${m}`);
      xq.applyMove(b, m);
      turn = turn === 'r' ? 'b' : 'r';
    }
  }
});

test('máy thấy nước chiếu bí ngay', () => {
  // Tướng đen kẹt ở góc cung, xe đỏ xuống hàng đáy là bí.
  const b = empty();
  b[0][3] = { t: 'K', c: 'b' }; b[1][3] = { t: 'A', c: 'b' };
  b[9][4] = { t: 'K', c: 'r' }; b[5][0] = { t: 'R', c: 'r' }; b[2][5] = { t: 'R', c: 'r' };
  const r = think(b, 'r', { timeMs: 400 });
  const after = b.map((row) => row.slice());
  xq.applyMove(after, r.move);
  assert.equal(xq.legalMoves(after, 'b').length, 0, `đi ${r.move}`);
});

test('máy ăn xe bị bỏ ngỏ', () => {
  const b = xq.initialBoard();
  b[5][4] = { t: 'R', c: 'b' }; // xe đen đứng ngay trước tốt đầu, không ai giữ
  b[0][0] = null;
  const legal = xq.legalMoves(b, 'r');
  const r = think(b, 'r', { timeMs: 300, legal, history: [[0, 0, 0, 0]] });
  assert.deepEqual([r.move[2], r.move[3]], [5, 4]);
});

test('chủ bàn đổi mức máy, Đóm máy đi được ván ngắn', () => {
  const members = [{ id: 'a', name: 'A', coins: 500, seat: true, isBot: false }, { id: 'b', name: 'B', coins: 500, seat: true, isBot: true }];
  const room = { hostId: 'a', seats: () => members, nameOf: (id) => id, transfer() {}, log() {} };
  const g = new xq.Xiangqi(room);
  assert.throws(() => g.handle('b', { type: 'level', level: 'de' }));
  g.handle('a', { type: 'level', level: 'de' });
  assert.equal(g.level, 'de');
  g.start();
  for (let i = 0; i < 12 && g.phase === 'playing'; i++) {
    const p = g.turnPlayer();
    g.handle(p, g.botActionSync(p, { timeMs: 30 }));
  }
  assert.equal(g.history.length, 12);
});

test('ghi nước đi kiểu Việt', () => {
  const b = xq.initialBoard();
  assert.equal(xq.notation(b, [7, 7, 7, 4]), 'Pháo 2 bình 5');
  assert.equal(xq.notation(b, [0, 7, 2, 6]), 'Mã 8 tiến 7');
  assert.equal(xq.notation(b, [9, 2, 7, 4]), 'Tượng 7 tiến 5');
  assert.equal(xq.notation(b, [9, 8, 7, 8]), 'Xe 1 tiến 2');
  b[5][4] = { t: 'R', c: 'r' }; b[9][4] = null; b[9][4] = { t: 'K', c: 'r' };
  b[8][4] = { t: 'R', c: 'r' };
  assert.equal(xq.notation(b, [5, 4, 4, 4]), 'Xe trước tiến 1');
  assert.equal(xq.notation(b, [8, 4, 8, 3]), 'Xe sau bình 6');
});

test('đồng hồ: hết giờ thì thua, mỗi nước cộng giờ', () => {
  const members = [{ id: 'a', name: 'A', coins: 500, seat: true }, { id: 'b', name: 'B', coins: 500, seat: true }];
  const room = { hostId: 'a', seats: () => members, nameOf: (id) => id, transfer() {}, log() {} };
  const g = new xq.Xiangqi(room);
  g.handle('a', { type: 'clock', minutes: 5 });
  g.start();
  assert.equal(g.timeLeft().r, 300000);
  g.handle('a', { type: 'move', fr: 7, fc: 7, tr: 7, tc: 4 });
  assert.ok(g.clock.r > 300000 && g.clock.r <= 303000);
  assert.equal(g.moves === undefined, true);
  assert.equal(g.view('a').moves[0].text, 'Pháo 2 bình 5');
  g.turnStart -= 400000; // đen ngồi quá giờ
  g.tick();
  assert.equal(g.phase, 'ended');
  assert.equal(g.winner, 'a');
});
