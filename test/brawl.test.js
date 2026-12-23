'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Room } = require('../server/rooms');
const Huc = require('../public/js/huc-core');
const Bom = require('../public/js/bom-core');

function begin(game, names, n) {
  const room = new Room('1234', game, () => {});
  for (const x of names) room.join(`pid-${x}`, x, '✨');
  room.start(room.hostId);
  const g = room.game;
  g.dispose(); // dừng đồng hồ thật để tự bấm từng nhịp
  if (n) g.men.length = n;
  return g;
}
const send = (g, m, x, y, b = false) => g.steer(m.pid, { x, y, b });

test('húc: lao vào người khác thì họ văng khỏi sân, tính điểm cho người húc', () => {
  const g = begin('huc', ['A', 'B'], 2);
  const [a, b] = g.men;
  g.tickNo = 600; // sân đang hẹp
  Object.assign(a, { x: 130, y: 0, shield: 0 }); Object.assign(b, { x: 215, y: 0, shield: 0 });
  send(g, a, 1, 0, true);
  g.tickOnce(); send(g, a, -1, 0);
  for (let i = 0; i < 30 && b.alive; i++) g.tickOnce();
  assert.equal(b.alive, false); assert.equal(a.alive, true);
  assert.equal(a.kills, 1); assert.equal(b.deaths, 1);
  for (let i = 0; i < 51; i++) g.tickOnce();
  assert.equal(b.alive, true, 'vào lại');
});

test('húc: tự chạy ra ngoài thì không ai được điểm; chưa hồi đà thì không lao tiếp', () => {
  const g = begin('huc', ['A', 'B'], 2);
  const [a, b] = g.men;
  Object.assign(b, { x: -300, y: 0, shield: 1e9 }); Object.assign(a, { x: 300, y: 0, vx: 0, shield: 0 });
  send(g, a, 1, 0, true); g.tickOnce();
  const v = a.vx; send(g, a, 1, 0, true); g.tickOnce();
  assert.ok(a.vx < v + 60, 'lao hai lần liền không ăn');
  for (let i = 0; i < 60 && a.alive; i++) g.tickOnce();
  assert.equal(a.alive, false); assert.equal(b.kills, 0);
});

test('húc: nhặt đồ có tác dụng', () => {
  const g = begin('huc', ['A', 'B'], 2);
  const [a, b] = g.men;
  Object.assign(a, { x: 0, y: 0, shield: 0 }); Object.assign(b, { x: 120, y: 0, shield: 0 });
  for (const [id, kind] of [[91, 'to'], [92, 'da']]) g.items.set(id, { id, x: 0, y: 0, kind });
  g.tickOnce();
  assert.ok(a.giant > 0); assert.ok(b.frozen > 0); assert.equal(a.frozen, 0);
  assert.equal(Huc.radius(g.flags(a)) > Huc.R, true);
});

const clean = (g) => { g.crates.clear(); g.items.clear(); g.bombs.clear(); g.flames.clear(); };
const put = (m, c, r) => { const [x, y] = Bom.xy(Bom.at(c, r)); Object.assign(m, { x, y, shield: 0 }); };

test('bom: nổ trúng người theo đường thẳng, cột đá che được', () => {
  const g = begin('bom', ['A', 'B', 'C'], 3);
  const [a, b, c] = g.men;
  clean(g); put(a, 4, 4); put(b, 6, 4); put(c, 5, 6);
  send(g, a, 0, 0, true); g.tickOnce();
  assert.equal(g.bombs.size, 1);
  put(a, 0, 0);
  for (let i = 0; i < Bom.FUSE; i++) g.tickOnce();
  assert.equal(b.alive, false); assert.equal(c.alive, true); assert.equal(a.kills, 1);
  assert.equal(g.bombs.size, 0);
});

test('bom: phá thùng, nổ dây chuyền, khiên đỡ một lần, chỉ đặt được đúng số bom', () => {
  const g = begin('bom', ['A', 'B'], 2);
  const [a, b] = g.men;
  clean(g); put(a, 0, 0); put(b, 16, 12);
  g.crates.add(Bom.at(2, 0)); g.crates.add(Bom.at(3, 0));
  send(g, a, 0, 0, true); g.tickOnce(); put(a, 0, 2); send(g, a, 0, 0, true); g.tickOnce();
  assert.equal(g.bombs.size, 1, 'mới có một quả');
  a.max = 2; a.armor = 1; send(g, a, 0, 0, true); g.tickOnce();
  assert.equal(g.bombs.size, 2);
  for (let i = 0; i < Bom.FUSE - 2; i++) g.tickOnce();
  assert.equal(g.bombs.size, 0, 'quả sau nổ theo quả trước');
  assert.equal(g.crates.has(Bom.at(2, 0)), false); assert.equal(g.crates.has(Bom.at(3, 0)), true, 'chỉ phá một thùng');
  assert.equal(a.alive, true); assert.equal(a.armor, 0);
});

test('bom: đi không xuyên cột đá, thùng; tự bước ra khỏi quả bom vừa đặt', () => {
  const g = begin('bom', ['A', 'B'], 2);
  const [a] = g.men;
  clean(g); put(a, 0, 1); put(g.men[1], 16, 12);
  for (let i = 0; i < 20; i++) { send(g, a, 1, 0); g.tickOnce(); }
  assert.equal(Bom.cell(a.x, a.y), Bom.at(0, 1), 'cột đá chặn');
  put(a, 4, 0); send(g, a, 1, 0, true);
  for (let i = 0; i < 12; i++) g.tickOnce();
  assert.ok(a.x > Bom.xy(Bom.at(5, 0))[0]);
  send(g, a, -1, 0); for (let i = 0; i < 20; i++) g.tickOnce();
  assert.ok(Bom.cell(a.x, a.y) >= Bom.at(5, 0), 'quay lại thì bị bom chặn');
});

for (const [id, ticks, lo, hi] of [['huc', 2400, 12, 260], ['bom', 3600, 4, 260]]) {
  test(`${id}: máy tự đấu một ván, có hạ nhau, xu bảo toàn`, () => {
    const g = begin(id, ['A', 'B']);
    for (const m of g.room.members) m.autoBot = true;
    const t0 = process.cpuUsage().user; let bytes = 0;
    g.room.stream = (_e, d) => { bytes += JSON.stringify(d).length; };
    for (let i = 0; i < ticks; i++) {
      g.tickOnce();
      if (id === 'bom') for (const m of g.men) if (m.alive) { const c = Bom.cell(m.x, m.y); assert.ok(!Bom.hard(c % Bom.COLS, Math.floor(c / Bom.COLS)) && !g.crates.has(c), 'kẹt trong tường'); }
    }
    const kills = g.men.reduce((t, m) => t + m.kills, 0), deaths = g.men.reduce((t, m) => t + m.deaths, 0);
    console.log(id, 'hạ', kills, 'chết', deaths, g.men.map((m) => m.kills).join(' '), 'cpu', (process.cpuUsage().user - t0) / 1000, 'byte/nhịp', Math.round(bytes / ticks));
    assert.ok(kills >= lo && kills <= hi, `số lần hạ ${kills}`);
    g.finish();
    assert.ok(g.room.members.reduce((t, m) => t + m.coins, 0) === 2000);
  });
}

test('húc, bom: snapshot trả lại số thứ tự lệnh mới nhất, số bậy thì bỏ qua', () => {
  for (const id of ['huc', 'bom']) {
    const g = begin(id, ['A'], 1), m = g.men[0];
    assert.deepEqual(g.snapshot().ack, []);
    g.steer(m.pid, { x: 1, y: 0, b: false, n: 9 });
    g.steer(m.pid, { x: 1, y: 0, b: false, n: 1.5 });
    assert.deepEqual(g.snapshot().ack, [[m.i, 9]]);
  }
});
