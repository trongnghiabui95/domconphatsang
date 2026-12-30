'use strict';
// Luồng riêng để Đóm máy suy nghĩ cờ tướng, cờ thú mà không làm chậm các bàn khác.
const { parentPort } = require('worker_threads');
const ENGINES = { xq: require('./xqengine'), cothu: require('./cothuengine') };

parentPort.on('message', ({ id, engine, board, turn, opts }) => {
  let res = null, error = null;
  try { res = ENGINES[engine].think(board, turn, opts); } catch (e) { error = e.message; }
  parentPort.postMessage({ id, res, error });
});
