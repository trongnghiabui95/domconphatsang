/* Giao diện Đóm Du Xuân: bàn 20 ô quanh khung 6x6, giữa là xúc xắc và bảng người chơi. */
(function () {
  const { esc } = window.GameUI;
  const GROUP = ['#8bc34a', '#e2364c', '#f5a623', '#2f9be0', '#9c5bd6', '#ff6fa8'];
  const TOKEN = ['#ffd84d', '#4dd2ff', '#ff7a59', '#b48cff'];
  const patch = window.patch;
  // Xúc xắc khối 3D: sáu mặt bằng CSS, đổ là xoay tới đúng mặt.
  const PIPS = [[], [5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]];
  const TURN = [[0, 0], [0, 0], [-90, 0], [0, -90], [0, 90], [90, 0], [0, 180]];
  const cubeHTML = `<div class="dx-cube">${PIPS.slice(1).map((pips, i) => `<div class="dx-face f${i + 1}">${pips.map((n) => `<i style="grid-area:${Math.ceil(n / 3)}/${((n - 1) % 3) + 1}" ${i === 0 ? 'class="one"' : ''}></i>`).join('')}</div>`).join('')}</div>`;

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
      ${own >= 0 ? '<i class="dx-flag"></i>' : ''}</div>`;
  }

  // Quân đi nằm ở một lớp riêng phủ lên bàn, trượt từ ô này sang ô kia.
  const letter = (ctx, p) => (ctx.name(p) || '?').trim().charAt(0).toUpperCase();
  function placeTokens(area, g, ctx, hop) {
    const L = ctx.local, layer = area.querySelector('.dx-layer');
    if (!layer) return;
    const board = layer.parentNode, W = board.clientWidth, H = board.clientHeight;
    if (!W) return;
    for (const el of [...layer.children]) if (!g.players.includes(el.dataset.pid)) el.remove();
    const at = {};
    for (const p of g.players) if (!g.out.includes(p)) (at[L.dxShown[p]] = at[L.dxShown[p]] || []).push(p);
    for (const p of g.players) {
      let el = [...layer.children].find((x) => x.dataset.pid === p);
      if (g.out.includes(p)) { if (el) el.remove(); continue; }
      const same = at[L.dxShown[p]], cell = board.querySelector(`[data-cell="${L.dxShown[p]}"]`);
      const gap = Math.min(18, cell.offsetWidth / (same.length + 0.6));
      const x = cell.offsetLeft + cell.offsetWidth / 2 + (same.indexOf(p) - (same.length - 1) / 2) * gap;
      const y = cell.offsetTop + cell.offsetHeight - 13;
      if (!el) {
        el = document.createElement('div');
        el.className = 'dx-mover'; el.dataset.pid = p;
        el.innerHTML = `<span class="dx-tok" style="--tk:${TOKEN[g.players.indexOf(p)]}">${esc(letter(ctx, p))}</span>`;
        layer.appendChild(el);
      }
      el.style.left = `${(x / W) * 100}%`; el.style.top = `${(y / H) * 100}%`;
      el.title = ctx.name(p);
      el.firstChild.className = `dx-tok ${p === g.turn ? 'turn' : ''} ${p === ctx.me ? 'me' : ''}`;
      if (hop && hop.pid === p && el.firstChild.animate) {
        el.style.transitionDuration = `${hop.ms}ms`;
        el.firstChild.animate([{}, { transform: `translateY(-${hop.high}px) scale(1.2)` }, {}], { duration: hop.ms, easing: 'ease-out' });
      }
    }
  }

  function duxuan(area, g, ctx) {
    const L = ctx.local;
    if (g.phase === 'waiting') {
      ctx.status('2–4 người, mỗi người góp ' + g.entry + ' xu. Chủ phòng thêm Đóm máy rồi bấm <b>Bắt đầu</b>.');
      L.dxShown = null;
      patch(area, `<div class="dx-wrap"><div class="dx-board">${g.board.map((c, i) => cellHTML(c, i, g)).join('')}
        <div class="dx-center dx-intro"><div class="dx-logo">🎲 Cờ Tỷ Phú</div><div class="dx-sub">Bản Đóm Du Xuân · đơn giản, chơi nhanh</div>
        <p>Đổ 2 xúc xắc đi vòng quanh nước Việt, gặp đất du lịch thì mua, người khác ghé phải trả tiền ghé chơi.
        Gom đủ 2 ô cùng màu thì tiền ghé chơi nhân đôi. Qua <b>Giao Thừa</b> nhận ${g.passBonus} lộc.</p>
        <p>🧧 Bao Lì Xì: rút thẻ may rủi · 💡 Tiền điện: góp vào hũ · 💐 Chợ Hoa: hốt hũ · 🚗 Kẹt xe: nghỉ một lượt · 🛕 Lễ chùa: hái lộc.</p>
        <p class="muted">Mỗi người ${g.startCash} lộc, chơi ${g.maxRounds} vòng. Hết vòng, ai giàu nhất (lộc + giá đất) ăn cả hũ xu. Cháy túi là dừng cuộc chơi.</p></div>
        </div></div>`);
      area.onclick = null;
      return;
    }

    // Vị trí đang vẽ của từng quân, để đi từng bước cho dễ nhìn.
    if (!L.dxShown || L.dxGame !== g.players.join()) { L.dxShown = { ...g.pos }; L.dxGame = g.players.join(); L.dxSeq = g.move ? g.move.seq : 0; L.dxWalk = null; L.dxRolled = 0; }
    L.dxG = g;
    const mv = g.move;
    const TM = g.timing || { dice: 1000, step: 300 };
    if (mv && mv.seq !== L.dxSeq) {
      L.dxSeq = mv.seq;
      const old = L.dxWalk;
      if (old && old.pid !== mv.pid) L.dxShown[old.pid] = g.pos[old.pid];
      // Xúc xắc lăn xong quân mới đi; thẻ lì xì đưa đi thì bay thẳng.
      const w = L.dxWalk = { pid: mv.pid, from: mv.from, steps: mv.steps, jump: mv.jump, startAt: Date.now() + (mv.jump ? 300 : TM.dice) };
      if (!mv.jump) { L.dxRolled = Date.now(); setTimeout(() => L.dxG && ctx.rerender(), TM.dice + 20); }
      const walk = () => {
        if (L.dxWalk !== w || !L.dxShown) return;
        const done = w.jump ? w.steps : Math.min(w.steps, 1 + Math.floor((Date.now() - w.startAt) / TM.step));
        const end = done >= w.steps;
        L.dxShown[w.pid] = end ? L.dxG.pos[w.pid] : (w.from + done) % L.dxG.board.length;
        placeTokens(area, L.dxG, ctx, { pid: w.pid, ms: w.jump ? 600 : Math.min(320, TM.step), high: w.jump ? 40 : 12 });
        window.Sound && window.Sound.play(end ? 'stone' : 'click');
        if (end) L.dxWalk = null; else setTimeout(walk, Math.max(10, w.startAt + done * TM.step - Date.now()));
      };
      setTimeout(walk, w.startAt - Date.now());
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
    const dice = `<div class="dx-dice ${g.dice ? '' : 'idle'}"><div class="dx-cubes" data-still="cubes">${cubeHTML}${cubeHTML}</div>${g.dice && !rolling ? `<b class="dx-sum" data-key="s${g.dice.seq}">${g.dice.a + g.dice.b}</b>` : ''}</div>`;
    let actions = '';
    if (meTurn && g.stage === 'roll') actions = '<button class="btn gold dx-go" data-a="roll">🎲 Đổ xúc xắc</button>';
    else if (meTurn && g.stage === 'buy') {
      actions = `<div class="dx-buy"><div><b>${here.icon} ${esc(here.name)}</b><span class="muted">Giá ${here.price} lộc · ghé chơi ${here.rent} (đủ cặp ${here.rent * 2})</span></div>
        <button class="btn gold" data-a="buy">Mua ${here.price}</button><button class="btn ghost" data-a="skip">Bỏ qua</button></div>`;
    } else if (g.phase === 'playing') {
      const who = g.turn === ctx.me ? 'Bạn' : esc(ctx.name(g.turn));
      actions = `<div class="muted dx-wait">${g.stage === 'buy' ? `${who} đang tính có mua đất không…` : g.stage === 'roll' ? `${who} chuẩn bị đổ…` : g.stage === 'moving' ? `${who} đang đi ${g.dice ? g.dice.a + g.dice.b : ''} bước…` : 'Xem kết quả rồi qua lượt…'}</div>`;
    }
    const timer = meTurn && (g.stage === 'roll' || g.stage === 'buy') ? `<div class="dx-timer"><i data-still="${g.stage}${g.events.length ? g.events[g.events.length - 1].seq : 0}" style="animation-duration:${g.turnMs}ms;animation-delay:-${Math.max(0, g.turnMs - g.left)}ms"></i></div>` : '';

    const turnEvents = g.dice ? g.events.filter((e) => e.seq >= g.dice.seq).slice(1).filter((e) => !e.text.startsWith('🧧')) : [];
    const banner = g.phase === 'playing' && (g.stage === 'show' || g.stage === 'buy') && turnEvents.length
      ? `<div class="dx-banner" data-key="n${g.dice.seq}">${turnEvents.slice(-3).map((e) => `<div>${esc(e.text)}</div>`).join('')}</div>` : '';
    const card = g.card && g.dice && g.card.seq >= g.dice.seq && g.phase === 'playing' && (g.stage === 'show' || g.stage === 'buy')
      ? `<div data-key="c${g.card.seq}" class="dx-card ${g.card.v < 0 ? 'bad' : ''}"><b>🧧 ${esc(ctx.name(g.card.pid))} rút lì xì</b><span>${esc(g.card.text)}</span></div>` : '';

    const order = g.phase === 'ended' ? [...g.players].sort((a, b) => g.worth[b] - g.worth[a]) : g.players;
    const people = order.map((p, i) => {
      const k = g.players.indexOf(p);
      const lands = g.board.filter((c) => c.owner === p);
      const win = g.result && g.result.winners.includes(p);
      return `<div data-key="${p}" class="dx-pl ${p === g.turn ? 'turn' : ''} ${g.out.includes(p) ? 'out' : ''} ${win ? 'win' : ''}" style="--tk:${TOKEN[k]}">
        <span class="dx-tok">${esc(letter(ctx, p))}</span>
        ${L.dxDelta[p] && Date.now() - L.dxDelta[p].t < 2500 ? `<i data-key="${L.dxDelta[p].t}" class="dx-delta ${L.dxDelta[p].v > 0 ? 'up' : 'down'}">${L.dxDelta[p].v > 0 ? '+' : ''}${L.dxDelta[p].v}</i>` : ''}
        <span class="nm">${g.phase === 'ended' ? (win ? '🏆 ' : `${i + 1}. `) : ''}${esc(ctx.name(p))}${g.skip[p] ? ' 🚗' : ''}${g.out.includes(p) ? ' 😵' : ''}</span>
        <span class="dx-lands">${lands.map((c) => `<i style="background:${GROUP[c.group]}" title="${esc(c.name)}"></i>`).join('')}</span>
        <b>${g.cash[p]}</b><small class="muted">${g.phase === 'ended' ? `tổng ${g.worth[p]}` : 'lộc'}</small></div>`;
    }).join('');
    const log = [...g.events].reverse().slice(0, 5).map((e, i) => `<li data-key="${e.seq}" class="${i === 0 ? 'new' : ''}">${esc(e.text)}</li>`).join('');

    patch(area, `<div class="dx-wrap"><div class="dx-board">${g.board.map((c, i) => cellHTML(c, i, g)).join('')}
      <div class="dx-center">
        <div class="dx-head"><span>Vòng <b>${Math.min(g.round, g.maxRounds)}/${g.maxRounds}</b></span><span>Hũ <b>${g.pot} xu</b></span><span title="Hũ Chợ Hoa">💐 <b>${g.jar}</b> lộc</span></div>
        <div class="dx-mid">${dice}<div class="dx-act">${actions}${timer}</div></div>
        ${card}${banner}
        <div class="dx-pls">${people}</div>
        <ul class="dx-log">${log}</ul>
      </div><div class="dx-layer" data-still="tokens"></div></div></div>`);
    placeTokens(area, g, ctx);

    if (g.dice) area.querySelectorAll('.dx-cube').forEach((el, i) => {
      const id = `${g.dice.seq}`;
      if (el.dataset.roll === id) return;
      const first = !el.dataset.roll && !rolling, [x, y] = TURN[i ? g.dice.b : g.dice.a];
      const to = (cur, want) => cur + (first ? 0 : 720 + 360 * i) + ((((want - cur) % 360) + 360) % 360);
      el.dataset.roll = id;
      el.rx = to(el.rx || 0, x); el.ry = to(el.ry || 0, y);
      el.style.transition = first ? 'none' : `transform ${TM.dice - 60}ms cubic-bezier(.2,.7,.25,1)`;
      el.style.transform = `rotateX(${el.rx}deg) rotateY(${el.ry}deg)`;
      if (!first && el.parentNode.animate) el.parentNode.animate([{}, { transform: 'translateY(-16px)' }, { transform: 'translateY(0)' }, { transform: 'translateY(-5px)' }, {}], { duration: TM.dice - 60 });
    });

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
