'use strict';
const { Caro } = require('./games/caro');
const { Xiangqi } = require('./games/xiangqi');
const { BauCua } = require('./games/baucua');
const { XiDach } = require('./games/xidach');
const { TienLen } = require('./games/tienlen');
const { Phom } = require('./games/phom');
const { Loto } = require('./games/loto');
const { VongQuay } = require('./games/vongquay');
const { DoanGia } = require('./games/doangia');
const { TracNghiem } = require('./games/tracnghiem');
const { DuXuan } = require('./games/duxuan');

const GAMES = { caro: Caro, cotuong: Xiangqi, baucua: BauCua, xidach: XiDach, tienlen: TienLen, phom: Phom, loto: Loto, vongquay: VongQuay, doangia: DoanGia, tracnghiem: TracNghiem, duxuan: DuXuan };
const START_COINS = 1000;
const BOT_NAMES = ['Đóm Vàng', 'Đóm Xanh', 'Đóm Nhỏ', 'Đóm Lì Xì', 'Đóm Mai', 'Đóm Đào', 'Đóm Bánh Chưng'];
const MAX_CHAT = 60;
const ROOM_LIMIT = 24; // tổng người trong phòng, kể cả người xem

function cleanName(s) {
  return String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 20) || 'Đom Đóm';
}

class Room {
  constructor(code, gameId, onChange) {
    this.code = code;
    this.gameId = gameId;
    this.Game = GAMES[gameId];
    this.game = new this.Game(this);
    this.members = []; // {id, name, coins, isBot, connected, seat:boolean, avatar}
    this.hostId = null;
    this.chat = [];
    this.onChange = onChange;
    this.createdAt = Date.now();
    this.botTimer = null;
  }

  get meta() { return this.Game.meta; }
  seats() { return this.members.filter((m) => m.seat); }
  isSeated(pid) { return this.seats().some((m) => m.id === pid); }
  member(pid) { return this.members.find((m) => m.id === pid); }
  nameOf(pid) { const m = this.member(pid); return m ? m.name : '???'; }
  coinsOf(pid) { const m = this.member(pid); return m ? m.coins : 0; }
  addCoins(pid, n) { const m = this.member(pid); if (m) m.coins = Math.max(0, m.coins + n); }
  transfer(from, to, n) {
    const f = this.member(from);
    const amt = Math.min(n, f ? f.coins : 0);
    this.addCoins(from, -amt); this.addCoins(to, amt);
    return amt;
  }
  log(text) { this.pushChat({ system: true, text }); }
  pushChat(msg) {
    this.chat.push({ ...msg, t: Date.now() });
    if (this.chat.length > MAX_CHAT) this.chat.shift();
  }
  playing() { return this.game.phase !== 'waiting' && this.game.phase !== 'ended'; }

  join(pid, name, avatar, watch = false) {
    let m = this.member(pid);
    if (m) {
      m.connected = true; m.name = cleanName(name) || m.name; m.avatar = avatar || m.avatar;
    } else {
      if (this.members.length >= ROOM_LIMIT) throw new Error('Phòng đã đầy');
      const seatFree = !watch && this.seats().length < this.meta.maxPlayers && !this.playing();
      m = { id: pid, name: cleanName(name), coins: START_COINS, isBot: false, connected: true, seat: seatFree, avatar };
      this.members.push(m);
      this.log(`${m.name} vào phòng${m.seat ? '' : ' (đang xem)'}`);
    }
    if (!this.hostId || !this.member(this.hostId) || this.member(this.hostId).isBot) this.hostId = pid;
    return m;
  }

  leave(pid) {
    const m = this.member(pid);
    if (!m) return;
    if (this.playing() && m.seat) {
      // Đang chơi thì giữ chỗ, cho máy đánh thay.
      m.connected = false;
      m.autoBot = true;
      this.log(`${m.name} rời phòng, Đóm máy chơi thay`);
    } else {
      this.members = this.members.filter((x) => x.id !== pid);
      this.log(`${m.name} rời phòng`);
    }
    if (this.hostId === pid) {
      const next = this.members.find((x) => !x.isBot && x.connected);
      this.hostId = next ? next.id : null;
      if (next) this.log(`${next.name} làm chủ phòng`);
    }
    this.scheduleBots();
  }

  humans() { return this.members.filter((m) => !m.isBot && m.connected); }

  addBot(byPid) {
    if (byPid !== this.hostId) throw new Error('Chỉ chủ phòng được thêm máy');
    if (!this.meta.bots) throw new Error('Trò này không cần thêm máy');
    if (this.playing()) throw new Error('Đang chơi, chờ hết ván');
    if (this.seats().length >= this.meta.maxPlayers) throw new Error('Hết chỗ ngồi');
    const used = new Set(this.members.map((m) => m.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) || `Đóm ${this.members.length}`;
    const id = `bot-${Math.random().toString(36).slice(2, 9)}`;
    this.members.push({ id, name, coins: START_COINS, isBot: true, connected: true, seat: true, avatar: '🤖' });
    this.log(`${name} (máy) vào bàn`);
  }

  kick(byPid, pid) {
    if (byPid !== this.hostId) throw new Error('Chỉ chủ phòng được mời ra');
    if (this.playing()) throw new Error('Đang chơi, chờ hết ván');
    const m = this.member(pid);
    if (!m || pid === byPid) throw new Error('Không tìm thấy người này');
    this.members = this.members.filter((x) => x.id !== pid);
    this.log(`${m.name} được mời ra khỏi bàn`);
    return m;
  }

  toggleSeat(pid) {
    const m = this.member(pid);
    if (!m) throw new Error('Không ở trong phòng');
    if (this.playing()) throw new Error('Đang chơi, chờ hết ván');
    if (m.seat) { m.seat = false; this.log(`${m.name} đứng dậy xem`); return; }
    if (this.seats().length >= this.meta.maxPlayers) throw new Error('Hết chỗ ngồi');
    m.seat = true; this.log(`${m.name} ngồi vào bàn`);
  }

  start(byPid) {
    if (byPid !== this.hostId) throw new Error('Chỉ chủ phòng được bắt đầu');
    if (this.playing()) throw new Error('Ván đang diễn ra');
    // Dọn người đã rời trong ván trước.
    this.members = this.members.filter((m) => m.connected || m.isBot);
    for (const m of this.members) m.autoBot = false;
    const n = this.seats().length;
    if (n < this.meta.minPlayers) throw new Error(`Cần ít nhất ${this.meta.minPlayers} người ngồi bàn`);
    this.game.start();
    this.scheduleBots();
    this.scheduleTick();
  }

  // Trò có nhịp riêng (lô tô hô số) thì máy chủ tự gọi tick().
  scheduleTick() {
    if (this.tickTimer || !this.game.tickDelay) return;
    const ms = this.game.tickDelay();
    if (!ms) return;
    this.tickTimer = setTimeout(() => {
      this.tickTimer = null;
      try { this.game.tick(); } catch (e) { console.error('tick error', e); }
      this.onChange(this);
      this.scheduleTick();
      this.scheduleBots();
    }, ms);
    if (this.tickTimer.unref) this.tickTimer.unref();
  }

  action(pid, a) {
    if (!a || typeof a !== 'object') throw new Error('Hành động không hợp lệ');
    this.game.handle(pid, a);
    this.afterMove();
  }

  // Sau mỗi nước: trò cần nhịp mới (vd. ai cũng đã đoán giá) thì đặt lại hẹn giờ.
  afterMove() {
    if (this.game.tickNow) {
      this.game.tickNow = false;
      if (this.tickTimer) clearTimeout(this.tickTimer);
      this.tickTimer = null;
    }
    this.scheduleTick();
    this.scheduleBots();
  }

  refill(pid) {
    const m = this.member(pid);
    if (!m) return;
    if (m.coins >= 100) throw new Error('Còn xu thì chơi tiếp đã, hết mới được lì xì thêm');
    m.coins += 500;
    this.log(`${m.name} nhận bao lì xì 500 xu 🧧`);
  }

  // Máy (bot hoặc người rời phòng) tự đi nếu tới lượt.
  scheduleBots() {
    if (this.botTimer || this.botBusy || !this.game.botAction || !this.playing()) return;
    const tp = this.game.turnPlayer && this.game.turnPlayer();
    const m = tp && this.member(tp);
    if (!m || !(m.isBot || m.autoBot)) return;
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      try {
        const a = this.game.botAction(tp);
        if (a && typeof a.then === 'function') {
          // Máy nghĩ lâu (cờ tướng mức khó) chạy ở luồng riêng; xong mới đi.
          this.botBusy = true;
          a.then((act) => { if (act && this.game.turnPlayer() === tp) this.game.handle(tp, act); })
            .catch((e) => console.error('bot error', e))
            .finally(() => { this.botBusy = false; this.onChange(this); this.afterMove(); });
          return;
        }
        if (a) this.game.handle(tp, a);
      } catch (e) {
        console.error('bot error', e);
        if (this.game.handle && this.game.turnPlayer() === tp) {
          try { this.game.handle(tp, { type: 'resign' }); } catch (_) { /* bỏ qua */ }
        }
      }
      this.onChange(this);
      this.afterMove();
    }, Room.BOT_DELAY * (this.game.botPace ? this.game.botPace() : 1));
  }

  dispose() {
    if (this.botTimer) clearTimeout(this.botTimer);
    if (this.tickTimer) clearTimeout(this.tickTimer);
    this.botTimer = null; this.tickTimer = null;
  }

  summary() {
    return {
      code: this.code, gameId: this.gameId, gameName: this.meta.name, icon: this.meta.icon,
      players: this.seats().length, max: this.meta.maxPlayers, watchers: this.members.length - this.seats().length,
      host: this.nameOf(this.hostId), playing: this.playing(),
      names: this.seats().map((m) => m.name).slice(0, 8),
      createdAt: this.createdAt,
      canSit: !this.playing() && this.seats().length < this.meta.maxPlayers,
    };
  }

  viewFor(pid) {
    return {
      code: this.code, gameId: this.gameId, meta: this.meta, hostId: this.hostId, you: pid,
      members: this.members.map(({ id, name, coins, isBot, connected, seat, avatar, autoBot }) => ({ id, name, coins, isBot, connected, seat, avatar, autoBot })),
      chat: this.chat.slice(-40),
      game: this.game.view(pid),
    };
  }
}
Room.BOT_DELAY = 1100;

module.exports = { Room, GAMES, cleanName };
