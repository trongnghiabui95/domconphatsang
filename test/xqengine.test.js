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

test('đồng hồ: hết tổng giờ thì thua', () => {
  const members = [{ id: 'a', name: 'A', coins: 500, seat: true }, { id: 'b', name: 'B', coins: 500, seat: true }];
  const room = { hostId: 'a', seats: () => members, nameOf: (id) => id, transfer() {}, log() {} };
  const g = new xq.Xiangqi(room);
  g.handle('a', { type: 'clock', minutes: 5 });
  g.start();
  assert.equal(g.timeLeft().r, 300000);
  g.handle('a', { type: 'move', fr: 7, fc: 7, tr: 7, tc: 4 });
  assert.ok(g.clock.r > 299000 && g.clock.r <= 300000);
  assert.equal(g.moves === undefined, true);
  assert.equal(g.view('a').moves[0].text, 'Pháo 2 bình 5');
  g.clock.b = 10000; g.turnStart -= 11000; // đen hết tổng giờ
  g.tick();
  assert.equal(g.phase, 'ended');
  assert.equal(g.winner, 'a');
});

const duel = () => {
  const members = ['a', 'b', 'c'].map((id) => ({ id, name: id.toUpperCase(), coins: 500, seat: id !== 'c' }));
  const said = [];
  const room = { hostId: 'a', seats: () => members.filter((m) => m.seat), member: (id) => members.find((m) => m.id === id), nameOf: (id) => id.toUpperCase(), transfer() {}, log: (t) => said.push(t) };
  return { g: new xq.Xiangqi(room), members, said };
};

test('đồng hồ: mỗi nước có hạn riêng theo tổng giờ, nghĩ quá thì thua dù còn tổng giờ', () => {
  for (const [minutes, sec] of [[5, 30], [10, 60], [15, 90]]) {
    const { g, said } = duel();
    g.handle('b', { type: 'clock', minutes }); // người ngồi bàn nào cũng chọn được
    g.start();
    assert.ok(Math.abs(g.moveLeft() - sec * 1000) < 50);
    g.turnStart -= (sec - 1) * 1000; g.tick();
    assert.equal(g.phase, 'playing');
    assert.ok(g.tickDelay() <= 1100);
    g.handle('a', { type: 'move', fr: 7, fc: 7, tr: 7, tc: 4 });
    assert.ok(g.moveLeft() > sec * 1000 - 50, 'sang lượt thì tính lại');
    g.turnStart -= sec * 1000; g.tick();
    assert.equal(g.winner, 'a');
    assert.ok(said.some((t) => t.includes(`quá ${sec} giây`)));
  }
  const { g } = duel();
  assert.throws(() => g.handle('c', { type: 'clock', minutes: 5 }), /ngồi bàn/);
  g.handle('a', { type: 'clock', minutes: 0 }); g.start();
  assert.equal(g.moveLeft(), null); assert.equal(g.tickDelay(), 0);
});

test('cờ tướng: tỷ số cộng dồn qua các ván, đổi người thì tính cặp khác, gặp lại thì nối tiếp', () => {
  const { g, members, said } = duel();
  for (const loser of ['b', 'b', 'a']) { g.start(); g.handle(loser, { type: 'resign' }); }
  assert.deepEqual(g.view('c').score, { a: 2, b: 1, draws: 0, ids: ['a', 'b'] });
  assert.match(said.at(-1), /^Tỷ số: A 2 – 1 B$/);
  g.start(); g.finish(null, 'Hòa cờ');
  assert.equal(g.score().draws, 1);
  members[1].seat = false; members[2].seat = true; g.start();
  assert.deepEqual(g.score(), { a: 0, c: 0, draws: 0, ids: g.players });
  g.handle('a', { type: 'resign' });
  members[1].seat = true; members[2].seat = false; g.start();
  assert.equal(g.score().a, 2);
});

test('cờ tướng: xin thua rồi chơi ván mới thì hẹn giờ tính lại từ đầu', async () => {
  const { Room } = require('../server/rooms');
  const room = new Room('1234', 'cotuong', () => {});
  room.join('a', 'A', ''); room.join('b', 'B', '');
  room.action('a', { type: 'clock', minutes: 15 }); room.start('a');
  room.action('a', { type: 'resign' });
  room.game.minutes = 0.01; room.start('a'); // hạn mỗi nước 60 ms
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(room.game.phase, 'ended');
  assert.match(room.game.result, /một nước/);
  room.dispose();
});

const mv = (fr, fc, tr, tc) => ({ type: 'move', fr, fc, tr, tc });
test('cờ tướng: xin đi lại phải được đối thủ đồng ý, lùi đúng thế cờ', () => {
  const { g } = duel(); g.start();
  assert.throws(() => g.handle('a', { type: 'ask', what: 'undo' }), /chưa đi nước nào/);
  const start = JSON.stringify(g.board);
  g.handle('a', mv(7, 1, 0, 1)); // pháo ăn mã
  g.handle('a', { type: 'ask', what: 'undo' });
  assert.throws(() => g.handle('a', { type: 'answer', ok: true }), /Chờ đối thủ/);
  assert.throws(() => g.handle('c', { type: 'answer', ok: true }), /đang xem/);
  g.handle('b', { type: 'answer', ok: false });
  assert.equal(g.history.length, 1);
  assert.throws(() => g.handle('a', { type: 'ask', what: 'undo' }), /Vừa xin rồi/);
  g.handle('b', mv(0, 0, 0, 1)); // xe ăn lại pháo
  g.handle('a', mv(9, 1, 7, 2));
  g.handle('a', { type: 'ask', what: 'undo' });
  g.handle('b', { type: 'answer', ok: true }); // chưa đáp trả: lùi một nước
  assert.equal(g.history.length, 2); assert.equal(g.turnPlayer(), 'a'); assert.deepEqual(g.last, [0, 0, 0, 1]);
  g.handle('a', { type: 'ask', what: 'undo' }); // đã đáp trả: lùi hai nước
  g.handle('b', { type: 'answer', ok: true });
  assert.equal(JSON.stringify(g.board), start); assert.equal(g.last, null); assert.equal(g.turnPlayer(), 'a');
  g.handle('a', mv(7, 7, 7, 4)); g.handle('a', { type: 'ask', what: 'undo' }); g.handle('b', { type: 'answer', ok: true });
  g.handle('a', mv(7, 7, 7, 4));
  assert.throws(() => g.handle('a', { type: 'ask', what: 'undo' }), /3 lần/);
});

test('cờ tướng: cầu hòa đồng ý thì hòa, không ai mất xu; đi tiếp thì lời xin hết hiệu lực', () => {
  const { g } = duel(); let paid = 0; g.room.transfer = () => { paid += 1; }; g.start();
  g.handle('a', mv(7, 7, 7, 4)); g.handle('a', { type: 'ask', what: 'draw' });
  assert.deepEqual(g.view('b').offer, { type: 'draw', from: 'a' });
  g.handle('b', mv(0, 1, 2, 2));
  assert.throws(() => g.handle('b', { type: 'answer', ok: true }), /không còn/);
  g.handle('b', { type: 'ask', what: 'draw' }); g.handle('b', { type: 'cancelAsk' });
  assert.equal(g.offer, null);
  g.handle('a', mv(9, 1, 7, 2)); g.handle('a', { type: 'ask', what: 'draw' }); g.handle('b', { type: 'answer', ok: true });
  assert.equal(g.phase, 'ended'); assert.equal(g.winner, null); assert.equal(paid, 0);
  assert.equal(g.score().draws, 1);
});

test('cờ tướng: đi lại không hoàn giờ đã dùng, hết giờ rồi thì không cứu được', () => {
  const { g } = duel(); g.minutes = 10; g.start();
  g.turnStart -= 20000; g.handle('a', mv(7, 7, 7, 4)); g.turnStart -= 5000;
  g.handle('a', { type: 'ask', what: 'undo' }); g.handle('b', { type: 'answer', ok: true });
  assert.ok(g.clock.r <= 580000 && g.clock.b <= 595000);
  g.handle('a', mv(7, 7, 7, 4)); g.handle('a', { type: 'ask', what: 'draw' }); g.turnStart -= 61000;
  g.handle('b', { type: 'answer', ok: true });
  assert.equal(g.winner, 'a');
});

test('cờ tướng: máy đang nghĩ mà bị xin đi lại thì bỏ nước cũ, ván vẫn chạy tiếp', async () => {
  const { Room } = require('../server/rooms');
  const old = Room.BOT_DELAY; Room.BOT_DELAY = 5;
  const room = new Room('1234', 'cotuong', () => {});
  room.join('a', 'A', ''); room.addBot('a'); room.action('a', { type: 'level', level: 'vua' }); room.start('a');
  const g = room.game;
  room.action('a', mv(7, 7, 7, 4));
  await new Promise((r) => setTimeout(r, 25));
  room.action('a', { type: 'ask', what: 'undo' });
  room.action('a', mv(9, 1, 7, 2));
  for (let i = 0; i < 100 && g.history.length < 2; i++) await new Promise((r) => setTimeout(r, 100));
  assert.equal(g.history.length, 2); assert.equal(g.turnPlayer(), 'a');
  assert.deepEqual(g.history[0].m, [9, 1, 7, 2]);
  room.action('a', { type: 'ask', what: 'draw' });
  assert.equal(g.phase, 'playing', 'mới vào ván thì máy không nhận hòa');
  room.dispose(); Room.BOT_DELAY = old;
});
