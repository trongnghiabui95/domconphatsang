/* Giao diện Vòng Quay Ô Chữ và Đoán Giá Tết. */
(function () {
  const { esc } = window.GameUI;
  const vnd = (n) => `${Number(n).toLocaleString('vi-VN')}đ`;
  const SPIN_MS = 3200;

  // Vẽ lại cả khu chơi mà không làm mất chữ đang gõ trong ô nhập.
  function keepInputs(area, draw) {
    const saved = {};
    let focus = null;
    area.querySelectorAll('input[data-keep]').forEach((el) => {
      saved[el.dataset.keep] = el.value;
      if (document.activeElement === el) focus = { k: el.dataset.keep, s: el.selectionStart, e: el.selectionEnd };
    });
    draw();
    area.querySelectorAll('input[data-keep]').forEach((el) => {
      if (saved[el.dataset.keep] !== undefined && !el.dataset.reset) el.value = saved[el.dataset.keep];
    });
    if (focus) {
      const el = area.querySelector(`input[data-keep="${focus.k}"]`);
      if (el && !el.disabled) { el.focus(); try { el.setSelectionRange(focus.s, focus.e); } catch (_) { /* số */ } }
    }
  }

  // Thanh chọn chủ đề: chủ bàn bấm để bật/tắt, để trống là trộn tất cả.
  function topicBar(g, ctx) {
    if (!g.topicList || g.phase === 'playing') return '';
    const all = !g.topics.length;
    const host = ctx.isHost;
    const chip = (t) => `<button class="tp-chip ${!all && g.topics.includes(t) ? 'on' : ''}" data-topic="${esc(t)}" ${host ? '' : 'disabled'}>${esc(t)}</button>`;
    return `<div class="tp-bar"><div class="tp-head"><b>Chủ đề câu hỏi</b><span class="muted">${host ? 'Chủ bàn chọn một hay nhiều chủ đề' : 'Chủ bàn đang chọn chủ đề'}</span></div>
      <div class="tp-chips"><button class="tp-chip all ${all ? 'on' : ''}" data-topic="" ${host ? '' : 'disabled'}>🎲 Trộn tất cả</button>${g.topicList.map(chip).join('')}</div></div>`;
  }
  function topicClick(e, g, ctx) {
    const b = e.target.closest('[data-topic]');
    if (!b || b.disabled) return false;
    const t = b.dataset.topic;
    let next = [];
    if (t) next = g.topics.includes(t) ? g.topics.filter((x) => x !== t) : [...g.topics, t];
    ctx.act({ type: 'topics', topics: next });
    return true;
  }

  /* ---------------- Vòng Quay Ô Chữ ---------------- */
  const SEG_COLORS = ['#d7263d', '#f5a623', '#2a9d4b', '#1f6fd1', '#7b3fb6', '#ee7417', '#0f9d9a', '#dd3f7a'];
  const segLabel = (s) => (typeof s === 'number' ? String(s) : { mat: 'MẤT LƯỢT', pha: 'TẮT ĐÈN', x2: 'NHÂN 2', them: 'THÊM LƯỢT', lixi: 'LÌ XÌ' }[s]);
  const segColor = (s, i) => (s === 'pha' ? '#14182e' : s === 'mat' ? '#6b7393' : s === 'lixi' ? '#c8102e' : s === 'x2' ? '#e8ff6b' : SEG_COLORS[i % SEG_COLORS.length]);

  function wheelSVG(wheel) {
    const n = wheel.length, R = 100, step = 360 / n;
    const pt = (a, r) => { const rad = (a - 90) * Math.PI / 180; return `${(R + r * Math.cos(rad)).toFixed(2)},${(R + r * Math.sin(rad)).toFixed(2)}`; };
    const slices = wheel.map((s, i) => {
      const a0 = i * step, a1 = a0 + step, mid = a0 + step / 2;
      const dark = s === 'x2';
      return `<path d="M${R},${R} L${pt(a0, 96)} A96,96 0 0,1 ${pt(a1, 96)} Z" fill="${segColor(s, i)}" stroke="#ffe08a" stroke-width="1.2"/>
        <text x="${R}" y="${R - 57}" transform="rotate(${mid} ${R} ${R}) rotate(90 ${R} ${R - 57})" text-anchor="middle" dominant-baseline="middle"
          font-size="${typeof s === 'number' ? 12 : 7}" font-weight="900" fill="${dark ? '#1b1b1b' : '#fff'}">${segLabel(s)}</text>`;
    }).join('');
    const bulbs = Array.from({ length: n }, (_, i) => `<circle cx="${pt(i * step, 96).split(',')[0]}" cy="${pt(i * step, 96).split(',')[1]}" r="2.6" fill="#fff6b0"/>`).join('');
    return `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="99" fill="#9b1027"/>${slices}${bulbs}
      <circle cx="100" cy="100" r="18" fill="#ffcc4d" stroke="#9b1027" stroke-width="3"/><text x="100" y="101" text-anchor="middle" dominant-baseline="middle" font-size="11" font-weight="900" fill="#9b1027">ĐÓM</text></svg>`;
  }

  function vongquay(area, g, ctx) {
    if (g.phase === 'waiting') {
      ctx.status(`Mỗi người góp ${g.entry} xu vào hũ, ${g.rounds} ô chữ, ai nhiều điểm nhất ăn cả hũ. Chủ phòng bấm <b>Bắt đầu</b>.`);
      area.onclick = (e) => topicClick(e, g, ctx);
      area.innerHTML = `${topicBar(g, ctx)}<div class="vq-intro"><div class="vq-wheel-wrap small"><div class="vq-wheel">${wheelSVG(g.wheel)}</div><div class="vq-pointer"></div></div>
        <p class="muted">Tới lượt thì <b>quay vòng</b>, rồi <b>đoán một chữ cái</b>. Ô chữ có bao nhiêu chữ đó thì nhân bấy nhiêu điểm. Đoán sai là mất lượt.
        Ô <b>Tắt đèn</b> mất sạch điểm vòng, ô <b>Thêm lượt</b> cho một lần đoán sai không mất lượt. Biết đáp án thì bấm <b>Giải ô chữ</b> để ăn điểm cùng 500 điểm thưởng. Gõ không dấu cũng được.</p></div>`;
      return;
    }
    const L = ctx.local;
    const n = g.wheel.length, step = 360 / n;
    // Vòng quay mới: quay từ góc cũ tới ô vừa trúng.
    let animate = false;
    if (g.spin && g.spin.t !== L.vqSpinT) {
      const prev = L.vqAngle || 0;
      const want = (360 - (g.spin.idx * step + step / 2)) % 360;
      const fresh = L.vqSpinT !== undefined && Date.now() - g.spin.t < 2000;
      const target = fresh ? prev + 1800 + ((want - (prev % 360) + 360) % 360) : want;
      L.vqFrom = prev; L.vqAngle = target; L.vqSpinT = g.spin.t;
      L.vqSpinEnd = fresh ? Date.now() + SPIN_MS : 0;
      animate = fresh;
      if (fresh) { window.Sound && [0, 300, 650, 1050, 1500, 2000, 2600].forEach((d) => setTimeout(() => window.Sound.play('click'), d)); setTimeout(() => ctx.rerender(), SPIN_MS + 50); }
    } else if (!g.spin && L.vqSpinT === undefined) L.vqSpinT = null;
    const spinning = L.vqSpinEnd && Date.now() < L.vqSpinEnd;
    const myTurn = g.turn === ctx.me;
    const turnName = g.turn ? esc(ctx.name(g.turn)) : '';
    if (g.phase === 'ended') {
      const w = g.result.winners.map((p) => esc(ctx.name(p))).join(', ');
      ctx.status(`<b>${w}</b> nhiều điểm nhất, ăn hũ ${g.result.pot} xu! Chủ phòng bấm <b>Ván mới</b>.`);
    } else if (g.stage === 'solved') ctx.status(`<b>${esc(ctx.name(g.roundResult.solver))}</b> giải đúng! Ô chữ tiếp theo sắp hiện…`);
    else if (spinning) ctx.status(`<b>${esc(ctx.name(g.spin.by))}</b> đang quay…`);
    else if (myTurn) ctx.status(g.stage === 'spin' ? '<b>Tới lượt bạn:</b> quay vòng hoặc giải luôn ô chữ' : `<b>Ô ${g.value === 'x2' ? 'Nhân đôi' : g.value + ' điểm'}:</b> chọn một chữ cái`);
    else ctx.status(`Lượt của <b>${turnName}</b>`);

    const board = g.words.map((w) => `<div class="vq-word">${w.map((ch) => (ch === ''
      ? '<span class="vq-tile"></span>' : `<span class="vq-tile on">${esc(ch)}</span>`)).join('')}</div>`).join('');
    const scores = g.players.map((p) => `<div class="vq-score ${g.turn === p ? 'turn' : ''} ${g.result && g.result.winners.includes(p) ? 'win' : ''}">
        <div class="nm">${esc(ctx.name(p))}${p === ctx.me ? ' (bạn)' : ''}</div>
        <div class="vq-pts"><b>${g.total[p].toLocaleString('vi-VN')}</b><small>tổng</small></div>
        <div class="sub2">Vòng này: ${g.rs[p].toLocaleString('vi-VN')}${g.extra[p] ? ` · ✨${g.extra[p]}` : ''}</div></div>`).join('');
    const canGuess = myTurn && g.stage === 'guess' && !spinning && g.phase === 'playing';
    const keys = g.alphabet.map((c) => `<button class="vq-key" data-l="${c}" ${canGuess && !g.guessed.includes(c) ? '' : 'disabled'}>${c}</button>`).join('');
    const canSolve = myTurn && (g.stage === 'spin' || g.stage === 'guess') && !spinning && g.phase === 'playing';
    const eventText = spinning ? 'Vòng quay đang chạy…' : g.event ? esc(g.event.text) : '';

    const oldWheel = spinning && !animate ? area.querySelector('#vqWheel') : null;
    keepInputs(area, () => {
      area.innerHTML = `${topicBar(g, ctx)}<div class="vq-top">
          <div class="vq-wheel-wrap"><div class="vq-wheel" id="vqWheel" style="transform:rotate(${animate ? L.vqFrom : L.vqAngle || 0}deg)">${wheelSVG(g.wheel)}</div><div class="vq-pointer"></div>
            ${myTurn && g.stage === 'spin' && !spinning && g.phase === 'playing' ? '<button class="btn gold vq-spin" data-spin>QUAY 🎡</button>' : ''}</div>
          <div class="vq-side"><div class="vq-head">Ô chữ ${Math.min(g.round + 1, g.rounds)}/${g.rounds} · Hũ <b>${g.pot} xu</b></div>
            <div class="vq-cat">${esc(g.cat)}</div>${g.hint ? `<div class="vq-hint">Gợi ý: ${esc(g.hint)}</div>` : ''}
            <div class="vq-event">${eventText}</div><div class="vq-scores">${scores}</div></div>
        </div>
        <div class="vq-board ${g.stage === 'solved' ? 'solved' : ''}">${board}</div>
        <div class="vq-keys">${keys}</div>
        ${g.guessed.length ? `<div class="vq-used muted">Đã đoán: ${g.guessed.join(' ')}</div>` : ''}
        <form class="vq-solve" data-solve><input data-keep="vqSolve" placeholder="${canSolve ? 'Gõ đáp án để giải ô chữ…' : 'Chờ tới lượt để giải'}" maxlength="60" ${canSolve ? '' : 'disabled'} autocomplete="off"/>
          <button class="btn red" ${canSolve ? '' : 'disabled'}>Giải ô chữ</button></form>`;
      if (oldWheel) area.querySelector('#vqWheel').replaceWith(oldWheel);
    });
    if (animate) {
      const el = area.querySelector('#vqWheel');
      requestAnimationFrame(() => requestAnimationFrame(() => {
        el.style.transition = `transform ${SPIN_MS}ms cubic-bezier(.17,.67,.21,1)`;
        el.style.transform = `rotate(${L.vqAngle}deg)`;
      }));
    }
    area.onclick = (e) => {
      if (topicClick(e, g, ctx)) return;
      if (e.target.closest('[data-spin]')) return ctx.act({ type: 'spin' });
      const k = e.target.closest('[data-l]');
      if (k && !k.disabled) ctx.act({ type: 'guess', letter: k.dataset.l });
    };
    area.onsubmit = (e) => {
      e.preventDefault();
      const inp = area.querySelector('[data-keep="vqSolve"]');
      if (!inp.value.trim()) return;
      ctx.act({ type: 'solve', text: inp.value }, () => { inp.value = ''; });
    };
  }

  /* ---------------- Đoán Giá Tết ---------------- */
  function doangia(area, g, ctx) {
    if (g.phase === 'waiting') {
      ctx.status(`Mỗi người góp ${g.entry} xu, đoán giá ${g.rounds} món đồ. Chủ phòng bấm <b>Bắt đầu</b>.`);
      area.innerHTML = `<div class="dg-intro"><div class="dg-tag">🏷️<b>???đ</b></div><p class="muted">Mỗi lượt hiện một món đồ Tết hoặc đời sống. Mọi người cùng đoán giá trong 25 giây.
        Ai <b>gần nhất mà không vượt giá</b> được 1 điểm, đoán <b>trúng phóc</b> được 3 điểm. Hết ${g.rounds} món, ai nhiều điểm nhất ăn cả hũ. Giá chỉ là giá tham khảo cho vui.</p></div>`;
      return;
    }
    const L = ctx.local;
    const key = `${g.round}-${g.stage}`;
    if (L.dgKey !== key) { L.dgKey = key; L.dgEnd = Date.now() + g.left; L.dgCount = Date.now(); }
    clearTimeout(L.dgTimer);
    clearInterval(L.dgTick);
    // Đếm ngược tại chỗ, không vẽ lại ô nhập giá.
    if (g.stage === 'guess' && g.phase === 'playing') {
      L.dgTick = setInterval(() => {
        const bar = area.querySelector('.dg-bar i');
        if (!bar) return clearInterval(L.dgTick);
        const ms = Math.max(0, L.dgEnd - Date.now());
        bar.style.width = `${Math.min(100, (ms / g.guessMs) * 100)}%`;
        const sEl = document.querySelector('#controls .status b');
        if (sEl) sEl.textContent = `${Math.ceil(ms / 1000)}s`;
      }, 500);
    }
    const secs = Math.max(0, Math.ceil((L.dgEnd - Date.now()) / 1000));
    const playing = g.players.includes(ctx.me);
    const r = g.roundResult;
    if (g.phase === 'ended') {
      const w = g.result.winners.map((p) => esc(ctx.name(p))).join(', ');
      ctx.status(w ? `<b>${w}</b> đoán giá giỏi nhất, ăn hũ ${g.result.pot} xu! Chủ phòng bấm <b>Ván mới</b>.` : 'Không ai ghi điểm, trả lại tiền vào cửa.');
    } else if (g.stage === 'guess') ctx.status(`Món ${g.round + 1}/${g.rounds} · còn <b>${secs}s</b> · ${g.submitted.length}/${g.players.length} người đã chốt`);
    else ctx.status(r && r.winners.length ? `<b>${r.winners.map((p) => esc(ctx.name(p))).join(', ')}</b> ${r.exact ? 'trúng phóc! 🎯' : 'gần nhất!'}` : 'Ai cũng vượt giá rồi 😅');

    // Công bố giá: số chạy từ 0 lên giá thật.
    let priceHTML = '<b class="dg-price q">???</b>';
    if (r) {
      const t = Math.min(1, (Date.now() - L.dgCount) / 1600);
      const shown = Math.round(r.price * (1 - Math.pow(1 - t, 3)));
      priceHTML = `<b class="dg-price ${t >= 1 ? 'done' : ''}">${vnd(t >= 1 ? r.price : shown)}</b>`;
      if (t < 1) { clearTimeout(L.dgTimer); L.dgTimer = setTimeout(() => ctx.rerender(), 50); }
    }
    const bar = g.stage === 'guess' ? `<div class="dg-bar"><i style="width:${Math.min(100, ((L.dgEnd - Date.now()) / g.guessMs) * 100)}%"></i></div>` : '';
    const rows = g.players.map((p) => {
      const v = r ? r.guesses[p] : null;
      const over = r && v != null && v > r.price;
      const win = r && r.winners.includes(p);
      const diff = r && v != null ? v - r.price : null;
      return `<div class="dg-row ${win ? 'win' : ''} ${over ? 'over' : ''}">
        <span class="nm">${esc(ctx.name(p))}${p === ctx.me ? ' (bạn)' : ''}</span>
        <span class="dg-g">${r ? (v != null ? vnd(v) : '<i class="muted">không đoán</i>') : g.submitted.includes(p) ? '✅ đã chốt' : '<i class="muted">đang nghĩ…</i>'}</span>
        <span class="dg-diff">${r && v != null ? (over ? 'Vượt giá' : diff === 0 ? 'TRÚNG PHÓC 🎯' : `thiếu ${vnd(-diff)}`) : ''}</span>
        <span class="dg-pt">${g.points[p]} điểm</span></div>`;
    }).join('');
    const canGuess = playing && g.stage === 'guess' && g.phase === 'playing';
    keepInputs(area, () => {
      area.innerHTML = `<div class="dg-stage">
          <div class="dg-item"><div class="dg-emoji">${g.item.emoji}</div><div class="dg-name">${esc(g.item.name)}</div><div class="dg-note">${esc(g.item.note)}</div>
            <div class="dg-tagline">Giá tham khảo: ${priceHTML}</div>${bar}</div>
          ${canGuess ? `<form class="dg-form" data-guess><div class="dg-input"><input data-keep="dgVal${g.round}" inputmode="numeric" placeholder="Nhập giá, ví dụ 150000" autocomplete="off"/><span>đ</span></div>
            <div class="dg-quick">${[1000, 10000, 100000, 1000000].map((x) => `<button type="button" class="btn ghost small" data-add="${x}">+${x >= 1000000 ? x / 1000000 + 'tr' : x / 1000 + 'k'}</button>`).join('')}
            <button type="button" class="btn ghost small" data-add="0">Xóa</button></div>
            <button class="btn gold">${g.myGuess ? 'Đổi giá' : 'Chốt giá'} 🏷️</button>
            ${g.myGuess ? `<div class="muted">Bạn đã chốt: <b>${vnd(g.myGuess)}</b></div>` : ''}</form>` : ''}
        </div>
        <div class="dg-table">${rows}</div>
        ${g.history.length ? `<details class="dg-hist"><summary>Các món đã qua</summary>${g.history.map((h) => `<div>${h.item.emoji} ${esc(h.item.name)}: <b>${vnd(h.item.price)}</b> · ${h.winners.length ? h.winners.map((p) => esc(ctx.name(p))).join(', ') + (h.exact ? ' 🎯' : '') : 'không ai'}</div>`).join('')}</details>` : ''}`;
    });
    const inp = area.querySelector('[data-keep^="dgVal"]');
    const parse = (s) => Number(String(s).replace(/[^\d]/g, '')) || 0;
    if (inp) inp.oninput = () => { const v = parse(inp.value); inp.value = v ? v.toLocaleString('vi-VN') : ''; };
    area.onclick = (e) => {
      const b = e.target.closest('[data-add]');
      if (!b || !inp) return;
      const add = Number(b.dataset.add);
      const v = add ? parse(inp.value) + add : 0;
      inp.value = v ? v.toLocaleString('vi-VN') : '';
    };
    area.onsubmit = (e) => {
      e.preventDefault();
      const v = parse(inp && inp.value);
      if (!v) return;
      ctx.act({ type: 'guess', value: v }, () => { window.Sound && window.Sound.play('chip'); });
    };
  }

  /* ---------------- Trắc Nghiệm Đóm ---------------- */
  const TN_OPT = [{ k: 'A', s: '▲', c: 'r' }, { k: 'B', s: '◆', c: 'b' }, { k: 'C', s: '●', c: 'y' }, { k: 'D', s: '■', c: 'g' }];
  function tracnghiem(area, g, ctx) {
    if (g.phase === 'waiting') {
      ctx.status(`Mỗi người góp ${g.entry} xu, ${g.rounds} câu hỏi. Chủ phòng bấm <b>Bắt đầu</b>.`);
      area.onclick = (e) => topicClick(e, g, ctx);
      area.innerHTML = `${topicBar(g, ctx)}<div class="dg-intro"><div class="tn-logo">❓<span>A</span><span>B</span><span>C</span><span>D</span></div>
        <p class="muted">Cả bàn cùng trả lời câu hỏi 4 đáp án trong ${g.answerMs / 1000} giây. Đúng được 500 điểm, trả lời càng nhanh thưởng thêm tới 500 điểm,
        đúng liên tiếp từ 3 câu được thêm 100. Toàn câu hỏi vui về đời sống: đố mẹo, văn phòng, ăn uống, Tết, mạng xã hội, tình huống hài, Đóm và J97, toán vui.
        Hết ${g.rounds} câu, ai nhiều điểm nhất ăn cả hũ.</p></div>`;
      return;
    }
    const L = ctx.local;
    const key = `${g.round}-${g.stage}`;
    if (L.tnKey !== key) { L.tnKey = key; L.tnEnd = Date.now() + g.left; }
    clearInterval(L.tnTimer);
    // Chỉ cập nhật đồng hồ, không vẽ lại nút để khỏi lỡ cú bấm.
    if (g.stage === 'answer' && g.phase === 'playing') {
      L.tnTimer = setInterval(() => {
        const el = area.querySelector('.tn-timer');
        if (!el) return clearInterval(L.tnTimer);
        const ms = Math.max(0, L.tnEnd - Date.now());
        el.style.setProperty('--p', (ms / g.answerMs) * 100);
        el.firstElementChild.textContent = Math.ceil(ms / 1000);
        el.classList.toggle('hurry', ms < 5000);
      }, 200);
    }
    const leftMs = Math.max(0, L.tnEnd - Date.now());
    const r = g.roundResult;
    const playing = g.players.includes(ctx.me);
    const mine = g.myAnswer;
    if (g.phase === 'ended') {
      const w = g.result.winners.map((p) => esc(ctx.name(p))).join(', ');
      ctx.status(w ? `<b>${w}</b> về nhất, ăn hũ ${g.result.pot} xu! Chủ phòng bấm <b>Ván mới</b>.` : 'Không ai ghi điểm, trả lại tiền vào cửa.');
    } else if (g.stage === 'answer') ctx.status(`Câu ${g.round + 1}/${g.rounds} · ${g.answered.length}/${g.players.length} người đã chọn`);
    else if (r) {
      const myGain = r.gains[ctx.me];
      ctx.status(playing ? (myGain ? `<b>Chính xác!</b> +${myGain} điểm 🎉` : mine === null ? 'Hết giờ mà chưa chọn 😅' : '<b>Sai rồi</b>, câu sau gỡ nha!')
        : `Đáp án đúng: <b>${TN_OPT[r.correct].k}</b>`);
    }
    const total = Math.max(1, g.players.length);
    const opts = g.q.options.map((o, i) => {
      const meta = TN_OPT[i];
      let cls = `tn-opt ${meta.c}`;
      if (r) cls += i === r.correct ? ' right' : ' dim';
      else if (mine !== null) cls += i === mine ? ' picked' : ' dim';
      const cnt = r ? r.counts[i] : 0;
      return `<button class="${cls}" data-c="${i}" ${!r && mine === null && playing && g.phase === 'playing' ? '' : 'disabled'}>
          <span class="tn-k">${meta.s}</span><span class="tn-t">${esc(o)}</span>
          ${r ? `<span class="tn-cnt">${cnt}</span><i class="tn-bar" style="width:${(cnt / total) * 100}%"></i>` : ''}
          ${mine === i ? '<em class="tn-me">bạn</em>' : ''}</button>`;
    }).join('');
    const ranking = [...g.players].sort((a, b) => g.score[b] - g.score[a]);
    const board = ranking.map((p, i) => `<div class="tn-rank ${p === ctx.me ? 'me' : ''} ${g.result && g.result.winners.includes(p) ? 'win' : ''}">
        <span class="tn-pos">${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</span>
        <span class="nm">${esc(ctx.name(p))}</span>
        ${g.streak[p] >= 2 ? `<span class="tn-streak">🔥${g.streak[p]}</span>` : ''}
        ${r && r.gains[p] ? `<span class="tn-gain">+${r.gains[p]}</span>` : r ? '<span class="tn-gain zero">+0</span>' : g.stage === 'answer' && g.answered.includes(p) ? '<span class="tn-done">✓</span>' : ''}
        <b>${g.score[p].toLocaleString('vi-VN')}</b></div>`).join('');
    const ring = g.stage === 'answer' && g.phase === 'playing'
      ? `<div class="tn-timer ${leftMs < 5000 ? 'hurry' : ''}" style="--p:${(leftMs / g.answerMs) * 100}"><span>${Math.ceil(leftMs / 1000)}</span></div>` : '';
    area.innerHTML = `${topicBar(g, ctx)}<div class="tn-wrap">
        <div class="tn-main">
          <div class="tn-head"><span class="tn-cat">${esc(g.q.cat)}</span><span class="muted">Câu ${g.round + 1}/${g.rounds} · Hũ <b>${g.pot} xu</b></span>${ring}</div>
          <div class="tn-q">${esc(g.q.text)}</div>
          <div class="tn-opts">${opts}</div>
          ${r && r.fastest ? `<div class="tn-fast">⚡ Nhanh nhất: <b>${esc(ctx.name(r.fastest))}</b> (${(r.answers[r.fastest].ms / 1000).toFixed(1)} giây)</div>` : ''}
          ${!r && mine !== null ? '<div class="tn-fast">Đã chốt! Chờ mọi người trả lời…</div>' : ''}
        </div>
        <div class="tn-board"><h4>Bảng xếp hạng</h4>${board}</div>
      </div>`;
    area.onclick = (e) => {
      if (topicClick(e, g, ctx)) return;
      const b = e.target.closest('[data-c]');
      if (!b || b.disabled) return;
      ctx.act({ type: 'answer', choice: +b.dataset.c }, () => { window.Sound && window.Sound.play('click'); });
    };
  }

  Object.assign(window.GameUI, { vongquay, doangia, tracnghiem });
})();
