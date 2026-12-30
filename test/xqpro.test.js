'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { io: connect } = require('socket.io-client');
const { createServer, pidOf, MASTER } = require('../server');
const { Room } = require('../server/rooms');
const { askPro, stop, toUci, fromUci } = require('../server/games/xqpro');

Room.BOT_DELAY = 5;
const until = async (fn, ms = 20_000) => { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) throw new Error('chờ quá lâu'); await new Promise((r) => setTimeout(r, 20)); } };

test('cao thủ: đổi ký hiệu nước đi qua lại đúng', () => {
  assert.equal(toUci([7, 7, 7, 4]), 'h3e3');
  assert.equal(toUci([9, 0, 0, 8]), 'a1i10');
  assert.deepEqual(fromUci('a1i10'), [9, 0, 0, 8]);
  assert.equal(fromUci('(none)'), null);
});

test('bàn cao thủ: chờ sẵn, khách vào là đấu được, máy đi nước hợp lệ, bộ máy hỏng vẫn đi tiếp', async () => {
  const { server, io, rooms } = createServer({ master: true });
  await new Promise((r) => server.listen(0, r));
  const key = 'test-key-khach-0123456789';
  const s = connect(`http://localhost:${server.address().port}`, { auth: { key }, transports: ['websocket'], forceNew: true });
  const call = (ev, p = {}) => new Promise((res) => s.emit(ev, p, res));
  try {
    const list = await new Promise((res) => s.once('rooms', res));
    assert.deepEqual(list.map((r) => [r.code, r.names[0], r.canSit]), [[MASTER.code, MASTER.name, true]]);
    const r = await call('join', { code: MASTER.code, name: 'Khách', rid: 'phien-cu' });
    assert.ok(r.ok, r.error);
    const room = rooms.get(MASTER.code), me = pidOf(key);
    assert.equal(room.hostId, me);
    assert.equal((await call('kick', { pid: room.masterId })).ok, false, 'không mời cao thủ ra được');
    assert.equal((await call('action', { type: 'level', level: 'de' })).ok, false);
    assert.ok((await call('action', { type: 'clock', minutes: 5 })).ok);
    assert.ok((await call('start')).ok);
    const g = room.game;
    assert.equal(g.turnPlayer(), room.masterId);
    await until(() => g.history.length === 1);
    const mv = () => { const [fr, fc, tr, tc] = g.legal[0]; return call('action', { type: 'move', fr, fc, tr, tc }); };
    assert.ok((await mv()).ok);
    stop(new Error('giả lỗi')); // tắt bộ máy giữa lúc nghĩ hoặc trước khi nghĩ: ván không được đứng
    await until(() => g.history.length === 3);
    assert.ok((await call('action', { type: 'resign' })).ok);
    assert.equal(g.winner, room.masterId);
  } finally { s.close(); io.close(); server.close(); stop(); }
});

test('cao thủ: thấy nước chiếu bí trong một nước', async () => {
  const line = [[7, 1, 4, 1], [2, 1, 2, 4], [7, 7, 7, 4], [2, 4, 6, 4], [7, 4, 3, 4], [0, 0, 2, 0]];
  try { assert.deepEqual(await askPro(line, 500), [4, 1, 4, 4]); } finally { stop(); }
});
