'use strict';
// Cao thủ cờ tướng: hỏi nước đi từ Fairy-Stockfish chạy ở tiến trình riêng.
// Chỉ bật khi có ván, nghỉ IDLE_MS thì tắt để nhường bộ nhớ.
const path = require('path');
const { fork } = require('child_process');
const IDLE_MS = 3 * 60_000;
const GRACE_MS = 12_000; // máy chủ yếu khởi động chậm; quá hạn này thì để Đóm máy đi thay

let child = null, idle = null, reqId = 0;
const pending = new Map();

function stop(err) {
  const c = child;
  child = null;
  clearTimeout(idle);
  for (const p of pending.values()) p.reject(err || new Error('Bộ máy cờ đã tắt'));
  pending.clear();
  if (c) c.kill();
}

function warm() {
  clearTimeout(idle);
  idle = setTimeout(() => stop(), IDLE_MS);
  idle.unref();
  if (child) return child;
  const c = fork(path.join(__dirname, 'xqpro-child.js'), [], { execArgv: ['--max-old-space-size=64', '--wasm-num-compilation-tasks=1'] });
  child = c;
  c.on('message', ({ id, move }) => { const p = pending.get(id); if (p) { pending.delete(id); p.resolve(move); } });
  const fail = (e) => { if (child === c) stop(e instanceof Error ? e : new Error('Bộ máy cờ dừng đột ngột')); };
  c.on('error', fail);
  c.on('exit', fail);
  c.unref(); c.channel.unref(); // không giữ máy chủ lại khi cần tắt
  return c;
}

// [hàng, cột] của game <-> ký hiệu UCI: cột a–i từ trái, hàng 1 là đáy bên Đỏ.
const toUci = (m) => `${'abcdefghi'[m[1]]}${10 - m[0]}${'abcdefghi'[m[3]]}${10 - m[2]}`;
function fromUci(s) {
  const x = /^([a-i])(\d+)([a-i])(\d+)$/.exec(s || '');
  return x && [10 - x[2], x[1].charCodeAt(0) - 97, 10 - x[4], x[3].charCodeAt(0) - 97];
}

// history: các nước [fr,fc,tr,tc] từ đầu ván.
function askPro(history, timeMs) {
  const c = warm(), id = ++reqId;
  return new Promise((resolve, reject) => {
    const late = setTimeout(() => { if (pending.has(id)) stop(new Error('Bộ máy cờ nghĩ quá lâu')); }, timeMs + GRACE_MS);
    const done = (fn) => (v) => { clearTimeout(late); fn(v); };
    pending.set(id, { resolve: done(resolve), reject: done(reject) });
    c.send({ id, moves: history.map(toUci), timeMs }, (e) => { if (e && child === c) stop(e); });
  }).then((s) => {
    const m = fromUci(s);
    if (!m) throw new Error(`Bộ máy cờ trả về nước lạ: ${s}`);
    return m;
  });
}

module.exports = { askPro, warm, stop, toUci, fromUci };
