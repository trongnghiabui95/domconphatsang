'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { io: connect } = require('socket.io-client');
const { createServer, pidOf } = require('../server');
const { Room } = require('../server/rooms');
const { validFace } = require('../server/games/live');
const Core = require('../public/js/ran-core');

const FACE = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString('base64');

function table(names, onChange = () => {}) {
  const room = new Room('1234', 'ran', onChange);
  for (const n of names) room.join(`pid-${n}-0000`, n, '✨');
  return room;
}
// Dừng đồng hồ thật để tự bấm từng nhịp.
function begin(room) { room.start(room.hostId); room.game.dispose(); return room.game; }
function place(s, x, y, a, m = 20) {
  Object.assign(s, { x, y, a, target: a, m, boost: false, alive: true, shield: 0, trail: [] });
  for (let k = Math.ceil(Core.bodyLen(m) / 8); k >= 0; k--) s.trail.push(x - Math.cos(a) * k * 8, y - Math.sin(a) * k * 8);
}

test('rắn: vào ván góp xu, đủ rắn hoang, bò và ăn dài ra', () => {
  const room = table(['An', 'Binh']);
  const g = begin(room);
  assert.equal(g.pot, 60);
  assert.equal(room.coinsOf('pid-An-0000'), 970);
  assert.equal(g.snakes.length, 8);
  g.snakes.length = 1; g.food.clear();
  const [s] = g.snakes;
  place(s, 0, 0, 0);
  g.addFood(40, 0, 3, 0);
  for (let i = 0; i < 8; i++) g.tickOnce();
  assert.ok(s.x > 60, 'rắn bò tới trước');
  assert.ok(s.m >= 23, 'ăn đốm thì dài ra');
});

test('rắn: đâm vào thân rắn khác thì chết, thành đốm sáng rồi sống lại', () => {
  const g = begin(table(['An', 'Binh']));
  g.snakes.length = 2; g.food.clear();
  const [a, b] = g.snakes;
  place(b, 0, 100, Math.PI / 2, 60); // thân nằm dọc x = 0
  place(a, -40, 0, 0);
  const seen = [];
  g.room.stream = (_ev, d) => seen.push(d);
  for (let i = 0; i < 6 && a.alive; i++) { b.target = Math.PI / 2; g.tickOnce(); }
  assert.equal(a.alive, false);
  assert.equal(b.alive, true);
  assert.equal(b.kills, 1);
  assert.deepEqual(seen.at(-1).dead, [[0, 1]]);
  assert.ok(g.food.size > 6);
  for (let i = 0; i < 61; i++) g.tickOnce();
  assert.equal(a.alive, true);
});

test('rắn: đang được che chắn thì không chết, ra khỏi sân thì chết', () => {
  const g = begin(table(['An', 'Binh']));
  g.snakes.length = 2;
  const [a, b] = g.snakes;
  place(b, 0, 100, Math.PI / 2, 60); place(a, -10, 0, 0); a.shield = 5;
  g.collide();
  assert.equal(a.alive, true);
  place(a, Core.WORLD, 0, 0);
  g.collide();
  assert.equal(a.alive, false);
});

test('rắn: trình duyệt nối lại thân từ gói tin giống hệt máy chủ', () => {
  const g = begin(table(['An']));
  const s = g.snakes[0];
  const copy = new Map(g.sync().snakes.map((x) => [x.i, x]));
  g.room.stream = (_e, d) => {
    for (const [i, x, y, a, m] of d.born || []) { const c = copy.get(i); c.trail = []; for (let k = Math.ceil(Core.bodyLen(m) / 8); k >= 0; k--) c.trail.push(x - Math.cos(a) * k * 8, y - Math.sin(a) * k * 8); }
    for (const [i, x, y, , m] of d.s) Core.pushTrail(copy.get(i).trail, x, y, Core.bodyLen(m));
  };
  for (let i = 0; i < 300; i++) { s.target = Math.sin(i / 20) * 3; g.tickOnce(); }
  for (const o of g.snakes.filter((x) => x.alive)) {
    const c = copy.get(o.i).trail;
    assert.ok(Math.abs(c.length - o.trail.length) <= 4);
    assert.ok(Math.hypot(c[0] - o.trail[0], c[1] - o.trail[1]) < 20, 'đuôi khớp');
  }
});

test('rắn: snapshot trả lại số thứ tự lệnh lái, số bậy thì bỏ qua', () => {
  const g = begin(table(['An']));
  const s = g.snakes[0];
  const entry = () => g.snapshot().s.find((x) => x[0] === s.i);
  assert.equal(entry().length, 6);
  g.steer(s.pid, { a: 1, b: false, n: 7 });
  assert.equal(entry()[6], 7);
  g.steer(s.pid, { a: 2, b: false, n: 'x'.repeat(999) });
  assert.equal(entry()[6], 7);
  assert.equal(s.target, 2, 'lệnh lái vẫn nhận');
});

test('trò thời gian thực: nhịp máy chủ đều, không trôi dần', async () => {
  const room = table(['An']), late = [];
  let t0 = null;
  room.stream = (_e, d) => { const at = performance.now() - d.t * Core.TICK; t0 = Math.min(t0 ?? at, at); late.push(at); };
  room.start(room.hostId);
  await new Promise((r) => setTimeout(r, 1500));
  room.game.dispose();
  const n = late.length;
  assert.ok(n >= 25, `chạy đủ nhịp (${n})`);
  late.sort((a, b) => a - b);
  assert.ok(late[n >> 1] - t0 < 15, `nhịp giữa lệch ${late[n >> 1] - t0}ms`);
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(late.length, n, 'dừng rồi thì thôi');
});

test('rắn: hết giờ người dài nhất ăn hũ, tổng xu không đổi, vào trễ vẫn góp xu', () => {
  const room = table(['An', 'Binh']);
  const g = begin(room);
  room.join('pid-Chi-0000', 'Chi', '✨');
  assert.equal(room.isSeated('pid-Chi-0000'), false);
  room.action('pid-Chi-0000', { type: 'enter' });
  assert.throws(() => room.action('pid-Chi-0000', { type: 'enter' }), /đang chơi/);
  assert.equal(g.pot, 90);
  g.snakes.find((s) => s.name === 'Binh').best = 5000;
  g.finish();
  assert.equal(g.winner, 'pid-Binh-0000');
  assert.equal(g.results['pid-Binh-0000'], 60);
  assert.equal(room.members.reduce((t, m) => t + m.coins, 0), 3000);
});

test('rắn: chỉ nhận ảnh mặt JPEG nhỏ', () => {
  assert.equal(validFace(FACE), true);
  assert.equal(validFace('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(validFace('data:image/jpeg;base64,PHN2Zz4='), false);
  assert.equal(validFace(FACE + '" onerror="x'), false);
  assert.equal(validFace('data:image/jpeg;base64,/9j/' + 'A'.repeat(40000)), false);
  assert.equal(validFace(null), false);
});

test('rời phòng giữa ván rồi vào lại thì hết máy đánh thay', () => {
  const room = table(['An', 'Binh']);
  const g = begin(room);
  room.leave('pid-An-0000');
  assert.equal(g.isAuto(g.snakes[0].pid), true);
  room.join('pid-An-0000', 'An', '✨');
  assert.equal(g.isAuto(g.snakes[0].pid), false);
  room.dispose();
});

test('rắn: chơi qua mạng, thấy mặt nhau và lái được', async () => {
  const { server, rooms } = createServer();
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}`;
  const cl = (key) => { const s = connect(url, { auth: { key }, transports: ['websocket'], forceNew: true }); s.call = (ev, p = {}) => new Promise((res) => s.emit(ev, p, res)); return s; };
  const a = cl('player-ran-a1-key-0001'), b = cl('player-ran-b2-key-0002');
  try {
    const { code } = await a.call('create', { gameId: 'ran', name: 'An' });
    await b.call('join', { code, name: 'Bình' });
    const got = new Promise((r) => b.once('face', r));
    assert.ok((await a.call('face', { data: FACE })).ok);
    assert.deepEqual(await got, { pid: pidOf('player-ran-a1-key-0001'), data: FACE });
    assert.equal((await b.call('face', { data: 'data:text/html,hi' })).ok, false);
    assert.ok((await a.call('start')).ok);
    const sync = await b.call('liveSync');
    assert.equal(sync.faces[pidOf('player-ran-a1-key-0001')], FACE);
    assert.equal(sync.snakes.length, 8);
    assert.ok((await a.call('steer', { a: 1.5, b: false })).ok);
    assert.equal(rooms.get(code).game.snakes[0].target, 1.5);
    for (let i = 0; i < 45; i++) a.emit('steer', { a: i / 50, b: false });
    assert.ok((await a.call('steer', { a: 0.5, b: false })).ok);
    assert.equal(rooms.get(code).game.snakes[0].target, 0.5, 'lái dày vẫn nhận');
    const big = 'data:image/jpeg;base64,/9j/' + 'A'.repeat(14400);
    await new Promise((r) => setTimeout(r, 750));
    assert.ok((await a.call('face', { data: big })).ok, 'ảnh sát trần vẫn lọt giới hạn gói tin');
    const snap = await new Promise((r) => b.once('ran', r));
    assert.ok(snap.t > 0 && snap.s.length);
  } finally {
    a.close(); b.close();
    for (const r of rooms.values()) r.dispose();
    await new Promise((r) => server.close(r));
  }
});

test('rắn: ván nào cũng có rắn hoang mang mặt có sẵn, kể cả khi đông người', () => {
  const g = begin(table(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'K']));
  const star = g.sync().snakes.filter((s) => s.face);
  assert.equal(star.length, 1);
  assert.equal(star[0].pid, null);
  assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname, '../public', star[0].face)));
});
