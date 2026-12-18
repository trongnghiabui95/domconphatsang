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
    return `<div class="card ${red ? 'red' : ''} ${cls}" data-id="${id}"><span class="tl">${r}<br>${SUITS[m[2]]}</span><span class="ct">${SUITS[m[2]]}</span></div>`;
  }
  const xu = (n) => `${n > 0 ? '+' : ''}${Number(n).toLocaleString('vi-VN')} xu`;
  const resCls = (n) => (n > 0 ? 'win' : n < 0 ? 'lose' : '');

  /* ---------------- Caro ---------------- */
  const MARK_X = '<svg viewBox="0 0 20 20"><path d="M4 4L16 16M16 4L4 16" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/></svg>';
  const MARK_O = '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="3.4"/></svg>';
  function caro(area, g, ctx) {
    const [p0, p1] = g.players || [];
    if (g.phase === 'waiting') {
      ctx.status('Cần 2 người ngồi bàn. Chủ phòng bấm <b>Bắt đầu</b> (có thể thêm Đóm máy).');
      area.innerHTML = '<p class="muted" style="text-align:center;padding:60px 10px">Bàn cờ caro 15×15, ai xếp đủ 5 quân liên tiếp trước là thắng.</p>';
      return;
    }
    const myTurn = g.turn === ctx.me;
    ctx.status(g.phase === 'ended' ? `<b>${esc(g.result)}</b>` : myTurn ? '<b>Tới lượt bạn!</b>' : `Đang chờ <b>${esc(ctx.name(g.turn))}</b>…`);
    const wl = new Set((g.winLine || []).map(([r, c]) => r * 100 + c));
    let cells = '';
    for (let r = 0; r < g.size; r++) for (let c = 0; c < g.size; c++) {
      const v = g.board[r][c];
      const last = g.last && g.last[0] === r && g.last[1] === c;
      const cls = [v === 0 ? 'x' : v === 1 ? 'o' : '', last ? 'last' : '', wl.has(r * 100 + c) ? 'wl' : ''].join(' ');
      cells += `<button class="${cls}" data-r="${r}" data-c="${c}" ${v !== null || !myTurn ? 'disabled' : ''} aria-label="Hàng ${r + 1} cột ${c + 1}${v === 0 ? ', X' : v === 1 ? ', O' : ''}">${v === 0 ? MARK_X : v === 1 ? MARK_O : ''}</button>`;
    }
    area.innerHTML = `${xqLevelBar(g, ctx)}
      <div class="vs"><span class="${g.turn === p0 ? 'on' : ''}"><i class="vs-x">${MARK_X}</i> ${esc(ctx.name(p0))}</span><span>vs</span><span class="${g.turn === p1 ? 'on' : ''}"><i class="vs-o">${MARK_O}</i> ${esc(ctx.name(p1))}</span></div>
      <div class="caro" style="grid-template-columns:repeat(${g.size},1fr)">${cells}</div>
      ${g.phase === 'playing' && (g.players || []).includes(ctx.me) ? '<div class="actions"><button class="btn ghost small" data-resign>Xin thua</button></div>' : ''}`;
    area.querySelector('.caro').onclick = (e) => {
      const b = e.target.closest('button[data-r]');
      if (b && !b.disabled) ctx.act({ type: 'move', r: +b.dataset.r, c: +b.dataset.c });
    };
    xqLevelClick(area, ctx);
    const rs = area.querySelector('[data-resign]');
    if (rs) rs.onclick = () => confirm('Xin thua ván này?') && ctx.act({ type: 'resign' });
  }

  /* ---------------- Cờ tướng ---------------- */
  const XQ = {
    r: { K: '帥', A: '仕', E: '相', H: '傌', R: '俥', C: '炮', P: '兵' },
    b: { K: '將', A: '士', E: '象', H: '馬', R: '車', C: '砲', P: '卒' },
  };
  const XQ_VI = { K: 'Tướng', A: 'Sĩ', E: 'Tượng', H: 'Mã', R: 'Xe', C: 'Pháo', P: 'Tốt' };
  function xqBoardSVG() {
    let s = '<svg viewBox="0 0 900 1000" aria-hidden="true"><g stroke="#6b3d12" stroke-width="3" fill="none">';
    for (let r = 0; r < 10; r++) s += `<line x1="50" y1="${50 + r * 100}" x2="850" y2="${50 + r * 100}"/>`;
    for (let c = 0; c < 9; c++) {
      if (c === 0 || c === 8) s += `<line x1="${50 + c * 100}" y1="50" x2="${50 + c * 100}" y2="950"/>`;
      else s += `<line x1="${50 + c * 100}" y1="50" x2="${50 + c * 100}" y2="450"/><line x1="${50 + c * 100}" y1="550" x2="${50 + c * 100}" y2="950"/>`;
    }
    s += '<line x1="350" y1="50" x2="550" y2="250"/><line x1="550" y1="50" x2="350" y2="250"/>';
    s += '<line x1="350" y1="750" x2="550" y2="950"/><line x1="550" y1="750" x2="350" y2="950"/>';
    s += '<rect x="44" y="44" width="812" height="912" stroke-width="5"/></g>';
    s += '<text x="250" y="515" font-size="44" fill="#8a4b12" text-anchor="middle" font-family="serif">楚 河</text>';
    s += '<text x="650" y="515" font-size="44" fill="#8a4b12" text-anchor="middle" font-family="serif">漢 界</text></svg>';
    return s;
  }
  // Chủ bàn chọn độ khó của Đóm máy khi chưa vào ván.
  const XQ_LV_NOTE = { de: 'nghĩ 2 nước, hay đi lỏng', vua: 'tính 4 nước, biết khai cuộc', kho: 'tính sâu 7–9 nước, biết khai cuộc' };
  function xqLevelBar(g, ctx) {
    if (!g.levels || g.phase === 'playing') return '';
    const host = ctx.isHost;
    return `<div class="tp-bar xq-lv"><div class="tp-head"><b>Độ khó Đóm máy</b><span class="muted">${esc(XQ_LV_NOTE[g.level] || '')}</span></div>
      <div class="tp-chips">${Object.entries(g.levels).map(([k, n]) => `<button class="tp-chip ${g.level === k ? 'on' : ''}" data-lv="${k}" ${host ? '' : 'disabled'}>${k === 'kho' ? '🔥 ' : ''}${esc(n)}</button>`).join('')}</div></div>`;
  }
  function xqLevelClick(area, ctx) {
    area.querySelectorAll('[data-lv]').forEach((b) => { b.onclick = () => !b.disabled && ctx.act({ type: 'level', level: b.dataset.lv }); });
  }
  function cotuong(area, g, ctx) {
    const [red, black] = g.players || [];
    if (g.phase === 'waiting') {
      ctx.status('Cần 2 người ngồi bàn. Chủ phòng bấm <b>Bắt đầu</b> (có thể đấu với Đóm máy).');
      area.innerHTML = `${xqLevelBar(g, ctx)}<div class="xq-wrap"><div class="xq">${xqBoardSVG()}</div></div>`;
      xqLevelClick(area, ctx);
      return;
    }
    const flip = ctx.me === black; // người cầm quân đen nhìn từ phía mình
    const pos = (r, c) => {
      const rr = flip ? 9 - r : r, cc = flip ? 8 - c : c;
      return `left:${((cc + 0.5) / 9) * 100}%;top:${((rr + 0.5) / 10) * 100}%`;
    };
    const sel = ctx.local.xqSel;
    const myTurn = g.turn === ctx.me;
    const targets = sel && myTurn ? g.legal.filter((m) => m[0] === sel[0] && m[1] === sel[1]) : [];
    let html = '';
    for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) {
      const p = g.board[r][c];
      if (!p) continue;
      const cls = ['pc', p.c, sel && sel[0] === r && sel[1] === c ? 'sel' : '', g.last && g.last[2] === r && g.last[3] === c ? 'lastTo' : ''].join(' ');
      html += `<button class="${cls}" style="${pos(r, c)}" data-r="${r}" data-c="${c}" title="${XQ_VI[p.t]}" aria-label="${XQ_VI[p.t]} ${p.c === 'r' ? 'đỏ' : 'đen'}">${XQ[p.c][p.t]}</button>`;
    }
    for (const m of targets) {
      html += `<button class="dot ${g.board[m[2]][m[3]] ? 'cap' : ''}" style="${pos(m[2], m[3])}" data-to="${m[2]},${m[3]}" aria-label="Đi tới"></button>`;
    }
    ctx.status(g.phase === 'ended' ? `<b>${esc(g.result)}</b>`
      : `${myTurn ? '<b>Tới lượt bạn!</b>' : `Lượt <b>${esc(ctx.name(g.turn))}</b> (${g.turnColor === 'r' ? 'Đỏ' : 'Đen'})${ctx.member(g.turn) && ctx.member(g.turn).isBot ? ' · đang nghĩ… 🤔' : ''}`}${g.check ? ' · <span class="check-flag">Chiếu tướng!</span>' : ''}`);
    area.innerHTML = `${xqLevelBar(g, ctx)}
      <div class="vs"><span class="${g.turnColor === 'r' && g.phase === 'playing' ? 'on' : ''}" style="color:#ff8b9b">● Đỏ: ${esc(ctx.name(red))}</span><span>vs</span><span class="${g.turnColor === 'b' && g.phase === 'playing' ? 'on' : ''}">● Đen: ${esc(ctx.name(black))}</span></div>
      <div class="xq-wrap"><div class="xq">${xqBoardSVG()}${html}</div></div>
      ${g.phase === 'playing' && (g.players || []).includes(ctx.me) ? '<div class="actions"><button class="btn ghost small" data-resign>Xin thua</button></div>' : ''}`;
    area.querySelector('.xq').onclick = (e) => {
      if (!myTurn) return;
      const dot = e.target.closest('[data-to]');
      if (dot && sel) {
        const [tr, tc] = dot.dataset.to.split(',').map(Number);
        ctx.local.xqSel = null;
        ctx.act({ type: 'move', fr: sel[0], fc: sel[1], tr, tc });
        return;
      }
      const pc = e.target.closest('.pc');
      if (pc) {
        const r = +pc.dataset.r, c = +pc.dataset.c;
        const mine = g.legal.some((m) => m[0] === r && m[1] === c);
        ctx.local.xqSel = mine && !(sel && sel[0] === r && sel[1] === c) ? [r, c] : null;
        ctx.rerender();
      }
    };
    xqLevelClick(area, ctx);
    const rs = area.querySelector('[data-resign]');
    if (rs) rs.onclick = () => confirm('Xin thua ván này?') && ctx.act({ type: 'resign' });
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
    if (revealing) setTimeout(() => ctx.local.revealAt && ctx.rerender(), Math.max(150, ((shaking ? SHAKE : doneAt) - since) * 1000 + 30));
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
        ${myBets[f] ? `<span class="mine">${myBets[f]}</span>` : ''}
        ${totals[f] ? `<span class="all">Cả bàn: ${totals[f]}</span>` : ''}
      </button>`).join('');
    const dice = g.dice && shaking
      ? '<div class="bowl shaking">Lắc lắc lắc… 🥣</div>'
      : g.dice
      ? `<div class="dice">${g.dice.map((d, i) => `<div class="die${anim(SHAKE + DSTEP * i)}">${FACE_EMOJI[d]}</div>`).join('')}</div>`
      : `<div class="bowl">${g.phase === 'betting' ? 'Bát úp 🥣' : 'Chờ ván mới'}</div>`;
    let results = '';
    if (g.results && !revealing) {
      results = '<div class="result-box reveal"><h4>Kết quả ván</h4>' + Object.entries(g.results)
        .map(([p, n]) => `<div>${esc(ctx.name(p))}: <b class="${resCls(n)}">${xu(n)}</b></div>`).join('') + '</div>';
    }
    area.innerHTML = `
      ${dice}${results}
      <div class="bc-board">${tiles}</div>
      ${g.phase === 'betting' && seated ? `
        <div class="chips">${g.chips.map((c) => `<button class="chip c${c} ${c === chip ? 'on' : ''}" data-chip="${c}">${c}</button>`).join('')}</div>
        <div class="actions"><button class="btn ghost small" data-clear>Xóa cược của tôi</button>
        ${ctx.isHost ? '<button class="btn red" data-roll>Mở bát 🥣</button>' : ''}</div>` : ''}
      ${!seated ? '<p class="muted" style="text-align:center">Bạn đang xem. Bấm "Ngồi vào bàn" để chơi.</p>' : ''}
      ${g.history.length ? `<div class="history">${(revealing ? g.history.slice(1) : g.history).map((h) => `<span>${h.map((d) => g.faceNames[d]).join('-')}</span>`).join('')}</div>` : ''}`;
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
    const n = (g.dealer && g.dealer.cards.length) || 2;
    const afterDealer = XD_STEP * (n - 1) + 1.4;
    const check = (i) => afterDealer + i * XD_CHECK;
    const np = (g.players || []).length;
    const end = check(np);
    const marks = [];
    for (let i = 1; i < n; i++) marks.push(XD_STEP * i);
    marks.push(afterDealer);
    for (let i = 0; i <= np; i++) marks.push(check(i));
    return { afterDealer, check, end, marks };
  }
  // Bao lâu sau khi hết ván mới báo thắng thua cho người này (ms).
  function xdResultDelay(g, pid) {
    const T = xdTimeline(g);
    const i = (g.players || []).indexOf(pid);
    return ((i >= 0 ? T.check(i) + 1.3 : T.end)) * 1000;
  }
  function xidach(area, g, ctx) {
    if (g.phase === 'waiting') {
      ctx.status('Đấu với nhà cái (máy). Chủ phòng bấm <b>Bắt đầu</b> để mọi người đặt cược.');
      area.innerHTML = '<p class="muted" style="text-align:center;padding:50px 10px">Xì bàn &gt; Xì dách &gt; Ngũ linh &gt; điểm. Đủ 16 điểm mới được dằn, quá 21 là quắc.</p>';
      return;
    }
    // Nhà cái lật từng lá thật chậm, rồi đi xét bài từng nhà một.
    const since = g.phase === 'ended' && ctx.local.revealAt ? (Date.now() - ctx.local.revealAt) / 1000 : 99;
    const T = xdTimeline(g);
    const anim = (delay) => (since < delay + 1 ? ` reveal" style="animation-delay:${(delay - since).toFixed(2)}s` : '');
    const inGame = (g.players || []).includes(ctx.me);
    const checking = g.phase === 'ended' && since >= T.afterDealer && since < T.end
      ? (g.players || []).findIndex((p, i) => since >= T.check(i) && since < T.check(i) + XD_CHECK) : -1;
    if (g.phase === 'betting') ctx.status(`Đặt cược rồi chờ ${ctx.isHost ? 'bạn bấm <b>Chia bài</b>' : 'chủ phòng chia bài'}.`);
    else if (g.phase === 'playing') ctx.status(g.turn === ctx.me ? '<b>Tới lượt bạn:</b> rút thêm hay dằn?' : `Lượt của <b>${esc(ctx.name(g.turn))}</b>`);
    else if (since < T.afterDealer) ctx.status('<b>Nhà cái đang lật bài…</b> 🥁');
    else if (checking >= 0) ctx.status(`<b>Nhà cái xét bài ${g.players[checking] === ctx.me ? 'bạn' : esc(ctx.name(g.players[checking]))}…</b> 👀`);
    else ctx.status('Nhà cái đã xét xong. Chủ phòng bấm <b>Ván mới</b> để chơi tiếp.');
    // Vẽ lại đúng lúc chuyển bước (lật lá, xét từng nhà).
    clearTimeout(ctx.local.xdTimer);
    if (g.phase === 'ended' && since < T.end + 1) {
      const next = T.marks.find((m) => m > since + 0.01);
      if (next !== undefined) ctx.local.xdTimer = setTimeout(() => ctx.local.revealAt && ctx.rerender(), (next - since) * 1000 + 30);
    }
    const dealer = `<div class="seat dealer-seat ${g.phase === 'ended' && since < T.afterDealer ? 'turn' : ''}" style="margin:0 auto 6px;max-width:360px"><div class="nm">🏮 Nhà cái</div>
      <div class="hand overlap">${g.dealer.cards.map((c, i) => cardHTML(c, 'sm' + (i > 0 ? anim(XD_STEP * i) : ''))).join('')}</div>
      ${g.dealer.info ? `<div class="sub2 big-info${anim(T.afterDealer - 0.5)}">${esc(g.dealer.info)}</div>` : ''}</div>`;
    const seats = (g.players || []).map((p, idx) => {
      const h = g.hands[p];
      const r = g.results && g.results[p];
      const at = T.check(idx);
      return `<div class="seat ${g.turn === p || checking === idx ? 'turn' : ''} ${checking === idx ? 'xd-checking' : ''}">
        <div class="nm">${esc(ctx.name(p))}${p === ctx.me ? ' (bạn)' : ''}</div>
        <div class="sub2">Cược: ${g.bets[p] ? g.bets[p] + ' xu' : 'chưa đặt'}</div>
        ${h ? `<div class="hand overlap">${g.phase === 'ended' && p !== ctx.me && since < at
    ? h.cards.map(() => cardHTML(null, 'sm')).join('') // chưa tới lượt xét: vẫn úp
    : h.cards.map((c, k) => cardHTML(c, 'sm' + (p !== ctx.me ? anim(at + 0.15 * k) : ''))).join('')}</div>` : ''}
        ${h && h.info ? `<div class="sub2${p !== ctx.me ? anim(at + 0.7) : ''}">${esc(h.info)}</div>` : ''}
        ${r ? `<div class="res ${resCls(r.net)}${anim(at + 1.1)}">${xu(r.net)}</div>` : g.status[p] === 'stand' && g.phase === 'playing' ? '<div class="sub2">Đã dằn</div>' : ''}
      </div>`;
    }).join('');
    let mine = '';
    if (g.phase === 'betting' && inGame) {
      mine = `<div class="actions">
        <input class="bet-input" id="xdBet" type="number" min="10" step="10" value="${g.bets[ctx.me] || 50}" aria-label="Số xu cược"/>
        ${[50, 100, 200].map((v) => `<button class="btn ghost small" data-q="${v}">${v}</button>`).join('')}
        <button class="btn gold" data-bet>Đặt cược</button>
        ${ctx.isHost ? '<button class="btn red" data-deal>Chia bài 🃏</button>' : ''}</div>`;
    } else if (g.phase === 'playing' && g.turn === ctx.me) {
      const h = g.hands[ctx.me];
      mine = `<div class="hand">${h.cards.map((c) => cardHTML(c)).join('')}</div>
        <div class="actions"><button class="btn gold" data-hit ${h.count >= 5 ? 'disabled' : ''}>Rút bài</button><button class="btn red" data-stand>Dằn</button></div>`;
    } else if (g.phase === 'betting' && !inGame) {
      mine = '<p class="muted" style="text-align:center">Bạn đang xem ván này.</p>';
    }
    area.innerHTML = `${dealer}<div class="table-center" style="min-height:40px;margin:6px auto">🧧</div><div class="seats">${seats}</div>${mine}`;
    area.onclick = (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      if (t.dataset.q) area.querySelector('#xdBet').value = t.dataset.q;
      else if ('bet' in t.dataset) ctx.act({ type: 'bet', amount: +area.querySelector('#xdBet').value });
      else if ('deal' in t.dataset) ctx.act({ type: 'deal' });
      else if ('hit' in t.dataset) ctx.act({ type: 'hit' });
      else if ('stand' in t.dataset) ctx.act({ type: 'stand' });
    };
  }

  /* ---------------- Tiến lên ---------------- */
  const TYPE_VI = { single: 'Rác', pair: 'Đôi', triple: 'Sám cô', quad: 'Tứ quý', straight: 'Sảnh', pairseq: 'Đôi thông' };
  function tienlen(area, g, ctx) {
    if (g.phase === 'waiting') {
      ctx.status('Cần 2–4 người ngồi bàn. Thiếu người thì chủ phòng bấm <b>Thêm Đóm máy</b>.');
      area.innerHTML = '<p class="muted" style="text-align:center;padding:50px 10px">Tiến lên miền Nam: 13 lá mỗi người, ai hết bài trước thắng. Heo bị chặt bởi tứ quý hoặc 3 đôi thông.</p>';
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
      return `<div class="seat ${g.turn === p ? 'turn' : ''} ${g.passed.includes(p) ? 'passed' : ''}">
        <div class="nm">${esc(ctx.name(p))}</div>
        <div class="sub2">${g.counts[p]} lá${g.passed.includes(p) ? ' · bỏ lượt' : ''}</div>
        ${g.allHands ? `<div class="hand overlap">${g.allHands[p].map((c) => cardHTML(c, 'sm')).join('')}</div>` : `<div class="hand overlap">${Array.from({ length: Math.min(g.counts[p], 13) }, () => cardHTML(null, 'sm')).join('')}</div>`}
        ${line ? `<div class="res lose">${line.cong ? 'Cóng! ' : ''}${xu(line.pay)}</div>` : ''}
        ${g.result && g.result.winner === p ? `<div class="res win">Nhất · ${xu(g.result.pot)}</div>` : ''}
      </div>`;
    }).join('');
    const table = g.table
      ? `<div class="sub2">${esc(ctx.name(g.table.pid))} đánh ${TYPE_VI[g.table.type] || ''}</div><div class="hand">${g.table.cards.map((c) => cardHTML(c)).join('')}</div>`
      : '<div class="muted">Bàn trống</div>';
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
    area.innerHTML = `<div class="seats">${seats}</div><div class="table-center">${table}</div>${mine}`;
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

  window.GameUI = { caro, cotuong, baucua, xidach, tienlen, esc, cardHTML, xdResultDelay };
})();
