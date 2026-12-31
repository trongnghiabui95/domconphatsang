'use strict';
const { Caro } = require('./games/caro');
const { Xiangqi } = require('./games/xiangqi');
const { CoThu } = require('./games/cothu');
const { BauCua } = require('./games/baucua');
const { XiDach } = require('./games/xidach');
const { TienLen } = require('./games/tienlen');
const { Phom } = require('./games/phom');
const { Loto } = require('./games/loto');
const { VongQuay } = require('./games/vongquay');
const { DoanGia } = require('./games/doangia');
const { TracNghiem } = require('./games/tracnghiem');
const { DuXuan } = require('./games/duxuan');
const { Ran } = require('./games/ran');
const { Sung } = require('./games/sung');
const { Huc } = require('./games/huc');
const { Bom } = require('./games/bom');
const { Vo } = require('./games/vo');

const GAMES = { caro: Caro, cotuong: Xiangqi, cothu: CoThu, baucua: BauCua, xidach: XiDach, tienlen: TienLen, phom: Phom, loto: Loto, vongquay: VongQuay, doangia: DoanGia, tracnghiem: TracNghiem, duxuan: DuXuan, ran: Ran, sung: Sung, huc: Huc, bom: Bom, vo: Vo };
const START_COINS = 1000;
const BOT_NAMES = ['Đóm Vàng', 'Đóm Xanh', 'Đóm Nhỏ', 'Đóm Lì Xì', 'Đóm Mai', 'Đóm Đào', 'Đóm Bánh Chưng'];
const MAX_CHAT = 60;
const FEELS = ['❤️', '😂', '👍', '😮', '😢', '😡']; // cảm xúc thả vào từng tin nhắn
const COLORS = 12; // số màu tên trong chat; bảng màu nằm ở app.js
const ROOM_LIMIT = 24; // tổng người trong phòng, kể cả người xem
const KICK_BAN_MS = 5 * 60_000; // bị mời ra thì 5 phút sau mới vào lại được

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
    this.chatId = 0;
    this.colors = new Map(); // pid -> số thứ tự màu, rời phòng rồi vẫn giữ để tin cũ không đổi màu
    this.onChange = onChange;
    this.stream = () => {}; // trò thời gian thực phát thẳng cho cả phòng; index.js gắn vào
    this.createdAt = Date.now();
    this.botTimer = null;
    this.rid = Math.random().toString(36).slice(2, 10); // phân biệt phòng mới trùng mã sau khi máy chủ khởi động lại
    this.bank = new Map(); // xu của người đã rời, vào lại thì trả lại
    this.banned = new Map(); // pid -> hết hạn cấm vào lại
    this.dropTimers = new Map(); // pid -> [hẹn máy chơi thay, hẹn xóa khỏi phòng]
    this.disposed = false;
    this.masterId = null; // cao thủ ngồi sẵn (bàn cố định), xem seatMaster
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
  // replyTo: mã tin được trả lời. Chép sẵn một đoạn trích, tin gốc trôi mất vẫn đọc được.
  pushChat(msg, replyTo) {
    const src = replyTo === undefined ? null : this.chat.find((c) => c.id === replyTo);
    const to = src && { id: src.id, pid: src.pid, name: src.name, text: src.text && [...src.text].slice(0, 80).join(''), sticker: src.sticker };
    this.chat.push({ ...msg, ...(to ? { to } : {}), id: ++this.chatId, t: Date.now() });
    if (this.chat.length > MAX_CHAT) this.chat.shift();
  }
  // Mỗi người một cảm xúc cho mỗi tin: bấm lại thì gỡ, bấm cái khác thì đổi.
  feel(pid, id, emoji) {
    if (!FEELS.includes(emoji)) throw new Error('Không có cảm xúc này');
    if (!this.member(pid)) throw new Error('Không ở trong phòng');
    const msg = this.chat.find((c) => c.id === id);
    if (!msg) throw new Error('Tin nhắn này đã trôi mất rồi');
    const list = msg.feels || [], old = list.find((f) => f.pid === pid), rest = list.filter((f) => f !== old);
    if (!old || old.emoji !== emoji) rest.push({ pid, name: this.nameOf(pid), emoji });
    if (rest.length) msg.feels = rest.slice(-MAX_CHAT); else delete msg.feels;
  }
  // Màu chưa ai trong phòng dùng, tính từ sau màu "after"; hết màu thì mới dùng chung.
  freeColor(after = -1) {
    const used = new Set(this.members.map((m) => this.colors.get(m.id)));
    for (let k = 1; k <= COLORS; k++) { const c = (after + k) % COLORS; if (!used.has(c)) return c; }
    return (after + 1) % COLORS;
  }
  changeColor(pid) {
    if (!this.member(pid)) throw new Error('Không ở trong phòng');
    this.colors.set(pid, this.freeColor(this.colors.get(pid)));
  }
  playing() { return this.game.phase !== 'waiting' && this.game.phase !== 'ended'; }

  join(pid, name, avatar, watch = false) {
    let m = this.member(pid);
    if (m) {
      // Vào lại (tải lại trang, rớt mạng): giành lại ghế, xu và lượt ngay.
      const wasAway = !m.connected || m.autoBot;
      this.clearDrop(pid);
      m.connected = true; m.name = cleanName(name) || m.name; m.avatar = avatar || m.avatar;
      if (m.autoBot) { m.autoBot = false; }
      if (wasAway) this.log(`${m.name} đã quay lại`);
    } else {
      const ban = this.banned.get(pid);
      if (ban && ban > Date.now()) throw new Error('Bạn vừa được mời ra, chờ một lát rồi vào lại nhé');
      if (this.members.length >= ROOM_LIMIT) throw new Error('Phòng đã đầy');
      const seatFree = !watch && this.seats().length < this.meta.maxPlayers && !this.playing();
      const coins = this.bank.has(pid) ? this.bank.get(pid) : START_COINS;
      this.bank.delete(pid);
      m = { id: pid, name: cleanName(name), coins, isBot: false, connected: true, seat: seatFree, avatar };
      if (!this.colors.has(pid) || this.members.some((o) => this.colors.get(o.id) === this.colors.get(pid))) this.colors.set(pid, this.freeColor());
      this.members.push(m);
      this.log(`${m.name} vào phòng${m.seat ? '' : ' (đang xem)'}`);
    }
    if (!this.hostId || !this.member(this.hostId) || this.member(this.hostId).isBot) this.hostId = pid;
    return m;
  }

  // Bấm "Rời phòng".
  leave(pid) {
    const m = this.member(pid);
    if (!m) return;
    this.clearDrop(pid);
    if (this.playing() && m.seat) {
      // Đang chơi thì giữ chỗ, cho máy đánh thay.
      m.connected = false;
      m.autoBot = true;
      this.log(`${m.name} rời phòng, Đóm máy chơi thay`);
    } else {
      this.remove(m);
      this.log(`${m.name} rời phòng`);
    }
    this.passHost(pid);
    this.scheduleBots();
  }

  // Rớt mạng hoặc tải lại trang: giữ nguyên ghế, xu, quyền chủ phòng một lúc.
  // Sau GRACE_MS mà chưa về thì máy đánh thay và chuyển chủ phòng; sau HOLD_MS thì mời ra (giữ xu trong "két").
  drop(pid) {
    const m = this.member(pid);
    if (!m || m.isBot) return;
    m.connected = false;
    this.clearDrop(pid);
    const grace = setTimeout(() => {
      if (this.disposed || m.connected || this.member(pid) !== m) return;
      if (this.playing() && m.seat && !m.autoBot) {
        m.autoBot = true;
        this.log(`${m.name} mất kết nối, Đóm máy chơi thay tới khi quay lại`);
      }
      this.passHost(pid);
      this.scheduleBots();
      this.onChange(this);
    }, Room.GRACE_MS);
    const hold = setTimeout(() => {
      if (this.disposed || m.connected || this.member(pid) !== m) return;
      if (this.playing() && m.seat) return; // còn trong ván: để máy chơi hết ván, dọn lúc ván mới
      this.remove(m);
      this.dropTimers.delete(pid);
      this.log(`${m.name} rời phòng`);
      this.onChange(this);
    }, Room.HOLD_MS);
    for (const t of [grace, hold]) if (t.unref) t.unref();
    this.dropTimers.set(pid, [grace, hold]);
  }

  clearDrop(pid) {
    const ts = this.dropTimers.get(pid);
    if (ts) ts.forEach(clearTimeout);
    this.dropTimers.delete(pid);
  }

  remove(m) {
    this.members = this.members.filter((x) => x !== m);
    if (!m.isBot) this.bank.set(m.id, m.coins);
  }

  passHost(pid) {
    if (this.hostId !== pid) return;
    const next = this.members.find((x) => !x.isBot && x.connected);
    if (!next) return; // không ai thì giữ nguyên, người cũ về vẫn là chủ
    this.hostId = next.id;
    this.log(`${next.name} làm chủ phòng`);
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
    this.colors.set(id, this.freeColor());
    this.members.push({ id, name, coins: START_COINS, isBot: true, connected: true, seat: true, avatar: '🤖' });
    this.log(`${name} (máy) vào bàn`);
  }

  // Cao thủ ngồi sẵn ở bàn cố định: người đầu tiên vào sẽ ngồi đối diện và làm chủ bàn.
  seatMaster(name, avatar) {
    this.masterId = 'bot-cao-thu';
    this.hostId = this.masterId;
    this.colors.set(this.masterId, this.freeColor());
    this.members.push({ id: this.masterId, name, coins: START_COINS, isBot: true, connected: true, seat: true, avatar });
    this.log(`Cao thủ ${name} (máy) đang chờ đối thủ`);
  }

  kick(byPid, pid) {
    if (byPid !== this.hostId) throw new Error('Chỉ chủ phòng được mời ra');
    if (pid === this.masterId) throw new Error(`${this.nameOf(pid)} giữ bàn này, không mời ra được`);
    if (this.playing()) throw new Error('Đang chơi, chờ hết ván');
    const m = this.member(pid);
    if (!m || pid === byPid) throw new Error('Không tìm thấy người này');
    this.clearDrop(pid);
    this.remove(m);
    this.banned.set(pid, Date.now() + KICK_BAN_MS);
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
    // Dọn người đã rời trong ván trước; người đang rớt mạng thì cho đứng xem, về rồi ngồi lại.
    for (const m of [...this.members]) {
      if (m.connected || m.isBot) continue;
      if (this.dropTimers.has(m.id) && !m.autoBot) m.seat = false;
      else { this.clearDrop(m.id); this.remove(m); }
    }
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
      if (this.disposed) return;
      const cur = this.member(tp);
      if (!cur || !(cur.isBot || cur.autoBot) || this.game.turnPlayer() !== tp) { this.scheduleBots(); return; }
      try {
        const a = this.game.botAction(tp);
        if (a && typeof a.then === 'function') {
          // Máy nghĩ lâu (cờ tướng mức khó) chạy ở luồng riêng; xong mới đi.
          this.botBusy = true;
          a.then((act) => {
            const m2 = this.member(tp);
            // Phòng đã đóng, hoặc người chơi đã quay lại và tự đi: bỏ nước máy nghĩ.
            if (this.disposed || !m2 || !(m2.isBot || m2.autoBot)) return;
            if (act && this.game.turnPlayer() === tp) this.game.handle(tp, act);
          })
            .catch((e) => console.error('bot error', e))
            .finally(() => { this.botBusy = false; if (this.disposed) return; this.onChange(this); this.afterMove(); });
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
    this.disposed = true;
    for (const pid of [...this.dropTimers.keys()]) this.clearDrop(pid);
    if (this.botTimer) clearTimeout(this.botTimer);
    if (this.tickTimer) clearTimeout(this.tickTimer);
    this.botTimer = null; this.tickTimer = null;
    if (this.game.dispose) this.game.dispose();
  }

  summary() {
    return {
      code: this.code, gameId: this.gameId, gameName: this.meta.name, icon: this.meta.icon,
      players: this.seats().length, max: this.meta.maxPlayers, watchers: this.members.length - this.seats().length,
      host: this.nameOf(this.hostId), playing: this.playing(),
      names: this.seats().map((m) => m.name).slice(0, 8),
      createdAt: this.createdAt, master: !!this.masterId,
      canSit: !this.playing() && this.seats().length < this.meta.maxPlayers,
    };
  }

  viewFor(pid) {
    return {
      code: this.code, rid: this.rid, gameId: this.gameId, meta: this.meta, hostId: this.hostId, masterId: this.masterId, you: pid,
      members: this.members.map(({ id, name, coins, isBot, connected, seat, avatar, autoBot }) => ({ id, name, coins, isBot, connected, seat, avatar, autoBot })),
      chat: this.chat.slice(-40), colors: Object.fromEntries(this.colors),
      game: this.game.view(pid),
    };
  }
}
Room.BOT_DELAY = 1100;
Room.GRACE_MS = 20_000; // rớt mạng quá 20 giây thì máy đánh thay
Room.HOLD_MS = 3 * 60_000; // giữ ghế và xu 3 phút

module.exports = { Room, GAMES, cleanName };
