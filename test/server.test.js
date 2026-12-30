'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { io: connect } = require('socket.io-client');
const { createServer, pidOf } = require('../server');
const { Room } = require('../server/rooms');

Room.BOT_DELAY = 5;

const key = (name) => `test-key-${name}-0123456789`;
function client(url, name) {
  const s = connect(url, { auth: { key: key(name) }, transports: ['websocket'], forceNew: true });
  s.pid = pidOf(key(name));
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
    const notTurn = [a, b].find((c) => c.pid !== room.game.turnPlayer());
    const res = await notTurn.call('action', { type: 'pass' });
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

async function setup() {
  const { server, rooms } = createServer();
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}`;
  const stop = async (...cs) => {
    cs.forEach((c) => c.close());
    for (const r of rooms.values()) r.dispose();
    await new Promise((r) => server.close(r));
  };
  return { url, rooms, stop };
}

test('tải lại trang giữa ván: giữ ghế, máy chỉ đánh thay khi quá hạn, vào lại thì giành lại lượt', async () => {
  const { url, rooms, stop } = await setup();
  const oldGrace = Room.GRACE_MS;
  Room.GRACE_MS = 60;
  const a = client(url, 'reco-a');
  const b = client(url, 'reco-b');
  let a2;
  try {
    const { code } = await a.call('create', { gameId: 'tienlen', name: 'An' });
    assert.ok((await b.call('join', { code, name: 'Bình' })).ok);
    assert.ok((await a.call('start')).ok);
    const room = rooms.get(code);
    a.close();
    await wait(20);
    let m = room.member(a.pid);
    assert.equal(m.connected, false);
    assert.ok(!m.autoBot, 'chưa quá hạn thì máy chưa đánh thay');
    assert.equal(room.hostId, a.pid, 'vẫn giữ chủ phòng trong lúc chờ');
    await wait(120);
    assert.equal(room.member(a.pid).autoBot, true, 'quá hạn thì máy đánh thay');
    assert.equal(room.hostId, b.pid, 'quá hạn thì chuyển chủ phòng');
    a2 = client(url, 'reco-a'); // cùng trình duyệt, cùng mã bí mật
    assert.ok((await a2.call('join', { code, name: 'An' })).ok);
    m = room.member(a.pid);
    assert.equal(m.connected, true);
    assert.equal(m.autoBot, false, 'vào lại thì máy thôi đánh thay');
    assert.equal(room.seats().length, 2);
  } finally {
    Room.GRACE_MS = oldGrace;
    await stop(b, ...(a2 ? [a2] : []));
  }
});

test('biết pid người khác cũng không mạo danh được', async () => {
  const { url, rooms, stop } = await setup();
  const a = client(url, 'victim');
  let evil;
  try {
    const { code } = await a.call('create', { gameId: 'tienlen', name: 'An' });
    const victimPid = rooms.get(code).hostId;
    evil = connect(url, { auth: { key: `${victimPid}-padding` }, transports: ['websocket'], forceNew: true });
    evil.call = (ev, p = {}) => new Promise((res) => evil.emit(ev, p, res));
    assert.ok((await evil.call('join', { code, name: 'Giả' })).ok);
    assert.equal(rooms.get(code).members.length, 2, 'kẻ giả là một người khác');
    assert.notEqual(pidOf(victimPid), victimPid);
  } finally {
    await stop(a, ...(evil ? [evil] : []));
  }
});

test('rời rồi vào lại giữ nguyên xu; bị mời ra thì tạm thời không vào lại được', async () => {
  const { url, rooms, stop } = await setup();
  const a = client(url, 'bank-a');
  const b = client(url, 'bank-b');
  try {
    const { code } = await a.call('create', { gameId: 'baucua', name: 'Cái' });
    assert.ok((await b.call('join', { code, name: 'Khách' })).ok);
    rooms.get(code).member(b.pid).coins = 42;
    assert.ok((await b.call('leave')).ok);
    assert.ok((await b.call('join', { code, name: 'Khách' })).ok);
    assert.equal(rooms.get(code).member(b.pid).coins, 42);
    assert.ok((await a.call('kick', { pid: b.pid })).ok);
    assert.equal((await b.call('join', { code, name: 'Khách' })).ok, false);
  } finally {
    await stop(a, b);
  }
});

test('dữ liệu lạ không tạo phòng ma; spam bị chặn; mã phòng cũ sau khởi động lại bị từ chối', async () => {
  const { url, rooms, stop } = await setup();
  const a = client(url, 'spam-a');
  try {
    for (const gameId of ['constructor', '__proto__', 'toString', 5, null]) {
      assert.equal((await a.call('create', { gameId, name: 'x' })).ok, false);
    }
    assert.equal(rooms.size, 0);
    const { code } = await a.call('create', { gameId: 'caro', name: 'x' });
    assert.equal((await a.call('join', { code, name: 'x', rid: 'khac' })).ok, false);
    const res = await Promise.all(Array.from({ length: 20 }, () => a.call('chat', { text: 'hi' })));
    assert.ok(res.some((r) => !r.ok), 'chat dồn dập phải bị chặn bớt');
  } finally {
    await stop(a);
  }
});

test('trang mở từ bản cũ được nhắc tải lại, bản đúng thì không, và không nhắc mãi', async () => {
  const { VERSION } = require('../server');
  const { server } = createServer();
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}`;
  const told = (k, v) => new Promise((res) => {
    const s = connect(url, { auth: { key: key(k), v }, transports: ['websocket'], forceNew: true });
    let hit = false;
    s.on('reload', () => { hit = true; });
    s.on('rooms', () => { s.close(); res(hit); });
  });
  try {
    const js = await fetch(`${url}/js/version.js`);
    assert.match(js.headers.get('cache-control'), /no-store/);
    assert.ok((await js.text()).includes(VERSION));
    assert.equal(await told('moi', VERSION), false);
    const old = [];
    for (let i = 0; i < 5; i++) old.push(await told('cu', i ? 'ban-cu' : undefined));
    assert.deepEqual(old, [true, true, true, false, false]);
  } finally { await new Promise((r) => server.close(r)); }
});

test('cờ tướng: chỉ khán giả thả được cảm xúc lên bàn, cả phòng cùng thấy', async () => {
  const { server, rooms } = createServer();
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}`;
  const [a, b, c] = ['cheer-a', 'cheer-b', 'cheer-c'].map((n) => client(url, n));
  try {
    const { code } = await a.call('create', { gameId: 'cotuong', name: 'An' });
    await b.call('join', { code, name: 'Bình' }); await c.call('join', { code, name: 'Duy' });
    assert.ok((await a.call('start')).ok);
    const seen = Promise.all([a, b, c].map((s) => new Promise((r) => s.once('cheer', r))));
    assert.ok((await c.call('cheer', { emoji: '🔥' })).ok);
    assert.deepEqual(await seen, Array(3).fill({ emoji: '🔥', name: 'Duy', color: 2 }));
    const ping = new Promise((r) => a.once('boardPing', r));
    assert.ok((await c.call('boardPing', { r: 9, c: 0 })).ok);
    assert.deepEqual(await ping, { r: 9, c: 0, name: 'Duy', color: 2 });
    assert.match((await b.call('boardPing', { r: 1, c: 1 })).error, /khán giả/);
    for (const bad of [{ r: 10, c: 0 }, { r: 1.5, c: 0 }, { r: '1', c: 0 }, {}]) assert.equal((await c.call('boardPing', bad)).ok, false);
    for (const p of [a, b]) assert.match((await p.call('cheer', { emoji: '🔥' })).error, /khán giả/);
    assert.equal((await c.call('cheer', { emoji: '<b>' })).ok, false);
    const many = await Promise.all(Array.from({ length: 12 }, () => c.call('cheer', { emoji: '👏' })));
    assert.ok(many.some((r) => !r.ok), 'thả dồn dập thì bị chặn bớt');
  } finally {
    for (const s of [a, b, c]) s.close();
    for (const r of rooms.values()) r.dispose();
    await new Promise((r) => server.close(r));
  }
});

test('caro: khán giả ping được mọi ô trên bàn, người đang chơi thì không', async () => {
  const { server, rooms } = createServer();
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}`;
  const [a, b, c] = ['cping-a', 'cping-b', 'cping-c'].map((n) => client(url, n));
  try {
    const { code } = await a.call('create', { gameId: 'caro', name: 'An' });
    await b.call('join', { code, name: 'Bình' }); await c.call('join', { code, name: 'Duy' });
    assert.ok((await a.call('start')).ok);
    const ping = new Promise((r) => a.once('boardPing', r));
    assert.ok((await c.call('boardPing', { r: 29, c: 29 })).ok);
    assert.deepEqual(await ping, { r: 29, c: 29, name: 'Duy', color: 2 });
    assert.ok((await c.call('cheer', { emoji: '🔥' })).ok);
    for (const bad of [{ r: 30, c: 0 }, { r: 0, c: -1 }, {}]) assert.match((await c.call('boardPing', bad)).error, /không có trên bàn/);
    assert.match((await b.call('boardPing', { r: 1, c: 1 })).error, /khán giả/);
  } finally {
    for (const s of [a, b, c]) s.close();
    for (const r of rooms.values()) r.dispose();
    await new Promise((r) => server.close(r));
  }
});
