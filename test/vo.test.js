'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Room } = require('../server/rooms');
const Core = require('../public/js/vo-core');

function begin(names, heroes = [], fight = true) {
  const room = new Room('1234', 'vo', () => {});
  names.forEach((n, i) => { room.join(`pid-${n}`, n, '✨'); if (heroes[i]) room.action(`pid-${n}`, { type: 'pick', hero: heroes[i] }); });
  room.start(room.hostId);
  const g = room.game;
  g.dispose(); // dừng đồng hồ thật để tự bấm từng nhịp
  if (fight) { g.stage = 'fight'; g.left = Core.ROUND; }
  return g;
}
const send = (g, m, o) => g.steer(m.pid, { x: 0, y: 0, b: false, ...o });
const run = (g, n) => { for (let i = 0; i < n; i++) g.tickOnce(); };
const near = (g, d = 70) => { g.men[0].x = -d / 2; g.men[1].x = d / 2; };

test('võ đài: đấm trúng mất máu, giữ thủ thì gần như không, đứng xa thì hụt', () => {
  const g = begin(['A', 'B'], ['lua', 'lua']), [a, b] = g.men;
  near(g); send(g, a, { b: 'p' }); run(g, 5);
  assert.equal(Math.ceil(b.hp), 95); assert.ok(a.en > 25);
  b.hp = 100; run(g, 10); near(g); send(g, b, { y: 1 }); run(g, 2);
  assert.equal(b.st, 'guard');
  send(g, a, { b: 'k' }); run(g, 7);
  assert.ok(b.hp > 98); assert.ok(b.guard < 100);
  run(g, 10); near(g, 300); send(g, b, {}); send(g, a, { b: 'k' }); b.hp = 100; run(g, 10);
  assert.equal(b.hp, 100);
});

test('võ đài: ba cú đấm liền thành chuỗi, cú thứ ba hất ngã', () => {
  const g = begin(['A', 'B'], ['lua', 'lua']), [a, b] = g.men;
  near(g);
  const seen = new Set();
  for (let i = 0; i < 16; i++) { send(g, a, { b: 'p' }); g.tickOnce(); seen.add(a.st); if (b.st === 'down') break; }
  assert.ok(seen.has('p2') && seen.has('p3')); assert.equal(b.st, 'down'); assert.ok(b.inv > 0);
  const hp = b.hp; send(g, a, { b: 'k' }); run(g, 8);
  assert.equal(b.hp, hp, 'đang ngã thì không bị đánh tiếp');
});

test('võ đài: đỡ mãi thì vỡ thủ', () => {
  const g = begin(['A', 'B'], ['lua', 'lua']), [a, b] = g.men;
  let broke = false;
  g.room.stream = (_e, d) => { if ((d.hit || []).some((h) => h[5] === 2)) broke = true; };
  for (let i = 0; i < 100 && !broke; i++) { if (a.lock <= 0) near(g); send(g, b, { y: 1 }); send(g, a, { b: 'k' }); g.tickOnce(); }
  assert.ok(broke); assert.ok(b.lock > 10);
});

for (const h of Object.keys(Core.HEROES)) {
  test(`võ đài: tuyệt chiêu của ${Core.HEROES[h].name} trúng và tốn nội lực`, () => {
    const g = begin(['A', 'B'], [h, 'lua']), [a, b] = g.men;
    near(g, h === 'lua' ? 300 : h === 'ninja' ? 200 : 80);
    a.en = 49; send(g, a, { b: 's' }); run(g, 8);
    assert.equal(b.hp, 100, 'chưa đủ nội lực'); 
    a.en = 60; send(g, a, { b: 's' }); g.tickOnce();
    assert.ok(a.en < 20); run(g, 24);
    assert.ok(b.hp < 90, `máu còn ${b.hp}`);
    assert.ok(Math.abs(a.x) <= Core.HALF);
  });
}

test('võ đài: nhảy qua được cầu lửa, hai cầu lửa gặp nhau thì tan', () => {
  const g = begin(['A', 'B'], ['lua', 'lua']), [a, b] = g.men;
  near(g, 320); a.en = 100; send(g, a, { b: 's' }); run(g, 9); send(g, b, { y: -1 }); run(g, 12);
  assert.equal(b.hp, 100);
  send(g, b, {}); run(g, 20); near(g, 400); a.en = b.en = 60;
  send(g, a, { b: 's' }); send(g, b, { b: 's' }); run(g, 30);
  assert.equal(a.hp, 100); assert.equal(b.hp, 100);
});

test('võ đài: thắng hai hiệp là xong trận, ăn hũ, tổng xu không đổi', () => {
  const g = begin(['A', 'B'], ['lua', 'vat']), [, b] = g.men;
  for (let r = 0; r < 2; r++) {
    g.stage = 'fight'; g.left = 10; b.hp = 0; g.tickOnce();
    assert.equal(g.stage, 'over'); assert.equal(g.wins[0], r + 1);
    run(g, 56);
  }
  assert.equal(g.round, 2); assert.ok(g.endAt <= Date.now());
  g.finish();
  assert.equal(g.winner, 'pid-A'); assert.equal(g.results['pid-A'], 30); assert.equal(g.results['pid-B'], -30);
  assert.equal(g.room.members.reduce((t, m) => t + m.coins, 0), 2000);
});

test('võ đài: hết giờ thì ai nhiều máu hơn thắng hiệp, bằng nhau thì hòa hiệp', () => {
  const g = begin(['A', 'B']), [a, b] = g.men;
  g.left = 1; a.hp = 40; b.hp = 60; g.tickOnce(); assert.deepEqual(g.wins, [0, 1]);
  run(g, 56); g.stage = 'fight'; g.left = 1; g.tickOnce(); assert.deepEqual(g.wins, [0, 1]);
});

test('võ đài: người tới sau thay máy và đấu lại từ đầu; đủ hai người thì không chen được', () => {
  const g = begin(['A']);
  assert.equal(g.men[1].pid, null);
  g.wins = [1, 1]; g.room.join('pid-B', 'B', '✨');
  g.room.action('pid-B', { type: 'pick', hero: 'ninja' });
  g.room.action('pid-B', { type: 'enter' });
  assert.equal(g.men[1].pid, 'pid-B'); assert.equal(g.men[1].hero, 'ninja'); assert.deepEqual(g.wins, [0, 0]); assert.equal(g.pot, 60);
  g.room.join('pid-C', 'C', '✨');
  assert.throws(() => g.room.action('pid-C', { type: 'enter' }), /đủ hai người/);
  assert.throws(() => g.room.action('pid-A', { type: 'pick', hero: 'vat' }), /Đang đấu/);
  assert.throws(() => g.room.action('pid-C', { type: 'pick', hero: 'constructor' }), /Không có/);
});

test('võ đài: thua máy thì được trả lại xu', () => {
  const g = begin(['A']); g.wins = [0, 2]; g.finish();
  assert.equal(g.room.coinsOf('pid-A'), 1000);
});

test('võ đài: máy đấu máy nhiều trận, luôn có kết quả, bốn võ sĩ không quá lệch', () => {
  const K = Object.keys(Core.HEROES), win = Object.fromEntries(K.map((k) => [k, 0])), secs = []; let ko = 0, n = 0;
  for (const p of K) for (const q of K) if (p !== q) for (let r = 0; r < 6; r++) {
    const g = begin(['A', 'B'], [p, q], false);
    for (const m of g.room.members) m.autoBot = true;
    g.endAt = Infinity;
    let was = 'intro', from = 0;
    for (let i = 0; i < 6000 && g.endAt === Infinity; i++) {
      g.tickOnce();
      if (g.stage !== was) { if (g.stage === 'fight') from = i; if (g.stage === 'over') { secs.push((i - from) / 20); n++; if (g.how === 'ko') ko++; } was = g.stage; }
      for (const m of g.men) assert.ok(Math.abs(m.x) <= Core.HALF + 0.01 && m.y <= 0 && Number.isFinite(m.hp));
    }
    assert.notEqual(g.endAt, Infinity);
    if (g.wins[0] !== g.wins[1]) win[g.wins[0] > g.wins[1] ? p : q] += 1;
  }
  secs.sort((a, b) => a - b);
  console.log('thắng', JSON.stringify(win), 'trên 36; hiệp dài', secs[secs.length >> 1], 's; hạ gục', Math.round(ko / n * 100) + '%');
  for (const k of K) assert.ok(win[k] >= 5 && win[k] <= 31, `${k} thắng ${win[k]}`);
});
