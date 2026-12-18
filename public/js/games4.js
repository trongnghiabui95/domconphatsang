/* Giao diện Đóm Du Xuân: bàn 20 ô quanh khung 6x6, giữa là xúc xắc và bảng người chơi. */
(function () {
  const { esc } = window.GameUI;
  const GROUP = ['#8bc34a', '#e2364c', '#f5a623', '#2f9be0', '#9c5bd6', '#ff6fa8'];
  const TOKEN = ['#ffd84d', '#4dd2ff', '#ff7a59', '#b48cff'];
  const FACE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  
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
    const TM = g.timing || { dice: 1000, step: 300 };
    if (mv && mv.seq !== L.dxSeq) {
      const fresh = L.dxSeq !== undefined;
      L.dxSeq = mv.seq;
      // Xúc xắc lăn xong quân mới đi; thẻ lì xì đưa đi thì bay thẳng.
      L.dxWalk = fresh ? { pid: mv.pid, from: mv.from, steps: mv.steps, jump: mv.jump, startAt: Date.now() + (mv.jump ? 300 : TM.dice) } : null;
      if (fresh && !mv.jump) L.dxRolled = Date.now();
    }
    // Tiền ai vừa đổi thì hiện số nổi lên.
    L.dxCash = L.dxCash || {};
    L.dxDelta = L.dxDelta || {};
    for (const p of g.players) {
      if (L.dxCash[p] !== undefined && L.dxCash[p] !== g.cash[p]) L.dxDelta[p] = { v: g.cash[p] - L.dxCash[p], t: Date.now() };
      L.dxCash[p] = g.cash[p];
    }
    for (const p of g.players) if (!L.dxWalk || L.dxWalk.pid !== p) L.dxShown[p] = g.pos[p];

    const meTurn = g.turn === ctx.me && g.phase === 'playing';
    const here = g.turn ? g.board[g.pos[g.turn]] : null;
    if (g.phase === 'ended') ctx.status('Hết cuộc du xuân! Chủ phòng bấm <b>Ván mới</b> để chơi tiếp.');
    else if (meTurn && (g.stage === 'buy' || g.stage === 'roll')) ctx.status(g.stage === 'buy' ? `Tới <b>${esc(here.name)}</b>, mua không?` : '<b>Tới lượt bạn</b>, đổ xúc xắc nào!');
    else ctx.status(`Lượt của <b>${g.turn === ctx.me ? 'bạn' : esc(ctx.name(g.turn))}</b>${g.stage === 'moving' ? ' · đang đi…' : ''}`);

    const rolling = Date.now() - (L.dxRolled || 0) < TM.dice;
    const dice = g.dice ? `<div class="dx-dice ${rolling ? 'rolling' : ''}"><span>${rolling ? FACE[1 + Math.floor(Math.random() * 6)] : FACE[g.dice.a]}</span><span>${rolling ? FACE[1 + Math.floor(Math.random() * 6)] : FACE[g.dice.b]}</span>${!rolling ? `<b class="dx-sum">${g.dice.a + g.dice.b}</b>` : ''}</div>` : '<div class="dx-dice idle"><span>⚀</span><span>⚀</span></div>';
    let actions = '';
    if (meTurn && g.stage === 'roll') actions = '<button class="btn gold dx-go" data-a="roll">🎲 Đổ xúc xắc</button>';
    else if (meTurn && g.stage === 'buy') {
      actions = `<div class="dx-buy"><div><b>${here.icon} ${esc(here.name)}</b><span class="muted">Giá ${here.price} lộc · ghé chơi ${here.rent} (đủ cặp ${here.rent * 2})</span></div>
        <button class="btn gold" data-a="buy">Mua ${here.price}</button><button class="btn ghost" data-a="skip">Bỏ qua</button></div>`;
    } else if (g.phase === 'playing') {
      const who = g.turn === ctx.me ? 'Bạn' : esc(ctx.name(g.turn));
      actions = `<div class="muted dx-wait">${g.stage === 'buy' ? `${who} đang tính có mua đất không…` : g.stage === 'roll' ? `${who} chuẩn bị đổ…` : g.stage === 'moving' ? `${who} đang đi ${g.dice ? g.dice.a + g.dice.b : ''} bước…` : 'Xem kết quả rồi qua lượt…'}</div>`;
    }
    const timer = meTurn && (g.stage === 'roll' || g.stage === 'buy') ? '<div class="dx-timer"><i></i></div>' : '';

    const turnEvents = g.dice ? g.events.filter((e) => e.seq >= g.dice.seq).slice(1).filter((e) => !e.text.startsWith('🧧')) : [];
    const banner = g.phase === 'playing' && (g.stage === 'show' || g.stage === 'buy') && turnEvents.length
      ? `<div class="dx-banner">${turnEvents.slice(-3).map((e) => `<div>${esc(e.text)}</div>`).join('')}</div>` : '';
    const card = g.card && g.dice && g.card.seq >= g.dice.seq && g.phase === 'playing' && (g.stage === 'show' || g.stage === 'buy')
      ? `<div class="dx-card ${g.card.v < 0 ? 'bad' : ''}"><b>🧧 ${esc(ctx.name(g.card.pid))} rút lì xì</b><span>${esc(g.card.text)}</span></div>` : '';

    const order = g.phase === 'ended' ? [...g.players].sort((a, b) => g.worth[b] - g.worth[a]) : g.players;
    const people = order.map((p, i) => {
      const k = g.players.indexOf(p);
      const lands = g.board.filter((c) => c.owner === p);
      const win = g.result && g.result.winners.includes(p);
      return `<div class="dx-pl ${p === g.turn ? 'turn' : ''} ${g.out.includes(p) ? 'out' : ''} ${win ? 'win' : ''}" style="--tk:${TOKEN[k]}">
        <span class="dx-tok">${esc((ctx.name(p) || '?').trim().charAt(0).toUpperCase())}</span>
        ${L.dxDelta[p] && Date.now() - L.dxDelta[p].t < 2500 ? `<i class="dx-delta ${L.dxDelta[p].v > 0 ? 'up' : 'down'}">${L.dxDelta[p].v > 0 ? '+' : ''}${L.dxDelta[p].v}</i>` : ''}
        <span class="nm">${g.phase === 'ended' ? (win ? '🏆 ' : `${i + 1}. `) : ''}${esc(ctx.name(p))}${g.skip[p] ? ' 🚗' : ''}${g.out.includes(p) ? ' 😵' : ''}</span>
        <span class="dx-lands">${lands.map((c) => `<i style="background:${GROUP[c.group]}" title="${esc(c.name)}"></i>`).join('')}</span>
        <b>${g.cash[p]}</b><small class="muted">${g.phase === 'ended' ? `tổng ${g.worth[p]}` : 'lộc'}</small></div>`;
    }).join('');
    const log = [...g.events].reverse().slice(0, 5).map((e, i) => `<li class="${i === 0 ? 'new' : ''}">${esc(e.text)}</li>`).join('');

    area.innerHTML = `<div class="dx-wrap"><div class="dx-board">${g.board.map((c, i) => cellHTML(c, i, g)).join('')}
      <div class="dx-center">
        <div class="dx-head"><span>Vòng <b>${Math.min(g.round, g.maxRounds)}/${g.maxRounds}</b></span><span>Hũ <b>${g.pot} xu</b></span><span title="Hũ Chợ Hoa">💐 <b>${g.jar}</b> lộc</span></div>
        <div class="dx-mid">${dice}<div class="dx-act">${actions}${timer}</div></div>
        ${card}${banner}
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

    // Hoạt cảnh theo thời gian thật: xúc xắc nhảy mặt, rồi quân đi từng ô.
    const w = L.dxWalk;
    if (w || rolling) {
      L.dxAnim = setInterval(() => {
        if (!area.isConnected) return clearInterval(L.dxAnim);
        const now = Date.now();
        const dz = area.querySelectorAll('.dx-dice.rolling span');
        if (now - (L.dxRolled || 0) < TM.dice) dz.forEach((el) => { el.textContent = FACE[1 + Math.floor(Math.random() * 6)]; });
        else if (dz.length) { const box = area.querySelector('.dx-dice'); box.classList.remove('rolling'); box.classList.add('landed'); dz[0].textContent = FACE[g.dice.a]; dz[1].textContent = FACE[g.dice.b]; box.insertAdjacentHTML('beforeend', `<b class="dx-sum">${g.dice.a + g.dice.b}</b>`); }
        if (!w) { if (now - (L.dxRolled || 0) >= TM.dice) clearInterval(L.dxAnim); return; }
        if (now < w.startAt) return;
        const done = w.jump ? w.steps : Math.min(w.steps, 1 + Math.floor((now - w.startAt) / TM.step));
        const at = (w.from + done) % g.board.length;
        if (at !== L.dxShown[w.pid]) {
          L.dxShown[w.pid] = at;
          placeTokens();
          window.Sound && window.Sound.play(done >= w.steps ? 'stone' : 'click');
        }
        if (done >= w.steps) { L.dxShown[w.pid] = g.pos[w.pid]; L.dxWalk = null; clearInterval(L.dxAnim); placeTokens(); }
      }, 60);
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
