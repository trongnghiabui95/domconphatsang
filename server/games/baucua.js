'use strict';
const FACES = ['nai', 'bau', 'ga', 'ca', 'cua', 'tom'];
const FACE_NAMES = { nai: 'Nai', bau: 'Bầu', ga: 'Gà', ca: 'Cá', cua: 'Cua', tom: 'Tôm' };
const CHIPS = [10, 50, 100, 500];

class BauCua {
  static meta = { id: 'baucua', name: 'Bầu Cua Tôm Cá', minPlayers: 1, maxPlayers: 8, bots: false, icon: '🦀' };
  constructor(room, rnd = Math.random) { this.room = room; this.rnd = rnd; this.phase = 'waiting'; this.history = []; }

  start() {
    this.phase = 'betting';
    this.bets = {}; // pid -> {face: amount}
    this.dice = null;
    this.results = null;
    this.round = (this.round || 0) + 1;
  }

  totalBet(pid) { return Object.values(this.bets[pid] || {}).reduce((a, b) => a + b, 0); }

  handle(pid, a) {
    if (!this.room.isSeated(pid)) throw new Error('Bạn đang xem, không phải người chơi');
    if (a.type === 'bet') {
      if (this.phase !== 'betting') throw new Error('Đã hết giờ đặt cược');
      if (!FACES.includes(a.face)) throw new Error('Ô cược không hợp lệ');
      const amt = Number(a.amount);
      if (!CHIPS.includes(amt)) throw new Error('Mệnh giá không hợp lệ');
      if (this.totalBet(pid) + amt > this.room.coinsOf(pid)) throw new Error('Không đủ xu lì xì');
      this.bets[pid] = this.bets[pid] || {};
      this.bets[pid][a.face] = (this.bets[pid][a.face] || 0) + amt;
      return;
    }
    if (a.type === 'clear') {
      if (this.phase !== 'betting') throw new Error('Đã hết giờ đặt cược');
      delete this.bets[pid];
      return;
    }
    if (a.type === 'roll') {
      if (this.phase !== 'betting') throw new Error('Đang lắc rồi');
      if (pid !== this.room.hostId) throw new Error('Chỉ chủ phòng (nhà cái) được mở bát');
      if (!Object.keys(this.bets).length) throw new Error('Chưa ai đặt cược');
      return this.roll();
    }
    throw new Error('Hành động không hợp lệ');
  }

  roll() {
    this.dice = [0, 1, 2].map(() => FACES[Math.floor(this.rnd() * 6)]);
    this.results = {};
    for (const [pid, bets] of Object.entries(this.bets)) {
      let net = 0;
      for (const [face, amt] of Object.entries(bets)) {
        const hits = this.dice.filter((d) => d === face).length;
        net += hits ? amt * hits : -amt;
      }
      this.results[pid] = net;
      this.room.addCoins(pid, net);
    }
    this.history.unshift(this.dice);
    this.history = this.history.slice(0, 10);
    this.phase = 'ended';
    this.room.log(`Mở bát: ${this.dice.map((d) => FACE_NAMES[d]).join(' – ')}`);
  }

  view() {
    return {
      phase: this.phase, faces: FACES, faceNames: FACE_NAMES, chips: CHIPS,
      bets: this.bets || {}, dice: this.dice, results: this.results, history: this.history, round: this.round,
    };
  }
}

module.exports = { BauCua, FACES };
