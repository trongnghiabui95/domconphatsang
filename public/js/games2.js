/* Giao diện Phỏm và Lô tô. */
(function () {
  const { esc, cardHTML, intro, fanHTML } = window.GameUI;
  const patch = window.patch;
  const xu = (n) => `${n > 0 ? '+' : ''}${Number(n).toLocaleString('vi-VN')} xu`;

  /* ---------------- Phỏm ---------------- */
  function phom(area, g, ctx) {
    if (g.phase === 'waiting') {
      ctx.status('Cần 2–4 người ngồi bàn. Thiếu người thì chủ phòng bấm <b>Thêm Đóm máy</b>.');
      patch(area, intro(fanHTML(['7s', '8s', '9s', '9h', '9c']), 'Mỗi người 9 lá (cái 10 lá). Tới lượt thì <b>ăn</b> lá người trước vừa đánh (nếu ghép được phỏm) hoặc <b>bốc</b>, rồi <b>đánh</b> 1 lá. Sau 4 vòng, ai ít điểm rác nhất thắng. Không có phỏm nào là <b>móm</b>; 9 lá đều thành phỏm là <b>ù</b>.'));
      area.onclick = null;
      return;
    }
    const sel = ctx.local.phSel;
    if (sel && !g.hand.includes(sel)) ctx.local.phSel = null;
    const myTurn = g.turn === ctx.me;
    const lockedIds = new Set(g.locked.flat());
    const suggestIds = new Set((g.suggest || []).flat());
    if (g.phase === 'playing') {
      ctx.status(myTurn
        ? (g.stage === 'take' ? `<b>Tới lượt bạn:</b> ${g.canEat ? 'ăn lá vừa đánh hoặc bốc' : 'bốc 1 lá'}` : '<b>Chọn 1 lá để đánh</b>')
        : `Lượt của <b>${esc(ctx.name(g.turn))}</b>`);
    } else {
      const r = g.result;
      ctx.status(r.u ? `<b>${esc(ctx.name(r.u))} Ù!</b> 🎉` : `<b>${esc(ctx.name(r.winner))}</b> về nhất! Chủ phòng bấm <b>Ván mới</b>.`);
    }
    const others = g.players.filter((p) => p !== ctx.me);
    const rowOf = (p) => g.result && g.result.rows.find((x) => x.pid === p);
    const seat = (p) => {
      const r = rowOf(p);
      return `<div data-key="${p}" data-pid="${p}" class="seat ph-seat ${g.turn === p ? 'turn' : ''}">
        <div class="nm">${esc(ctx.name(p))}${p === ctx.me ? ' (bạn)' : ''}</div>
        <div class="sub2">${g.counts[p]} lá · đã đánh ${g.ndisc[p] || 0}/4</div>
        ${g.eatenMelds[p].length ? `<div class="ph-row">${g.eatenMelds[p].map((m) => `<span class="ph-meld">${m.map((c) => cardHTML(c, 'xs')).join('')}</span>`).join('')}</div>` : ''}
        <div class="ph-row ph-disc">${g.discards[p].map((c) => cardHTML(c, 'xs' + (g.lastDiscard && g.lastDiscard.pid === p && g.lastDiscard.card === c ? ' hot' : ''))).join('') || '<span class="muted">chưa đánh</span>'}</div>
        ${r ? resultBlock(r) : ''}
      </div>`;
    };
    const resultBlock = (r) => `<div class="ph-res">
        <div><b>${r.mom ? 'Móm 😭' : r.rank ? `Hạng ${r.rank}` : ''}</b> · ${r.score} điểm ${r.pay ? `<span class="lose">${xu(-r.pay)}</span>` : ''}
        ${g.result.winner === r.pid ? `<span class="win">Nhất ${xu(g.result.pot)}</span>` : ''}${g.result.u === r.pid ? `<span class="win">Ù ${xu(g.result.pot)}</span>` : ''}</div>
        <div class="ph-row">${r.melds.map((m) => `<span class="ph-meld">${m.map((c) => cardHTML(c, 'xs')).join('')}</span>`).join('')}
        ${r.left.length ? `<span class="ph-left">${r.left.map((c) => cardHTML(c, 'xs')).join('')}</span>` : ''}</div></div>`;
    const center = `<div class="ph-center">
        <div class="ph-deck">${cardHTML(null, 'sm')}<small>Nọc: ${g.deck}</small></div>
        <div class="ph-last">${g.lastDiscard ? `${cardHTML(g.lastDiscard.card)}<small>${esc(ctx.name(g.lastDiscard.pid))} vừa đánh</small>` : '<small class="muted">Chưa có lá nào</small>'}</div>
      </div>
      ${myTurn && g.phase === 'playing' ? `<div class="actions">
        ${g.stage === 'take' ? `<button class="btn red" data-eat ${g.canEat ? '' : 'disabled'}>Ăn 🍽️</button><button class="btn gold" data-draw ${g.deck ? '' : 'disabled'}>Bốc 🂠</button>` : ''}
        ${g.stage === 'discard' ? `<button class="btn gold" data-discard ${ctx.local.phSel ? '' : 'disabled'}>Đánh lá này</button>` : ''}
        ${g.canU ? '<button class="btn red big-u" data-u>Ù! 🎉</button>' : ''}
      </div>` : ''}`;
    const inGame = g.players.includes(ctx.me);
    const mine = inGame ? `<div class="seat ${myTurn ? 'turn' : ''}" style="margin-top:8px">
        <div class="nm">Bài của bạn · ${g.hand.length} lá <small class="muted">(viền xanh: phỏm đã ăn · gạch chân: phỏm đang có)</small></div>
        <div class="hand" id="phHand">${g.hand.map((c) => cardHTML(c, 'pick' + (lockedIds.has(c) ? ' locked' : suggestIds.has(c) ? ' inmeld' : '') + (ctx.local.phSel === c ? ' sel' : ''))).join('')}</div>
        <div class="ph-row">${g.discards[ctx.me] ? g.discards[ctx.me].map((c) => cardHTML(c, 'xs')).join('') : ''}</div>
        ${rowOf(ctx.me) ? resultBlock(rowOf(ctx.me)) : ''}
      </div>` : '';
    patch(area, `<div class="seats">${others.map(seat).join('')}</div>${center}${mine}`,
      (el) => (el.closest('#phHand') ? '.ph-deck .card' : el.closest('.ph-last') && g.lastDiscard ? `[data-pid="${g.lastDiscard.pid}"] .nm` : null));
    area.onclick = (e) => {
      const c = e.target.closest('#phHand .card');
      if (c) {
        if (lockedIds.has(c.dataset.id)) return;
        ctx.local.phSel = ctx.local.phSel === c.dataset.id ? null : c.dataset.id;
        return ctx.rerender();
      }
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      if ('eat' in t.dataset) ctx.act({ type: 'eat' });
      else if ('draw' in t.dataset) ctx.act({ type: 'draw' });
      else if ('discard' in t.dataset) ctx.act({ type: 'discard', card: ctx.local.phSel }, () => { ctx.local.phSel = null; });
      else if ('u' in t.dataset) ctx.act({ type: 'u' });
    };
  }

  /* ---------------- Lô tô ---------------- */
  let spokenAt = 0;
  function speak(text) {
    if (!window.speechSynthesis || localStorage.getItem('dom.voice') === '0') return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'vi-VN';
      const v = speechSynthesis.getVoices().find((x) => /^vi/i.test(x.lang));
      if (v) u.voice = v;
      u.rate = 1.05;
      const S = window.Sound;
      u.onstart = () => S && S.duck(true);
      u.onend = u.onerror = () => S && S.duck(false);
      speechSynthesis.cancel();
      // Kèn tò te hội chợ trước, rồi nhà cái mới hô.
      if (S) S.play('call');
      clearTimeout(speak.timer);
      speak.timer = setTimeout(() => speechSynthesis.speak(u), S ? 650 : 0);
    } catch (_) { /* trình duyệt không hỗ trợ */ }
  }
  function loto(area, g, ctx) {
    const voiceOn = localStorage.getItem('dom.voice') !== '0';
    const autoMark = localStorage.getItem('dom.automark') !== '0';
    if (g.phase === 'waiting') {
      ctx.status(`Mỗi vé ${g.ticketPrice} xu, cả hũ về tay người <b>KINH</b> đầu tiên. Chủ phòng bấm <b>Bắt đầu</b>.`);
      patch(area, intro('<div class="intro-loto"><i>68</i><i>27</i><i>9</i><i>45</i></div>', 'Mỗi người một vé 9 hàng. Nhà cái hô số kèm câu vè, ai có số thì dò. Hàng nào đủ 5 số thì bấm <b>KINH!</b> để ăn cả hũ. Có thể thêm Đóm máy cho đông vui.'));
      area.onclick = area.onchange = null;
      return;
    }
    const called = new Set(g.called);
    const marks = ctx.local.ltMarks || (ctx.local.ltMarks = new Set());
    if (g.phase === 'playing' && g.called.length === 0) marks.clear();
    if (autoMark) g.called.forEach((n) => marks.add(n));
    if (g.lastCall && g.lastCall.t !== spokenAt) {
      spokenAt = g.lastCall.t;
      if (g.phase === 'playing' && voiceOn) speak(g.lastCall.text);
      else if (g.phase === 'playing' && window.Sound) window.Sound.play('call');
    }
    const ticket = g.ticket;
    const rowDone = (row) => row.filter((v) => v).every((v) => called.has(v));
    const ready = ticket && ticket.some(rowDone);
    if (g.phase === 'playing') ctx.status(ready ? '<b>Có hàng đủ 5 số rồi! Bấm KINH ngay!</b> 🔥' : `Đã hô ${g.called.length}/90 số · Hũ <b>${g.pot.toLocaleString('vi-VN')} xu</b>`);
    else if (g.result && g.result.winner) ctx.status(`<b>${esc(ctx.name(g.result.winner))} KINH!</b> Ăn cả hũ ${g.result.pot.toLocaleString('vi-VN')} xu 🎉`);
    else ctx.status('Hết số mà chưa ai kinh, trả lại tiền vé.');
    const ball = g.lastCall ? `<div class="lt-ball" data-key="b${g.lastCall.t}">${g.lastCall.n}</div><div class="lt-rhyme" data-key="r${g.lastCall.t}">“${esc(g.lastCall.text)}”</div>` : '<div class="lt-ball wait">?</div><div class="lt-rhyme">Nhà cái chuẩn bị hô…</div>';
    const recent = g.called.slice(-8, -1).reverse().map((n) => `<span data-key="n${n}">${n}</span>`).join('');
    const board = Array.from({ length: 90 }, (_, i) => `<span class="n ${called.has(i + 1) ? 'on' : ''}">${i + 1}</span>`).join('');
    const drawTicket = (t, look, highlightRow = -1, clickable = false) => {
      const lk = look || { color: 0, serial: '0000' };
      const rows = t.map((row, r) => `<div class="lt-row ${rowDone(row) ? 'done' : ''} ${r === highlightRow ? 'winrow' : ''}">${row.map((v) => {
        if (!v) return '<span class="lt-cell empty"></span>';
        const mk = clickable ? marks.has(v) : called.has(v);
        return `<button class="lt-cell ${mk ? 'mk' : ''} ${mk && g.lastCall && g.lastCall.n === v ? 'new' : ''}" ${clickable ? `data-n="${v}"` : 'disabled'}><b>${v}</b></button>`;
      }).join('')}</div>`).join('');
      return `<div class="lt-ticket c${lk.color}"><div class="lt-paper">
        <div class="lt-tophead"><span class="lt-flower">✿</span><span class="lt-title">LÔ TÔ</span><span class="lt-flower">✿</span></div>
        <div class="lt-sub"><span>Đóm Con Phát Sáng</span><span>Vé số ${esc(lk.serial)}</span></div>
        <div class="lt-grid">${rows}</div>
        <div class="lt-foot">Chúc Mừng Năm Mới · Vạn Sự Như Ý</div>
      </div></div>`;
    };
    let mine = '';
    if (ticket) {
      mine = `<div class="lt-mine"><div class="lt-head"><b>Vé của bạn</b>
          <label class="lt-opt"><input type="checkbox" data-auto ${autoMark ? 'checked' : ''}/> Tự dò</label>
          <label class="lt-opt"><input type="checkbox" data-voice ${voiceOn ? 'checked' : ''}/> Đọc số 🗣️</label></div>
        ${drawTicket(ticket, g.look, g.result && g.result.winner === ctx.me ? g.result.row : -1, true)}
        ${g.phase === 'playing' ? `<div class="actions"><button class="btn red lt-kinh ${ready ? 'pulse' : ''}" data-kinh>KINH! 🎉</button></div>` : ''}</div>`;
    } else if (g.phase === 'playing') mine = '<p class="muted" style="text-align:center">Bạn đang xem ván này, ván sau ngồi vào bàn để mua vé nhé.</p>';
    const winBox = g.result && g.result.winner && g.winTicket && g.result.winner !== ctx.me
      ? `<div class="result-box"><h4>Vé thắng của ${esc(ctx.name(g.result.winner))}</h4>${drawTicket(g.winTicket, g.winLook, g.result.row)}</div>` : '';
    patch(area, `<div class="lt-top"><div class="lt-caller">${ball}<div class="lt-recent">${recent}</div></div>
        <div class="lt-pot">🏺 Hũ<br><b>${g.pot.toLocaleString('vi-VN')}</b><small>xu</small></div></div>
      ${winBox}${mine}
      <details class="lt-board-wrap"><summary>Bảng 90 số đã hô</summary><div class="lt-board">${board}</div></details>`);
    area.onclick = (e) => {
      const cell = e.target.closest('[data-n]');
      if (cell) { const n = +cell.dataset.n; marks.has(n) ? marks.delete(n) : marks.add(n); return ctx.rerender(); }
      const t = e.target.closest('[data-kinh]');
      if (t) ctx.act({ type: 'kinh' });
    };
    area.onchange = (e) => {
      if (e.target.matches('[data-auto]')) { localStorage.setItem('dom.automark', e.target.checked ? '1' : '0'); ctx.rerender(); }
      if (e.target.matches('[data-voice]')) { localStorage.setItem('dom.voice', e.target.checked ? '1' : '0'); if (!e.target.checked && window.speechSynthesis) speechSynthesis.cancel(); }
    };
  }

  Object.assign(window.GameUI, { phom, loto });
})();
