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

// Phòng giả cho xì dách: p0 là chủ phòng.
const xdRoom = (n, bots = false) => {
  const members = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, coins: 1000, isBot: bots && i > 0, seat: true }));
  const said = [], find = (id) => members.find((m) => m.id === id);
  return { members, said, hostId: 'p0', seats: () => members.filter((m) => m.seat), member: find, nameOf: (id) => find(id).name,
    coinsOf: (id) => find(id).coins, addCoins: (id, k) => { const m = find(id); if (m) m.coins += k; }, log: (t) => said.push(t) };
};
// Bộ bài cố định, để lúc chia nhà cái không tình cờ có xì dách làm hỏng thế bài bày sẵn.
const xdFixed = () => { let x = 7; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; };
const xdSkip = (g) => { g.deadline = 0; g.tick(); };
const xdSum = (g) => Object.values(g.chips).reduce((t, v) => t + v, 0);
// Bày sẵn bài rồi cho nhà cái dằn để xét.
const xdRig = (g, dealer, hands) => { g.dealer = cards(dealer); for (const [p, h] of Object.entries(hands)) g.hands[p] = cards(h); g.phase = 'playing'; g.turn = g.cai; };

test('xì dách: chủ phòng làm cái, tự rút tự dằn, không được đặt cược', () => {
  const g = new xd.XiDach(xdRoom(3), xdFixed()); g.start();
  assert.equal(g.cai, 'p0'); assert.deepEqual(g.players, ['p1', 'p2']);
  assert.deepEqual(g.chips, { p0: 2000, p1: 1000, p2: 1000 });
  assert.throws(() => g.handle('p0', { type: 'bet', amount: 100 }), /Nhà cái không đặt/);
  assert.throws(() => g.handle('p1', { type: 'bet', amount: 40 }), /tối thiểu 50/);
  assert.throws(() => g.handle('p1', { type: 'bet', amount: 1001 }), /chỉ còn 1000/);
  g.handle('p1', { type: 'bet', amount: 100 });
  assert.equal(g.phase, 'betting');
  g.handle('p2', { type: 'bet', amount: 100 });
  assert.notEqual(g.phase, 'betting', 'đủ người đặt thì chia luôn');
  xdRig(g, '10s 4h', { p1: '10d 9d', p2: '10c 8c' });
  assert.equal(g.turnPlayer(), 'p0');
  assert.equal(g.view('p0').dealer.cards[1], '4h'); assert.equal(g.view('p1').dealer.cards[1], null);
  assert.throws(() => g.handle('p1', { type: 'hit' }), /Chưa tới lượt/);
  assert.throws(() => g.handle('p0', { type: 'stand' }), /ít nhất 15/);
  g.deck.push(...cards('4s')); g.handle('p0', { type: 'hit' }); g.handle('p0', { type: 'stand' }); // 18 điểm
  assert.equal(g.phase, 'reveal'); assert.deepEqual(g.chips, { p0: 1900, p1: 1100, p2: 1000 });
  xdSkip(g); assert.equal(g.round, 2); assert.equal(g.phase, 'betting');
});

test('xì dách: nhà con hết lộc thì bị loại, nhà cái ăn hết thì thắng trận và ăn hũ', () => {
  const room = xdRoom(3), g = new xd.XiDach(room, xdFixed()); g.start();
  g.bets = { p1: 600, p2: 100 }; g.deal();
  xdRig(g, '14s 13s', { p1: '10d 9d', p2: '10c 8c' }); g.settle(); // xì dách ăn x2 nhưng không quá số lộc còn
  assert.deepEqual(g.chips, { p0: 3200, p1: 0, p2: 800 });
  xdSkip(g); assert.deepEqual(g.players, ['p2']);
  assert.throws(() => g.handle('p1', { type: 'bet', amount: 50 }), /hết lộc/);
  g.handle('p2', { type: 'bet', amount: 800 });
  xdRig(g, '10s 9s', { p2: '10c 8c' }); g.settle(); xdSkip(g);
  assert.equal(g.phase, 'ended'); assert.deepEqual(g.result.winners, ['p0']);
  assert.deepEqual(room.members.map((m) => m.coins), [1060, 970, 970]);
  g.start(); assert.deepEqual(g.chips, { p0: 2000, p1: 1000, p2: 1000 }, 'trận mới chia vốn lại');
});

test('xì dách: nhà cái không đủ trả thì chia theo phần, cháy túi và nhà con giàu nhất thắng', () => {
  const g = new xd.XiDach(xdRoom(3), xdFixed()); g.start();
  g.chips = { p0: 300, p1: 1900, p2: 1800 }; g.bets = { p1: 400, p2: 200 }; g.deal();
  xdRig(g, '10s 7s', { p1: '10d 9d', p2: '10c 8c' }); g.settle();
  assert.deepEqual(g.chips, { p0: 0, p1: 2100, p2: 1900 });
  xdSkip(g); assert.deepEqual(g.result.winners, ['p1']);
});

test('xì dách: Đóm máy làm cái, bỏ máy thì tự đặt và tự chơi, dừng trận hoàn xu', () => {
  const room = xdRoom(1), g = new xd.XiDach(room, xdFixed());
  assert.throws(() => g.start(), /làm nhà con/); assert.equal(room.members[0].coins, 1000);
  assert.throws(() => g.handle('p1', { type: 'opts', cai: 'may' }), /chủ phòng/);
  g.handle('p0', { type: 'opts', cai: 'may' }); g.handle('p0', { type: 'opts', stack: 500 }); g.start();
  assert.equal(g.chips.p0, 500); assert.equal(g.view('p0').caiName, 'Đóm máy');
  xdSkip(g); assert.equal(g.bets.p0, 25, 'hết giờ thì cược tối thiểu');
  for (let i = 0; i < 6 && g.phase === 'playing'; i++) xdSkip(g);
  assert.equal(g.phase, 'reveal');
  assert.throws(() => g.handle('p0', { type: 'opts', stack: 2000 }), /Đang trong trận/);
  g.handle('p0', { type: 'stop' });
  assert.equal(g.phase, 'ended'); assert.equal(room.members[0].coins, 1000);
});

test('xì dách: nhà cái đủ 15 điểm mở từng nhà, chốt kết quả lúc mở rồi rút tiếp', () => {
  const g = new xd.XiDach(xdRoom(4), xdFixed()); g.start();
  g.bets = { p1: 100, p2: 100, p3: 100 }; g.deal();
  xdRig(g, '10s 4h', { p1: '10d 6d', p2: '10c 8c', p3: '10h 9h' });
  assert.throws(() => g.handle('p0', { type: 'open', pid: 'p1' }), /ít nhất 15/);
  assert.equal(g.view('p0').canOpen, false);
  g.deck.push(...cards('3s')); g.handle('p0', { type: 'hit' }); // 17
  assert.equal(g.view('p0').canOpen, true); assert.equal(g.view('p1').canOpen, false);
  assert.throws(() => g.handle('p1', { type: 'open', pid: 'p2' }), /Chưa tới lượt/);
  g.handle('p0', { type: 'open', pid: 'p1' });
  assert.equal(g.view('p2').opened.p1.net, -100); assert.equal(g.view('p2').hands.p1.cards[0], '10d');
  assert.equal(g.view('p2').hands.p3.cards[0], null, 'nhà chưa mở vẫn úp');
  assert.throws(() => g.handle('p0', { type: 'open', pid: 'p1' }), /đã mở rồi/);
  assert.throws(() => g.handle('p0', { type: 'open', pid: 'p0' }), /không có bài/);
  g.deck.push(...cards('10s')); g.handle('p0', { type: 'hit' }); // quắc: nhà chưa mở thắng, nhà đã mở vẫn thua
  assert.equal(g.phase, 'reveal');
  assert.deepEqual([g.res.p1.net, g.res.p2.net, g.res.p3.net], [-100, 100, 100]);
  assert.deepEqual(g.chips, { p0: 2900, p1: 900, p2: 1100, p3: 1100 });
  xdSkip(g); g.deal();
  xdRig(g, '10s 9s', { p1: '10d 6d', p2: '10c 8c', p3: '10h 9h' });
  for (const p of ['p3', 'p1', 'p2']) g.handle('p0', { type: 'open', pid: p });
  assert.equal(g.phase, 'reveal', 'mở hết thì xong ván');
  assert.equal(xdSum(g), 6000);
});

test('xì dách: trận nào cũng kết thúc, tổng lộc không đổi', () => {
  for (let k = 0; k < 60; k++) {
    const room = xdRoom(2 + (k % 5), true), g = new xd.XiDach(room);
    if (k % 3 === 0) g.handle('p0', { type: 'opts', cai: 'may' });
    g.start();
    const sum = xdSum(g);
    let n = 0;
    while (g.phase !== 'ended' && n++ < 5000) {
      const p = g.turnPlayer();
      if (p) g.handle(p, g.botAction(p)); else xdSkip(g);
      assert.equal(xdSum(g), sum); assert.ok(Object.values(g.chips).every((v) => v >= 0));
    }
    assert.equal(g.phase, 'ended'); assert.ok(g.round < 60, `ván ${g.round}`);
  }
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
