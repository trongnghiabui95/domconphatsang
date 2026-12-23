/* Húc Đóm: phần riêng (sân tròn, đồ, lao húc). Phần chung ở live-kit.js. */
(function () {
  const C = window.HucCore, F = C.F, D = window.LiveDraw, TAU = Math.PI * 2;
  const ITEM = { to: ['🍙', 'KHỔNG LỒ!'], ot: ['🌶️', 'HÚC CỰC MẠNH!'], da: ['🧊', 'ĐÓNG BĂNG!'] };
  const SHOUT = ['BỐP!', 'BINH!', 'HỰ!', 'ẦM!', 'BỤP!', 'ÁI!'];

  // Mặt sân vẽ sẵn ở cỡ rộng nhất, sân co lại thì chỉ cắt bớt vòng ngoài.
  let art = null, artKey = null;
  function disc(scale) {
    const noel = D.isNoel(), key = `${noel}${scale}`, B = C.BIG;
    if (art && artKey === key) return art;
    artKey = key; art = document.createElement('canvas'); art.width = art.height = B * 2 * scale;
    const g = art.getContext('2d');
    g.scale(scale, scale); g.translate(B, B);
    const base = g.createRadialGradient(-B * 0.25, -B * 0.35, B * 0.1, 0, 0, B);
    (noel ? ['#f2fbff', '#bfe3f2', '#8fc6de'] : ['#e65a5f', '#bd2f3f', '#8c1c2e']).forEach((c, i) => base.addColorStop(i / 2, c));
    g.fillStyle = base; g.beginPath(); g.arc(0, 0, B, 0, TAU); g.fill();
    if (noel) {
      // Vết trượt băng và vân nứt
      g.lineCap = 'round';
      for (let k = 0; k < 46; k++) {
        const a = k * 2.4, d = B * Math.sqrt(((k * 29) % 46) / 46), q = 70 + (k % 7) * 26;
        g.strokeStyle = `rgba(255,255,255,${0.2 + (k % 4) * 0.09})`; g.lineWidth = 1 + (k % 3);
        g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, q, a, a + 0.5 + (k % 5) * 0.12); g.stroke();
      }
      g.strokeStyle = 'rgba(70,140,175,.2)'; g.lineWidth = 2;
      for (let k = 0; k < 9; k++) { let a = k * 0.7 + 0.2, d = B * 0.98; g.beginPath(); g.moveTo(Math.cos(a) * d, Math.sin(a) * d); for (let i = 0; i < 5; i++) { d -= 24 + ((k * 7 + i * 5) % 4) * 9; a += (((k + i * 3) % 5) - 2) * 0.03; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.stroke(); }
    } else {
      // Mặt trống hội: tia vàng tỏa ra
      for (let k = 0; k < 36; k++) { if (k & 1) continue; g.fillStyle = 'rgba(255,214,110,.07)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, B, (k / 36) * TAU, ((k + 1) / 36) * TAU); g.fill(); }
    }
    // Vòng hoa văn
    const line = noel ? 'rgba(74,150,190,.5)' : 'rgba(255,214,110,.65)', soft = noel ? 'rgba(255,255,255,.75)' : 'rgba(255,230,160,.28)';
    for (const k of [0.3, 0.62]) {
      g.strokeStyle = soft; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, B * k, 0, TAU); g.stroke();
      g.strokeStyle = line; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, B * k, 0, TAU); g.stroke();
    }
    for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU; g.fillStyle = line; g.beginPath(); g.arc(Math.cos(a) * B * 0.46, Math.sin(a) * B * 0.46, k % 2 ? 4 : 7, 0, TAU); g.fill(); }
    if (noel) {
      // Bông tuyết giữa sân
      g.strokeStyle = 'rgba(60,140,185,.62)'; g.lineWidth = 7; g.lineCap = 'round';
      for (let k = 0; k < 6; k++) { g.save(); g.rotate((k / 6) * TAU); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -B * 0.22); for (const [d, l] of [[0.09, 0.05], [0.155, 0.045]]) { g.moveTo(-B * l, -B * (d + l)); g.lineTo(0, -B * d); g.lineTo(B * l, -B * (d + l)); } g.stroke(); g.restore(); }
    } else {
      g.fillStyle = 'rgba(255,214,110,.75)'; g.beginPath();
      for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, q = i % 2 ? B * 0.09 : B * 0.21; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
      g.closePath(); g.fill(); g.fillStyle = '#a32a3c'; g.beginPath(); g.arc(0, 0, B * 0.055, 0, TAU); g.fill();
    }
    // Bóng loáng
    const sh = g.createLinearGradient(-B, -B, B * 0.4, B * 0.4);
    sh.addColorStop(0.2, 'rgba(255,255,255,0)'); sh.addColorStop(0.42, `rgba(255,255,255,${noel ? 0.4 : 0.12})`); sh.addColorStop(0.5, 'rgba(255,255,255,.04)'); sh.addColorStop(0.56, `rgba(255,255,255,${noel ? 0.22 : 0.07})`); sh.addColorStop(0.62, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.beginPath(); g.arc(0, 0, B, 0, TAU); g.fill();
    return art;
  }
  function floor(g, r, now, warn, scale) {
    const noel = D.isNoel(), B = C.BIG;
    if (D.rich()) D.light(g, 0, 40, r * 1.5, noel ? 195 : 28, 0.4);
    // Thành dày bên dưới, sẫm dần xuống đáy.
    for (const [y, c] of noel ? [[34, '#123f57'], [24, '#1e6483'], [12, '#3c93b5']] : [[34, '#3d0b16'], [24, '#64151f'], [12, '#94232f']]) { g.fillStyle = c; g.beginPath(); g.arc(0, y, r, 0, TAU); g.fill(); }
    g.save(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip(); g.drawImage(disc(scale), -B, -B, B * 2, B * 2); g.restore();
    // Mép sân: viền dày, tới lúc co thì nháy đỏ.
    g.strokeStyle = noel ? '#5fb2d1' : '#8a5a17'; g.lineWidth = 16; g.beginPath(); g.arc(0, 0, r - 8, 0, TAU); g.stroke();
    g.strokeStyle = noel ? '#f6fdff' : '#ffd36b'; g.lineWidth = 9; g.beginPath(); g.arc(0, -1, r - 8, 0, TAU); g.stroke();
    if (warn) { const k = 0.5 + 0.5 * Math.sin(now / 120); g.strokeStyle = `rgba(255,50,80,${0.2 + 0.25 * k})`; g.lineWidth = 34; g.beginPath(); g.arc(0, 0, r - 18, 0, TAU); g.stroke(); g.strokeStyle = `rgba(255,60,80,${0.55 + 0.45 * k})`; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, r - 8, 0, TAU); g.stroke(); }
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

    covers: (t) => { const r = C.arena(t) - 30; return (x, y) => x * x + y * y < r * r; },
    draw(k, list, now, t) {
      const g = k.g, r = C.arena(t);
      floor(g, r, now, C.arena(t + 25) < r - 1 || C.arena(t) <= C.SMALL + 1, k.art);
      for (const o of k.W.items.values()) {
        const y = o.y + Math.sin(now / 300 + o.x) * 4, s = o.at ? Math.min(1, (now - o.at) / 250) : 1;
        k.light(o.x, y, 48 * s, o.kind === 'da' ? 195 : o.kind === 'ot' ? 8 : 48, 0.6);
        k.shadow(o.x, o.y + 21, 22, 9);
        k.emoji(ITEM[o.kind][0], o.x, y, 34 * s);
      }
      for (const m of list) {
        const [x, y] = m.pos, q = C.radius(m.f);
        m.size = (m.size || q) + (q - (m.size || q)) * 0.15; // to nhỏ từ từ cho vui mắt
        if (m.f & F.dash) k.light(x, y, m.size * 2.6, k.hue(m), 0.7);
        if (m.f & F.chili) k.light(x, y, m.size * (2.2 + 0.3 * Math.sin(now / 60)), 14, 0.7);
        if (m.f & F.frozen) k.light(x, y, m.size * 2.2, 195, 0.6);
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
      floor(k.g, 330, now, false, k.art);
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
