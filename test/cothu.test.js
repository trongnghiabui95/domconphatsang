'use strict';
const test = require('node:test');
const assert = require('node:assert');
const R = require('../server/games/cothurules');
const { CoThu } = require('../server/games/cothu');
const { think, Search, N } = require('../server/games/cothuengine');
const { Room } = require('../server/rooms');

const board = (o) => {
  const b = Array.from({ length: 9 }, () => Array(7).fill(null));
  for (const [at, p] of Object.entries(o)) b[at[0]][at[1]] = { t: p[1], c: p[0] };
  return b;
};
const to = (b, r, c) => R.movesFrom(b, r, c).map((m) => `${m[2]}${m[3]}`).sort();
const duel = (b, turn = 'r') => {
  const members = ['a', 'b'].map((id) => ({ id, name: id.toUpperCase(), coins: 500, seat: true }));
  const room = { hostId: 'a', seats: () => members, member: (id) => members.find((m) => m.id === id), nameOf: (id) => id.toUpperCase(), transfer() {}, log() {} };
  const g = new CoThu(room);
  g.start();
  if (b) { g.board = b; g.turn = turn; g.legal = R.legalMoves(b, turn); g.keys = [R.keyOf(b, turn)]; }
  const go = (fr, fc, tr, tc) => g.handle(g.turnPlayer(), { type: 'move', fr, fc, tr, tc });
  return { g, go };
};

test('xếp quân: hai bên đối xứng nửa vòng, mỗi bên 8 con', () => {
  const b = R.initialBoard();
  for (let r = 0; r < 9; r++) for (let c = 0; c < 7; c++) {
    const p = b[r][c], q = b[8 - r][6 - c];
    assert.equal(p && p.t, q && q.t); if (p) assert.notEqual(p.c, q.c);
  }
  assert.equal(b.flat().filter(Boolean).length, 16);
  assert.deepEqual([b[8][0].t, b[8][6].t, b[6][0].t, b[6][6].t], ['T', 'L', 'E', 'R']);
});

test('ăn quân: mạnh ăn yếu, ngang cấp ăn nhau, chuột ăn voi, voi không ăn chuột', () => {
  assert.ok(to(board({ 70: 'rP', 60: 'bW' }), 7, 0).includes('60'));
  assert.ok(!to(board({ 70: 'rW', 60: 'bP' }), 7, 0).includes('60'));
  assert.ok(to(board({ 70: 'rW', 60: 'bW' }), 7, 0).includes('60'));
  assert.ok(to(board({ 70: 'rR', 60: 'bE' }), 7, 0).includes('60'));
  assert.ok(!to(board({ 70: 'rE', 60: 'bR' }), 7, 0).includes('60'));
  assert.ok(!to(board({ 70: 'rE', 60: 'rR' }), 7, 0).includes('60'));
});

test('sông: chỉ chuột xuống nước; bờ và nước không ăn nhau; hai chuột dưới nước ăn nhau', () => {
  assert.deepEqual(to(board({ 61: 'rD' }), 6, 1), ['60', '62', '71']);
  assert.ok(to(board({ 61: 'rR' }), 6, 1).includes('51'));
  assert.ok(!to(board({ 51: 'rR', 61: 'bE' }), 5, 1).includes('61'));
  assert.ok(!to(board({ 61: 'rR', 51: 'bR' }), 6, 1).includes('51'));
  assert.ok(to(board({ 51: 'rR', 41: 'bR' }), 5, 1).includes('41'));
});

test('sư tử, hổ nhảy sông dọc và ngang; có chuột trên đường thì bị chặn; đáp xuống ăn theo cấp', () => {
  for (const t of ['L', 'T']) {
    assert.ok(to(board({ 61: `r${t}` }), 6, 1).includes('21'));
    assert.deepEqual(to(board({ 43: `r${t}` }), 4, 3), ['33', '40', '46', '53']);
    assert.ok(!to(board({ 61: `r${t}`, 41: 'bR' }), 6, 1).includes('21'));
    assert.ok(!to(board({ 61: `r${t}`, 41: 'rR' }), 6, 1).includes('21'));
  }
  assert.ok(to(board({ 61: 'rT', 21: 'bP' }), 6, 1).includes('21'));
  assert.ok(!to(board({ 61: 'rT', 21: 'bL' }), 6, 1).includes('21'));
  assert.ok(!to(board({ 61: 'rP' }), 6, 1).includes('21'));
});

test('bẫy và hang: địch trong bẫy của mình ai cũng ăn được; không vào hang nhà', () => {
  assert.ok(to(board({ 72: 'rC', 73: 'bE' }), 7, 2).includes('73'));
  assert.ok(!to(board({ 12: 'rC', 13: 'bE' }), 1, 2).includes('13'), 'bẫy nhà địch không làm yếu quân địch');
  assert.ok(!to(board({ 82: 'rL' }), 8, 2).includes('83'));
  assert.ok(to(board({ 13: 'rC' }), 1, 3).includes('03'));
});

test('thắng khi vào hang, ăn hết quân, hoặc địch hết nước đi', () => {
  let { g, go } = duel(board({ 13: 'rC', 88: 'bE', 60: 'bL' }));
  assert.throws(() => go(1, 3, 3, 3), /không hợp lệ/);
  go(1, 3, 0, 3);
  assert.equal(g.winner, 'a'); assert.match(g.result, /Mèo vào hang/);
  ({ g, go } = duel(board({ 60: 'rE', 50: 'bL' })));
  go(6, 0, 5, 0);
  assert.equal(g.winner, 'a'); assert.match(g.result, /ăn hết/);
  ({ g, go } = duel(board({ '00': 'bC', 10: 'rE', 11: 'rP' })));
  go(1, 1, 0, 1);
  assert.equal(g.winner, 'a'); assert.match(g.result, /vây/);
});

test('báo hang sắp bị chiếm, lặp thế 3 lần thì hòa, đi lại thì bỏ thế đã lùi', () => {
  let { g, go } = duel(board({ 23: 'rC', 20: 'bE' }));
  go(2, 3, 1, 3);
  assert.equal(g.check, true);
  ({ g, go } = duel());
  for (let i = 0; i < 2; i++) { go(8, 0, 7, 0); go(0, 0, 1, 0); go(7, 0, 8, 0); if (i < 1) go(1, 0, 0, 0); }
  g.handle('a', { type: 'ask', what: 'undo' }); g.handle('b', { type: 'answer', ok: true });
  assert.equal(g.keys.length, g.history.length + 1);
  go(7, 0, 8, 0); assert.equal(g.phase, 'playing');
  go(1, 0, 0, 0);
  assert.equal(g.phase, 'ended'); assert.equal(g.winner, null); assert.match(g.result, /lặp lại 3 lần/);
});

test('biên bản', () => {
  const b = board({ 61: 'rT', 21: 'bW', 66: 'rR', 10: 'bE' });
  assert.equal(R.notation(b, [6, 1, 2, 1]), 'Hổ nhảy sông ăn Sói');
  assert.equal(R.notation(b, [6, 6, 6, 5]), 'Chuột sang trái');
  assert.equal(R.notation(b, [1, 0, 2, 0]), 'Voi tiến');
});

test('máy sinh nước đúng như luật, thu hồi nước đi không lệch', () => {
  for (let k = 0; k < 40; k++) {
    let b = R.initialBoard(), turn = 'r';
    for (let i = 0; i < 120; i++) {
      const legal = R.legalMoves(b, turn), s = new Search(b, turn), before = [s.h1, s.h2, s.score, ...s.sq];
      const mine = s.gen(false).map((m) => [((m / N) | 0) / 7 | 0, ((m / N) | 0) % 7, (m % N) / 7 | 0, (m % N) % 7].join()).sort();
      assert.deepEqual(mine, legal.map((m) => m.join()).sort());
      for (const m of s.gen(false)) s.unmake((m / N) | 0, m % N, s.make((m / N) | 0, m % N));
      assert.deepEqual([s.h1, s.h2, s.score, ...s.sq], before);
      if (!legal.length) break;
      const [fr, fc, tr, tc] = legal[Math.floor(Math.random() * legal.length)];
      b[tr][tc] = b[fr][fc]; b[fr][fc] = null;
      if (R.denOf(tr, tc)) break;
      turn = R.other(turn);
    }
  }
});

test('máy: vào hang khi được, chặn địch vào hang, không bỏ quân', () => {
  assert.deepEqual(think(board({ 13: 'rC', 60: 'rE', 20: 'bL' }), 'r', { timeMs: 200 }).move, [1, 3, 0, 3]);
  assert.deepEqual(think(board({ 73: 'bL', 72: 'rC', 40: 'rE', '00': 'bE' }), 'r', { timeMs: 200 }).move, [7, 2, 7, 3]);
  for (const level of ['de', 'vua', 'kho']) assert.ok(think(R.initialBoard(), 'b', { level, timeMs: 100 }));
});

test('máy mức Khó thắng máy mức Dễ', () => {
  const { g } = duel();
  while (g.phase === 'playing') {
    const p = g.turnPlayer();
    g.handle(p, g.botActionSync(p, p === 'b' ? { level: 'kho', timeMs: 60 } : { level: 'de', timeMs: 60 }));
  }
  assert.equal(g.winner, 'b', g.result);
});

test('phòng cờ thú: máy nghĩ ở luồng riêng rồi tự đi', async () => {
  const delay = Room.BOT_DELAY; Room.BOT_DELAY = 5;
  const room = new Room('1234', 'cothu', () => {});
  try {
    room.join('p', 'An'); room.addBot('p');
    room.action('p', { type: 'level', level: 'de' });
    room.start('p');
    room.action('p', { type: 'move', fr: 6, fc: 6, tr: 5, tc: 6 });
    for (let i = 0; i < 100 && room.game.history.length < 2; i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(room.game.history.length, 2);
    assert.equal(room.viewFor('p').game.rows, 9);
  } finally { room.dispose(); Room.BOT_DELAY = delay; }
});
