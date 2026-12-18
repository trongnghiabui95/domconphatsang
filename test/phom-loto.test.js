'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseCard } = require('../server/games/cards');
const ph = require('../server/games/phom');
const lt = require('../server/games/loto');

const cards = (s) => s.split(' ').map(parseCard);
function fakeRoom(n) {
  const members = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, coins: 1000, seat: true, isBot: true }));
  return {
    hostId: 'p0', members, seats: () => members, member: (id) => members.find((m) => m.id === id),
    nameOf: (id) => id, coinsOf: (id) => members.find((m) => m.id === id).coins,
    addCoins(id, v) { const m = members.find((x) => x.id === id); m.coins = Math.max(0, m.coins + v); },
    transfer(a, b, v) { const amt = Math.min(v, this.coinsOf(a)); this.addCoins(a, -amt); this.addCoins(b, amt); return amt; },
    log() {},
  };
}

test('phỏm: nhận diện phỏm', () => {
  assert.ok(ph.isMeld(cards('7s 7c 7d')));
  assert.ok(ph.isMeld(cards('14h 15h 3h')), 'A-2-3 cùng chất');
  assert.ok(!ph.isMeld(cards('13h 14h 15h')), 'K-A-2 không phải sảnh');
  assert.ok(!ph.isMeld(cards('5s 6c 7s')));
  const b = ph.bestArrangement(cards('9s 10s 11s 12s 9c 9d 4h'));
  assert.equal(b.score, 4, 'xếp 10-J-Q bích + ba con 9, rác còn 4');
});

test('phỏm: Đóm máy chơi hết ván, xu được bảo toàn', () => {
  for (let g = 0; g < 40; g++) {
    const n = 2 + (g % 3);
    const room = fakeRoom(n);
    const game = new ph.Phom(room);
    game.start();
    let steps = 0;
    while (game.phase === 'playing' && steps++ < 200) {
      const p = game.turnPlayer();
      game.handle(p, game.botAction(p));
    }
    assert.equal(game.phase, 'ended');
    assert.equal(room.members.reduce((t, m) => t + m.coins, 0), 1000 * n);
    // Mỗi người còn 9 lá (trừ khi có người ù).
    if (!game.result.u) for (const p of game.players) assert.equal(game.hands[p].length, 9);
  }
});

test('phỏm: không đánh được lá đã ăn', () => {
  const room = fakeRoom(2);
  const game = new ph.Phom(room);
  game.start();
  const [a, b] = [game.players[game.turnIdx], game.players[1 - game.turnIdx]];
  game.hands[a] = cards('5s 9c 9d 12h 13h 2c 3d 4c 8h 11s');
  game.hands[b] = cards('5c 5d 14s 7h 7d 10c 12d 13c 6s');
  game.handle(a, { type: 'discard', card: '5s' });
  assert.ok(game.view(b).canEat);
  game.handle(b, { type: 'eat' });
  assert.throws(() => game.handle(b, { type: 'discard', card: '5c' }), /không được đánh/);
  assert.equal(room.member(b).coins, 1010);
});

test('lô tô: vé hợp lệ', () => {
  for (let i = 0; i < 50; i++) {
    const t = lt.makeTicket();
    assert.equal(t.length, 9);
    for (const row of t) assert.equal(row.filter((v) => v).length, 5);
    for (let c = 0; c < 9; c++) {
      const col = t.map((r) => r[c]).filter((v) => v);
      assert.ok(col.every((v, k) => k === 0 || v > col[k - 1]), 'cột tăng dần');
      for (const v of col) assert.ok(v >= (c === 0 ? 1 : c * 10) && v <= (c === 8 ? 90 : c * 10 + 9));
    }
  }
});

test('lô tô: máy hô số tới khi có người kinh, hũ trao đúng', () => {
  const room = fakeRoom(3);
  const game = new lt.Loto(room);
  game.start();
  assert.equal(game.pot, 150);
  assert.throws(() => game.handle('p1', { type: 'kinh' }), /Chưa đủ/);
  let n = 0;
  while (game.phase === 'playing' && n++ < 200) game.tick();
  assert.equal(game.phase, 'ended');
  assert.equal(room.members.reduce((t, m) => t + m.coins, 0), 3000);
  assert.ok(game.result.winner);
  assert.match(lt.rhyme(42), /42/);
});
