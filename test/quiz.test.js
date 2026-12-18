'use strict';
const test = require('node:test');
const assert = require('node:assert');
const vq = require('../server/games/vongquay');
const dg = require('../server/games/doangia');
const { PUZZLES, ITEMS } = require('../server/games/quizdata');

function fakeRoom(n) {
  const members = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, coins: 1000, seat: true, isBot: true }));
  return {
    members, seats: () => members, member: (id) => members.find((m) => m.id === id),
    nameOf: (id) => id, coinsOf: (id) => members.find((m) => m.id === id).coins,
    addCoins(id, v) { const m = members.find((x) => x.id === id); m.coins = Math.max(0, m.coins + v); },
    log() {},
  };
}
const sum = (room) => room.members.reduce((t, m) => t + m.coins, 0);

test('bộ câu đố: đủ nhiều, không trùng, chỉ có chữ cái và số', () => {
  assert.ok(PUZZLES.length >= 150);
  assert.equal(new Set(PUZZLES.map((p) => p[1])).size, PUZZLES.length);
  for (const [, text] of PUZZLES) assert.match(vq.norm(text), /^[A-Z0-9]+$/, text);
  assert.ok(ITEMS.length >= 40);
  for (const it of ITEMS) assert.ok(it[3] >= 1000 && it[3] <= 100000000, it[1]);
});

test('vòng quay: so đáp án bỏ dấu', () => {
  assert.equal(vq.norm('đinh mùi'), vq.norm('ĐINH MÙI'));
  assert.equal(vq.norm('Dinh Mui'), 'DINHMUI');
});

test('vòng quay: Đóm máy chơi hết 3 ô chữ, xu bảo toàn', () => {
  for (let g = 0; g < 30; g++) {
    const room = fakeRoom(1 + (g % 4));
    const game = new vq.VongQuay(room);
    game.start();
    let steps = 0;
    while (game.phase === 'playing' && steps++ < 2000) {
      if (game.stage === 'solved') { game.tick(); continue; }
      const p = game.turnPlayer();
      game.handle(p, game.botAction(p));
    }
    assert.equal(game.phase, 'ended');
    assert.equal(sum(room), room.members.length * 1000);
    assert.ok(game.result.winners.length >= 1);
  }
});

test('vòng quay: đoán chữ đúng được cộng điểm, sai mất lượt', () => {
  const room = fakeRoom(2);
  const game = new vq.VongQuay(room, () => 0); // luôn quay vào ô đầu (100 điểm)
  game.start();
  game.puzzle = { cat: 'x', text: 'BÁNH CHƯNG', hint: '' };
  const p = game.turnPlayer();
  game.handle(p, { type: 'spin' });
  game.handle(p, { type: 'guess', letter: 'n' });
  assert.equal(game.rs[p], 200);
  assert.equal(game.turnPlayer(), p);
  game.handle(p, { type: 'spin' });
  game.handle(p, { type: 'guess', letter: 'Z' });
  assert.notEqual(game.turnPlayer(), p);
  const q = game.turnPlayer();
  game.handle(q, { type: 'solve', text: 'banh chung' });
  assert.equal(game.stage, 'solved');
  assert.equal(game.total[q], 500);
});

test('đoán giá: gần nhất mà không vượt thì thắng, trúng phóc 3 điểm', () => {
  const room = fakeRoom(3);
  room.members.forEach((m) => { m.isBot = false; });
  const game = new dg.DoanGia(room);
  game.start();
  const price = game.item.price;
  game.handle('p0', { type: 'guess', value: price + 1000 });
  game.handle('p1', { type: 'guess', value: Math.max(1000, price - 1000) });
  game.handle('p2', { type: 'guess', value: Math.max(1000, price - 50000) });
  assert.ok(game.tickNow);
  game.tick();
  assert.equal(game.stage, 'reveal');
  assert.deepEqual(game.roundResult.winners, ['p1']);
  assert.equal(game.view('p0').roundResult.price, price);
});

test('đoán giá: Đóm máy chơi hết ván, xu bảo toàn, không lộ giá khi đang đoán', () => {
  for (let g = 0; g < 20; g++) {
    const room = fakeRoom(1 + (g % 6));
    const game = new dg.DoanGia(room);
    game.start();
    assert.equal(game.view('p0').roundResult, null);
    assert.ok(!('price' in game.view('p0').item));
    let steps = 0;
    while (game.phase === 'playing' && steps++ < 50) { game.deadline = 0; game.tick(); }
    assert.equal(game.phase, 'ended');
    assert.equal(sum(room), room.members.length * 1000);
  }
});

const tn = require('../server/games/tracnghiem');
const { QUESTIONS } = require('../server/games/quizbank');

test('trắc nghiệm: ngân hàng câu hỏi đủ nhiều, mỗi câu 4 đáp án khác nhau', () => {
  assert.ok(QUESTIONS.length >= 120, `có ${QUESTIONS.length} câu`);
  assert.equal(new Set(QUESTIONS.map((q) => q[1])).size, QUESTIONS.length, 'không trùng câu hỏi');
  for (const [, text, opts] of QUESTIONS) {
    assert.equal(opts.length, 4, text);
    assert.equal(new Set(opts).size, 4, text);
  }
});

test('trắc nghiệm: đúng và nhanh nhiều điểm hơn, không lộ đáp án khi đang trả lời', () => {
  const room = fakeRoom(3);
  room.members.forEach((m) => { m.isBot = false; });
  const game = new tn.TracNghiem(room);
  game.start();
  const v = game.view('p0');
  assert.equal(v.roundResult, null);
  assert.ok(!('correct' in v.q));
  const c = game.q.correct;
  game.handle('p0', { type: 'answer', choice: c });
  game.answers.p0.ms = 1000;
  game.handle('p1', { type: 'answer', choice: c });
  game.answers.p1.ms = 9000;
  game.handle('p2', { type: 'answer', choice: (c + 1) % 4 });
  assert.throws(() => game.handle('p2', { type: 'answer', choice: c }));
  assert.ok(game.tickNow);
  game.tick();
  const r = game.roundResult;
  assert.ok(r.gains.p0 > r.gains.p1 && r.gains.p1 > 0);
  assert.equal(r.gains.p2, 0);
  assert.equal(r.fastest, 'p0');
});

test('trắc nghiệm: Đóm máy chơi hết 10 câu, xu bảo toàn', () => {
  for (let g = 0; g < 20; g++) {
    const room = fakeRoom(1 + (g % 6));
    const game = new tn.TracNghiem(room);
    game.start();
    let steps = 0;
    while (game.phase === 'playing' && steps++ < 200) {
      game.botPlan.forEach((b) => { b.at = 0; });
      game.tick();
    }
    assert.equal(game.phase, 'ended');
    assert.equal(sum(room), room.members.length * 1000);
  }
});

test('chọn chủ đề: chỉ chủ bàn đổi được, câu hỏi đúng chủ đề', () => {
  const room = fakeRoom(2);
  room.hostId = 'p0';
  const game = new tn.TracNghiem(room);
  assert.throws(() => game.handle('p1', { type: 'topics', topics: ['Đố mẹo'] }));
  game.handle('p0', { type: 'topics', topics: ['Đố mẹo', 'Không có'] });
  assert.deepEqual(game.view('p0').topics, ['Đố mẹo']);
  game.start();
  for (const i of game.queue) assert.equal(QUESTIONS[i][0], 'Đố mẹo');
  assert.throws(() => game.handle('p0', { type: 'topics', topics: [] }));

  const v = new vq.VongQuay(room);
  v.handle('p0', { type: 'topics', topics: ['Văn phòng'] });
  v.start();
  for (const i of v.queue) assert.equal(vq.groupOf(vq.PUZZLES[i][0]), 'Văn phòng');
  for (const t of vq.TOPICS) assert.ok(vq.PUZZLES.filter((p) => vq.groupOf(p[0]) === t).length >= 3, t);
});

test('ít lặp: cùng một bàn, các ván liên tiếp không ra trùng câu cho tới khi hết câu', () => {
  const room = fakeRoom(1);
  room.hostId = 'p0';
  const game = new tn.TracNghiem(room);
  game.handle('p0', { type: 'topics', topics: ['Đố mẹo'] });
  const seen = new Set();
  const n = QUESTIONS.filter((q) => q[0] === 'Đố mẹo').length;
  for (let r = 0; r < Math.floor(n / 10); r++) {
    game.start();
    for (const i of game.queue) { assert.ok(!seen.has(i), 'không lặp'); seen.add(i); }
    game.phase = 'ended';
  }
  game.start();
  assert.equal(game.queue.length, 10);
});
