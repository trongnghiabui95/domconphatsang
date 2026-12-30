(function () {
  const { esc } = window.GameUI;
  const $ = (s) => document.querySelector(s);
  const patch = window.patch;
  let myPid = null; // máy chủ báo về sau khi kết nối (băm từ mã bí mật)
  const store = {
    // Mã bí mật của trình duyệt này: giữ chỗ và xu khi tải lại trang. Không gửi cho ai khác.
    get key() {
      let k = localStorage.getItem('dom.key');
      if (!k) {
        k = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
        localStorage.setItem('dom.key', k);
      }
      return k;
    },
    get pid() { return myPid; },
    get rid() { return sessionStorage.getItem('dom.rid') || ''; },
    set rid(v) { if (v) sessionStorage.setItem('dom.rid', v); else sessionStorage.removeItem('dom.rid'); },
    get name() { return localStorage.getItem('dom.name') || ''; },
    set name(v) { localStorage.setItem('dom.name', v); },
    get avatar() { return localStorage.getItem('dom.avatar') || '✨'; },
    set avatar(v) { localStorage.setItem('dom.avatar', v); },
  };
  // Hình của mùa đang diễn ra đứng trước, hình mùa kia vẫn còn ở phía sau
  const byTheme = (noel, tet, rest) => (window.Theme.isNoel() ? [...noel, ...tet, ...rest] : [...tet, ...rest, ...noel]);
  const avatars = () => ['✨', ...byTheme(['🎅', '🎄', '⛄', '🦌'], ['🐐', '🧧', '🌸', '🏮', '🎆', '🍊', '🎋'], ['🐉', '🐱', '🐟', '🎤'])];
  const STICKERS = {
    sang: 'SÁNG QUÁ ✨', bzz: 'LẬP LÒE 💡', tatden: 'TẮT ĐÈN 😭', lixi: 'LÌ XÌ ĐÂU 🧧',
    ganh: 'GÁNH TEAM 💪', chay: 'CHẠY ĐI CHỜ CHI 🏃', hoa: 'HÒA CẢ LÀNG 🤝', non: 'NON QUÁ 🐣',
    tinhtu: 'TINH TÚ J97 ⭐', emgi: 'EM GÌ ƠI 👋', songgio: 'SÓNG GIÓ 🌊', bacphan: 'BẠC PHẬN 😭', thienly: 'THIÊN LÝ ƠI 🏞️',
  };
  // Tên bàn đặt theo tên các bài hát của Jack – J97.
  const TABLE_NAMES = ['Hồng Nhan', 'Bạc Phận', 'Sóng Gió', 'Em Gì Ơi', 'Hoa Hải Đường', 'Đom Đóm', 'Thiên Lý Ơi', 'Là 1 Thằng Con Trai', 'Ngôi Sao Cô Đơn', 'Trạm Dừng Chân'];
  const { ART, CAPTION } = window.StickerArt;
  const snd = (n) => window.Sound && window.Sound.play(n);
  function popup(kind, net) {
    document.querySelectorAll('.popup-art').forEach((x) => x.remove());
    const el = document.createElement('div');
    el.className = 'popup-art ' + kind;
    const money = typeof net === 'number' && net !== 0 ? `<span class="pm ${net > 0 ? 'win' : 'lose'}">${net > 0 ? '+' : ''}${net.toLocaleString('vi-VN')} xu</span>` : '';
    el.innerHTML = `${ART[kind]}<b>${kind === 'win' ? 'Sáng nhất đêm nay! ✨' : 'Đom Đóm tắt đèn… 😭'}</b>${money}<small>Chạm để đóng</small>`;
    const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 400); };
    el.addEventListener('click', close);
    setTimeout(close, 6000);
    document.body.appendChild(el);
  }
  const reacts = () => byTheme(['🎄', '🎅', '❄️', '🎁'], ['🧧', '🌸', '🎆'], ['🔥', '😂', '👏', '✨', '🐉']);
  const GAME_DESC = {
    caro: 'Xếp đủ 5 quân liền nhau',
    cotuong: 'Sở hà Hán giới, có máy đấu cùng',
    cothu: 'Voi, hổ, báo, chuột tranh nhau vào hang địch, có máy đấu cùng',
    baucua: 'Chủ phòng làm cái, cả nhà đặt',
    xidach: 'Chủ phòng làm cái, ai hết tiền là thua',
    tienlen: 'Chặt heo, đôi thông, tứ quý',
    phom: 'Ăn, bốc, ù, móm, tá lả cả đêm',
    loto: 'Nhà cái hô số kèm câu vè',
    vongquay: 'Quay vòng, đoán chữ, giải ô chữ',
    doangia: 'Gần nhất mà không vượt giá thì thắng',
    tracnghiem: 'Cả bàn cùng trả lời, đúng và nhanh',
    duxuan: 'Bản Đóm Du Xuân: đổ xúc xắc, mua đất, thu tiền ghé chơi',
    ran: 'Gắn mặt mình lên đầu rắn, ăn đốm sáng, giành hũ',
    sung: 'Chạy, né, nhặt súng, đấu tay đôi hoặc chia đội',
    huc: 'Lấy đà húc nhau văng khỏi sân, sân co dần',
    bom: 'Đặt bom phá thùng, nhặt đồ, bẫy nhau trong mê cung',
    vo: 'Đấm, đá, đỡ, tung tuyệt chiêu, thắng 2 hiệp ăn hũ',
  };

  const socket = io({ auth: { key: store.key, v: window.APP_VERSION } });
  socket.on('hello', (h) => { myPid = h.pid; });
  let games = [];
  let state = null;
  const local = {};
  let lastDice = null;

  function toast(msg, ok) {
    const t = $('#toast');
    t.textContent = msg; t.className = 'toast show' + (ok ? ' ok' : '');
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = 'toast'; }, 2600);
  }
  function emit(ev, payload, onOk) {
    socket.emit(ev, payload, (res) => {
      if (!res || !res.ok) { toast(res ? res.error : 'Mất kết nối'); snd('error'); }
      else if (onOk) onOk(res);
    });
  }
  function myName() {
    const v = $('#nameInput').value.trim();
    if (v) store.name = v;
    return v || store.name;
  }
  function requireName() {
    if (!myName()) { toast('Nhập tên của bạn trước nhé!'); $('#nameInput').focus(); return false; }
    return true;
  }

  /* -------- Sảnh -------- */
  $('#nameInput').value = store.name;
  // Mở link mời mà chưa có tên: nhớ mã bàn, đặt tên xong là vào thẳng bàn đó.
  let invited = null;
  $('#nameInput').addEventListener('change', () => { if (myName() && invited) join(invited); });
  function drawAvatars() {
    $('#avatarBig').textContent = store.avatar;
    $('#avatarPick').innerHTML = avatars().map((a) => `<button role="radio" aria-checked="${a === store.avatar}" data-a="${a}">${a}</button>`).join('');
  }
  $('#avatarPick').onclick = (e) => { const b = e.target.closest('[data-a]'); if (b) { store.avatar = b.dataset.a; drawAvatars(); } };
  drawAvatars();

  const PLAYERS = { caro: '2 người', cotuong: '2 người', cothu: '2 người', baucua: '1–8 người', xidach: '1–6 người', tienlen: '2–4 người', phom: '2–4 người', loto: '1–12 người', vongquay: '1–4 người', doangia: '1–8 người', tracnghiem: '1–10 người', duxuan: '2–4 người', ran: '1–10 người', sung: '1–10 người', huc: '1–10 người', bom: '1–8 người', vo: '1–2 người' };
  let allRooms = [];
  let lobbyGame = null;
  // Tuyết rơi ở trang chủ Noel: hạt to rơi nhanh hơn hạt nhỏ cho có xa gần, điện thoại ít hạt hơn
  const rnd = (a, b) => a + Math.random() * (b - a);
  const flakes = window.innerWidth <= 640 ? 24 : 44;
  $('#snow').innerHTML = Array.from({ length: flakes }, (_, i) => {
    const near = Math.random() ** 2;
    const t = 15 - near * 7;
    return `<i style="--x:${((i + Math.random()) / flakes * 100).toFixed(1)}%;--s:${(4 + near * 9).toFixed(1)}px;--o:${(0.55 + near * 0.4).toFixed(2)};--t:${t.toFixed(1)}s;--l:${rnd(2.2, 4).toFixed(1)}s;--d:-${rnd(0, t).toFixed(1)}s"></i>`;
  }).join('');

  const show = (id) => ['#home', '#lobby', '#room'].forEach((x) => $(x).classList.toggle('hidden', x !== id));
  const roomsOf = (gid) => allRooms.filter((r) => r.gameId === gid).sort((x, y) => x.createdAt - y.createdAt);

  function drawGames() {
    patch($('#gameGrid'), games.map((g) => {
      const rs = roomsOf(g.id);
      const people = rs.reduce((t, r) => t + r.players + r.watchers, 0);
      return `
      <button data-key="${g.id}" class="game-card gc-${g.id}${rs.length ? ' hot' : ''}" data-game="${g.id}">
        <div class="art">${window.gameArt(g.id) || `<span class="gi">${esc(g.icon)}</span>`}</div>
        <div class="body"><b>${esc(g.name)}</b><small>${rs.length ? `<span class="co">${rs.length} bàn, ${people} người</span>` : PLAYERS[g.id] || ''}</small></div>
      </button>`;
    }).join(''));
  }
  socket.on('games', (list) => { games = list; drawGames(); });
  $('#sky').onclick = () => {
    const sky = $('#sky');
    sky.classList.remove('wish'); void sky.offsetWidth; sky.classList.add('wish');
    window.Mascot && window.Mascot.say('sky');
  };
  $('#gameGrid').onclick = (e) => {
    const b = e.target.closest('[data-game]');
    if (b && requireName()) openLobby(b.dataset.game);
  };

  // Vào nhanh từ trang chủ: ngồi vào bàn đông nhất còn ghế, bất kể trò nào.
  $('#quickHome').onclick = () => {
    if (invited) { join(invited); return; }
    const r = allRooms.filter((x) => x.canSit && !x.master).sort((x, y) => y.players - x.players)[0];
    if (r) join(r.code); else if (requireName()) toast('Chưa có bàn nào còn ghế, chọn một trò để mở bàn nhé!');
  };

  function openLobby(gid) {
    lobbyGame = gid;
    history.replaceState(null, '', `?game=${gid}`);
    show('#lobby');
    window.scrollTo(0, 0);
    drawLobby();
  }
  function drawLobby() {
    if (!lobbyGame) return;
    const g = games.find((x) => x.id === lobbyGame);
    if (!g) return;
    $('#lobbyIcon').innerHTML = window.gameArt(g.id) || esc(g.icon);
    $('#lobbyName').textContent = g.name;
    const rs = roomsOf(lobbyGame);
    const free = rs.filter((r) => r.canSit).length;
    $('#lobbyStats').textContent = rs.length ? `${rs.length} bàn, ${free} bàn còn ghế trống` : 'Chưa có bàn nào';
    $('#lobbyHint').textContent = (GAME_DESC[g.id] ? `${GAME_DESC[g.id]}. ` : '') + (rs.length ? 'Chọn một bàn để ngồi chơi, hoặc vào xem người khác chơi.' : 'Mở bàn đầu tiên, người khác vào là thấy bàn của bạn ngay.');
    patch($('#tableList'), rs.length ? rs.map((r, i) => `
      <div data-key="${r.code}" class="room-item table-item ${r.playing ? 'is-playing' : ''}">
        <span class="ri">${i + 1}</span>
        <div class="meta">
          <div class="rt"><b>Bàn ${TABLE_NAMES[i % TABLE_NAMES.length]}${i >= TABLE_NAMES.length ? ' ' + (Math.floor(i / TABLE_NAMES.length) + 1) : ''}</b><span class="rstate">${r.playing ? 'Đang chơi' : 'Đang chờ người'}</span></div>
          <div class="seats-mini">${Array.from({ length: r.max }, (_, k) => `<span class="${k < r.names.length ? 'on' : ''}">${k < r.names.length ? esc(r.names[k]) : 'Trống'}</span>`).join('')}</div>
          <small>Chủ bàn ${esc(r.host)}${r.watchers ? ` · 👀 ${r.watchers} người xem` : ''}</small>
        </div>
        <div class="rbtns">
          ${r.canSit ? `<button class="btn small" data-join="${r.code}">Ngồi chơi</button>` : ''}
          <button class="btn ghost small" data-watch="${r.code}">Xem 👀</button>
        </div></div>`).join('')
      : `<button class="empty-table" id="emptyNew"><span>＋</span>Mở bàn ${esc(g.name)} đầu tiên</button>`);
  }
  function createTable() {
    if (!requireName()) return;
    emit('create', { gameId: lobbyGame, name: myName(), avatar: store.avatar }, (r) => enterRoom(r.code));
  }
  $('#newTableBtn').onclick = createTable;
  $('#quickBtn').onclick = () => {
    const r = roomsOf(lobbyGame).find((x) => x.canSit && !x.master);
    if (r) join(r.code); else createTable();
  };
  $('#tableList').onclick = (e) => {
    if (e.target.closest('#emptyNew')) return createTable();
    const b = e.target.closest('[data-join],[data-watch]');
    if (b) join(b.dataset.join || b.dataset.watch, !!b.dataset.watch);
  };
  $('#lobbyBack').onclick = () => backHome();

  function join(code, watch) {
    if (!requireName()) return;
    emit('join', { code, name: myName(), avatar: store.avatar, watch: !!watch }, (r) => enterRoom(r.code));
  }
  socket.on('rooms', (list) => { allRooms = list; drawGames(); drawLobby(); });

  function enterRoom(code) {
    if (invited) { invited = null; $('#quickHome').textContent = 'Vào nhanh'; }
    history.replaceState(null, '', `?room=${code}`);
    document.body.classList.add('in-room');
    show('#room');
  }
  function backHome() {
    state = null;
    store.rid = '';
    document.body.classList.remove('in-room');
    window.Sound && window.Sound.setMode('normal');
    lobbyGame = null;
    history.replaceState(null, '', location.pathname);
    show('#home');
    $('#meBox').innerHTML = '';
    $('#gameArea').innerHTML = '';
  }
  function backToLobby() {
    const gid = state && state.gameId;
    state = null;
    store.rid = '';
    document.body.classList.remove('in-room');
    window.Sound && window.Sound.setMode('normal');
    $('#meBox').innerHTML = '';
    $('#gameArea').innerHTML = '';
    if (gid) openLobby(gid); else backHome();
  }
  $('#leaveBtn').onclick = () => emit('leave', {}, backToLobby);
  $('#homeLink').onclick = (e) => { if (state) { e.preventDefault(); emit('leave', {}, backHome); } };
  $('#shareBtn').onclick = async () => {
    const url = `${location.origin}${location.pathname}?room=${state.code}`;
    try {
      if (navigator.share) await navigator.share({ title: window.Theme.isNoel() ? 'Vào chơi Noel với mình!' : 'Vào chơi Tết với mình!', text: `Phòng ${state.code} · Đóm Con Phát Sáng`, url });
      else { await navigator.clipboard.writeText(url); toast('Đã chép đường dẫn mời bạn!', true); }
    } catch (_) { /* người dùng hủy */ }
  };
  socket.on('kicked', () => { backHome(); toast('Bạn đã được mời ra khỏi phòng'); });

  /* -------- Phòng -------- */
  const memberOf = (pid) => state && state.members.find((m) => m.id === pid);
  const ctx = {
    get me() { return store.pid; },
    get code() { return state && state.code; },
    socket, toast,
    get isHost() { return state && state.hostId === store.pid; },
    name: (pid) => (memberOf(pid) ? memberOf(pid).name : '—'),
    member: memberOf,
    get members() { return state ? state.members : []; },
    act: (a, onOk) => emit('action', a, onOk),
    status: (html) => { const s = $('#controls .status'); if (s && s.said !== html) { s.said = html; s.innerHTML = html; } },
    local,
    rerender: () => render(),
  };

  function renderControls() {
    const g = state.game;
    const me = memberOf(store.pid);
    const idle = g.phase === 'waiting' || g.phase === 'ended';
    let html = '<div class="status" data-still=""></div>';
    if (ctx.isHost && idle) html += `<button class="btn gold" data-start>${g.phase !== 'ended' ? 'Bắt đầu' : state.gameId === 'xidach' ? 'Trận mới' : 'Ván mới'}</button>`;
    if (ctx.isHost && idle && state.meta.bots && state.members.filter((m) => m.seat).length < state.meta.maxPlayers) html += '<button class="btn ghost small" data-bot>+ Thêm Đóm máy</button>';
    if (idle && me) html += `<button class="btn ghost small" data-seat>${me.seat ? 'Đứng dậy xem' : 'Ngồi vào bàn'}</button>`;
    if (me && me.coins < 100) html += '<button class="btn red small" data-refill><span class="only-tet">Xin lì xì 🧧</span><span class="only-noel">Xin quà Noel 🎁</span></button>';
    patch($('#controls'), html);
  }
  $('#controls').onclick = (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if ('start' in t.dataset) emit('start');
    else if ('bot' in t.dataset) emit('addBot');
    else if ('seat' in t.dataset) emit('seat');
    else if ('refill' in t.dataset) emit('refill');
  };

  function renderMembers() {
    const g = state.game;
    const turn = g.turn;
    const sorted = state.members.slice().sort((a, b) => (b.seat - a.seat));
    const top = Math.max(...state.members.map(shownCoins));
    const starId = top > 1000 && state.members.filter((m) => shownCoins(m) === top).length === 1 ? state.members.find((m) => shownCoins(m) === top).id : null;
    patch($('#memberList'), sorted.map((m) => `
      <li data-key="${m.id}" class="${m.id === turn ? 'turn' : ''} ${m.connected ? '' : 'off'}">
        <span class="av">${esc(m.avatar || '✨')}</span>
        ${m.id === store.pid ? `<button class="hue" data-hue style="--hue:${nameColor(m.id)}" title="Đổi màu chat của bạn" aria-label="Đổi màu chat của bạn"></button>` : `<i class="hue" style="--hue:${nameColor(m.id)}"></i>`}
        <span class="nm">${esc(m.name)}${m.id === store.pid ? ' (bạn)' : ''}</span>
        ${m.id === state.hostId ? '<span class="tag host">Chủ</span>' : ''}
        ${m.isBot ? '<span class="tag">Máy</span>' : m.autoBot ? '<span class="tag">Máy đánh thay</span>' : ''}
        ${!m.seat ? '<span class="tag">Xem</span>' : ''}
        ${m.id === starId ? '<span class="tag star" title="Giàu xu nhất phòng">⭐ Tinh tú</span>' : ''}
        <span class="xu">${shownCoins(m).toLocaleString('vi-VN')}</span>
        ${ctx.isHost && m.id !== store.pid && m.id !== state.masterId && (g.phase === 'waiting' || g.phase === 'ended') ? `<button class="kick" data-kick="${m.id}" title="Mời ra">✕</button>` : ''}
      </li>`).join(''));
    const me = memberOf(store.pid);
    $('#meBox').innerHTML = me ? `${esc(me.avatar)} ${esc(me.name)} · <span class="coins">${shownCoins(me).toLocaleString('vi-VN')} xu</span>` : '';
  }
  $('#memberList').onclick = (e) => {
    if (e.target.closest('[data-hue]')) { emit('color', {}); return; }
    const b = e.target.closest('[data-kick]');
    if (b && confirm('Mời người này ra khỏi phòng?')) emit('kick', { pid: b.dataset.kick });
  };

  // Màu tên trong chat: máy chủ phát cho mỗi người một số, màu nào cũng đọc rõ trên giấy trắng.
  const NAME_COLORS = ['#c2410c', '#0b6b3a', '#1d4ed8', '#be185d', '#6d28d9', '#8a5a00', '#0f6f78', '#a21caf', '#4d6b0f', '#475569', '#b91c1c', '#7a3e1d'];
  const colorOf = (n) => NAME_COLORS[n] || '#1c2a6b';
  const nameColor = (pid) => colorOf(state.colors && state.colors[pid]);
  const who = (c) => `<span class="who" style="color:${nameColor(c.pid)}">${esc(c.name)}:</span>`;
  const FEELS = ['❤️', '😂', '👍', '😮', '😢', '😡'];
  let lastChat = null;
  let openMsg = null;  // tin đang mở thanh cảm xúc
  let replyTo = null;  // {code, id, name, text}: tin đang trả lời
  const chatText = (c) => (c.sticker ? `Sticker: ${CAPTION[c.sticker] || STICKERS[c.sticker] || ''}` : c.text || '');

  function msgHtml(c) {
    const body = c.system ? esc(c.text)
      : c.sticker && ART[c.sticker] ? `${who(c)}<span class="stk-art">${ART[c.sticker]}<em>${CAPTION[c.sticker]}</em></span>`
      : c.sticker ? `${who(c)} <span class="stk stk-${c.sticker}">${STICKERS[c.sticker] || ''}</span>`
      : `${who(c)} ${esc(c.text)}`;
    const quote = c.to ? `<button class="quote" data-goto="${c.to.id}">↩ ${c.to.name ? `<b style="color:${nameColor(c.to.pid)}">${esc(c.to.name)}</b> ` : ''}${esc(chatText(c.to))}</button>` : '';
    const feels = c.feels || [], open = openMsg === c.id, mine = feels.find((f) => f.pid === store.pid);
    const chips = feels.length ? `<div class="feels">${FEELS.map((e) => [e, feels.filter((f) => f.emoji === e)]).filter(([, l]) => l.length)
      .map(([e, l]) => `<button data-key="${e}" data-feel="${e}" class="${mine && mine.emoji === e ? 'mine' : ''}" title="${esc(l.map((f) => f.name).join(', '))}" aria-label="${e} ${l.length}, ${esc(l.map((f) => f.name).join(', '))}">${e} ${l.length}</button>`).join('')}</div>` : '';
    const bar = open ? `<div class="msg-bar">${FEELS.map((e) => `<button data-feel="${e}" class="${mine && mine.emoji === e ? 'mine' : ''}" aria-label="Thả ${e}">${e}</button>`).join('')}<button class="rep" data-reply>↩ Trả lời</button>
      ${feels.length ? `<small>${feels.map((f) => `${f.emoji} ${esc(f.name)}`).join(' · ')}</small>` : ''}</div>` : '';
    return `<div data-key="${c.id}" data-msg="${c.id}" class="msg ${open ? 'open' : ''} ${c.to && c.to.pid === store.pid && c.pid !== store.pid ? 'to-me' : ''}">${quote}
      <div class="line ${c.system ? 'sys' : c.sticker ? 'stk-line' : ''}">${body}</div><button class="more" data-more aria-expanded="${open}" aria-label="Thả cảm xúc hoặc trả lời">☺</button>${chips}${bar}</div>`;
  }

  function renderChat() {
    const log = $('#chatLog');
    if (replyTo && replyTo.code !== state.code) setReply(null);
    if (openMsg !== null && !state.chat.some((c) => c.id === openMsg)) openMsg = null;
    const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    const newest = `${state.code}.${state.chat.length ? state.chat[state.chat.length - 1].id : 0}`;
    const html = state.chat.map(msgHtml).join('');
    if (log.said === html) return;
    log.said = html;
    patch(log, html);
    if (atBottom || newest !== lastChat) log.scrollTop = log.scrollHeight;
    lastChat = newest;
  }

  function setReply(c) {
    replyTo = c ? { code: state.code, id: c.id } : null;
    $('#replyBar').classList.toggle('hidden', !c);
    if (!c) return;
    $('#replyText').innerHTML = `↩ Trả lời ${c.name ? `<b style="color:${nameColor(c.pid)}">${esc(c.name)}</b>: ` : ''}${esc(chatText(c))}`;
    $('#chatInput').focus();
  }
  $('#replyStop').onclick = () => setReply(null);
  $('#chatInput').onkeydown = (e) => { if (e.key === 'Escape' && replyTo) setReply(null); };

  $('#chatLog').onclick = (e) => {
    const row = e.target.closest('[data-msg]');
    if (!row) return;
    const id = Number(row.dataset.msg), feel = e.target.closest('[data-feel]'), go = e.target.closest('[data-goto]');
    if (go) {
      const src = $('#chatLog').querySelector(`[data-msg="${Number(go.dataset.goto)}"]`);
      if (!src) { toast('Tin gốc đã trôi mất rồi'); return; }
      src.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      if (src.animate) src.animate([{ background: 'rgba(232, 255, 107, .4)' }, { background: 'transparent' }], { duration: 1300 });
      return;
    }
    if (feel) { emit('feel', { id, emoji: feel.dataset.feel }); openMsg = null; }
    else if (e.target.closest('[data-reply]')) { openMsg = null; setReply(state.chat.find((c) => c.id === id)); }
    else if (String(window.getSelection())) return; // đang bôi đen để chép chữ
    else openMsg = openMsg === id ? null : id;
    renderChat();
    const bar = $('#chatLog .msg.open');
    if (bar) bar.scrollIntoView({ block: 'nearest' });
  };
  $('#stickers').innerHTML = Object.keys(CAPTION).map((k) => `<button class="stk-pick" data-s="${k}" title="${CAPTION[k]}" aria-label="${CAPTION[k]}">${ART[k]}</button>`).join('')
    + Object.entries(STICKERS).filter(([k]) => !ART[k]).map(([k, v]) => `<button class="stk stk-${k}" data-s="${k}">${v}</button>`).join('');
  $('#stickers').onclick = (e) => { const b = e.target.closest('[data-s]'); if (b) sendChat('sticker', { id: b.dataset.s }); };
  $('#stkToggle').onclick = () => $('#stickers').classList.toggle('hidden');
  const drawReacts = () => { $('#reacts').innerHTML = reacts().map((r) => `<button data-r="${r}" aria-label="Thả ${r}">${r}</button>`).join(''); };
  drawReacts();
  window.addEventListener('themechange', () => { drawAvatars(); drawReacts(); });
  $('#reacts').onclick = (e) => { const b = e.target.closest('[data-r]'); if (b) emit('react', { emoji: b.dataset.r }); };
  $('#chatForm').onsubmit = (e) => {
    e.preventDefault();
    const v = $('#chatInput').value.trim();
    if (v) sendChat('chat', { text: v }, () => { $('#chatInput').value = ''; });
  };
  function sendChat(ev, msg, onOk) {
    const r = replyTo;
    emit(ev, r ? { ...msg, re: r.id } : msg, () => { if (onOk) onOk(); if (r && replyTo === r) setReply(null); });
  }
  socket.on('react', ({ emoji, name }) => {
    const el = document.createElement('div');
    el.className = 'floater';
    el.innerHTML = `${esc(emoji)}<small>${esc(name)}</small>`;
    el.style.left = 10 + Math.random() * 80 + 'vw';
    el.addEventListener('animationend', () => el.remove());
    $('#floaters').appendChild(el);
  });

  for (const ev of ['cheer', 'boardPing']) socket.on(ev, (c) => {
    if (!state || !['cotuong', 'cothu', 'caro'].includes(state.gameId)) return;
    window.GameUI.xqCheer($('#gameArea'), state.game, store.pid, { ...c, color: colorOf(c.color) });
    snd(ev === 'cheer' ? 'pop' : 'hitmark');
  });

  let lastPhase = null;
  function render() {
    if (!state) return;
    if ($('#roomIcon').dataset.g !== state.gameId) { $('#roomIcon').dataset.g = state.gameId; $('#roomIcon').innerHTML = window.gameArt(state.gameId) || esc(state.meta.icon); }
    $('#roomName').textContent = state.meta.name;
    $('#roomCode').textContent = state.code;
    renderControls();
    renderMembers();
    renderChat();
    window.GameUI[state.gameId]($('#gameArea'), state.game, ctx);
    // Lô tô đang hô số thì đổi sang nhạc hội chợ.
    window.Sound && window.Sound.setMode(state.gameId === 'loto' && state.game.phase === 'playing' ? 'fair' : 'normal');
  }

    // Phát tiếng động theo thay đổi trạng thái trò chơi.
  function sounds(prev, s) {
    if (!prev || prev.code !== s.code) return;
    const a = prev.game, b = s.game;
    const lastChat = s.chat[s.chat.length - 1], prevChat = prev.chat[prev.chat.length - 1];
    if (lastChat && (!prevChat || lastChat.id !== prevChat.id) && (lastChat.sticker || (lastChat.to && lastChat.to.pid === store.pid && lastChat.pid !== store.pid))) snd('pop');
    if (a.phase !== b.phase && (b.phase === 'playing' || b.phase === 'betting')) snd(s.gameId === 'tienlen' || s.gameId === 'xidach' ? 'deal' : 'click');
    switch (s.gameId) {
      case 'caro': if (JSON.stringify(a.last) !== JSON.stringify(b.last) && b.last) snd('stone'); break;
      case 'cotuong': case 'cothu':
        if (b.ply !== a.ply && b.last) {
          setTimeout(() => snd(b.lastCap ? 'capture' : 'piece'), 330); // khi quân trượt tới nơi
          if (b.check && b.phase === 'playing') setTimeout(() => snd('check'), 450);
        }
        break;
      case 'tienlen': if (JSON.stringify(a.table) !== JSON.stringify(b.table) && b.table) snd('card'); break;
      case 'phom': if (JSON.stringify(a.lastDiscard) !== JSON.stringify(b.lastDiscard) || a.deck !== b.deck) snd('card'); break;
      case 'loto': break; // tiếng kèn hô số phát trong games2.js
      case 'vongquay':
        if (b.guessed && a.guessed && b.guessed.length > a.guessed.length && b.round === a.round) setTimeout(() => snd(b.event && /có \d+ chữ|giải đúng/.test(b.event.text) ? 'pop' : 'error'), 100);
        if (b.stage === 'solved' && a.stage !== 'solved') snd('win');
        break;
      case 'tracnghiem':
        if (b.stage === 'reveal' && a.stage !== 'reveal' && b.roundResult) snd(b.roundResult.gains[store.pid] ? 'pop' : (b.players || []).includes(store.pid) ? 'error' : 'pop');
        if (b.round !== a.round && b.phase === 'playing') snd('turn');
        break;
      case 'duxuan':
        if (b.dice && (!a.dice || a.dice.seq !== b.dice.seq)) snd('shake');
        if (b.turn !== a.turn && b.turn === store.pid && b.phase === 'playing') setTimeout(() => snd('turn'), 900);
        break;
      case 'doangia':
        if (b.stage === 'reveal' && a.stage !== 'reveal') snd('shake');
        if (b.round !== a.round && b.phase === 'playing') snd('turn');
        break;
      case 'xidach': {
        const cnt = (g) => Object.values(g.hands || {}).reduce((t, h) => t + h.count, 0) + ((g.dealer && g.dealer.cards) || []).length;
        if (a.phase === b.phase && cnt(b) > cnt(a)) snd('card');
        if (JSON.stringify(a.bets) !== JSON.stringify(b.bets)) snd('chip');
        if (a.opened && b.opened && Object.keys(b.opened).length > Object.keys(a.opened).length) snd('pop');
        break;
      }
      case 'baucua':
        if (JSON.stringify(a.bets) !== JSON.stringify(b.bets)) snd('chip');
        if (b.dice && !a.dice) { snd('shake'); setTimeout(() => snd('shake'), 700); setTimeout(() => snd('shake'), 1400); setTimeout(() => snd('pop'), 2250); }
        break;
    }
    if (b.turn === store.pid && a.turn !== store.pid && b.phase === 'playing') setTimeout(() => snd('turn'), 250);
  }

  // Đang lật bài thì giữ số xu cũ, tránh lộ kết quả trước khi nhà cái xét tới.
  const shownCoins = (m) => (local.coinHold && Date.now() < local.coinHold.until && m.id in local.coinHold.map ? local.coinHold.map[m.id] : m.coins);

  socket.on('state', (s) => {
    if (s.rid) store.rid = `${s.code}:${s.rid}`; // nhớ kèm mã phòng, để mở link mời phòng khác không bị nhầm
    sounds(state, s);
    const prevState = state;
    const prevPhase = lastPhase;
    state = s;
    lastPhase = s.game.phase;
    const g = s.game;
    if (s.gameId === 'baucua') {
      const key = g.dice ? g.round + g.dice.join() : null;
      if (key && key !== lastDice) local.justRolled = true;
      lastDice = key;
    }
    if ((s.gameId === 'cotuong' || s.gameId === 'cothu') && g.turn !== store.pid) local.xqSel = null;
    // Xì dách: hết mỗi ván thì nhà cái lật bài, đi xét từng nhà.
    if (s.gameId === 'xidach' && g.phase === 'reveal' && prevPhase !== 'reveal') local.revealAt = prevPhase ? Date.now() : null;
    if (prevPhase && prevPhase !== 'ended' && g.phase === 'ended') {
      const won = g.winner === store.pid || (g.result && g.result.winner === store.pid)
        || (g.results && (g.results[store.pid] > 0 || (g.results[store.pid] && g.results[store.pid].net > 0)));
      const inGame = (g.players || []).includes(store.pid) || (g.results && store.pid in g.results) || (g.bets && store.pid in g.bets);
      local.revealAt = s.gameId === 'baucua' ? Date.now() : null;
      const wait = s.gameId === 'baucua' ? 4600 : 600;
      if (s.gameId === 'baucua') {
        const hold = wait;
        local.coinHold = { until: Date.now() + hold, map: Object.fromEntries(((prevState && prevState.members) || []).map((m) => [m.id, m.coins])) };
        setTimeout(() => state && render(), hold + 50);
      }
      // Caro, cờ tướng, cờ thú hòa: không báo thua.
      const isDraw = 'winner' in g && g.winner == null && !g.results;
      const mine = g.results && g.results[store.pid];
      const net = typeof mine === 'number' ? mine : mine && mine.net;
      setTimeout(() => {
        if (won) { window.burst(window.Theme.isNoel() ? '🎄' : '🎆'); popup('win', net); snd('win'); window.Mascot && window.Mascot.say('win'); }
        else if (inGame && !(net === 0) && !isDraw) { popup('lose', net); snd('lose'); window.Mascot && window.Mascot.say('lose'); }
      }, wait);
    }
    if ($('#room').classList.contains('hidden')) enterRoom(s.code);
    lobbyGame = null;
    render();
  });

  // Thanh báo mất kết nối: hiện suốt lúc rớt mạng, tự ẩn khi nối lại.
  const netBar = document.createElement('div');
  netBar.className = 'net-bar hidden';
  netBar.setAttribute('role', 'status');
  netBar.textContent = 'Mất kết nối, đang nối lại… Ghế và xu của bạn vẫn được giữ.';
  document.body.appendChild(netBar);
  let everConnected = false;

  socket.on('connect', () => {
    netBar.classList.add('hidden');
    if (everConnected) toast('Đã nối lại ✨', true);
    everConnected = true;
    // Tự vào lại phòng khi mở link mời, tải lại trang hoặc rớt mạng.
    const code = (state && state.code) || new URLSearchParams(location.search).get('room');
    if (code && /^\d{4}$/.test(code)) {
      if (!store.name) {
        invited = code;
        $('#quickHome').textContent = 'Vào bàn được mời';
        $('#nameInput').focus();
        toast('Nhập tên của bạn để vào bàn được mời nhé!');
        return;
      }
      socket.emit('join', { code, name: store.name, avatar: store.avatar, rid: (state && state.rid) || (store.rid.startsWith(`${code}:`) ? store.rid.slice(code.length + 1) : '') }, (r) => {
        if (!r.ok) { toast(r.error); backHome(); }
      });
    }
  });
  socket.on('reload', () => location.reload());
  // Trình duyệt điện thoại hay ngắt kết nối khi để máy ngủ: quay lại tab thì nối ngay.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !socket.connected) socket.connect();
  });
  const startGame = new URLSearchParams(location.search).get('game');
  if (startGame && store.name) socket.once('games', () => openLobby(startGame));
  socket.on('disconnect', () => { netBar.classList.remove('hidden'); });
})();
