/* Giao diện Đóm Du Xuân: bàn 20 ô quanh khung 6x6, giữa là xúc xắc và bảng người chơi. */
(function () {
  const { esc } = window.GameUI;
  const GROUP = ['#8bc34a', '#e2364c', '#f5a623', '#2f9be0', '#9c5bd6', '#ff6fa8'];
  const TOKEN = ['#ffd84d', '#4dd2ff', '#ff7a59', '#b48cff'];
  const FACE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  const STEP_MS = 170;

  // Ô thứ i nằm ở hàng/cột nào trên khung 6x6 (đi theo chiều kim đồng hồ từ góc trên trái).
  function spot(i) {
    if (i <= 5) return [1, i + 1];
    if (i <= 10) return [i - 4, 6];
    if (i <= 15) return [6, 16 - i];
    return [21 - i, 1];
  }
  const side = (i) => (i % 5 === 0 ? 'corner' : i < 5 ? 'top' : i < 10 ? 'right' : i < 15 ? 'bottom' : 'left');

  function cellHTML(c, i, g) {
    const [r, col] = spot(i);
    const own = c.owner ? g.players.indexOf(c.owner) : -1;
    const price = c.type === 'land' ? `<span class="dx-price">${c.price}</span>` : c.type === 'tax' ? `<span class="dx-price neg">-${c.amount}</span>` : '';
    return `<div class="dx-cell dx-c-${c.type} dx-s-${side(i)} ${own >= 0 ? 'dx-owned' : ''}" data-cell="${i}" style="grid-row:${r};grid-column:${col};${c.group !== undefined ? `--grp:${GROUP[c.group]};` : ''}${own >= 0 ? `--own:${TOKEN[own]};` : ''}"
        title="${esc(c.name)}${c.price ? ` · giá ${c.price} · ghé chơi ${c.rent}` : ''}">
      ${c.group !== undefined ? '<i class="dx-band"></i>' : ''}
      <span class="dx-ico">${c.icon}</span><span class="dx-name">${esc(c.name)}</span>${price}
      ${own >= 0 ? '<i class="dx-flag"></i>' : ''}
      <span class="dx-toks"></span></div>`;
  }

  function token(g, p, ctx) {
    const k = g.players.indexOf(p);
    const n = ctx.name(p);
    return `<span class="dx-tok ${p === g.turn ? 'turn' : ''} ${p === ctx.me ? 'me' : ''}" style="--tk:${TOKEN[k]}" title="${esc(n)}">${esc((n || '?').trim().charAt(0).toUpperCase())}</span>`;
  }

  function duxuan(area, g, ctx) {
    const L = ctx.local;
    clearInterval(L.dxAnim); clearInterval(L.dxTimer);
    if (g.phase === 'waiting') {
      ctx.status('2–4 người, mỗi người góp ' + g.entry + ' xu. Chủ phòng thêm Đóm máy rồi bấm <b>Bắt đầu</b>.');
      area.innerHTML = `<div class="dx-wrap"><div class="dx-board">${g.board.map((c, i) => cellHTML(c, i, g)).join('')}
        <div class="dx-center dx-intro"><div class="dx-logo">🎲 Cờ Tỷ Phú</div><div class="dx-sub">Bản Đóm Du Xuân · đơn giản, chơi nhanh</div>
        <p>Đổ 2 xúc xắc đi vòng quanh nước Việt, gặp đất du lịch thì mua, người khác ghé phải trả tiền ghé chơi.
        Gom đủ 2 ô cùng màu thì tiền ghé chơi nhân đôi. Qua <b>Giao Thừa</b> nhận ${g.passBonus} lộc.</p>
        <p>🧧 Bao Lì Xì: rút thẻ may rủi · 💡 Tiền điện: góp vào hũ · 💐 Chợ Hoa: hốt hũ · 🚗 Kẹt xe: nghỉ một lượt · 🛕 Lễ chùa: hái lộc.</p>
        <p class="muted">Mỗi người ${g.startCash} lộc, chơi ${g.maxRounds} vòng. Hết vòng, ai giàu nhất (lộc + giá đất) ăn cả hũ xu. Cháy túi là dừng cuộc chơi.</p></div>
        </div></div>`;
      area.onclick = null;
      return;
    }

    // Vị trí đang vẽ của từng quân, để đi từng bước cho dễ nhìn.
    if (!L.dxShown || L.dxGame !== g.players.join()) { L.dxShown = { ...g.pos }; L.dxGame = g.players.join(); L.dxSeq = g.move ? g.move.seq : 0; }
    const mv = g.move;
    if (mv && mv.seq !== L.dxSeq) {
      L.dxSeq = mv.seq;
      L.dxWalk = { pid: mv.pid, from: mv.from, steps: mv.steps, done: 0, jump: mv.jump, t: Date.now() };
      L.dxRolled = Date.now();
    }
    for (const p of g.players) if (!L.dxWalk || L.dxWalk.pid !== p) L.dxShown[p] = g.pos[p];

    const meTurn = g.turn === ctx.me && g.phase === 'playing';
    const here = g.turn ? g.board[g.pos[g.turn]] : null;
    if (g.phase === 'ended') ctx.status('Hết cuộc du xuân! Chủ phòng bấm <b>Ván mới</b> để chơi tiếp.');
    else if (meTurn) ctx.status(g.stage === 'buy' ? `Tới <b>${esc(here.name)}</b>, mua không?` : '<b>Tới lượt bạn</b>, đổ xúc xắc nào!');
    else ctx.status(`Lượt của <b>${esc(ctx.name(g.turn))}</b>`);

    const dice = g.dice ? `<div class="dx-dice ${Date.now() - (L.dxRolled || 0) < 700 ? 'roll' : ''}"><span>${FACE[g.dice.a]}</span><span>${FACE[g.dice.b]}</span></div>` : '<div class="dx-dice idle"><span>⚀</span><span>⚀</span></div>';
    let actions = '';
    if (meTurn && g.stage === 'roll') actions = '<button class="btn gold dx-go" data-a="roll">🎲 Đổ xúc xắc</button>';
    else if (meTurn && g.stage === 'buy') {
      actions = `<div class="dx-buy"><div><b>${here.icon} ${esc(here.name)}</b><span class="muted">Giá ${here.price} lộc · ghé chơi ${here.rent} (đủ cặp ${here.rent * 2})</span></div>
        <button class="btn gold" data-a="buy">Mua ${here.price}</button><button class="btn ghost" data-a="skip">Bỏ qua</button></div>`;
    } else if (g.phase === 'playing') actions = `<div class="muted dx-wait">${esc(ctx.name(g.turn))} ${g.stage === 'buy' ? 'đang tính có mua đất không…' : 'chuẩn bị đổ…'}</div>`;
    const timer = meTurn ? '<div class="dx-timer"><i></i></div>' : '';

    const card = g.card && g.move && g.card.seq === g.move.seq && Date.now() - (L.dxRolled || 0) < 8000
      ? `<div class="dx-card ${g.card.v < 0 ? 'bad' : ''}"><b>🧧 ${esc(ctx.name(g.card.pid))} rút lì xì</b><span>${esc(g.card.text)}</span></div>` : '';

    const order = g.phase === 'ended' ? [...g.players].sort((a, b) => g.worth[b] - g.worth[a]) : g.players;
    const people = order.map((p, i) => {
      const k = g.players.indexOf(p);
      const lands = g.board.filter((c) => c.owner === p);
      const win = g.result && g.result.winners.includes(p);
      return `<div class="dx-pl ${p === g.turn ? 'turn' : ''} ${g.out.includes(p) ? 'out' : ''} ${win ? 'win' : ''}" style="--tk:${TOKEN[k]}">
        <span class="dx-tok">${esc((ctx.name(p) || '?').trim().charAt(0).toUpperCase())}</span>
        <span class="nm">${g.phase === 'ended' ? (win ? '🏆 ' : `${i + 1}. `) : ''}${esc(ctx.name(p))}${g.skip[p] ? ' 🚗' : ''}${g.out.includes(p) ? ' 😵' : ''}</span>
        <span class="dx-lands">${lands.map((c) => `<i style="background:${GROUP[c.group]}" title="${esc(c.name)}"></i>`).join('')}</span>
        <b>${g.cash[p]}</b><small class="muted">${g.phase === 'ended' ? `tổng ${g.worth[p]}` : 'lộc'}</small></div>`;
    }).join('');
    const log = [...g.events].reverse().slice(0, 5).map((e, i) => `<li class="${i === 0 ? 'new' : ''}">${esc(e.text)}</li>`).join('');

    area.innerHTML = `<div class="dx-wrap"><div class="dx-board">${g.board.map((c, i) => cellHTML(c, i, g)).join('')}
      <div class="dx-center">
        <div class="dx-head"><span>Vòng <b>${Math.min(g.round, g.maxRounds)}/${g.maxRounds}</b></span><span>Hũ <b>${g.pot} xu</b></span><span title="Hũ Chợ Hoa">💐 <b>${g.jar}</b> lộc</span></div>
        <div class="dx-mid">${dice}<div class="dx-act">${actions}${timer}</div></div>
        ${card}
        <div class="dx-pls">${people}</div>
        <ul class="dx-log">${log}</ul>
      </div></div></div>`;

    function placeTokens() {
      area.querySelectorAll('.dx-toks').forEach((el) => { el.innerHTML = ''; });
      for (const p of g.players) {
        if (g.out.includes(p)) continue;
        const el = area.querySelector(`[data-cell="${L.dxShown[p]}"] .dx-toks`);
        if (el) el.insertAdjacentHTML('beforeend', token(g, p, ctx));
      }
    }
    placeTokens();

    const w = L.dxWalk;
    if (w) {
      L.dxAnim = setInterval(() => {
        if (!area.isConnected) return clearInterval(L.dxAnim);
        if (w.jump) w.done = w.steps;
        else w.done += 1;
        L.dxShown[w.pid] = (w.from + Math.min(w.done, w.steps)) % g.board.length;
        if (w.done >= w.steps) { L.dxShown[w.pid] = g.pos[w.pid]; L.dxWalk = null; clearInterval(L.dxAnim); }
        placeTokens();
        window.Sound && window.Sound.play(w.done >= w.steps ? 'stone' : 'click');
      }, w.jump ? 600 : STEP_MS);
    }

    if (meTurn) {
      const end = Date.now() + g.left;
      const tick = () => {
        const el = area.querySelector('.dx-timer i');
        if (!el) return clearInterval(L.dxTimer);
        el.style.width = `${Math.max(0, (end - Date.now()) / g.turnMs) * 100}%`;
      };
      tick();
      L.dxTimer = setInterval(tick, 250);
    }

    area.onclick = (e) => {
      const b = e.target.closest('[data-a]');
      if (!b || b.disabled) return;
      b.disabled = true;
      setTimeout(() => { b.disabled = false; }, 1500);
      ctx.act({ type: b.dataset.a }, () => { window.Sound && window.Sound.play(b.dataset.a === 'buy' ? 'chip' : 'shake'); });
    };
  }

  Object.assign(window.GameUI, { duxuan });
})();
