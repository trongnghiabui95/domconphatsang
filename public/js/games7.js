/* Húc Đóm: phần riêng (sân tròn, đồ, lao húc). Phần chung ở live-kit.js. */
(function () {
  const C = window.HucCore, F = C.F, TAU = Math.PI * 2;
  const ITEM = { to: ['🍙', 'KHỔNG LỒ!'], ot: ['🌶️', 'HÚC CỰC MẠNH!'], da: ['🧊', 'ĐÓNG BĂNG!'] };
  const SHOUT = ['BỐP!', 'BINH!', 'HỰ!', 'ẦM!', 'BỤP!', 'ÁI!'];

  function floor(g, r, now, warn) {
    const noel = window.Theme && window.Theme.isNoel();
    // Mặt sân nổi: thành dày bên dưới, mặt trên có vòng hoa văn.
    g.fillStyle = noel ? '#2f6f8c' : '#6b1c26'; g.beginPath(); g.arc(0, 22, r, 0, TAU); g.fill();
    g.fillStyle = noel ? '#cfeaf5' : '#c8963e'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    g.fillStyle = noel ? '#b5dcec' : '#b8323f'; g.beginPath(); g.arc(0, 0, r - 16, 0, TAU); g.fill();
    g.strokeStyle = noel ? 'rgba(255,255,255,.75)' : 'rgba(255,214,110,.55)'; g.lineWidth = 4;
    for (const k of [0.3, 0.62]) { g.beginPath(); g.arc(0, 0, C.BIG * k, 0, TAU); if (C.BIG * k < r - 20) g.stroke(); }
    g.beginPath();
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, q = i % 2 ? C.BIG * 0.1 : C.BIG * 0.21; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
    g.closePath(); g.stroke();
    if (warn) { g.strokeStyle = `rgba(255,60,80,${0.45 + 0.4 * Math.sin(now / 120)})`; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, r - 5, 0, TAU); g.stroke(); }
  }

  const ui = window.LiveKit.make({
    id: 'huc', icon: '🥊', name: 'Húc Đóm', area: [1000, 720], half: [560, 560],
    actIcon: '🥊', actName: 'Lao húc', oops: 'tự lao xuống 🕳️', gotcha: 'Tiễn',
    howKeys: '<b>W A S D</b> hoặc phím mũi tên để chạy, <b>phím cách</b> (hoặc bấm chuột) để lao húc.',
    howTouch: 'Kéo ngón tay để <b>chạy</b>, bấm nút 🥊 để <b>lao húc</b>.',
    rules: 'Húc người khác văng khỏi sân. Sân co lại rồi nở ra liên tục, coi chừng mép! 🍙 to đùng, 🌶️ húc cực mạnh, 🧊 đóng băng cả đám.',
    deadTitle: 'Rớt rồi!', deadBy: 'húc bạn văng khỏi sân', deadSelf: 'Bạn tự lao ra khỏi sân',
    nameUp: (m) => C.radius(m.f) + 14,

    read(m, [vx, vy, f, cool]) { m.vx = vx; m.vy = vy; m.f = f; m.cool = cool; },
    copy: (m) => ({ x: m.x, y: m.y, vx: m.vx || 0, vy: m.vy || 0, f: m.f || 0 }),
    step(_k, p, x, y, part) { C.step(p, x, y, p.f, part); },
    act(k, me, now) {
      if (me.f & F.frozen || me.cool > 4) return false;
      k.W.readyAt = now + C.DASH_CD * C.TICK; k.snd('card');
      return true;
    },
    predictAct(p, c) { C.dash(p, c.x, c.y); },

    sync(k, r) { k.W.items = new Map(r.items.map(([id, x, y, kind]) => [id, { x, y, kind }])); },
    snap(k, s, now, me) {
      const W = k.W;
      for (const [id, x, y, kind] of s.item || []) W.items.set(id, { x, y, kind, at: now });
      for (const [id, by] of s.take || []) {
        const o = W.items.get(id), m = W.men.get(by);
        W.items.delete(id);
        if (o && m) { k.text(o.x, o.y, ITEM[o.kind][1], 50); if (m === me) k.snd('pop'); }
      }
      for (const [x, y] of s.ice || []) { k.ring(x, y, 280, 195, 600); k.sparks(x, y, 24, 420, 195); k.snd('ngam'); }
      for (const [x, y, v] of s.bump || []) {
        if (!k.near(x, y)) continue;
        k.sparks(x, y, 4 + v * 2, 90 + v * 50, 48);
        if (v >= 4) { k.text(x, y, SHOUT[(x + y + 9999) % SHOUT.length], 48); k.ring(x, y, 24 + v * 7, 48, 300); }
        if (now - (W.bumpAt || 0) > 70) { W.bumpAt = now; k.snd(v >= 4 ? 'chum' : 'stone'); }
        if (me && me.alive && Math.hypot(me.x - x, me.y - y) < 90) k.shake(v * 1.6);
      }
    },
    died(k, m, _by, now) {
      const d = Math.hypot(m.vx || 0, m.vy || 0) || 1, p = m.pos || [m.x, m.y];
      k.W.fx.push({ k: 'fall', m: { ...m, last: null }, x: p[0], y: p[1], vx: ((m.vx || 0) / d) * 130, vy: ((m.vy || 0) / d) * 130 + 60, r: C.radius(m.f), at: now, life: 800 });
    },

    draw(k, list, now, t) {
      const g = k.g, r = C.arena(t);
      floor(g, r, now, C.arena(t + 25) < r - 1 || C.arena(t) <= C.SMALL + 1);
      for (const o of k.W.items.values()) {
        const y = o.y + Math.sin(now / 300 + o.x) * 4, s = o.at ? Math.min(1, (now - o.at) / 250) : 1;
        g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(o.x, o.y + 20, 16, 6, 0, 0, TAU); g.fill();
        k.emoji(ITEM[o.kind][0], o.x, y, 34 * s);
      }
      for (const m of list) {
        const [x, y] = m.pos, q = C.radius(m.f);
        m.size = (m.size || q) + (q - (m.size || q)) * 0.15; // to nhỏ từ từ cho vui mắt
        if (m.f & F.dash) for (let i = 1; i <= 3; i++) k.man({ ...m, last: null, walk: 0 }, x - (m.vx || 0) * 0.028 * i, y - (m.vy || 0) * 0.028 * i, now, { r: m.size * (1 - i * 0.08), alpha: 0.28 - i * 0.07, plain: true });
        k.man(m, x, y, now, { r: m.size, alpha: m.f & F.shield ? 0.55 + 0.3 * Math.sin(now / 80) : 1, tint: m.f & F.frozen ? 'rgba(140,220,255,.6)' : m.f & F.chili ? `rgba(255,60,30,${0.25 + 0.15 * Math.sin(now / 70)})` : null });
        if (m.f & F.frozen) k.emoji('🧊', x + m.size * 0.7, y - m.size * 0.7, 20);
        if (m.f & F.chili) k.emoji('🔥', x, y - m.size - 4, 22);
      }
    },
    hud(k, me, now) {
      const left = Math.max(0, k.W.readyAt - now), pct = 100 - (left / (C.DASH_CD * C.TICK)) * 100;
      const fx = [me.f & F.giant && '🍙 Khổng lồ', me.f & F.chili && '🌶️ Húc mạnh', me.f & F.frozen && '🧊 Đóng băng'].filter(Boolean).join(' ');
      return `<span>🥊</span><div class="sg-hp"><i class="${left ? 'mid' : ''}" style="width:${pct}%"></i></div>${fx ? `<span>${fx}</span>` : ''}`;
    },
    idle(k, now, ended, w) {
      floor(k.g, 330, now, false);
      if (ended) return;
      // Hai bạn chạy tới húc nhau rồi bật ra.
      const p = k.reduce ? 0.3 : (now / 1400) % 1, d = Math.min(190, w * 0.36), x = 30 + d * Math.abs(p < 0.35 ? 1 - p / 0.35 : (p - 0.35) / 0.65);
      const M = (k.idleMen = k.idleMen || [{ i: 0 }, { i: 1, pid: null, look: -1 }]);
      M[0].pid = k.ctx.me;
      k.man(M[0], -x, 0, now, { r: 32, plain: true }); k.man(M[1], x, 0, now, { r: 32, plain: true });
      if (p > 0.33 && p < 0.5) k.emoji('💥', 0, -8, 60);
    },
  });
  Object.assign(window.GameUI, { huc: ui });
})();
