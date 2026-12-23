'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Room } = require('../server/rooms');
const { pathTo } = require('../server/games/sung');
const Core = require('../public/js/sung-core');

function table(names, mode) {
  const room = new Room('1234', 'sung', () => {});
  for (const n of names) room.join(`pid-${n}`, n, '✨');
  if (mode) room.game.handle(room.hostId, { type: 'mode', mode });
  return room;
}
// Dừng đồng hồ thật để tự bấm từng nhịp, chỉ giữ lại n nhân vật đầu.
function begin(room, n) {
  room.start(room.hostId);
  const g = room.game;
  g.dispose();
  if (n) { g.men.length = n; g.pads = []; }
  return g;
}
const place = (m, x, y, a = 0) => Object.assign(m, { x, y, a, shield: 0, hp: 100, alive: true, mx: 0, my: 0 });
const send = (g, m, o) => g.steer(m.pid, { a: m.a, b: false, x: 0, y: 0, ...o });

test('súng: bản đồ thông nhau, chỗ nhặt đồ không nằm trong tường', () => {
  for (const [x, y] of [...Core.GUN_PADS, ...Core.MED_PADS]) {
    assert.ok(Core.free(x, y), `chỗ nhặt ${x},${y} bị kẹt`);
    assert.ok(pathTo(-960, 660, x, y).length, `không tới được ${x},${y}`);
  }
});

test('súng: chạy đụng tường thì trượt, không xuyên qua', () => {
  const s = { x: -160, y: 0 };
  for (let i = 0; i < 40; i++) Core.move(s, 1, 0.2);
  assert.ok(Core.free(s.x, s.y, Core.R - 0.01));
  const e = { x: 960, y: 690 };
  for (let i = 0; i < 20; i++) Core.move(e, 1, 1);
  assert.deepEqual([e.x, e.y], [Core.HW - Core.R, Core.HH - Core.R]);
});

test('súng: bắn trúng mất máu, hết máu thì bị hạ rồi sống lại; tường chặn đạn', () => {
  const g = begin(table(['A', 'B']), 2);
  const [a, b] = g.men;
  place(a, -200, 620); place(b, 100, 620);
  const seen = [];
  g.room.stream = (_e, d) => seen.push(d);
  send(g, a, { a: 0, b: true });
  for (let i = 0; i < 60 && b.alive; i++) g.tickOnce();
  assert.equal(b.alive, false);
  assert.equal(a.kills, 1);
  assert.equal(b.deaths, 1);
  assert.ok(seen.some((d) => d.dead && d.dead[0][0] === b.i && d.dead[0][1] === a.i));
  send(g, a, { b: false });
  for (let i = 0; i < 61; i++) g.tickOnce();
  assert.equal(b.alive, true);
  place(a, -200, 0); place(b, 200, 0); g.bullets = [];
  send(g, a, { a: 0, b: true });
  for (let i = 0; i < 40; i++) g.tickOnce();
  assert.equal(b.hp, 100, 'bức tường giữa sân chặn hết');
});

test('súng: bấm rồi nhả ngay vẫn ra một phát, lệnh lạ thì bỏ qua', () => {
  const g = begin(table(['A', 'B']), 2);
  place(g.men[0], -200, 620); place(g.men[1], 800, -650);
  send(g, g.men[0], { b: true }); send(g, g.men[0], { b: false });
  g.tickOnce();
  assert.equal(g.shotId, 1);
  for (const bad of [{ a: NaN }, { x: 'a' }, { y: Infinity }, { x: undefined }]) send(g, g.men[0], { ...bad, b: true });
  assert.equal(g.men[0].fire, false);
  send(g, g.men[0], { x: 50, y: 0 });
  assert.equal(g.men[0].mx, 1, 'không chạy nhanh hơn luật');
});

test('súng: nhặt súng, bắn hết đạn về lại súng lục; hộp máu hồi máu', () => {
  const g = begin(table(['A', 'B']), 2);
  const [a, b] = g.men;
  place(a, 0, 620, Math.PI / 2); place(b, 800, -650);
  g.pads = [{ x: 0, y: 620, kind: 'phao', backAt: 0 }, { x: 0, y: 620, kind: 'mau', med: true, backAt: 0 }];
  a.hp = 30;
  g.tickOnce();
  assert.equal(a.gun, 'phao'); assert.equal(a.hp, 80);
  assert.ok(g.pads.every((p) => p.backAt > 0));
  a.hp = 1000; send(g, a, { b: true });
  for (let i = 0; i < 130; i++) g.tickOnce();
  assert.equal(a.gun, 'luc');
});

test('súng: chia đội không bắn trúng đồng đội, đội thắng chia hũ, tổng xu không đổi', () => {
  const room = table(['A', 'B', 'C', 'D'], 'team');
  const g = begin(room);
  assert.equal(g.men.length, 6);
  assert.deepEqual([0, 1].map((t) => g.men.filter((m) => m.team === t && m.pid).length), [2, 2]);
  const [x, y] = g.men.filter((m) => m.team === 0);
  g.men.filter((m) => m !== x && m !== y).forEach((m) => { m.alive = false; m.backAt = 1e9; });
  g.pads = [];
  place(x, -200, 620); place(y, 0, 620);
  send(g, x, { a: 0, b: true });
  for (let i = 0; i < 20; i++) g.tickOnce();
  assert.equal(y.hp, 100);
  g.score = [5, 3];
  g.phase = 'ended'; g.finish();
  assert.deepEqual(g.result.winners.length, 2);
  assert.equal(g.results[x.pid], 30);
  assert.equal(room.members.reduce((t, m) => t + m.coins, 0), 4000);
});

test('súng: hòa đội hoặc đội toàn máy thắng thì trả lại xu', () => {
  const room = table(['A'], 'team');
  const g = begin(room);
  g.score = [0, 9];
  g.phase = 'ended'; g.finish();
  assert.equal(room.coinsOf('pid-A'), 1000);
  assert.equal(g.results['pid-A'], 0);
});

test('súng: chỉ chủ phòng đổi kiểu chơi, và không đổi giữa ván', () => {
  const room = table(['A', 'B']);
  assert.throws(() => room.action('pid-B', { type: 'mode', mode: 'team' }), /chủ phòng/);
  room.action('pid-A', { type: 'mode', mode: 'team' });
  begin(room);
  assert.throws(() => room.action('pid-A', { type: 'mode', mode: 'solo' }), /chờ hết ván/);
});

test('súng: để máy tự đánh một ván thì có hạ nhau, không ai kẹt trong tường', () => {
  const room = table(['A']);
  const g = begin(room);
  room.member('pid-A').autoBot = true;
  const t0 = process.cpuUsage().user;
  for (let i = 0; i < 3600; i++) {
    g.tickOnce();
    for (const m of g.men) if (m.alive) assert.ok(Core.free(m.x, m.y, Core.R - 0.5), `kẹt ở ${m.x},${m.y}`);
  }
  const kills = g.men.reduce((t, m) => t + m.kills, 0);
  assert.ok(kills >= 10 && kills < 200, `số lần hạ ${kills}`);
  console.log('hạ', g.men.map((m) => m.kills).join(' '), 'cpu ms', (process.cpuUsage().user - t0) / 1000);
});

test('súng: snapshot trả lại số thứ tự lệnh mới nhất, số bậy thì bỏ qua', () => {
  const g = begin(table(['An']), 1);
  const m = g.men[0];
  assert.deepEqual(g.snapshot().ack, []);
  send(g, m, { x: 1, n: 4 });
  assert.deepEqual(g.snapshot().ack, [[m.i, 4]]);
  send(g, m, { x: -1, n: 'x'.repeat(999) });
  assert.deepEqual(g.snapshot().ack, [[m.i, 4]]);
  assert.equal(m.mx, -1, 'lệnh chạy vẫn nhận');
});
