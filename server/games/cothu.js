'use strict';
// Cờ thú: luật ở cothurules.js, máy ở cothuengine.js; đồng hồ, đi lại, cầu hòa, tỷ số dùng chung với cờ tướng.
const { Xiangqi } = require('./xiangqi');
const rules = require('./cothurules');
const { think } = require('./cothuengine');

class CoThu extends Xiangqi {
  static meta = { id: 'cothu', name: 'Cờ Thú', minPlayers: 2, maxPlayers: 2, bots: true, icon: '🐯' };
  static engine = 'cothu';
  static rules = rules;

  start() {
    super.start();
    this.keys = [rules.keyOf(this.board, this.turn)]; // các thế đã qua, để xử hòa khi lặp lại
  }

  judge(pid) {
    const [, , tr, tc] = this.last, me = this.room.nameOf(pid);
    if (rules.denOf(tr, tc)) return this.finish(pid, `${me} đưa ${rules.NAME[this.board[tr][tc].t]} vào hang, thắng ván!`);
    if (!this.board.some((row) => row.some((p) => p && p.c === this.turn))) return this.finish(pid, `${me} ăn hết quân, thắng ván!`);
    if (this.legal.length === 0) return this.finish(pid, `${me} vây hết nước, thắng ván!`);
    const key = rules.keyOf(this.board, this.turn);
    this.keys.push(key);
    if (this.keys.filter((k) => k === key).length >= 3) return this.finish(null, 'Hòa cờ (một thế cờ lặp lại 3 lần)');
    if (this.history.length >= 300) return this.finish(null, 'Hòa cờ (quá 300 nước)');
  }

  takeBack(col) {
    super.takeBack(col);
    this.keys.length = this.history.length + 1;
  }

  botOpts() { return { level: this.level, seen: this.keys }; }

  botActionSync(pid, opts = {}) {
    const r = think(this.board, this.turn, { ...this.botOpts(), ...opts });
    return r && { type: 'move', fr: r.move[0], fc: r.move[1], tr: r.move[2], tc: r.move[3] };
  }

  view(pid) { return { ...super.view(pid), rows: rules.ROWS, cols: rules.COLS }; }
}

module.exports = { CoThu };
