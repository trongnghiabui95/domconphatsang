'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseCard } = require('../server/games/cards');
const tl = require('../server/games/tienlen');
const xd = require('../server/games/xidach');
const xq = require('../server/games/xiangqi');
const { checkWin } = require('../server/games/caro');

const cards = (s) => s.split(' ').map(parseCard);

// Phòng giả để chạy luật game không cần mạng.
function fakeRoom(n) {
  const members = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, coins: 1000, seat: true }));
  return {
    hostId: 'p0', members, logs: [],
    seats: () => members, isSeated: (id) => members.some((m) => m.id === id),
    nameOf: (id) => id, coinsOf: (id) => members.find((m) => m.id === id).coins,
    addCoins(id, v) { const m = members.find((x) => x.id === id); m.coins = Math.max(0, m.coins + v); },
    transfer(a, b, v) { const amt = Math.min(v, this.coinsOf(a)); this.addCoins(a, -amt); this.addCoins(b, amt); return amt; },
    log(t) { this.logs.push(t); },
  };
}

test('tiến lên: nhận diện bộ bài', () => {
  assert.equal(tl.classify(cards('3s')).type, 'single');
  assert.equal(tl.classify(cards('7s 7h')).type, 'pair');
  assert.equal(tl.classify(cards('3s 4c 5d')).type, 'straight');
  assert.equal(tl.classify(cards('12s 13s 14h')).type, 'straight');
  assert.equal(tl.classify(cards('13s 14h 15d')), null, 'sảnh không được có heo');
  assert.equal(tl.classify(cards('5s 5c 6d 6h 7s 7c')).type, 'pairseq');
  assert.equal(tl.classify(cards('9s 9c 9d 9h')).type, 'quad');
  assert.equal(tl.classify(cards('3s 5c')), null);
});

test('tiến lên: chặn bài và chặt heo', () => {
  const c = (s) => tl.classify(cards(s));
  assert.ok(tl.beats(c('7s'), c('7h')));
  assert.ok(!tl.beats(c('7h'), c('7s')));
  assert.ok(!tl.beats(c('3s 4s 5s'), c('4c 5c 6c 7c')), 'khác số lá');
  assert.ok(tl.beats(c('15h'), c('5s 5c 6d 6h 7s 7c')), '3 đôi thông chặt heo');
  assert.ok(tl.beats(c('15h'), c('9s 9c 9d 9h')), 'tứ quý chặt heo');
  assert.ok(!tl.beats(c('15s 15h'), c('5s 5c 6d 6h 7s 7c')), '3 đôi thông không chặt đôi heo');
  assert.ok(tl.beats(c('15s 15h'), c('5s 5c 6d 6h 7s 7c 8s 8c')));
  assert.ok(tl.beats(c('5s 5c 6d 6h 7s 7c'), c('9s 9c 9d 9h')));
});

test('tiến lên: bot chơi hết ván không lỗi', () => {
  for (let g = 0; g < 30; g++) {
    const room = fakeRoom(4);
    const game = new tl.TienLen(room);
    game.start();
    let steps = 0;
    while (game.phase === 'playing' && steps++ < 500) {
      const p = game.turnPlayer();
      game.handle(p, game.botAction(p));
    }
    assert.equal(game.phase, 'ended');
    const total = room.members.reduce((s, m) => s + m.coins, 0);
    assert.equal(total, 4000, 'tổng xu được bảo toàn');
  }
});

test('xì dách: tính điểm và so bài', () => {
  assert.equal(xd.handTotal(cards('14s 13h')), 21);
  assert.equal(xd.classify(cards('14s 14h')).kind, 'xiban');
  assert.equal(xd.classify(cards('14s 12h')).kind, 'xidach');
  assert.equal(xd.handTotal(cards('14s 5h 6d')), 21); // A=10
  assert.equal(xd.handTotal(cards('14s 9h 8d')), 18); // A=1
  assert.equal(xd.handTotal(cards('14s 15h 3d 4c')), 10); // A=1 khi 4 lá, 15 là lá 2
  assert.equal(xd.classify(cards('15s 15h 3d 4c 5s')).kind, 'ngulinh');
  assert.equal(xd.compare(cards('10s 9h'), cards('10d 8c')), 1);
  assert.equal(xd.compare(cards('10s 9h 5c'), cards('10d 8c')), -1, 'quắc thua');
  assert.equal(xd.compare(cards('14s 13h'), cards('10d 8c')), 2, 'xì dách ăn gấp đôi');
  assert.equal(xd.compare(cards('10s 9h'), cards('10d 4c')), 1, 'nhà cái non');
});

test('xì dách: chơi một ván với bot', () => {
  const room = fakeRoom(3);
  const game = new xd.XiDach(room);
  game.start();
  for (const m of room.members) game.handle(m.id, { type: 'bet', amount: 100 });
  game.handle('p0', { type: 'deal' });
  let steps = 0;
  while (game.phase === 'playing' && steps++ < 50) {
    const p = game.turnPlayer();
    game.handle(p, game.botAction(p));
  }
  assert.equal(game.phase, 'ended');
  const v = game.view('p1');
  assert.equal(v.dealer.cards.length >= 2, true);
});

test('cờ tướng: khai cuộc có 44 nước, bắt lỗi lộ mặt tướng', () => {
  const b = xq.initialBoard();
  assert.equal(xq.legalMoves(b, 'r').length, 44);
  // Chỉ còn hai tướng cùng cột: lộ mặt tướng = đang bị chiếu.
  const e = Array.from({ length: 10 }, () => Array(9).fill(null));
  e[0][4] = { t: 'K', c: 'b' }; e[9][4] = { t: 'K', c: 'r' };
  assert.ok(xq.inCheck(e, 'r'));
  e[9][4] = null; e[9][3] = { t: 'K', c: 'r' };
  assert.ok(!xq.inCheck(e, 'r'));
  // Tướng đỏ không được bước sang cột 4.
  assert.ok(!xq.legalMoves(e, 'r').some((m) => m[3] === 4));
});

test('cờ tướng: chiếu bí bằng xe', () => {
  const b = Array.from({ length: 10 }, () => Array(9).fill(null));
  b[0][3] = { t: 'K', c: 'b' };
  b[9][4] = { t: 'K', c: 'r' };
  b[1][8] = { t: 'R', c: 'r' };
  b[5][3] = { t: 'R', c: 'r' };
  // Đen bị xe ở cột 3 chiếu, hàng 1 bị xe khóa, cột 4 bị lộ mặt tướng.
  assert.ok(xq.inCheck(b, 'b'));
  assert.equal(xq.legalMoves(b, 'b').length, 0);
});

test('caro: thắng 5 quân', () => {
  const b = Array.from({ length: 15 }, () => Array(15).fill(null));
  for (let i = 0; i < 4; i++) b[3][2 + i] = 0;
  assert.equal(checkWin(b, 3, 2), null);
  b[3][6] = 0;
  assert.equal(checkWin(b, 3, 6).length, 5);
  for (let i = 0; i < 5; i++) b[5 + i][10 - i] = 1;
  assert.ok(checkWin(b, 7, 8));
});

test('xì dách: nhà cái xì dách thì bài non cũng thua x2 như bài thường', () => {
  const dealer = cards('14s 12h');
  assert.equal(xd.compare(cards('9s 3h'), dealer), -2);
  assert.equal(xd.compare(cards('10s 9h'), dealer), -2);
  assert.equal(xd.compare(cards('9s 3h'), cards('10s 9h')), -1);
});
