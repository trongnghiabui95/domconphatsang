'use strict';
// Luồng riêng để Đóm máy suy nghĩ cờ tướng mà không làm chậm các bàn khác.
const { parentPort } = require('worker_threads');
const { think } = require('./xqengine');

parentPort.on('message', ({ id, board, turn, opts }) => {
  let res = null, error = null;
  try { res = think(board, turn, opts); } catch (e) { error = e.message; }
  parentPort.postMessage({ id, res, error });
});
