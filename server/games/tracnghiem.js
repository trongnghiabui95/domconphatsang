'use strict';
// Trắc Nghiệm Đóm: cả bàn cùng trả lời câu hỏi 4 đáp án, đúng và nhanh thì nhiều điểm.
const { QUESTIONS } = require('./quizbank');
const TOPICS = [...new Set(QUESTIONS.map((q) => q[0]))];
const ENTRY = 30;
const ROUNDS = 10;
const ANSWER_MS = Number(process.env.TN_ANSWER_MS) || 15000;
const REVEAL_MS = Number(process.env.TN_REVEAL_MS) || 5000;
const BASE = 500; // điểm khi đúng
const SPEED = 500; // thưởng thêm theo độ nhanh

class TracNghiem {
  static meta = { id: 'tracnghiem', name: 'Trắc Nghiệm Đóm', minPlayers: 1, maxPlayers: 10, bots: true, icon: '❓' };
  constructor(room, rnd = Math.random) { this.room = room; this.rnd = rnd; this.phase = 'waiting'; this.topics = []; this.used = new Set(); }

  start() {
    this.players = this.room.seats().map((p) => p.id).filter((p) => this.room.coinsOf(p) >= ENTRY);
    if (!this.players.length) throw new Error(`Cần ít nhất ${ENTRY} xu để vào chơi`);
    this.pot = 0;
    for (const p of this.players) { this.room.addCoins(p, -ENTRY); this.pot += ENTRY; }
    this.score = Object.fromEntries(this.players.map((p) => [p, 0]));
    this.streak = Object.fromEntries(this.players.map((p) => [p, 0]));
    const pool = QUESTIONS.map((x, i) => i).filter((i) => !this.topics.length || this.topics.includes(QUESTIONS[i][0]));
    this.rounds = Math.min(ROUNDS, pool.length);
    this.queue = pickFresh(pool, this.rounds, this.used, this.rnd);
    this.round = -1;
    this.result = null; this.results = null; this.winner = null;
    this.phase = 'playing';
    this.room.log(`Trắc Nghiệm Đóm bắt đầu! ${this.rounds} câu hỏi${this.topics.length ? ` (${this.topics.join(', ')})` : ''}, hũ ${this.pot} xu.`);
    this.nextQuestion();
  }

  isBot(p) { const m = this.room.member(p); return m && (m.isBot || m.autoBot); }

  nextQuestion() {
    this.round += 1;
    const [cat, text, opts] = QUESTIONS[this.queue[this.round]];
    const order = shuffle([0, 1, 2, 3], this.rnd);
    this.q = { cat, text, options: order.map((i) => opts[i]), correct: order.indexOf(0) };
    this.stage = 'answer';
    this.startedAt = Date.now();
    this.deadline = this.startedAt + ANSWER_MS;
    this.answers = {}; // pid -> {choice, ms}
    this.roundResult = null;
    // Đóm máy trả lời sau một lúc, đúng khoảng 65%.
    this.botPlan = this.players.filter((p) => this.isBot(p)).map((p) => {
      const right = this.rnd() < 0.65;
      const wrong = [0, 1, 2, 3].filter((i) => i !== this.q.correct);
      return { p, at: this.startedAt + 1500 + this.rnd() * (ANSWER_MS * 0.7), choice: right ? this.q.correct : wrong[Math.floor(this.rnd() * 3)] };
    });
  }

  allAnswered() { return this.players.every((p) => p in this.answers); }

  tickDelay() {
    if (this.phase !== 'playing') return 0;
    if (this.stage === 'reveal') return REVEAL_MS;
    if (this.allAnswered()) return 700;
    const next = Math.min(this.deadline, ...this.botPlan.filter((b) => !(b.p in this.answers)).map((b) => b.at));
    return Math.max(100, next - Date.now());
  }

  tick() {
    if (this.phase !== 'playing') return;
    if (this.stage === 'reveal') {
      if (this.round + 1 >= this.rounds) return this.finish();
      return this.nextQuestion();
    }
    const now = Date.now();
    for (const b of this.botPlan) if (!(b.p in this.answers) && b.at <= now) this.record(b.p, b.choice, b.at);
    if (this.allAnswered() || now >= this.deadline - 30) this.reveal();
  }

  record(p, choice, at = Date.now()) {
    this.answers[p] = { choice, ms: Math.min(ANSWER_MS, Math.max(0, at - this.startedAt)) };
  }

  reveal() {
    const gains = {};
    const counts = [0, 0, 0, 0];
    for (const p of this.players) {
      const a = this.answers[p];
      if (a) counts[a.choice] += 1;
      if (a && a.choice === this.q.correct) {
        this.streak[p] += 1;
        const bonus = this.streak[p] >= 3 ? 100 : 0; // trả lời đúng liên tiếp 3 câu trở lên
        gains[p] = BASE + Math.round(SPEED * (1 - a.ms / ANSWER_MS)) + bonus;
        this.score[p] += gains[p];
      } else {
        this.streak[p] = 0;
        gains[p] = 0;
      }
    }
    this.stage = 'reveal';
    const right = this.players.filter((p) => gains[p] > 0);
    let fastest = null;
    for (const p of right) if (!fastest || this.answers[p].ms < this.answers[fastest].ms) fastest = p;
    this.roundResult = { correct: this.q.correct, counts, gains, answers: { ...this.answers }, fastest };
  }

  finish() {
    this.phase = 'ended';
    const best = Math.max(...this.players.map((p) => this.score[p]));
    const winners = best > 0 ? this.players.filter((p) => this.score[p] === best) : [];
    this.results = {};
    if (!winners.length) {
      for (const p of this.players) { this.room.addCoins(p, ENTRY); this.results[p] = 0; }
      this.room.log('Không ai ghi điểm, trả lại tiền vào cửa');
    } else {
      const share = Math.floor(this.pot / winners.length);
      for (const p of this.players) {
        const got = winners.includes(p) ? share : 0;
        this.room.addCoins(p, got);
        this.results[p] = got - ENTRY;
      }
      this.room.log(`${winners.map((p) => this.room.nameOf(p)).join(', ')} về nhất với ${best.toLocaleString('vi-VN')} điểm, ăn hũ ${this.pot} xu 🏆`);
    }
    this.winner = winners.length === 1 ? winners[0] : null;
    this.result = { winners, pot: this.pot, score: { ...this.score } };
  }

  handle(pid, a) {
    if (a.type === 'topics') return this.setTopics(pid, a.topics);
    if (this.phase !== 'playing') throw new Error('Ván chưa bắt đầu');
    if (!this.players.includes(pid)) throw new Error('Bạn không chơi ván này');
    if (a.type !== 'answer') throw new Error('Hành động không hợp lệ');
    if (this.stage !== 'answer') throw new Error('Hết giờ trả lời câu này rồi');
    if (pid in this.answers) throw new Error('Bạn đã chọn đáp án rồi');
    const c = Number(a.choice);
    if (![0, 1, 2, 3].includes(c)) throw new Error('Đáp án không hợp lệ');
    this.record(pid, c);
    if (this.allAnswered()) this.tickNow = true;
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
    if (this.phase === 'waiting') return { phase: 'waiting', entry: ENTRY, rounds: ROUNDS, answerMs: ANSWER_MS, ...pick };
    const shown = this.stage === 'reveal' || this.phase === 'ended';
    return {
      ...pick, phase: this.phase, players: this.players, entry: ENTRY, rounds: this.rounds, round: this.round, pot: this.pot,
      stage: this.stage, left: Math.max(0, this.deadline - Date.now()), answerMs: ANSWER_MS,
      q: { cat: this.q.cat, text: this.q.text, options: this.q.options },
      answered: Object.keys(this.answers), myAnswer: this.answers[pid] ? this.answers[pid].choice : null,
      score: this.score, streak: this.streak, roundResult: shown ? this.roundResult : null,
      result: this.result, results: this.results, winner: this.winner,
    };
  }
}

// Ưu tiên câu chưa chơi ở bàn này; hết câu mới thì cho lặp lại.
function pickFresh(pool, n, used, rnd) {
  let fresh = pool.filter((i) => !used.has(i));
  if (fresh.length < n) { pool.forEach((i) => used.delete(i)); fresh = pool.slice(); }
  const out = shuffle(fresh, rnd).slice(0, n);
  out.forEach((i) => used.add(i));
  return out;
}

function shuffle(a, rnd) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

module.exports = { TracNghiem, TOPICS, pickFresh, shuffle };
