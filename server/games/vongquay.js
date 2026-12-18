'use strict';
// Vòng Quay Ô Chữ: quay vòng may mắn, đoán chữ cái để mở ô chữ về Tết, J97 và hội Đóm Con.
const ENTRY = 30;
const ROUNDS = 3;
const SOLVE_BONUS = 500;
const LIXI = 300;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
// Thứ tự chữ hay gặp trong tiếng Việt (bỏ dấu), Đóm máy đoán theo thứ tự này.
const FREQ = 'NHAOITGCEMUDLYVSKBRXPQFJWZ'.split('');
// Ô vòng quay theo chiều kim đồng hồ, bắt đầu từ đỉnh.
const WHEEL = [100, 300, 'mat', 200, 500, 'x2', 400, 150, 'pha', 600, 250, 'them', 800, 350, 'lixi', 1000];

const { PUZZLES } = require('./quizdata');
const { pickFresh } = require('./tracnghiem');
// Gom chủ đề ô chữ thành nhóm lớn để chủ bàn chọn.
const GROUPS = [
  ['Nhạc & phim', /Bài hát mùa xuân|Phim|Chương trình/], ['Jack & Đóm', /Jack|Câu nói vui|sân chơi|Hội|Đom đóm/],
  ['Tết', /Tết|Năm âm lịch|Lời chúc|Câu đối|Hoa ngày/], ['Ẩm thực', /Ẩm thực/], ['Địa danh', /Địa danh|Biệt danh/],
  ['Truyện & văn học', /Truyện|Văn học/], ['Văn phòng', /văn phòng/i], ['Con giáp & thành ngữ', /Con giáp|Thành ngữ/],
];
const groupOf = (cat) => (GROUPS.find(([, re]) => re.test(cat)) || ['Khác'])[0];
const TOPICS = GROUPS.map((g) => g[0]);

const strip = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, (c) => (c === 'đ' ? 'd' : 'D')).toUpperCase();
const isLetter = (ch) => /[A-Z]/.test(strip(ch));
const norm = (s) => strip(String(s || '')).replace(/[^A-Z0-9]/g, '');

class VongQuay {
  static meta = { id: 'vongquay', name: 'Vòng Quay Ô Chữ', minPlayers: 1, maxPlayers: 4, bots: true, icon: '🎡' };
  constructor(room, rnd = Math.random) { this.room = room; this.rnd = rnd; this.phase = 'waiting'; this.topics = []; this.used = new Set(); }

  start() {
    this.players = this.room.seats().map((p) => p.id).filter((p) => this.room.coinsOf(p) >= ENTRY);
    if (!this.players.length) throw new Error(`Cần ít nhất ${ENTRY} xu để vào chơi`);
    this.pot = 0;
    for (const p of this.players) { this.room.addCoins(p, -ENTRY); this.pot += ENTRY; }
    this.total = Object.fromEntries(this.players.map((p) => [p, 0]));
    const pool = PUZZLES.map((x, i) => i).filter((i) => !this.topics.length || this.topics.includes(groupOf(PUZZLES[i][0])));
    this.rounds = Math.min(ROUNDS, pool.length);
    this.queue = pickFresh(pool, this.rounds, this.used, this.rnd);
    this.round = 0;
    this.turn = Math.floor(this.rnd() * this.players.length);
    this.result = null; this.results = null; this.winner = null;
    this.phase = 'playing';
    this.newRound();
    this.room.log(`Vòng quay khởi động! ${this.players.length} người, hũ ${this.pot} xu, ${this.rounds} ô chữ${this.topics.length ? ` (${this.topics.join(', ')})` : ''}.`);
  }

  newRound() {
    const [cat, text, hint] = PUZZLES[this.queue[this.round]];
    this.puzzle = { cat, text, hint };
    this.guessed = [];
    this.rs = Object.fromEntries(this.players.map((p) => [p, 0]));
    this.extra = Object.fromEntries(this.players.map((p) => [p, 0]));
    this.stage = 'spin';
    this.value = null;
    this.spin = null;
    this.roundResult = null;
    this.event = { text: `Ô chữ ${this.round + 1}/${this.rounds}: ${cat} (${norm(text).length} chữ cái)`, t: Date.now() };
  }

  turnPlayer() { return this.phase === 'playing' && this.stage !== 'solved' ? this.players[this.turn] : null; }
  botPace() { return this.stage === 'guess' ? 3.2 : 1; }
  tickDelay() { return this.phase === 'playing' && this.stage === 'solved' ? 5500 : 0; }

  tick() {
    if (this.phase !== 'playing' || this.stage !== 'solved') return;
    this.round += 1;
    if (this.round >= this.rounds) return this.finish();
    this.newRound();
  }

  say(text) { this.event = { text, t: Date.now() }; }
  next() {
    this.turn = (this.turn + 1) % this.players.length;
    this.stage = 'spin'; this.value = null;
  }
  hidden() {
    const g = new Set(this.guessed);
    // Chỉ chữ cái mới phải đoán; chữ số (vd. J97) lộ sẵn.
    return [...new Set(norm(this.puzzle.text).split(''))].filter((c) => /[A-Z]/.test(c) && !g.has(c));
  }

  handle(pid, a) {
    if (a.type === 'topics') return this.setTopics(pid, a.topics);
    if (this.phase !== 'playing') throw new Error('Ván chưa bắt đầu');
    if (this.turnPlayer() !== pid) throw new Error('Chưa tới lượt bạn');
    const name = this.room.nameOf(pid);
    if (a.type === 'spin') {
      if (this.stage !== 'spin') throw new Error('Đã quay rồi, đoán chữ đi');
      const idx = Math.floor(this.rnd() * WHEEL.length);
      const seg = WHEEL[idx];
      this.spin = { idx, t: Date.now(), by: pid };
      if (typeof seg === 'number') { this.stage = 'guess'; this.value = seg; this.say(`${name} quay vào ô ${seg} điểm, mời đoán chữ!`); }
      else if (seg === 'x2') { this.stage = 'guess'; this.value = 'x2'; this.say(`${name} quay vào ô Nhân đôi! Đoán đúng là điểm gấp đôi`); }
      else if (seg === 'mat') { this.say(`${name} quay vào ô Mất lượt 😅`); this.next(); }
      else if (seg === 'pha') { this.rs[pid] = 0; this.say(`${name} quay vào ô Tắt đèn, mất sạch điểm vòng này 😭`); this.next(); }
      else if (seg === 'them') { this.extra[pid] += 1; this.say(`${name} được thêm một lượt dự phòng ✨, quay tiếp`); }
      else if (seg === 'lixi') { this.rs[pid] += LIXI; this.say(`${name} nhận lì xì ${LIXI} điểm 🧧, quay tiếp`); }
      return;
    }
    if (a.type === 'guess') {
      if (this.stage !== 'guess') throw new Error('Quay vòng trước đã');
      const L = strip(String(a.letter || '')).slice(0, 1);
      if (!ALPHABET.includes(L)) throw new Error('Chữ cái không hợp lệ');
      if (this.guessed.includes(L)) throw new Error('Chữ này đoán rồi');
      this.guessed.push(L);
      const count = norm(this.puzzle.text).split('').filter((c) => c === L).length;
      if (count) {
        let gain;
        if (this.value === 'x2') { gain = Math.max(this.rs[pid], 200); this.rs[pid] += gain; }
        else { gain = this.value * count; this.rs[pid] += gain; }
        this.say(`${name} đoán chữ ${L}: có ${count} chữ, +${gain} điểm 🎉`);
        this.stage = 'spin'; this.value = null;
        if (!this.hidden().length) this.solved(pid);
      } else if (this.extra[pid] > 0) {
        this.extra[pid] -= 1;
        this.say(`${name} đoán chữ ${L}: không có! Dùng lượt dự phòng, quay tiếp`);
        this.stage = 'spin'; this.value = null;
      } else {
        this.say(`${name} đoán chữ ${L}: không có chữ nào 😶`);
        this.next();
      }
      return;
    }
    if (a.type === 'solve') {
      const guess = norm(a.text);
      if (!guess) throw new Error('Nhập đáp án đã');
      if (guess === norm(this.puzzle.text)) return this.solved(pid);
      this.say(`${name} giải “${String(a.text).slice(0, 40)}”: chưa đúng rồi!`);
      this.next();
      return;
    }
    throw new Error('Hành động không hợp lệ');
  }

  solved(pid) {
    const gain = this.rs[pid] + SOLVE_BONUS;
    this.total[pid] += gain;
    this.guessed = [...new Set([...this.guessed, ...norm(this.puzzle.text).split('')])];
    this.stage = 'solved';
    this.roundResult = { solver: pid, answer: this.puzzle.text, gain };
    this.say(`${this.room.nameOf(pid)} giải đúng “${this.puzzle.text}”! +${gain} điểm`);
    this.room.log(`${this.room.nameOf(pid)} giải ô chữ “${this.puzzle.text}” (+${gain} điểm)`);
    this.turn = this.players.indexOf(pid);
  }

  finish() {
    this.phase = 'ended';
    const best = Math.max(...this.players.map((p) => this.total[p]));
    const winners = this.players.filter((p) => this.total[p] === best);
    const share = Math.floor(this.pot / winners.length);
    this.results = {};
    for (const p of this.players) {
      const got = winners.includes(p) ? share : 0;
      this.room.addCoins(p, got);
      this.results[p] = got - ENTRY;
    }
    this.winner = winners.length === 1 ? winners[0] : null;
    this.result = { winners, pot: this.pot, totals: { ...this.total } };
    this.room.log(`${winners.map((p) => this.room.nameOf(p)).join(', ')} nhiều điểm nhất (${best}), ăn hũ ${this.pot} xu 🎡`);
  }

  botAction(pid) {
    const answer = norm(this.puzzle.text);
    const shown = answer.split('').filter((c) => this.guessed.includes(c)).length / answer.length;
    if (shown >= 0.6 && this.rnd() < 0.75) return { type: 'solve', text: this.puzzle.text };
    if (this.stage === 'spin') return { type: 'spin' };
    const left = ALPHABET.filter((c) => !this.guessed.includes(c));
    if (this.rnd() < 0.3) return { type: 'guess', letter: left[Math.floor(this.rnd() * left.length)] };
    return { type: 'guess', letter: FREQ.find((c) => left.includes(c)) || left[0] };
  }

  // Chủ bàn chọn chủ đề trước khi bắt đầu; để trống là trộn tất cả.
  setTopics(pid, list) {
    if (this.phase === 'playing') throw new Error('Đang chơi, chờ hết ván');
    if (pid !== this.room.hostId) throw new Error('Chỉ chủ bàn được chọn chủ đề');
    this.topics = (Array.isArray(list) ? list : []).filter((t) => TOPICS.includes(t));
    if (this.topics.length === TOPICS.length) this.topics = [];
  }

  view(pid) {
    const pick = { topicList: TOPICS, topics: this.topics };
    if (this.phase === 'waiting') return { phase: 'waiting', entry: ENTRY, rounds: ROUNDS, wheel: WHEEL, ...pick };
    const g = new Set(this.guessed);
    const words = this.puzzle.text.split(' ').map((w) => w.split('').map((ch) => (isLetter(ch) ? (g.has(strip(ch)) ? ch : '') : ch)));
    return {
      ...pick, phase: this.phase, players: this.players, wheel: WHEEL, entry: ENTRY, rounds: this.rounds, round: this.round,
      pot: this.pot, total: this.total, rs: this.rs, extra: this.extra, turn: this.turnPlayer(), stage: this.stage,
      value: this.value, spin: this.spin, guessed: this.guessed, cat: this.puzzle.cat, hint: this.puzzle.hint, words, event: this.event,
      roundResult: this.roundResult, result: this.result, results: this.results, winner: this.winner, alphabet: ALPHABET,
    };
  }
}

module.exports = { VongQuay, PUZZLES, WHEEL, TOPICS, groupOf, norm, strip };
