'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { io: connect } = require('socket.io-client');
const { createServer, pidOf } = require('../server');
const { Room } = require('../server/rooms');

function table() {
  const room = new Room('1234', 'caro', () => {});
  for (const n of ['An', 'Binh']) room.join(`pid-${n}`, n, '✨');
  room.chat = [];
  room.pushChat({ pid: 'pid-An', name: 'An', text: 'á à' });
  return room;
}

test('chat: mỗi người một cảm xúc, bấm lại thì gỡ, bấm cái khác thì đổi', () => {
  const room = table(), msg = room.chat[0];
  room.feel('pid-An', msg.id, '😂'); room.feel('pid-Binh', msg.id, '😂');
  assert.equal(msg.feels.length, 2);
  room.feel('pid-Binh', msg.id, '❤️');
  assert.deepEqual(msg.feels.map((f) => [f.name, f.emoji]), [['An', '😂'], ['Binh', '❤️']]);
  room.feel('pid-Binh', msg.id, '❤️'); room.feel('pid-An', msg.id, '😂');
  assert.equal('feels' in msg, false);
  assert.throws(() => room.feel('pid-An', msg.id, '<b>'), /Không có/);
  assert.throws(() => room.feel('pid-An', 999, '😂'), /trôi mất/);
  assert.throws(() => room.feel('la', msg.id, '😂'), /Không ở trong phòng/);
});

test('chat: trả lời kèm trích dẫn, tin gốc trôi mất vẫn còn trích; trả lời tin lạ thì gửi như thường', () => {
  const room = table(), src = room.chat[0];
  src.text = 'x'.repeat(200);
  room.pushChat({ pid: 'pid-Binh', name: 'Binh', text: 'ừ' }, src.id);
  const rep = room.chat[1];
  assert.equal(rep.to.name, 'An'); assert.equal(rep.to.pid, 'pid-An'); assert.equal(rep.to.text.length, 80);
  for (let i = 0; i < 59; i++) room.log('.');
  assert.equal(room.chat.includes(src), false); assert.equal(rep.to.id, src.id);
  for (const bad of [src.id, 'a', null, {}]) { room.pushChat({ text: 'b' }, bad); assert.equal(room.chat.at(-1).to, undefined); }
  assert.equal(new Set(room.chat.map((c) => c.id)).size, room.chat.length);
});

test('chat: thả cảm xúc và trả lời qua mạng, cả phòng cùng thấy', async () => {
  const { server, rooms } = createServer();
  await new Promise((r) => server.listen(0, r));
  const cl = (key) => { const s = connect(`http://localhost:${server.address().port}`, { auth: { key }, transports: ['websocket'], forceNew: true }); s.on('state', (v) => { s.last = v; }); s.call = (ev, p = {}) => new Promise((res) => s.emit(ev, p, res)); return s; };
  const a = cl('chat-key-an-000001'), b = cl('chat-key-binh-0002');
  try {
    const { code } = await a.call('create', { gameId: 'caro', name: 'An' });
    await b.call('join', { code, name: 'Bình' });
    await a.call('chat', { text: 'gì kỳ z' });
    const id = a.last.chat.at(-1).id;
    assert.ok((await b.call('feel', { id, emoji: '😂' })).ok);
    assert.ok((await b.call('sticker', { id: 'non', re: id })).ok);
    await a.call('chat', { text: 'hi' });
    const chat = a.last.chat, msg = chat.find((c) => c.id === id);
    assert.deepEqual(msg.feels, [{ pid: pidOf('chat-key-binh-0002'), name: 'Bình', emoji: '😂' }]);
    assert.equal(chat.find((c) => c.sticker).to.text, 'gì kỳ z');
    assert.equal((await b.call('feel', { id, emoji: 'xx' })).ok, false);
  } finally {
    a.close(); b.close();
    for (const r of rooms.values()) r.dispose();
    await new Promise((r) => server.close(r));
  }
});

test('chat: mỗi người một màu, đổi được, không trùng người trong phòng, vào lại vẫn màu cũ', () => {
  const room = new Room('1234', 'caro', () => {});
  const ids = Array.from({ length: 12 }, (_, i) => `p${i}`);
  ids.forEach((p) => room.join(p, p, ''));
  const all = () => ids.map((p) => room.colors.get(p));
  assert.equal(new Set(all()).size, 12);
  room.leave('p3'); room.leave('p5');
  const was = room.colors.get('p0');
  room.changeColor('p0');
  assert.notEqual(room.colors.get('p0'), was);
  assert.equal(new Set(room.members.map((m) => room.colors.get(m.id))).size, 10);
  room.join('p5', 'p5', '');
  assert.equal(new Set(room.members.map((m) => room.colors.get(m.id))).size, 11);
  room.leave('p7'); const keep = room.colors.get('p7'); room.join('p7', 'p7', '');
  assert.equal(room.colors.get('p7'), keep);
  assert.equal(room.viewFor('p1').colors.p7, keep);
});
