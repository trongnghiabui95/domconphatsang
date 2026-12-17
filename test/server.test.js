'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { io: connect } = require('socket.io-client');
const { createServer } = require('../server');
const { Room } = require('../server/rooms');

Room.BOT_DELAY = 5;

function client(url, pid) {
  const s = connect(url, { auth: { pid }, transports: ['websocket'], forceNew: true });
  s.call = (ev, p = {}) => new Promise((res) => s.emit(ev, p, res));
  s.next = () => new Promise((res) => s.once('state', res));
  return s;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('hai người vào phòng tiến lên, thêm máy và chơi', async () => {
  const { server, rooms } = createServer();
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}`;
  const a = client(url, 'player-aaaa1');
  const b = client(url, 'player-bbbb2');
  try {
    const r1 = await a.call('create', { gameId: 'tienlen', name: 'An' });
    assert.ok(r1.ok, r1.error);
    const r2 = await b.call('join', { code: r1.code, name: 'Bình' });
    assert.ok(r2.ok, r2.error);
    assert.equal((await b.call('start')).ok, false, 'chỉ chủ phòng được bắt đầu');
    assert.ok((await a.call('addBot')).ok);
    const st = a.next();
    assert.ok((await a.call('start')).ok);
    const s = await st;
    assert.equal(s.game.phase, 'playing');
    assert.equal(s.game.hand.length, 13);
    assert.equal(s.members.length, 3);
    // Người không tới lượt thì bị từ chối.
    const room = rooms.get(r1.code);
    const notTurn = ['player-aaaa1', 'player-bbbb2'].find((p) => p !== room.game.turnPlayer());
    const res = await (notTurn === 'player-aaaa1' ? a : b).call('action', { type: 'pass' });
    assert.equal(res.ok, false);
    // Cho hai người cũng do máy đánh để ván chạy hết.
    for (const m of room.members) m.autoBot = true;
    room.scheduleBots();
    for (let i = 0; i < 400 && room.game.phase === 'playing'; i++) await wait(5);
    assert.equal(room.game.phase, 'ended');
    assert.equal(room.members.reduce((t, m) => t + m.coins, 0), 3000);
  } finally {
    a.close(); b.close();
    for (const r of rooms.values()) r.dispose();
    await new Promise((r) => server.close(r));
  }
});

test('bầu cua: đặt cược và mở bát', async () => {
  const { server, rooms } = createServer();
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}`;
  const a = client(url, 'player-cccc3');
  try {
    const { code } = await a.call('create', { gameId: 'baucua', name: 'Cái' });
    assert.ok((await a.call('start')).ok);
    assert.ok((await a.call('action', { type: 'bet', face: 'cua', amount: 100 })).ok);
    assert.equal((await a.call('action', { type: 'bet', face: 'cua', amount: 7 })).ok, false);
    const st = a.next();
    assert.ok((await a.call('action', { type: 'roll' })).ok);
    const s = await st;
    assert.equal(s.game.dice.length, 3);
    const hits = s.game.dice.filter((d) => d === 'cua').length;
    assert.equal(s.members[0].coins, 1000 + (hits ? 100 * hits : -100));
    assert.ok(rooms.get(code));
  } finally {
    a.close();
    await new Promise((r) => server.close(r));
  }
});
