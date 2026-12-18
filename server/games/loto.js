'use strict';
// Lô tô: vé 9 hàng x 9 cột, mỗi hàng 5 số; cột c chứa số thuộc khoảng 1-9, 10-19, ..., 80-90.
// Nhà cái (máy) hô số kèm câu vè. Ai đủ 5 số trên một hàng thì hô "Kinh!" để ăn cả hũ.
const TICKET = 50;
const CALL_MS = Number(process.env.LOTO_CALL_MS) || 4500;

const colRange = (c) => (c === 0 ? [1, 9] : c === 8 ? [80, 90] : [c * 10, c * 10 + 9]);

function makeTicket(rnd = Math.random) {
  // Mỗi cột cần đủ số cho các hàng chọn nó; xếp tăng dần từ trên xuống.
  for (;;) {
    const rows = [];
    const colCount = Array(9).fill(0);
    for (let r = 0; r < 9; r++) {
      const cols = [...Array(9).keys()].sort(() => rnd() - 0.5).slice(0, 5).sort((a, b) => a - b);
      cols.forEach((c) => colCount[c]++);
      rows.push(cols);
    }
    if (colCount.some((n, c) => n > colRange(c)[1] - colRange(c)[0] + 1)) continue;
    const grid = Array.from({ length: 9 }, () => Array(9).fill(0));
    for (let c = 0; c < 9; c++) {
      const [lo, hi] = colRange(c);
      const pool = [];
      for (let v = lo; v <= hi; v++) pool.push(v);
      pool.sort(() => rnd() - 0.5);
      const nums = pool.slice(0, colCount[c]).sort((a, b) => a - b);
      let k = 0;
      for (let r = 0; r < 9; r++) if (rows[r].includes(c)) grid[r][c] = nums[k++];
    }
    return grid;
  }
}

// Câu vè tự sáng tác, chèn số vào.
const RHYMES = [
  'Tết này Đom Đóm lên đèn, con số mấy đây? Số {n}!',
  'Bánh chưng xanh, dưa hành đỏ, ra con số {n}!',
  'Mai vàng nở rộ trước sân, hên xui may rủi, số {n}!',
  'Lì xì đỏ thắm trên tay, chúc nhau phát lộc, số {n}!',
  'Pháo hoa nổ sáng trời đêm, ai mà có số {n}?',
  'Đom Đóm bay qua bờ ao, đem theo con số {n}!',
  'Ong vàng bay tới bay lui, đậu ngay con số {n}!',
  'Nhìn lên bầu trời đầy sao, tinh tú gọi số {n}!',
  'Xuân sang cả xóm rộn ràng, hô to con số {n}!',
  'Mứt gừng cay cay, mứt dừa ngọt ngọt, ra số {n}!',
  'Hạt dưa cắn tách tách, ai chờ số {n}?',
  'Năm Mùi dê nhỏ chạy tung tăng, mang về số {n}!',
  'Câu đối đỏ dán cửa nhà, năm nay may mắn, số {n}!',
  'Ngồi im mà dò cho kỹ, nhà cái kêu số {n}!',
  'Gió xuân thổi nhẹ qua hiên, đem về con số {n}!',
];
const SPECIAL = {
  1: 'Mùng một Tết, đứng đầu bảng: số 1!',
  2: 'Mùng hai Tết về nhà ngoại: số 2!',
  3: 'Mùng ba Tết thăm thầy: số 3!',
  7: 'Bảy sắc cầu vồng sau mưa: số 7!',
  9: 'Chín nhớ mười mong, số 9!',
  10: 'Mười điểm cho bàn nào kinh trước: số 10!',
  27: 'Năm hai không hai bảy, Tết Đinh Mùi: số 27!',
  36: 'Ba sáu phố phường Hà Nội: số 36!',
  45: 'Bốn lăm năm mới lại về: số 45!',
  49: 'Bốn chín chưa qua, năm ba đã tới: số 49!',
  68: 'Sáu tám, lộc phát quanh năm: số 68!',
  79: 'Bảy chín, thần tài ghé thăm: số 79!',
  86: 'Tám sáu, phát lộc phát lộc: số 86!',
  88: 'Tám tám, phát phát, giàu to: số 88!',
  90: 'Chín mươi, số cuối cùng nè: số 90!',
};
function rhyme(n, rnd = Math.random) {
  if (SPECIAL[n]) return SPECIAL[n];
  return RHYMES[Math.floor(rnd() * RHYMES.length)].replace('{n}', n);
}

class Loto {
  static meta = { id: 'loto', name: 'Lô Tô', minPlayers: 1, maxPlayers: 12, bots: true, icon: '🎱' };
  constructor(room, rnd = Math.random) { this.room = room; this.rnd = rnd; this.phase = 'waiting'; }

  start() {
    this.players = this.room.seats().map((p) => p.id).filter((p) => this.room.coinsOf(p) >= TICKET);
    if (!this.players.length) throw new Error(`Cần ít nhất ${TICKET} xu để mua vé`);
    this.tickets = {};
    this.looks = {};
    this.pot = 0;
    const off = Math.floor(this.rnd() * 8);
    this.players.forEach((p, i) => {
      this.looks[p] = { color: (off + i) % 8, serial: String(1000 + Math.floor(this.rnd() * 9000)) };
    });
    for (const p of this.players) {
      this.tickets[p] = makeTicket(this.rnd);
      this.room.addCoins(p, -TICKET);
      this.pot += TICKET;
    }
    this.bag = [...Array(90).keys()].map((i) => i + 1).sort(() => this.rnd() - 0.5);
    this.called = [];
    this.lastCall = null;
    this.winner = null;
    this.result = null;
    this.phase = 'playing';
    this.room.log(`Bán ${this.players.length} vé, hũ có ${this.pot} xu. Bắt đầu hô số!`);
  }

  tickDelay() { return this.phase === 'playing' ? (this.called.length ? CALL_MS : 1500) : 0; }

  tick() {
    if (this.phase !== 'playing') return;
    // Đóm máy dò số: đủ hàng thì kinh luôn.
    for (const p of this.players) {
      const m = this.room.member(p);
      if (m && (m.isBot || m.autoBot) && this.winRow(p) >= 0) return this.kinh(p);
    }
    if (!this.bag.length) {
      this.phase = 'ended';
      for (const p of this.players) this.room.addCoins(p, Math.floor(this.pot / this.players.length));
      this.result = { none: true };
      this.room.log('Hết số mà chưa ai kinh, trả lại tiền vé');
      return;
    }
    const n = this.bag.pop();
    this.called.push(n);
    this.lastCall = { n, text: rhyme(n, this.rnd), t: Date.now() };
  }

  winRow(p) {
    const set = new Set(this.called);
    return this.tickets[p].findIndex((row) => row.filter((v) => v).every((v) => set.has(v)));
  }

  kinh(p) {
    const row = this.winRow(p);
    if (row < 0) throw new Error('Chưa đủ hàng đâu, dò lại đi!');
    this.phase = 'ended';
    this.winner = p;
    this.room.addCoins(p, this.pot);
    this.result = { winner: p, row, pot: this.pot, nums: this.tickets[p][row].filter((v) => v) };
    this.room.log(`${this.room.nameOf(p)} KINH! Ăn trọn hũ ${this.pot} xu 🎉`);
  }

  handle(pid, a) {
    if (this.phase !== 'playing') throw new Error('Ván chưa bắt đầu');
    if (!this.players.includes(pid)) throw new Error('Bạn không có vé ván này');
    if (a.type === 'kinh') return this.kinh(pid);
    throw new Error('Hành động không hợp lệ');
  }

  view(pid) {
    return {
      phase: this.phase, players: this.players || [], pot: this.pot || 0, ticketPrice: TICKET,
      ticket: this.tickets && this.tickets[pid] ? this.tickets[pid] : null,
      look: this.looks && this.looks[pid] ? this.looks[pid] : null,
      called: this.called || [], lastCall: this.lastCall, winner: this.winner, result: this.result,
      results: this.result && this.result.winner ? { [this.result.winner]: this.result.pot } : null,
      winTicket: this.result && this.result.winner ? this.tickets[this.result.winner] : null,
      winLook: this.result && this.result.winner ? this.looks[this.result.winner] : null,
    };
  }
}

module.exports = { Loto, makeTicket, rhyme };
