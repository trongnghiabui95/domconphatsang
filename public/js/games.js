/* Vẽ giao diện từng trò. Mỗi renderer nhận (area, g, ctx):
   g = trạng thái trò chơi từ máy chủ, ctx = { me, isHost, name(pid), member(pid), act(a), status(html), local } */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RANKS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2' };
  const SUITS = { s: '♠', c: '♣', d: '♦', h: '♥' };
  function cardHTML(id, cls = '') {
    if (!id) return `<div class="card back ${cls}"></div>`;
    const m = /^(\d+)([scdh])$/.exec(id);
    const r = RANKS[m[1]] || m[1];
    const red = m[2] === 'd' || m[2] === 'h';
    const s = SUITS[m[2]], pic = m[1] > 10 && m[1] < 14;
    return `<div class="card ${red ? 'red' : ''} ${cls}" data-id="${id}"><span class="tl">${r}<br>${s}</span><span class="ct ${pic ? 'pic' : ''}">${pic ? `<b>${r}</b>${s}` : s}</span><span class="tl br">${r}<br>${s}</span></div>`;
  }
  // Màn chờ của các trò bàn cờ, bài: hình minh họa và luật ngắn gọn.
  const intro = (art, text) => `<div class="intro"><div class="intro-art">${art}</div><p>${text}</p></div>`;
  const fanHTML = (ids) => `<div class="intro-fan">${ids.map((id, i) => `<span style="--i:${i - (ids.length - 1) / 2}">${cardHTML(id)}</span>`).join('')}</div>`;
  const patch = window.patch;
  const xu = (n) => `${n > 0 ? '+' : ''}${Number(n).toLocaleString('vi-VN')} xu`;
  const resCls = (n) => (n > 0 ? 'win' : n < 0 ? 'lose' : '');

  /* ---------------- Caro ---------------- */
  const MARK_X = '<svg viewBox="0 0 20 20"><path d="M4 4L16 16M16 4L4 16" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/></svg>';
  const MARK_O = '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="3.4"/></svg>';
  function caro(area, g, ctx) {
    const [p0, p1] = g.players || [];
    if (g.phase === 'waiting') {
      ctx.status('Cần 2 người ngồi bàn. Chủ phòng bấm <b>Bắt đầu</b> (có thể thêm Đóm máy).');
      patch(area, xqLevelBar(g, ctx) + intro(`<div class="intro-caro">${[1, 0, 2, 0, 1, 2, 2, 1, 1].map((v) => `<i class="${v === 1 ? 'x' : 'o'}">${v === 1 ? MARK_X : v === 2 ? MARK_O : ''}</i>`).join('')}</div>`, 'Bàn cờ caro 30×30, ai xếp đủ <b>5 quân liên tiếp</b> trước là thắng.'));
      area.onclick = (e) => xqLevelClick(e, ctx);
      return;
    }
    const myTurn = g.turn === ctx.me;
    ctx.status(g.phase === 'ended' ? `<b>${esc(g.result)}</b>` : myTurn ? '<b>Tới lượt bạn!</b>' : `Đang chờ <b>${esc(ctx.name(g.turn))}</b>…`);
    const seat = ctx.member(ctx.me), watching = !!seat && !seat.seat;
    const wl = new Set((g.winLine || []).map(([r, c]) => r * 100 + c));
    let cells = '';
    for (let r = 0; r < g.size; r++) for (let c = 0; c < g.size; c++) {
      const v = g.board[r][c];
      const last = g.last && g.last[0] === r && g.last[1] === c;
      const cls = [v === 0 ? 'x' : v === 1 ? 'o' : '', last ? 'last' : '', wl.has(r * 100 + c) ? 'wl' : ''].join(' ');
      cells += `<button class="${cls}" data-key="${r}-${c}" data-r="${r}" data-c="${c}" ${!watching && (v !== null || !myTurn) ? 'disabled' : ''} aria-label="Hàng ${r + 1} cột ${c + 1}${v === 0 ? ', X' : v === 1 ? ', O' : ''}">${v === 0 ? MARK_X : v === 1 ? MARK_O : ''}</button>`;
    }
    patch(area, `${xqLevelBar(g, ctx)}
      <div class="vs"><span class="p ${g.turn === p0 ? 'on' : ''}"><i class="vs-x">${MARK_X}</i> ${esc(ctx.name(p0))}</span><span class="v">vs</span><span class="p ${g.turn === p1 ? 'on' : ''}"><i class="vs-o">${MARK_O}</i> ${esc(ctx.name(p1))}</span></div>
      <div class="caro-scroll"><div class="caro ${myTurn && g.phase === 'playing' ? (ctx.me === p0 ? 'me-x' : 'me-o') : ''} ${wl.size ? 'over' : ''} ${watching ? 'watching' : ''}" style="grid-template-columns:repeat(${g.size},1fr)">${cells}<div class="xq-fx" data-key="fx" data-still="" aria-hidden="true"></div></div></div>
      ${watching ? cheerBar() : ''}
      ${g.phase === 'playing' && (g.players || []).includes(ctx.me) ? '<div class="actions"><button class="btn ghost small" data-resign>Xin thua</button></div>' : ''}`);
    // Điện thoại: bàn to hơn khung thì vuốt ngang dọc. Mở ván ở giữa bàn, nước mới nằm ngoài tầm nhìn thì cuộn tới.
    const box = area.querySelector('.caro-scroll'), key = g.last ? g.last.join() : 'start';
    const fresh = ctx.local.caroBox !== box;
    if ((box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1) && (fresh || box.dataset.at !== key)) {
      const cell = box.scrollWidth / g.size, at = g.last || [(g.size - 1) / 2, (g.size - 1) / 2];
      const y = (at[0] + 0.5) * cell, x = (at[1] + 0.5) * cell, pad = cell * 1.5;
      const seen = !fresh && x > box.scrollLeft + pad && x < box.scrollLeft + box.clientWidth - pad && y > box.scrollTop + pad && y < box.scrollTop + box.clientHeight - pad;
      if (!seen) box.scrollTo({ left: x - box.clientWidth / 2, top: y - box.clientHeight / 2, behavior: fresh ? 'auto' : 'smooth' });
    }
    ctx.local.caroBox = box; box.dataset.at = key;
    area.onclick = (e) => {
      if (xqLevelClick(e, ctx) || resignClick(e, ctx)) return;
      const cheer = e.target.closest('[data-cheer]'), b = e.target.closest('.caro button');
      if (watching && (cheer || b)) {
        ctx.socket.emit(cheer ? 'cheer' : 'boardPing', cheer ? { emoji: cheer.dataset.cheer } : { r: +b.dataset.r, c: +b.dataset.c }, (res) => { if (res && !res.ok) ctx.toast(res.error); });
        return;
      }
      if (b && !b.disabled) ctx.act({ type: 'move', r: +b.dataset.r, c: +b.dataset.c });
    };
  }
  function resignClick(e, ctx) {
    if (!e.target.closest('[data-resign]')) return false;
    if (confirm('Xin thua ván này?')) ctx.act({ type: 'resign' });
    return true;
  }

  /* ---------------- Cờ tướng ---------------- */
  const XQ = {
    r: { K: '帥', A: '仕', E: '相', H: '傌', R: '俥', C: '炮', P: '兵' },
    b: { K: '將', A: '士', E: '象', H: '馬', R: '車', C: '砲', P: '卒' },
  };
  const XQ_VI = { K: 'Tướng', A: 'Sĩ', E: 'Tượng', H: 'Mã', R: 'Xe', C: 'Pháo', P: 'Tốt' };
  // Bàn cờ tự vẽ: nền gỗ, vạch kép quanh viền, dấu ngắm ở chỗ pháo và tốt, chữ sông.
  function xqBoardSVG(flip = false) {
    const X = (c) => 50 + c * 100, Y = (r) => 50 + r * 100;
    let s = `<svg viewBox="0 0 900 1000" aria-hidden="true"><defs>
      <linearGradient id="xqWood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1cf92"/><stop offset=".5" stop-color="#e6bb78"/><stop offset="1" stop-color="#d9a964"/></linearGradient>
      <pattern id="xqGrain" width="900" height="60" patternUnits="userSpaceOnUse"><path d="M0 20 Q225 8 450 22 T900 18 M0 45 Q300 55 520 40 T900 48" stroke="#b9853e" stroke-opacity=".18" stroke-width="3" fill="none"/></pattern></defs>
      <rect width="900" height="1000" fill="url(#xqWood)"/><rect width="900" height="1000" fill="url(#xqGrain)"/>
      <rect x="50" y="450" width="800" height="100" fill="#9fd3e8" fill-opacity=".28"/>
      <g stroke="#6b3d12" stroke-width="3" fill="none">`;
    for (let r = 0; r < 10; r++) s += `<line x1="50" y1="${Y(r)}" x2="850" y2="${Y(r)}"/>`;
    for (let c = 0; c < 9; c++) {
      if (c === 0 || c === 8) s += `<line x1="${X(c)}" y1="50" x2="${X(c)}" y2="950"/>`;
      else s += `<line x1="${X(c)}" y1="50" x2="${X(c)}" y2="450"/><line x1="${X(c)}" y1="550" x2="${X(c)}" y2="950"/>`;
    }
    s += '<line x1="350" y1="50" x2="550" y2="250"/><line x1="550" y1="50" x2="350" y2="250"/>';
    s += '<line x1="350" y1="750" x2="550" y2="950"/><line x1="550" y1="750" x2="350" y2="950"/>';
    // Dấu ngắm hình chữ L ở vị trí pháo và tốt.
    const mark = (r, c) => {
      const x = X(c), y = Y(r), d = 10, l = 22;
      let m = '';
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        if ((c === 0 && sx < 0) || (c === 8 && sx > 0)) continue;
        m += `<path d="M${x + sx * d} ${y + sy * (d + l)} V${y + sy * d} H${x + sx * (d + l)}"/>`;
      }
      return m;
    };
    s += '<g stroke-width="2.5">';
    for (const [r, c] of [[2, 1], [2, 7], [7, 1], [7, 7], ...[0, 2, 4, 6, 8].flatMap((c) => [[3, c], [6, c]])]) s += mark(r, c);
    s += '</g><rect x="40" y="40" width="820" height="920" stroke-width="7"/><rect x="50" y="50" width="800" height="900" stroke-width="3"/></g>';
    s += '<text x="250" y="517" font-size="46" fill="#7a3f0e" text-anchor="middle" font-family="KaiTi, STKaiti, serif" letter-spacing="18">楚河</text>';
    s += '<text x="650" y="517" font-size="46" fill="#7a3f0e" text-anchor="middle" font-family="KaiTi, STKaiti, serif" letter-spacing="18">漢界</text>';
    // Số cột 1–9 đếm từ tay phải mỗi bên.
    for (let c = 0; c < 9; c++) {
      const cc = flip ? 8 - c : c; // cột thật đang hiện ở vị trí c
      s += `<text x="${X(c)}" y="27" font-size="22" fill="#5a2f0b" text-anchor="middle" font-weight="700">${flip ? 9 - cc : cc + 1}</text>`;
      s += `<text x="${X(c)}" y="990" font-size="22" fill="#5a2f0b" text-anchor="middle" font-weight="700">${flip ? cc + 1 : 9 - cc}</text>`;
    }
    return s + '</svg>';
  }
  const mmss = (ms) => { const t = Math.ceil(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  // Chủ bàn chọn độ khó của Đóm máy khi chưa vào ván.
  const XQ_LV_NOTE = { de: 'nghĩ 2 nước, hay đi lỏng', vua: 'tính 4 nước, biết khai cuộc', kho: 'tính sâu 7–9 nước, biết khai cuộc' };
  function xqLevelBar(g, ctx, note) {
    if (!g.clocks || g.phase === 'playing') return '';
    const host = ctx.isHost, me = ctx.member(ctx.me), pick = host || !!(me && me.seat);
    const clocks = g.clocks || [], cur = clocks.find((k) => k.minutes === g.minutes);
    return `<div class="tp-bar xq-lv">${g.levels ? `<div class="tp-head"><b>Độ khó Đóm máy</b><span class="muted">${esc((note || XQ_LV_NOTE)[g.level] || '')}</span></div>
      <div class="tp-chips">${Object.entries(g.levels).map(([k, n]) => `<button class="tp-chip ${g.level === k ? 'on' : ''}" data-lv="${k}" ${host ? '' : 'disabled'}>${k === 'kho' ? '🔥 ' : ''}${esc(n)}</button>`).join('')}</div>` : ''}
      ${cur ? `<div class="tp-head"${g.levels ? ' style="margin-top:8px"' : ''}><b>⏱️ Chọn loại giờ</b><span class="muted">${cur.minutes ? `mỗi bên tổng ${cur.minutes} phút, mỗi nước tối đa ${cur.move} giây, quá giờ là thua` : 'đánh thong thả'}</span></div>
      <div class="tp-chips">${clocks.map((k) => `<button class="tp-chip ${g.minutes === k.minutes ? 'on' : ''}" data-clk="${k.minutes}" ${pick ? '' : 'disabled'}>${k.minutes ? `${k.minutes} phút <small>· ${k.move}s/nước</small>` : 'Không giới hạn'}</button>`).join('')}</div>` : ''}</div>`;
  }
  function xqLevelClick(e, ctx) {
    const b = e.target.closest('[data-lv],[data-clk]');
    if (!b) return false;
    if (!b.disabled) ctx.act(b.dataset.lv ? { type: 'level', level: b.dataset.lv } : { type: 'clock', minutes: +b.dataset.clk });
    return true;
  }
  const SHOUT_MS = 1600, EAT_MS = 600;
  // Khán giả thả cảm xúc: bật lên ở quân vừa đi (chưa ai đi thì giữa sông). Ping (có r, c): nháy đúng ô được bấm.
  const CHEERS = ['👏', '🔥', '😂', '😱', '🤔', '💀', '❤️', '😴'];
  const cheerBar = () => `<div class="xq-cheers"><span>Bấm vào bàn cờ để ping một ô, hoặc cổ vũ nước vừa đi:</span>${CHEERS.map((e) => `<button data-cheer="${e}" aria-label="Thả ${e} lên bàn cờ">${e}</button>`).join('')}</div>`;
  function xqCheer(area, g, me, { emoji, name, color, ...ping }) {
    const box = area.querySelector('.xq-fx');
    if (!box) return;
    const rows = g.rows || g.size || 10, cols = g.cols || g.size || 9, last = g.last && g.last.slice(-2); // caro có g.size, cờ thú có g.rows và g.cols, cờ tướng 10 x 9
    let [r, c] = !emoji ? [ping.r, ping.c] : last || [(rows - 1) / 2, (cols - 1) / 2];
    if (!g.size && g.players && g.players[1] === me) { r = rows - 1 - r; c = cols - 1 - c; }
    while (box.children.length >= 8) box.firstChild.remove();
    const el = document.createElement('span');
    el.className = emoji ? 'xq-cheer' : 'xq-ping';
    el.style.setProperty('--hue', color);
    let x = ((c + 0.5) / cols) * 100, y = ((r + 0.5) / rows) * 100;
    // Lệch nhẹ mỗi cái một chỗ để không đè lên nhau; sát mép thì đẩy vào trong cho khỏi khuất.
    if (emoji) { x = Math.max(9, Math.min(91, x + (Math.random() - 0.5) * (g.size ? 6 : 16))); y = Math.max(g.size ? 8 : 20, y - Math.random() * 5); }
    let arrow = '';
    const view = box.closest('.caro-scroll');
    if (view) {
      // Bàn caro trên điện thoại chỉ thấy một phần: ở ngoài tầm nhìn thì hiện sát mép khung, ping thêm mũi tên chỉ hướng.
      const w = box.clientWidth, h = box.clientHeight, m = 34, px = (x / 100) * w, py = (y / 100) * h;
      const cx = Math.max(Math.min(m, w / 2), Math.min(w - m, Math.max(view.scrollLeft + m, Math.min(view.scrollLeft + view.clientWidth - m, px))));
      const cy = Math.max(Math.min(m, h / 2), Math.min(h - m, Math.max(view.scrollTop + m, Math.min(view.scrollTop + view.clientHeight - m, py))));
      const off = px < view.scrollLeft || px > view.scrollLeft + view.clientWidth || py < view.scrollTop || py > view.scrollTop + view.clientHeight;
      if (off) {
        x = (cx / w) * 100; y = (cy / h) * 100;
        if (!emoji) { el.classList.add('far'); arrow = `<svg viewBox="0 0 24 24" style="transform:rotate(${Math.round((Math.atan2(py - cy, px - cx) * 180) / Math.PI)}deg)"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`; }
      }
      // Tên không bị mép khung cắt mất.
      const sx = (x / 100) * w - view.scrollLeft;
      if (sx < 64) el.classList.add('at-l'); else if (sx > view.clientWidth - 64) el.classList.add('at-r');
      if (!emoji && (y / 100) * h - view.scrollTop < 60) el.classList.add('low');
    } else if (!emoji && r < 1) el.classList.add('low'); // hàng trên cùng thì ghi tên phía dưới
    el.style.left = `${x}%`;
    el.style.top = `${y}%`;
    el.innerHTML = `${emoji ? esc(emoji) : `<i>${arrow}</i>`}<small>${esc(name)}</small>`;
    el.addEventListener('animationend', (e) => { if (e.target === el) el.remove(); });
    box.appendChild(el);
  }
  // Xin đi lại, cầu hòa: người xin thấy đang chờ, đối thủ thấy hai nút trả lời.
  function xqAsk(g, ctx) {
    if (g.phase !== 'playing' || !g.canAsk) return '';
    const o = g.offer;
    if (o) {
      const undo = o.type === 'undo', mine = o.from === ctx.me;
      const foe = g.players.find((p) => p !== ctx.me);
      return `<div class="xq-ask ${mine ? '' : 'mine'}" data-key="ask" role="status"><p>${mine ? `Chờ <b>${esc(ctx.name(foe))}</b> ${undo ? 'cho đi lại' : 'nhận hòa'}` : `<b>${esc(ctx.name(o.from))}</b> ${undo ? 'xin đi lại nước vừa rồi' : 'muốn hòa ván này'}`}</p>
        ${mine ? '<button class="btn ghost small" data-ans="cancel">Rút lại</button>' : `<button class="btn small" data-ans="yes">${undo ? 'Cho đi lại' : 'Đồng ý hòa'}</button><button class="btn ghost small" data-ans="no">Không</button>`}</div>`;
    }
    const b = (what, text) => `<button class="btn ghost small ${g.canAsk[what] ? 'off' : ''}" data-ask="${what}" aria-disabled="${!!g.canAsk[what]}">${text}</button>`;
    return `<div class="actions" data-key="acts">${b('undo', `Xin đi lại (còn ${g.canAsk.undoLeft})`)}${b('draw', 'Cầu hòa')}<button class="btn ghost small" data-resign>Xin thua</button></div>`;
  }
  function xqAskClick(e, g, ctx) {
    const b = e.target.closest('[data-ask],[data-ans]');
    if (!b) return false;
    const { ask, ans } = b.dataset;
    if (ask && g.canAsk[ask]) ctx.toast(g.canAsk[ask]);
    else ctx.act(ask ? { type: 'ask', what: ask } : ans === 'cancel' ? { type: 'cancelAsk' } : { type: 'answer', ok: ans === 'yes' });
    return true;
  }
  // Hình dáng riêng của cờ tướng. Cờ thú (games10.js) dùng chung khung bàn cờ này với bộ hình khác.
  const XQ_SKIN = {
    rows: 10, cols: 9, cls: '', board: xqBoardSVG, names: XQ_VI, side: { r: 'Đỏ', b: 'Đen' },
    wait: () => '',
    face: (p) => `<span>${XQ[p.c][p.t]}</span>`,
    cap: (p) => `<i class="cap-${p.c}">${XQ[p.c][p.t]}</i>`,
    dot: { r: '帥', b: '將' },
    alarm: (p, r, c, g) => p.t === 'K' && p.c === g.turnColor, // quân cần nháy đỏ khi g.check
    checkText: 'Chiếu tướng!', shout: 'CHIẾU!',
    endShout: (res) => (/bí/.test(res) ? 'CHIẾU BÍ!' : null),
    side2: () => '',
  };
  const cotuong = (area, g, ctx) => chessTable(area, g, ctx, XQ_SKIN);
  function chessTable(area, g, ctx, K) {
    const { rows, cols } = K;
    const [red, black] = g.players || [];
    const L = ctx.local;
    clearInterval(L.xqClock);
    if (L.xqRoom !== ctx.code) { L.xqRoom = ctx.code; L.xqIds = L.xqSel = null; L.xqPly = undefined; } // sang bàn khác thì quên bàn cũ
    if (g.phase === 'waiting') {
      ctx.status('Cần 2 người ngồi bàn. Chủ phòng bấm <b>Bắt đầu</b> (có thể đấu với Đóm máy).');
      L.xqIds = null; L.xqPly = undefined;
      patch(area, `${xqLevelBar(g, ctx, K.note)}<div class="xq-wrap wait ${K.cls}"><div class="xq ${K.cls}"><div class="xq-bg" data-still="bg0">${K.board()}</div></div></div>${K.wait()}`);
      area.onclick = (e) => xqLevelClick(e, ctx);
      return;
    }
    const flip = ctx.me === black; // người đi sau nhìn từ phía mình
    const pos = (r, c) => {
      const rr = flip ? rows - 1 - r : r, cc = flip ? cols - 1 - c : c;
      return `left:${((cc + 0.5) / cols) * 100}%;top:${((rr + 0.5) / rows) * 100}%`;
    };
    const sel = L.xqSel;
    const myTurn = g.turn === ctx.me;
    const targets = sel && myTurn ? g.legal.filter((m) => m[0] === sel[0] && m[1] === sel[1]) : [];
    // Mỗi quân có mã riêng đi theo nó cả ván, nên đổi ô là tự trượt sang chỗ mới, không phải vẽ lại.
    const now = Date.now(), fresh = !!(g.last && L.xqIds && g.rev === L.xqRev && g.ply === L.xqPly + 1);
    if (!L.xqIds || g.rev !== L.xqRev || (g.ply !== L.xqPly && !fresh)) {
      if (L.xqIds) L.xqSel = null;
      L.xqSeq = (L.xqSeq || 0) + 1;
      L.xqIds = g.board.map((row, r) => row.map((p, c) => (p ? `${L.xqSeq}.${r}.${c}` : null)));
      L.xqEat = L.xqShout = null;
    }
    if (fresh) {
      const [fr, fc, tr, tc] = g.last;
      L.xqEat = g.lastCap ? { id: L.xqIds[tr][tc], p: g.lastCap, at: now } : null;
      L.xqIds[tr][tc] = L.xqIds[fr][fc]; L.xqIds[fr][fc] = null;
      L.xqMoved = now;
      if (g.check && g.phase === 'playing') L.xqShout = { at: now, ply: g.ply };
    }
    L.xqPly = g.ply; L.xqRev = g.rev;
    const sliding = now - (L.xqMoved || 0) < 400;
    let html = '';
    if (g.last) html += `<i class="xq-from" data-key="from${g.ply}" style="${pos(g.last[0], g.last[1])}"></i>`;
    if (L.xqEat && now - L.xqEat.at < EAT_MS + 200) html += `<span class="pc ${L.xqEat.p.c} xq-eaten" data-key="eat${g.ply}" style="${pos(g.last[2], g.last[3])}">${K.face(L.xqEat.p)}</span>`;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const p = g.board[r][c];
      if (!p) continue;
      const isLast = g.last && g.last[2] === r && g.last[3] === c;
      const checked = g.check && g.phase === 'playing' && K.alarm(p, r, c, g);
      const cls = ['pc', p.c, sel && sel[0] === r && sel[1] === c ? 'sel' : '', isLast ? 'lastTo' : '', checked ? 'checked' : '', isLast && sliding ? 'sliding' : ''].join(' ');
      html += `<button class="${cls}" data-key="${L.xqIds[r][c]}" style="${pos(r, c)}" data-r="${r}" data-c="${c}" title="${K.names[p.t]}" aria-label="${K.names[p.t]} ${K.side[p.c].toLowerCase()}">${K.face(p, r, c)}</button>`;
    }
    for (const m of targets) {
      html += `<button class="dot ${g.board[m[2]][m[3]] ? 'cap' : ''}" data-key="to${m.join('')}" style="${pos(m[2], m[3])}" data-to="${m[2]},${m[3]}" aria-label="Đi tới"></button>`;
    }
    if (g.phase === 'ended' && g.winner && L.xqEndShown !== g.ply) { L.xqEndShown = g.ply; L.xqShout = { at: now, ply: g.ply, end: true }; }
    if (L.xqShout && L.xqShout.ply === g.ply && now - L.xqShout.at < SHOUT_MS * (L.xqShout.end ? 1.7 : 1)) {
      html += `<div class="xq-shout ${L.xqShout.end ? 'end' : ''}" data-key="s${g.ply}${L.xqShout.end ? 'e' : ''}">${!L.xqShout.end ? K.shout : K.endShout(g.result) ? K.endShout(g.result) : /giờ|giây/.test(g.result) ? 'HẾT GIỜ!' : 'HẾT VÁN'}</div>`;
    }

    ctx.status(g.phase === 'ended' ? `<b>${esc(g.result)}</b>`
      : `${myTurn ? '<b>Tới lượt bạn!</b>' : `Lượt <b>${esc(ctx.name(g.turn))}</b> (${K.side[g.turnColor]})${ctx.member(g.turn) && ctx.member(g.turn).isBot ? ' · đang nghĩ… 🤔' : ''}`}${g.check ? ` · <span class="check-flag">${K.checkText}</span>` : ''}`);

    // Bảng tên + đồng hồ + quân đã ăn được của mỗi bên.
    const capsBy = (col) => g.captured.filter((q) => q.c !== col).map(K.cap).join('');
    const score = g.score || {}, [sa, sb] = score.ids || g.players; // thứ tự cố định dù đổi quân mỗi ván
    const plate = (pid, col) => `<div class="xq-plate ${g.turnColor === col && g.phase === 'playing' ? 'on' : ''} ${col}">
        <span class="xq-dot ${col}">${K.dot[col]}</span>
        <span class="nm">${esc(ctx.name(pid))}${pid === ctx.me ? ' (bạn)' : ''}</span>
        <b class="xq-score" title="Số ván đã thắng" aria-label="Đã thắng ${score[pid] || 0} ván">${score[pid] || 0}</b>
        <span class="xq-caps">${capsBy(col)}</span>
        ${g.moveLeft != null && g.turnColor === col ? `<span class="xq-mv" title="Thời gian còn lại cho nước này">${Math.ceil(g.moveLeft / 1000)}s</span>` : ''}
        ${g.timeLeft ? `<span class="xq-clock" data-col="${col}">${mmss(g.timeLeft[col])}</span>` : ''}
      </div>`;
    const seat = ctx.member(ctx.me), watching = !!seat && !seat.seat;
    const top = flip ? plate(red, 'r') : plate(black, 'b');
    const bottom = flip ? plate(black, 'b') : plate(red, 'r');
    const moves = g.moves.map((m, i) => (i % 2 === 0 ? `<li><b>${i / 2 + 1}.</b> <span class="mr">${esc(m.text)}</span>` : ` <span class="mb">${esc(m.text)}</span></li>`)).join('') + (g.moves.length % 2 ? '</li>' : '');
    patch(area, `${xqLevelBar(g, ctx, K.note)}
      <div class="xq-layout">
        <div class="xq-main">${top}
          <div class="xq-wrap ${K.cls}"><div class="xq ${K.cls} ${g.check && g.phase === 'playing' ? 'in-check' : ''} ${watching ? 'watching' : ''}"><div class="xq-bg" data-still="bg${flip}">${K.board(flip)}</div>${html}<div class="xq-fx" data-key="fx" data-still="" aria-hidden="true"></div><div class="xq-warn" data-key="warn" data-still="" aria-hidden="true"></div></div></div>
          ${bottom}
          ${watching ? cheerBar() : ''}
          ${xqAsk(g, ctx)}
        </div>
        <div class="xq-side"><div class="xq-tally"><span>${esc(ctx.name(sa))}</span><b>${score[sa] || 0} – ${score[sb] || 0}</b><span>${esc(ctx.name(sb))}</span>${score.draws ? `<small>Hòa ${score.draws}</small>` : ''}</div><h4>Biên bản</h4><ol class="xq-moves">${moves || '<li class="muted none">Chưa đi nước nào</li>'}</ol>${K.side2()}</div>
      </div>`);
    const ml = area.querySelector('.xq-moves');
    const asking = g.offer && g.offer.from !== ctx.me && g.canAsk ? `${g.offer.type}${g.ply}` : null;
    if (asking && asking !== L.xqAsking) window.Sound && window.Sound.play('click');
    L.xqAsking = asking;
    if (ml && L.xqListed !== g.moves.length) { L.xqListed = g.moves.length; ml.scrollTop = ml.scrollHeight; }

    // Sắp hết giờ (chỉ báo cho người đang tới lượt): còn 1 phút, 30 giây cả ván thì nhắc một lần,
    // 10 giây cuối của nước này hoặc cả ván thì viền bàn đỏ và đếm ngược ở khoảng sông. Ô này không chặn bấm quân.
    const warn = area.querySelector('.xq-warn');
    const setWarn = (sec, text) => {
      const v = sec ? `${sec}` : '';
      if (warn.dataset.sec === v) return;
      warn.dataset.sec = v;
      warn.classList.toggle('on', !!sec);
      warn.innerHTML = sec ? `<span><b>${sec}</b> ${text}</span>` : '';
    };
    if (!g.timeLeft || g.phase !== 'playing' || !myTurn) { setWarn(0); L.xqTotal = null; }

    // Đồng hồ chạy tại chỗ, không vẽ lại cả bàn.
    if (g.timeLeft && g.phase === 'playing') {
      // Tính từ lúc nhận tin máy chủ, không phải lúc vẽ lại (chọn quân cũng vẽ lại), kẻo đồng hồ nhảy ngược.
      if (L.xqG !== g) { L.xqG = g; L.xqAt = Date.now(); }
      const t0 = L.xqAt, base = { ...g.timeLeft }, col = g.turnColor;
      const tick = () => {
        const el = area.querySelector(`.xq-clock[data-col="${col}"]`);
        if (!el) return clearInterval(L.xqClock);
        const left = Math.max(0, base[col] - (Date.now() - t0));
        el.textContent = mmss(left);
        el.classList.toggle('low', left < 30000);
        const mv = area.querySelector('.xq-mv'), step = Math.max(0, g.moveLeft - (Date.now() - t0)), near = Math.min(left, step);
        if (mv) { mv.textContent = `${Math.ceil(step / 1000)}s`; mv.classList.toggle('low', step < 10000); }
        if (!myTurn) return;
        const crossed = L.xqTotal == null ? null : [60, 30].find((s) => L.xqTotal > s * 1000 && left <= s * 1000);
        L.xqTotal = left;
        if (crossed) {
          ctx.toast(`Bạn chỉ còn ${crossed === 60 ? '1 phút' : '30 giây'} cho cả ván!`);
          if (window.Sound) window.Sound.play('warn');
        }
        const sec = Math.ceil(near / 1000);
        setWarn(near <= 10000 ? sec : 0, left <= step ? 'giây cho cả ván' : 'giây cho nước này');
        if (sec > 0 && sec <= 10 && sec !== L.xqSec) {
          if (window.Sound) window.Sound.play(sec === 10 ? 'warn' : sec <= 3 ? 'tickHi' : 'tick');
          if ((sec === 10 || sec <= 3) && navigator.vibrate) navigator.vibrate(sec === 10 ? [120, 80, 120] : 80);
        }
        L.xqSec = sec;
      };
      tick();
      L.xqClock = setInterval(tick, 250);
    }

    area.onclick = (e) => {
      const cheer = e.target.closest('[data-cheer]'), say = (ev, msg) => ctx.socket.emit(ev, msg, (res) => { if (res && !res.ok) ctx.toast(res.error); });
      if (cheer) return say('cheer', { emoji: cheer.dataset.cheer });
      if (watching && e.target.closest('.xq')) {
        const q = area.querySelector('.xq-fx').getBoundingClientRect(), cell = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v * n)));
        let r = cell((e.clientY - q.top) / q.height, rows), c = cell((e.clientX - q.left) / q.width, cols);
        if (flip) { r = rows - 1 - r; c = cols - 1 - c; }
        return say('boardPing', { r, c });
      }
      if (xqLevelClick(e, ctx) || resignClick(e, ctx) || xqAskClick(e, g, ctx) || !myTurn) return;
      const dot = e.target.closest('[data-to]');
      if (dot && sel) {
        const [tr, tc] = dot.dataset.to.split(',').map(Number);
        L.xqSel = null;
        ctx.act({ type: 'move', fr: sel[0], fc: sel[1], tr, tc });
        return;
      }
      const pc = e.target.closest('.pc');
      if (pc) {
        const r = +pc.dataset.r, c = +pc.dataset.c;
        const mine = g.legal.some((m) => m[0] === r && m[1] === c);
        L.xqSel = mine && !(sel && sel[0] === r && sel[1] === c) ? [r, c] : null;
        ctx.rerender();
      }
    };
  }

  /* ---------------- Bầu cua ---------------- */
  const GOURD = '<svg viewBox="0 0 64 64"><path d="M32 4c2 0 3 2 3 4v4c6 2 8 7 7 12-1 4-4 6-4 6 9 3 14 11 13 20-1 9-9 12-19 12S14 59 13 50c-1-9 4-17 13-20 0 0-3-2-4-6-1-5 1-10 7-12V8c0-2 1-4 3-4z" fill="#7ab648" stroke="#3d6b1f" stroke-width="2"/><path d="M35 6c4-3 9-2 11 1" stroke="#3d6b1f" stroke-width="3" fill="none"/></svg>';
  const FACE_EMOJI = { nai: '🦌', bau: GOURD, ga: '🐓', ca: '🐟', cua: '🦀', tom: '🦐' };
  function baucua(area, g, ctx) {
    const seated = ctx.member(ctx.me)?.seat;
    const chip = ctx.local.chip || 10;
    const myBets = g.bets[ctx.me] || {};
    const totals = {};
    for (const b of Object.values(g.bets)) for (const [f, v] of Object.entries(b)) totals[f] = (totals[f] || 0) + v;
    // Hồi hộp: lắc bát ~2 giây, mở bát lộ từng con, rồi mới báo kết quả.
    const SHAKE = 2.2, DSTEP = 0.6;
    const since = g.dice && ctx.local.revealAt ? (Date.now() - ctx.local.revealAt) / 1000 : 99;
    const doneAt = SHAKE + DSTEP * 3 + 0.4;
    const shaking = since < SHAKE;
    const revealing = since < doneAt;
    const anim = (delay) => (since < delay + 1 ? ` reveal" style="animation-delay:${(delay - since).toFixed(2)}s` : '');
    clearTimeout(ctx.local.bcTimer);
    if (revealing) ctx.local.bcTimer = setTimeout(() => ctx.local.revealAt && ctx.rerender(), Math.max(150, ((shaking ? SHAKE : doneAt) - since) * 1000 + 30));
    const hits = {};
    if (!revealing) for (const d of g.dice || []) hits[d] = (hits[d] || 0) + 1;
    if (g.phase === 'waiting') ctx.status('Chủ phòng làm nhà cái. Bấm <b>Bắt đầu</b> để mọi người đặt cược.');
    else if (g.phase === 'betting') ctx.status(`Ván ${g.round}: đặt cược đi nào! ${ctx.isHost ? 'Xong thì bấm <b>Mở bát</b>.' : 'Chờ chủ phòng mở bát…'}`);
    else if (shaking) ctx.status('<b>Nhà cái đang lắc bát…</b> 🥣🥣🥣');
    else if (revealing) ctx.status('<b>Mở bát!</b> 👀');
    else ctx.status(`Kết quả: <b>${g.dice.map((d) => g.faceNames[d]).join(' · ')}</b>`);
    const tiles = g.faces.map((f) => `
      <button class="bc-tile ${hits[f] ? 'hit' : ''}" data-face="${f}" ${g.phase !== 'betting' || !seated ? 'disabled' : ''}>
        <span class="em">${FACE_EMOJI[f]}</span><span class="fn">${g.faceNames[f]}</span>
        ${myBets[f] ? `<span class="mine" data-key="m${myBets[f]}">${myBets[f]}</span>` : ''}
        ${totals[f] ? `<span class="all">Cả bàn ${totals[f]}</span>` : ''}
      </button>`).join('');
    // Đĩa sứ, ba hột và cái bát úp: lắc thì cả bộ rung, mở thì bát nhấc lên rồi hột hiện từng con.
    const dice = `<div class="bc-set ${shaking ? 'shaking' : g.dice ? 'open' : ''}">
        <div class="bc-plate"></div>
        <div class="dice">${g.dice && !shaking ? g.dice.map((d, i) => `<div data-key="d${g.round}.${i}" class="die${anim(SHAKE + DSTEP * i)}">${FACE_EMOJI[d]}</div>`).join('') : ''}</div>
        <div class="bc-lid"><i></i><span>${shaking ? 'Lắc lắc lắc…' : g.phase === 'betting' ? 'Đặt đi nào!' : ''}</span></div>
      </div>`;
    let results = '';
    if (g.results && !revealing) {
      results = '<div class="result-box reveal"><h4>Kết quả ván</h4>' + Object.entries(g.results)
        .map(([p, n]) => `<div>${esc(ctx.name(p))}: <b class="${resCls(n)}">${xu(n)}</b></div>`).join('') + '</div>';
    }
    patch(area, `
      ${dice}${results}
      <div class="bc-board">${tiles}</div>
      ${g.phase === 'betting' && seated ? `
        <div class="chips">${g.chips.map((c) => `<button class="chip c${c} ${c === chip ? 'on' : ''}" data-chip="${c}">${c}</button>`).join('')}</div>
        <div class="actions"><button class="btn ghost small" data-clear>Xóa cược của tôi</button>
        ${ctx.isHost ? '<button class="btn red" data-roll>Mở bát 🥣</button>' : ''}</div>` : ''}
      ${!seated ? '<p class="muted" style="text-align:center">Bạn đang xem. Bấm "Ngồi vào bàn" để chơi.</p>' : ''}
      ${g.history.length ? `<div class="history">${(revealing ? g.history.slice(1) : g.history).map((h) => `<span>${h.map((d) => (d === 'bau' ? GOURD : FACE_EMOJI[d])).join('')}</span>`).join('')}</div>` : ''}`);
    area.onclick = (e) => {
      const t = e.target.closest('[data-face],[data-chip],[data-clear],[data-roll]');
      if (!t || t.disabled) return;
      if (t.dataset.chip) { ctx.local.chip = +t.dataset.chip; ctx.rerender(); } else if (t.dataset.face) ctx.act({ type: 'bet', face: t.dataset.face, amount: chip });
      else if ('clear' in t.dataset) ctx.act({ type: 'clear' });
      else if ('roll' in t.dataset) ctx.act({ type: 'roll' });
    };
  }

  /* ---------------- Xì dách ---------------- */
  // Nhịp lật bài xì dách: nhà cái lật mỗi lá XD_STEP giây, sau đó xét từng nhà XD_CHECK giây.
  const XD_STEP = 1.3, XD_CHECK = 2;
  function xdTimeline(g) {
    // Nhà cái đã mở bài ai đó thì bài nhà cái lộ sẵn, chỉ còn đi xét những nhà chưa mở.
    const n = g.unopened.length < g.players.length ? 1 : g.dealer.cards.length || 2;
    const afterDealer = XD_STEP * (n - 1) + 1.4;
    const check = (i) => afterDealer + i * XD_CHECK;
    const np = g.unopened.length;
    const end = check(np);
    const marks = [];
    for (let i = 1; i < n; i++) marks.push(XD_STEP * i);
    marks.push(afterDealer);
    for (let i = 0; i <= np; i++) marks.push(check(i));
    return { afterDealer, check, end, marks };
  }
  const loc = (n) => `${Number(n).toLocaleString('vi-VN')} lộc`;
  // Chủ phòng chọn ai làm cái và số vốn trước khi vào trận.
  function xdOpts(g, ctx) {
    const off = ctx.isHost ? '' : 'disabled';
    const chip = (on, attr, text) => `<button class="tp-chip ${on ? 'on' : ''}" ${attr} aria-pressed="${on}" ${off}>${text}</button>`;
    return `<div class="tp-bar xd-opts"><div class="tp-head"><b>Ai làm cái</b><span class="muted">${g.caiMode === 'chu' ? 'chủ phòng tự rút, tự dằn, đấu cả bàn' : 'cả bàn cùng đấu với máy'}</span></div>
      <div class="tp-chips">${chip(g.caiMode === 'chu', 'data-cai="chu"', 'Chủ phòng')}${chip(g.caiMode === 'may', 'data-cai="may"', 'Đóm máy')}</div>
      <div class="tp-head" style="margin-top:10px"><b>Vốn vào trận</b><span class="muted">hết lộc là thua</span></div>
      <div class="tp-chips">${g.stacks.map((v) => chip(g.stack === v, `data-stack="${v}"`, loc(v))).join('')}</div></div>`;
  }
  function xidach(area, g, ctx) {
    clearInterval(ctx.local.xdClock);
    clearTimeout(ctx.local.xdTimer);
    const click = (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      const d = t.dataset, input = area.querySelector('#xdBet');
      if (d.cai) ctx.act({ type: 'opts', cai: d.cai });
      else if (d.stack) ctx.act({ type: 'opts', stack: +d.stack });
      else if (d.open) ctx.act({ type: 'open', pid: d.open });
      else if (d.q) input.value = d.q;
      else if ('bet' in d) ctx.act({ type: 'bet', amount: +input.value });
      else if ('stop' in d) { if (confirm('Dừng trận này? Không ai thắng, xu góp hũ được trả lại.')) ctx.act({ type: 'stop' }); } else for (const k of ['deal', 'hit', 'stand']) if (k in d) ctx.act({ type: k });
    };
    area.onclick = click;
    if (g.phase === 'waiting') {
      ctx.status(ctx.isHost ? 'Chọn ai làm cái và số vốn rồi bấm <b>Bắt đầu</b>.' : 'Chờ chủ phòng bắt đầu trận.');
      patch(area, xdOpts(g, ctx) + intro(fanHTML(['14s', '13h']), `Mỗi nhà con vào trận với <b>${loc(g.stack)}</b>, nhà cái cầm bằng cả bàn cộng lại. Ai hết lộc là thua, nhà cái cháy túi thì nhà con giàu nhất thắng. Mỗi người góp ${g.entry} xu, người thắng ăn cả hũ.`));
      return;
    }
    // Nhà cái lật từng lá thật chậm, rồi đi xét bài từng nhà một.
    const L = ctx.local, showing = g.phase === 'reveal', open = showing || g.phase === 'ended';
    const since = showing && L.revealAt ? (Date.now() - L.revealAt) / 1000 : 99;
    const T = xdTimeline(g);
    const anim = (delay) => (since < delay + 1 ? ` reveal" style="animation-delay:${(delay - since).toFixed(2)}s` : '');
    const shown = g.unopened.length < g.players.length; // đã mở bài ít nhất một nhà
    const inGame = g.players.includes(ctx.me), isCai = g.cai === ctx.me;
    const caiName = isCai ? 'bạn' : esc(g.caiName);
    const checking = showing && since >= T.afterDealer && since < T.end
      ? g.unopened.findIndex((p, i) => since >= T.check(i) && since < T.check(i) + XD_CHECK) : -1;
    const clock = g.left != null ? ' <span class="xd-left"></span>' : '';
    if (g.phase === 'ended') ctx.status(`<b>${esc(g.result.text)}</b>`);
    else if (g.phase === 'betting') ctx.status(`Ván ${g.round}: ${isCai ? 'chờ các nhà con đặt cược' : inGame ? (g.bets[ctx.me] ? 'đã đặt, chờ người khác' : '<b>đặt cược đi nào</b>') : 'các nhà đang đặt cược'}${clock}`);
    else if (g.phase === 'playing') ctx.status((g.turn === ctx.me ? `<b>${isCai ? 'Nhà cái tới lượt' : 'Tới lượt bạn'}:</b> ${!isCai ? 'rút thêm hay dằn?' : g.canOpen ? 'mở bài từng nhà, hoặc rút thêm' : `đủ ${g.caiMin} điểm mới được mở bài`}` : g.turn === g.cai ? `Nhà cái <b>${esc(g.caiName)}</b> đang ${shown ? 'mở bài từng nhà' : 'rút bài'}` : `Lượt của <b>${esc(ctx.name(g.turn))}</b>`) + clock);
    else if (since < T.afterDealer) ctx.status('<b>Nhà cái đang lật bài…</b> 🥁');
    else if (checking >= 0) ctx.status(`<b>Nhà cái xét bài ${g.unopened[checking] === ctx.me ? 'bạn' : esc(ctx.name(g.unopened[checking]))}…</b> 👀`);
    else ctx.status('Xét xong, sắp qua ván mới.');
    // Vẽ lại đúng lúc chuyển bước (lật lá, xét từng nhà).
    if (showing && since < T.end + 1) {
      const next = T.marks.concat(g.unopened.map((p, i) => T.check(i) + 1.1)).sort((x, y) => x - y).find((m) => m > since + 0.01);
      if (next !== undefined) L.xdTimer = setTimeout(() => L.revealAt && ctx.rerender(), (next - since) * 1000 + 30);
    }
    // Lộc còn lại chỉ đổi khi đã xét tới, để không lộ kết quả sớm.
    const chipsOf = (p, at) => g.chips[p] - (showing && since < at && g.res[p] ? g.res[p].net : 0);
    const caiChips = chipsOf(g.cai, T.check(g.unopened.length - 1) + 1.1);
    const crown = (p) => (g.phase === 'ended' && g.result.winners.includes(p) ? ' 🏆' : '');
    const dealer = `<div class="seat dealer-seat ${(showing && since < T.afterDealer) || g.turn === g.cai ? 'turn' : ''} ${caiChips ? '' : 'passed'}"><div class="nm">Nhà cái: ${caiName}${crown(g.cai)}</div>
      <div class="xd-chips">${caiChips ? loc(caiChips) : 'Cháy túi'}</div>
      <div class="hand overlap">${g.dealer.cards.map((c, i) => cardHTML(c, 'sm' + (i > 0 && !isCai && !shown ? anim(XD_STEP * i) : ''))).join('')}</div>
      ${g.dealer.info ? `<div class="sub2 big-info${isCai || shown ? '' : anim(T.afterDealer - 0.5)}">${esc(g.dealer.info)}</div>` : ''}</div>`;
    const seats = g.cons.map((p) => {
      const o = g.opened[p], idx = g.unopened.indexOf(p), at = o ? -9 : T.check(Math.max(0, idx));
      const h = g.hands[p], r = open ? g.res && g.res[p] : o, left = chipsOf(p, at + 1.1);
      return `<div data-key="${p}" class="seat ${g.turn === p || (idx >= 0 && checking === idx) ? 'turn' : ''} ${idx >= 0 && checking === idx ? 'xd-checking' : ''} ${left ? '' : 'passed'}">
        <div class="nm">${esc(ctx.name(p))}${p === ctx.me ? ' (bạn)' : ''}${crown(p)}</div>
        <div class="xd-chips">${left ? loc(left) : 'Hết lộc'}</div>
        ${!g.players.includes(p) ? '' : `<div class="sub2">${g.bets[p] ? `Cược ${Number(g.bets[p]).toLocaleString('vi-VN')}` : 'Chưa đặt'}</div>`}
        ${h ? `<div class="hand overlap">${showing && p !== ctx.me && since < at
    ? h.cards.map(() => cardHTML(null, 'sm')).join('') // chưa tới lượt xét: vẫn úp
    : h.cards.map((c, k) => cardHTML(c, 'sm' + (p !== ctx.me ? anim(at + 0.15 * k) : ''))).join('')}</div>` : ''}
        ${h && h.info ? `<div class="sub2${p !== ctx.me ? anim(at + 0.7) : ''}">${esc(h.info)}</div>` : ''}
        ${r ? `<div class="res ${resCls(r.net)}${anim(at + 1.1)}">${r.net ? `${r.net > 0 ? '+' : ''}${loc(r.net)}` : 'Hòa'}</div>` : g.status[p] === 'stand' && g.phase === 'playing' ? '<div class="sub2">Đã dằn</div>' : ''}
        ${g.canOpen && !o && idx >= 0 ? `<button class="btn gold small xd-open" data-open="${p}" aria-label="Mở bài ${esc(ctx.name(p))}">Mở bài</button>` : ''}
      </div>`;
    }).join('');
    let mine = '';
    if (g.phase === 'betting' && inGame) {
      const max = g.chips[ctx.me], start = Math.min(max, Math.max(g.myMin, g.bets[ctx.me] || g.lastBet || g.myMin));
      const quick = [...new Set([g.myMin, g.myMin * 2, g.myMin * 4].filter((v) => v < max))];
      mine = `<div class="actions" data-key="bet${g.round}">
        <input class="bet-input" id="xdBet" type="number" inputmode="numeric" min="${g.myMin}" max="${max}" step="10" value="${start}" aria-label="Số lộc cược"/>
        ${quick.map((v) => `<button class="btn ghost small" data-q="${v}">${v}</button>`).join('')}<button class="btn ghost small" data-q="${max}">Tất tay</button>
        <button class="btn gold" data-bet>${g.bets[ctx.me] ? 'Đổi cược' : 'Đặt cược'}</button></div>`;
    } else if (g.phase === 'playing' && g.turn === ctx.me) {
      const cards = isCai ? g.dealer.cards : g.hands[ctx.me].cards;
      mine = `<div class="hand">${cards.map((c) => cardHTML(c)).join('')}</div>
        <div class="actions"><button class="btn gold" data-hit>Rút bài</button><button class="btn red" data-stand ${isCai && !g.canOpen ? 'disabled' : ''}>${isCai ? (shown ? 'Mở hết còn lại' : 'Mở hết') : 'Dằn'}</button></div>`;
    } else if (!inGame && !isCai && !open) {
      mine = `<p class="muted" style="text-align:center">${g.cons.includes(ctx.me) ? 'Bạn hết lộc rồi, ngồi xem tới hết trận nhé.' : 'Bạn đang xem trận này.'}</p>`;
    }
    const live = g.phase !== 'ended';
    const run = live && (ctx.isHost || isCai) ? `<div class="actions" data-key="run">${g.phase === 'betting' ? '<button class="btn red small" data-deal>Chia bài luôn</button>' : ''}${ctx.isHost ? '<button class="btn ghost small" data-stop>Dừng trận</button>' : ''}</div>` : '';
    patch(area, `${live ? `<p class="xd-info">Ván ${g.round}, cược tối thiểu ${loc(g.minBet)}, hũ ${g.pot} xu</p>` : xdOpts(g, ctx)}${dealer}<div class="seats xd-seats">${seats}</div>${mine}${run}`, () => '.dealer-seat .nm');
    if (g.left != null) {
      const end = Date.now() + g.left;
      const tick = () => { const el = document.querySelector('.xd-left'); if (el) el.textContent = `(còn ${Math.max(0, Math.ceil((end - Date.now()) / 1000))} giây)`; };
      tick();
      L.xdClock = setInterval(tick, 500);
    }
  }

  /* ---------------- Tiến lên ---------------- */
  const TYPE_VI = { single: 'Rác', pair: 'Đôi', triple: 'Sám cô', quad: 'Tứ quý', straight: 'Sảnh', pairseq: 'Đôi thông' };
  function tienlen(area, g, ctx) {
    if (g.phase === 'waiting') {
      ctx.status('Cần 2–4 người ngồi bàn. Thiếu người thì chủ phòng bấm <b>Thêm Đóm máy</b>.');
      patch(area, intro(fanHTML(['12h', '13d', '14c', '15s', '15h']), 'Mỗi người 13 lá, <b>ai hết bài trước thắng</b>. Heo bị chặt bởi tứ quý hoặc 3 đôi thông.'));
      area.onclick = null;
      return;
    }
    const sel = ctx.local.tlSel || (ctx.local.tlSel = new Set());
    for (const id of [...sel]) if (!g.hand.includes(id)) sel.delete(id);
    const myTurn = g.turn === ctx.me;
    if (g.phase === 'playing') ctx.status(myTurn ? `<b>Tới lượt bạn${g.table ? '' : ', ra bài mới'}!</b>` : `Lượt của <b>${esc(ctx.name(g.turn))}</b>`);
    else ctx.status(`<b>${esc(ctx.name(g.result.winner))}</b> về nhất! Chủ phòng bấm <b>Ván mới</b>.`);
    const others = g.players.filter((p) => p !== ctx.me);
    const seats = others.map((p) => {
      const line = g.result && g.result.lines.find((l) => l.pid === p);
      return `<div data-key="${p}" data-pid="${p}" class="seat ${g.turn === p ? 'turn' : ''} ${g.passed.includes(p) ? 'passed' : ''}">
        <div class="nm">${esc(ctx.name(p))}</div>
        <div class="sub2 ${g.counts[p] <= 3 && !g.result ? 'few' : ''}">${g.counts[p]} lá${g.passed.includes(p) ? ' · bỏ lượt' : ''}</div>
        ${g.allHands ? `<div class="hand overlap">${g.allHands[p].map((c) => cardHTML(c, 'xs')).join('')}</div>` : `<div class="hand overlap backs">${Array.from({ length: Math.min(g.counts[p], 13) }, () => cardHTML(null, 'xs')).join('')}</div>`}
        ${line ? `<div class="res lose">${line.cong ? 'Cóng! ' : ''}${xu(line.pay)}</div>` : ''}
        ${g.result && g.result.winner === p ? `<div class="res win">Nhất · ${xu(g.result.pot)}</div>` : ''}
      </div>`;
    }).join('');
    const table = g.table
      ? `<div class="sub2">${esc(ctx.name(g.table.pid))} đánh ${TYPE_VI[g.table.type] || ''}</div><div class="hand">${g.table.cards.map((c) => cardHTML(c)).join('')}</div>`
      : `<div class="tl-empty">${g.phase === 'playing' ? (myTurn ? 'Bàn trống, bạn ra bài đi!' : 'Bàn trống') : ''}</div>`;
    const inGame = g.players.includes(ctx.me);
    let mine = '';
    if (inGame) {
      mine = `<div class="seat ${myTurn ? 'turn' : ''}" style="margin-top:6px">
        <div class="nm">Bài của bạn · ${g.hand.length} lá ${g.result && g.result.winner === ctx.me ? `<span class="win">· Nhất ${xu(g.result.pot)}</span>` : ''}
        ${g.result && g.result.lines.find((l) => l.pid === ctx.me) ? `<span class="lose">· ${xu(g.result.lines.find((l) => l.pid === ctx.me).pay)}</span>` : ''}</div>
        <div class="hand" id="myHand">${g.hand.map((c) => cardHTML(c, 'pick' + (sel.has(c) ? ' sel' : ''))).join('')}</div>
        ${g.phase === 'playing' ? `<div class="actions">
          <button class="btn gold" data-play ${!myTurn || !sel.size ? 'disabled' : ''}>Đánh</button>
          <button class="btn ghost" data-pass ${!myTurn || !g.table ? 'disabled' : ''}>Bỏ lượt</button>
          <button class="btn ghost small" data-unsel ${!sel.size ? 'disabled' : ''}>Bỏ chọn</button></div>` : ''}
      </div>`;
    }
    patch(area, `<div class="seats opp ${g.allHands ? 'open' : ''}">${seats}</div><div class="table-center felt-ring">${table}</div>${mine}`,
      (el) => (el.closest('.table-center') ? `[data-pid="${g.table && g.table.pid}"] .hand` : el.closest('#myHand') ? '.table-center' : null));
    area.onclick = (e) => {
      const c = e.target.closest('#myHand .card');
      if (c) { const id = c.dataset.id; sel.has(id) ? sel.delete(id) : sel.add(id); ctx.rerender(); return; }
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      if ('play' in t.dataset) ctx.act({ type: 'play', cards: [...sel] }, () => sel.clear());
      else if ('pass' in t.dataset) ctx.act({ type: 'pass' });
      else if ('unsel' in t.dataset) { sel.clear(); ctx.rerender(); }
    };
  }

  window.GameUI = { caro, cotuong, chessTable, xqCheer, baucua, xidach, tienlen, esc, cardHTML, intro, fanHTML };
})();
