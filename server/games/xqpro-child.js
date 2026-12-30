'use strict';
// Tiến trình riêng chạy Fairy-Stockfish (WASM) cho cao thủ cờ tướng. Tách riêng vì thư viện này
// tự tắt cả tiến trình khi gặp lỗi, và để trả lại bộ nhớ khi không ai đấu.
const fs = require('fs');

process.on('disconnect', () => process.exit(0));
const queue = [];
let engine = null, current = null;

function next() {
  if (!engine || current || !queue.length) return;
  current = queue.shift();
  engine.postMessage(`position startpos${current.moves.length ? ` moves ${current.moves.join(' ')}` : ''}`);
  engine.postMessage(`go movetime ${current.timeMs}`);
}
process.on('message', (msg) => { queue.push(msg); next(); });

// Đưa sẵn mã WASM: bản này tự tải bằng fetch, mà fetch của Node không đọc được tệp trên máy.
const wasmBinary = fs.readFileSync(require.resolve('fairy-stockfish-nnue.wasm/stockfish.wasm'));
require('fairy-stockfish-nnue.wasm/stockfish.js')({ wasmBinary }).then((sf) => {
  sf.addMessageListener((line) => {
    if (!line.startsWith('bestmove') || !current) return;
    const { id } = current;
    current = null;
    process.send({ id, move: line.split(' ')[1] });
    next();
  });
  for (const [k, v] of [['Threads', 1], ['Hash', 16], ['UCI_Variant', 'xiangqi'], ['Use NNUE', false]]) sf.postMessage(`setoption name ${k} value ${v}`);
  engine = sf;
  next();
});
