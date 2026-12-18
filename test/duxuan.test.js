'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { DuXuan, BOARD, rentOf } = require('../server/games/duxuan');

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
// Xúc xắc định sẵn: mỗi lần gọi rnd trả giá trị kế tiếp.
const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };
const die = (n) => (n - 1) / 6 + 0.01;
// Bỏ qua các nhịp chờ (quân đi, xem kết quả) cho test chạy nhanh.
function settle(game) {
  while (game.phase === 'playing' && (game.stage === 'moving' || game.stage === 'show')) { game.waitUntil = 0; game.tick(); }
}

test('bàn cờ 20 ô, giá đất tăng dần, mỗi nhóm 2 ô', () => {
  assert.equal(BOARD.length, 20);
  const lands = BOARD.filter((c) => c.type === 'land');
  for (let i = 1; i < lands.length; i++) assert.ok(lands[i].price > lands[i - 1].price);
  for (let g = 0; g < 6; g++) assert.equal(lands.filter((c) => c.group === g).length, 2);
});

test('Đóm máy chơi hết ván, xu bảo toàn, có người thắng', () => {
  for (let g = 0; g < 60; g++) {
    const room = fakeRoom(2 + (g % 3));
    const before = sum(room);
    const game = new DuXuan(room);
    game.start();
    let steps = 0;
    while (game.phase === 'playing' && steps++ < 2000) {
      settle(game);
      if (game.phase !== 'playing') break;
      const p = game.turnPlayer();
      game.stageAt = 0;
      game.handle(p, game.botAction(p));
      for (const q of game.players) assert.ok(game.cash[q] >= 0);
    }
    assert.equal(game.phase, 'ended');
    assert.ok(game.result.winners.length >= 1);
    assert.equal(sum(room), before - (game.pot % game.result.winners.length));
    assert.ok(game.round <= 11);
  }
});

test('mua đất rồi người khác ghé phải trả tiền, gom đủ cặp thì x2', () => {
  const room = fakeRoom(2);
  // p0 đổ 1+2 tới Mộc Châu (ô 3); p1 đổ 1+2 tới Mộc Châu.
  const game = new DuXuan(room);
  game.start();
  game.rnd = seq([die(1), die(2)]);
  game.handle('p0', { type: 'roll' });
  assert.equal(game.stage, 'moving');
  assert.equal(game.cash.p0, 1500); // chưa tới ô thì chưa tính gì
  settle(game);
  assert.equal(game.pos.p0, 3);
  assert.equal(game.stage, 'buy');
  game.handle('p0', { type: 'buy' });
  assert.equal(game.cash.p0, 1500 - 80);
  assert.equal(game.stage, 'show'); // dừng cho cả bàn xem rồi mới qua lượt
  settle(game);
  assert.equal(game.turnPlayer(), 'p1');
  game.handle('p1', { type: 'roll' });
  settle(game);
  assert.equal(game.cash.p1, 1500 - rentOf(BOARD[3]));
  assert.equal(game.cash.p0, 1500 - 80 + rentOf(BOARD[3]));
  game.owner[1] = 'p0';
  game.pos.p1 = 1;
  game.land('p1');
  assert.equal(game.cash.p1, 1500 - rentOf(BOARD[3]) - rentOf(BOARD[1]) * 2);
});

test('không đủ tiền thì bán đất, vẫn thiếu thì cháy túi và ván kết thúc', () => {
  const room = fakeRoom(2);
  const game = new DuXuan(room);
  game.start();
  game.owner[19] = 'p1';
  game.owner[1] = 'p0';
  game.cash.p0 = 10;
  game.pay('p0', 50, 'p1');
  assert.equal(game.owner[1], null); // bán Sa Pa được 30, vẫn thiếu
  assert.ok(game.out.includes('p0'));
  game.nextTurn();
  assert.equal(game.phase, 'ended');
  assert.deepEqual(game.result.winners, ['p1']);
  assert.equal(game.results.p1, game.pot - 30);
});

test('ngồi im quá giờ thì tự đổ xúc xắc', () => {
  const room = fakeRoom(2);
  room.members[0].isBot = false;
  const game = new DuXuan(room);
  game.start();
  assert.ok(game.tickDelay() > 0);
  game.deadline = Date.now() - 1;
  game.tick();
  assert.ok(game.dice);
  settle(game);
  assert.ok(game.stage === 'buy' || game.turnPlayer() === 'p1');
});
