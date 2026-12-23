/* Đặt Bom Đóm: phần riêng (mê cung, thùng, bom, lửa). Phần chung ở live-kit.js. */
(function () {
  const C = window.BomCore, F = C.F, S = C.S, D = window.LiveDraw, TAU = Math.PI * 2;
  const ITEM = { bom: ['💣', '+1 BOM'], lua: ['🔥', 'NỔ XA HƠN'], giay: ['👟', 'CHẠY NHANH'], khien: ['🛡️', 'CÓ KHIÊN'], say: ['😵', 'SAY RỒI!'] };
  const HX = (C.COLS * S) / 2, HY = (C.ROWS * S) / 2;
  let art = null, artKey = null;

  // Nền và cột đá không đổi nên vẽ một lần.
  function ground(scale) {
    const noel = D.isNoel(), key = `${noel}${scale}`;
    if (art && artKey === key) return art;
    artKey = key;
    const pad = 30, c = document.createElement('canvas');
    c.w = HX * 2 + pad * 2; c.h = HY * 2 + pad * 2; c.width = c.w * scale; c.height = c.h * scale;
    const g = c.getContext('2d');
    g.scale(scale, scale);
    const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    const grad = (y0, y1, a, b) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
    g.fillStyle = noel ? '#174a45' : '#4f1220'; rr(0, 0, c.w, c.h, 24);
    g.fillStyle = noel ? grad(0, c.h, '#3f927a', '#1f5f50') : grad(0, c.h, '#b23a48', '#7d2030'); rr(4, 3, c.w - 8, c.h - 14, 20);
    g.fillStyle = noel ? '#f4fbff' : '#ffd36b'; rr(12, 9, c.w - 24, 7, 4);
    g.translate(pad, pad);
    g.save(); g.beginPath(); g.roundRect(0, 0, HX * 2, HY * 2, 6); g.clip();
    for (let r = 0; r < C.ROWS; r++) for (let q = 0; q < C.COLS; q++) {
      const x = q * S, y = r * S, odd = (q + r) & 1, v = ((q * 5 + r * 11) % 4) * 0.6;
      g.fillStyle = noel ? `hsl(198 ${odd ? 40 : 36}% ${(odd ? 89 : 85) - v}%)` : `hsl(96 34% ${(odd ? 54 : 49) - v}%)`; g.fillRect(x, y, S, S);
      // Lấm tấm tuyết xốp / cọng cỏ
      for (let k = 0; k < 4; k++) {
        const px = x + 8 + ((q * 31 + r * 17 + k * 23) % 44), py = y + 8 + ((q * 13 + r * 37 + k * 29) % 44);
        if (noel) { g.fillStyle = k % 2 ? 'rgba(255,255,255,.75)' : 'rgba(120,170,195,.22)'; g.beginPath(); g.arc(px, py, 1.5 + (k % 3), 0, TAU); g.fill(); }
        else { g.strokeStyle = 'rgba(40,90,40,.28)'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(px, py); g.lineTo(px - 2, py - 5); g.moveTo(px + 3, py); g.lineTo(px + 5, py - 5); g.stroke(); }
      }
    }
    // Bóng hắt từ bờ trên và bờ trái
    g.fillStyle = grad(0, 22, 'rgba(0,10,30,.32)', 'rgba(0,10,30,0)'); g.fillRect(0, 0, HX * 2, 22);
    g.restore();
    for (let r = 0; r < C.ROWS; r++) for (let q = 0; q < C.COLS; q++) {
      if (!C.hard(q, r)) continue;
      const x = q * S, y = r * S;
      g.save(); g.shadowColor = 'rgba(0,10,30,.5)'; g.shadowBlur = 9 * scale; g.shadowOffsetX = 3 * scale; g.shadowOffsetY = 7 * scale;
      g.fillStyle = noel ? '#1f5a4b' : '#454a62'; rr(x + 3, y + 4, S - 6, S - 6, 11); g.restore();
      g.fillStyle = noel ? grad(y + 30, y + S, '#2f7f69', '#1f5a4b') : grad(y + 30, y + S, '#6a7090', '#454a62'); rr(x + 3, y + 20, S - 6, S - 22, 10);
      g.fillStyle = noel ? grad(y - 4, y + 42, '#58b897', '#358a70') : grad(y - 4, y + 42, '#b4bad2', '#838aa8'); rr(x + 4, y - 3, S - 8, S - 14, 10);
      if (noel) { // mũ tuyết chảy xuống
        g.fillStyle = '#fbfeff'; g.beginPath(); g.moveTo(x + 4, y + 16); g.lineTo(x + 4, y + 5); g.quadraticCurveTo(x + 4, y - 4, x + 14, y - 4); g.lineTo(x + S - 14, y - 4); g.quadraticCurveTo(x + S - 4, y - 4, x + S - 4, y + 5); g.lineTo(x + S - 4, y + 18);
        g.quadraticCurveTo(x + 48, y + 24, x + 44, y + 15); g.quadraticCurveTo(x + 38, y + 10, x + 34, y + 19); g.quadraticCurveTo(x + 27, y + 29, x + 22, y + 16); g.quadraticCurveTo(x + 14, y + 10, x + 11, y + 18); g.quadraticCurveTo(x + 7, y + 22, x + 4, y + 16); g.fill();
      } else { g.fillStyle = 'rgba(255,255,255,.38)'; rr(x + 9, y + 1, S - 22, 5, 3); g.fillStyle = 'rgba(50,55,80,.28)'; g.beginPath(); g.arc(x + 20, y + 24, 4, 0, TAU); g.arc(x + 39, y + 17, 3, 0, TAU); g.arc(x + 35, y + 32, 2.5, 0, TAU); g.fill(); }
    }
    return (art = c);
  }
  const drawGround = (g, scale) => { const img = ground(scale); g.drawImage(img, -img.w / 2, -img.h / 2, img.w, img.h); };

  // Thùng gỗ hoặc hộp quà: vẽ sẵn vài màu rồi dán lại.
  const Q = 144;
  const crateSprite = (noel, kind) => D.sprite(`crate${noel}${kind}`, Q, Q, (g) => {
    g.scale(Q / 72, Q / 72);
    const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    const grad = (a, b) => { const q = g.createLinearGradient(0, 8, 0, 64); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
    g.save(); g.shadowColor = 'rgba(0,10,30,.5)'; g.shadowBlur = 8; g.shadowOffsetX = 4; g.shadowOffsetY = 8; g.fillStyle = '#222'; rr(10, 12, 52, 50, 8); g.restore();
    if (noel) {
      const [a, b, dk, rib, rib2] = [['#f0505f', '#c02739', '#8f1a2b', '#ffe08a', '#e5a92c'], ['#48b06f', '#227a48', '#155631', '#fff3f0', '#e9b9b9'], ['#4a94dd', '#2461a6', '#17457c', '#ffe08a', '#e5a92c']][kind];
      g.fillStyle = dk; rr(10, 14, 52, 50, 7); g.fillStyle = grad(a, b); rr(10, 22, 52, 38, 5);
      g.fillStyle = rib2; g.fillRect(31, 22, 10, 40); g.fillStyle = rib; g.fillRect(31, 22, 6, 38);
      g.fillStyle = dk; rr(7, 21, 58, 5, 2); g.fillStyle = grad(a, a); rr(7, 10, 58, 14, 5); g.fillStyle = 'rgba(255,255,255,.25)'; rr(10, 11.5, 52, 3, 1.5);
      g.fillStyle = rib; g.fillRect(31, 10, 10, 14);
      g.lineWidth = 5; g.strokeStyle = rib2; g.beginPath(); g.ellipse(27, 8, 9, 5, 0.45, 0, TAU); g.ellipse(45, 8, 9, 5, -0.45, 0, TAU); g.stroke();
      g.lineWidth = 3; g.strokeStyle = rib; g.beginPath(); g.ellipse(27, 7, 9, 5, 0.45, 0, TAU); g.ellipse(45, 7, 9, 5, -0.45, 0, TAU); g.stroke();
      g.fillStyle = rib; g.beginPath(); g.arc(36, 10, 4.5, 0, TAU); g.fill();
    } else {
      g.fillStyle = '#6b3d18'; rr(9, 12, 54, 52, 7); g.fillStyle = grad('#d69450', '#a4642e'); rr(9, 8, 54, 50, 7);
      g.fillStyle = 'rgba(90,45,12,.45)'; for (const y of [20, 32, 44]) g.fillRect(12, y, 48, 2);
      g.strokeStyle = '#8a5223'; g.lineWidth = 7; g.beginPath(); g.moveTo(17, 16); g.lineTo(55, 50); g.stroke(); g.strokeStyle = '#c27f3e'; g.lineWidth = 4; g.beginPath(); g.moveTo(17, 15); g.lineTo(55, 49); g.stroke();
      g.strokeStyle = '#8a5223'; g.lineWidth = 6; g.strokeRect(13, 12, 46, 42); g.strokeStyle = '#e0a563'; g.lineWidth = 2; g.strokeRect(11.5, 10.5, 49, 45);
      g.fillStyle = '#5a3212'; for (const [x, y] of [[14, 13], [58, 13], [14, 53], [58, 53]]) { g.beginPath(); g.arc(x, y, 1.8, 0, TAU); g.fill(); }
    }
  });
  function crate(g, x, y, k, c = 0) { const q = 72 * k, noel = D.isNoel(); g.drawImage(crateSprite(noel, noel ? (c * 7) % 3 : 0), x - q / 2, y - q / 2 - 4, q, q); }

  const bombSprite = (hot) => D.sprite(`bomb${hot}`, 96, 96, (g, s) => {
    const m = s / 2, r = g.createRadialGradient(m - 14, m - 18, 3, m, m, m);
    (hot ? ['#ffd0c4', '#ff5a55', '#a3122a'] : ['#8b94bd', '#343a5c', '#0f1224']).forEach((c, i) => r.addColorStop([0, 0.4, 1][i], c));
    g.fillStyle = r; g.beginPath(); g.arc(m, m, m - 2, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.65)'; g.beginPath(); g.ellipse(m - 16, m - 20, 9, 5.5, -0.7, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 3; g.beginPath(); g.arc(m, m, m - 8, 0.4, 1.5); g.stroke();
  });
  function bomb(g, x, y, now, age) {
    const hot = age > C.FUSE * 0.65, k = 1 + 0.09 * Math.sin(age * (hot ? 1.5 : 0.7)), q = 23 * k, red = hot && Math.sin(age * 1.5) > 0;
    D.shadow(g, x, y + 19, 27, 11);
    if (hot) D.light(g, x, y, 52, 8, red ? 0.75 : 0.35);
    g.strokeStyle = '#6d4a2a'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 10, y - 17); g.quadraticCurveTo(x + 14, y - 30, x + 21, y - 27); g.stroke();
    g.strokeStyle = '#d8ac7a'; g.lineWidth = 3; g.stroke();
    g.drawImage(bombSprite(red), x - q, y - q, q * 2, q * 2);
    D.light(g, x + 21, y - 27, 15 + 7 * Math.abs(Math.sin(now / 50)), 42);
  }

  const ui = window.LiveKit.make({
    id: 'bom', icon: '💣', name: 'Đặt Bom Đóm', area: [900, 680], half: [HX + 90, HY + 90], fourWay: true,
    actIcon: '💣', actName: 'Đặt bom', oops: 'tự nổ bom mình 🤦', gotcha: 'Nổ tung',
    howKeys: '<b>W A S D</b> hoặc phím mũi tên để đi, <b>phím cách</b> để đặt bom.',
    howTouch: 'Kéo ngón tay để <b>đi</b>, bấm nút 💣 để <b>đặt bom</b>.',
    rules: 'Bom nổ theo hình chữ thập, nhớ chạy! Phá thùng để nhặt 💣 thêm bom, 🔥 nổ xa, 👟 chạy nhanh, 🛡️ đỡ một lần. Đụng 😵 là đi ngược 5 giây.',
    deadTitle: 'Bùm!', deadBy: 'cho bạn nổ tung', deadSelf: 'Bạn dính bom của chính mình',
    nameUp: () => 40,

    read(m, [f, spd, max, range]) { Object.assign(m, { f, spd, max, range }); },
    copy: (m) => ({ x: m.x, y: m.y, f: m.f || 0, spd: m.spd || 0 }),
    step(k, p, x, y, part) {
      const W = k.W, s = p.f & F.dizzy ? -1 : 1;
      C.step(p, x * s, y * s, p.spd, (i) => W.crates.has(i) || W.bombCells.has(i), part);
    },

    sync(k, r) {
      const W = k.W, now = performance.now();
      W.crates = new Map(r.crates.map((c) => [c, 0])); W.drops = new Map(r.items.map(([c, kind]) => [c, { kind, at: 0 }]));
      W.bombs = new Map(r.bombs.map(([id, c, by, age]) => [id, { c, by, at: now - age * C.TICK }]));
      W.bombCells = new Set([...W.bombs.values()].map((b) => b.c)); W.fires = [];
    },
    snap(k, s, now, me) {
      const W = k.W;
      for (const c of s.crate || []) W.crates.set(c, now);
      for (const [id, c, by] of s.bomb || []) { W.bombs.set(id, { c, by, at: now }); const [x, y] = C.xy(c); if (k.near(x, y)) k.snd('stone'); }
      for (const id of s.bang || []) {
        const b = W.bombs.get(id);
        if (!b) continue;
        W.bombs.delete(id);
        const [x, y] = C.xy(b.c);
        if (k.near(x, y) && now - (W.boomAt || 0) > 90) { W.boomAt = now; k.snd('boom'); k.shake(9); }
      }
      W.bombCells = new Set([...W.bombs.values()].map((b) => b.c));
      if (s.flame) W.fires.push({ at: now, cells: [...new Set(s.flame)] });
      for (const c of s.broke || []) { W.crates.delete(c); const [x, y] = C.xy(c); k.sparks(x, y, 9, 200, 32); }
      for (const [c, by] of s.noitem || []) {
        const o = W.drops.get(c), m = W.men.get(by), [x, y] = C.xy(c);
        W.drops.delete(c);
        if (o && m) { k.text(x, y, ITEM[o.kind][1], o.kind === 'say' ? 340 : 60); if (m === me) k.snd(o.kind === 'say' ? 'error' : 'pop'); }
      }
      for (const [c, kind] of s.item || []) W.drops.set(c, { kind, at: now });
      for (const i of s.save || []) { const m = W.men.get(i); if (m) { k.text(m.x, m.y, 'ĐỠ ĐƯỢC!', 195); k.ring(m.x, m.y, 60, 195); } }
    },
    died(k, m, _by, now) {
      const p = m.pos || [m.x, m.y];
      k.sparks(p[0], p[1], 26, 280, k.hue(m));
      k.W.fx.push({ k: 'fall', m: { ...m, last: null }, x: p[0], y: p[1], vx: 0, vy: -170, r: 24, at: now, life: 750 });
    },

    covers: () => (x, y) => Math.abs(x) < HX && Math.abs(y) < HY,
    draw(k, list, now) {
      const g = k.g, W = k.W;
      drawGround(g, k.art);
      for (const [c, o] of W.drops) {
        const [x, y] = C.xy(c), s = o.at ? Math.min(1, (now - o.at) / 200) : 1, up = Math.sin(now / 280 + c) * 3;
        k.light(x, y + up, 40 * s, o.kind === 'say' ? 320 : 45, 0.55);
        k.shadow(x, y + 22, 20, 7);
        g.fillStyle = o.kind === 'say' ? 'rgba(180,60,140,.85)' : 'rgba(20,26,60,.82)'; g.beginPath(); g.roundRect(x - 21 * s, y - 21 * s + up, 42 * s, 42 * s, 11); g.fill();
        g.strokeStyle = o.kind === 'say' ? '#ff9ad5' : '#ffcc4d'; g.lineWidth = 2.5; g.stroke();
        k.emoji(ITEM[o.kind][0], x, y + up, 25 * s);
      }
      for (const [c, at] of W.crates) { const [x, y] = C.xy(c); crate(g, x, y, at ? Math.min(1, Math.max(0, now - at) / 250) : 1, c); }
      for (const b of W.bombs.values()) { const [x, y] = C.xy(b.c); bomb(g, x, y, now, (now - b.at) / C.TICK); }
      W.fires = W.fires.filter((f) => now - f.at < 420);
      for (const f of W.fires) {
        // Lửa: thân cam liền mạch, lõi sáng trắng, quầng sáng cộng dồn quanh từng ô.
        const t = Math.max(0, now - f.at) / 420, q = S * (t < 0.15 ? t / 0.15 : 1 - Math.max(0, t - 0.55) * 1.8);
        if (q <= 0) continue;
        for (const c of f.cells) { const [x, y] = C.xy(c); D.light(g, x, y, q * 1.05 + Math.sin(now / 40 + c) * 5, 18, 0.9 * (1 - t * t)); }
        for (const [m, col] of [[0.86, '#ff7a2f'], [0.62, '#ffc23d'], [0.36, '#fff7cf']]) {
          g.fillStyle = col; g.beginPath();
          for (const c of f.cells) { const [x, y] = C.xy(c), w = Math.max(0, q * m + Math.sin(now / 35 + c * 3) * 4); g.roundRect(x - w / 2, y - w / 2, w, w, w * 0.42); }
          g.fill();
        }
      }
      for (const m of list) {
        const [x, y] = m.pos;
        k.man(m, x, y - 4, now, { r: 23, alpha: m.f & F.shield ? 0.55 + 0.3 * Math.sin(now / 80) : 1, spin: m.f & F.dizzy ? Math.sin(now / 110) * 0.35 : 0 });
        if (m.f & F.armor) { k.light(x, y - 4, 46, 200, 0.45); g.strokeStyle = 'rgba(120,210,255,.9)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y - 4, 31, 0, TAU); g.stroke(); }
        if (m.f & F.dizzy) k.emoji('💫', x + Math.sin(now / 150) * 14, y - 34, 20);
      }
    },
    hud: (_k, me) => `<span>💣 <b>${me.max}</b></span><span>🔥 <b>${me.range}</b></span><span>👟 <b>${me.spd}</b></span>${me.f & F.armor ? '<span>🛡️</span>' : ''}${me.f & F.dizzy ? '<span>😵 đi ngược!</span>' : ''}`,
    idle(k, now, ended, w) {
      const g = k.g;
      g.globalAlpha = 0.75; g.save(); g.translate(-30, -30); drawGround(g, k.art); g.restore(); g.globalAlpha = 1;
      if (ended) return;
      const p = k.reduce ? 0.3 : (now / 2200) % 1, d = Math.min(150, w * 0.3);
      const M = (k.idleMen = k.idleMen || [{ i: 0 }, { i: 1, pid: null, look: -1 }]);
      M[0].pid = k.ctx.me;
      if (p < 0.75) bomb(g, 0, 0, now, (p / 0.75) * C.FUSE); else k.emoji('💥', 0, 0, 90);
      k.man(M[0], -d - (p > 0.7 ? 14 : 0), 0, now, { r: 30, plain: true }); k.man(M[1], d + (p > 0.7 ? 14 : 0), 0, now, { r: 30, plain: true });
    },
  });
  Object.assign(window.GameUI, { bom: ui });
})();
