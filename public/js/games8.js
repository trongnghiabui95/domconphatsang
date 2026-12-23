/* Đặt Bom Đóm: phần riêng (mê cung, thùng, bom, lửa). Phần chung ở live-kit.js. */
(function () {
  const C = window.BomCore, F = C.F, S = C.S, TAU = Math.PI * 2;
  const ITEM = { bom: ['💣', '+1 BOM'], lua: ['🔥', 'NỔ XA HƠN'], giay: ['👟', 'CHẠY NHANH'], khien: ['🛡️', 'CÓ KHIÊN'], say: ['😵', 'SAY RỒI!'] };
  const HX = (C.COLS * S) / 2, HY = (C.ROWS * S) / 2;
  let art = null, artTheme = null;

  // Nền và cột đá không đổi nên vẽ một lần.
  function ground() {
    const noel = !!(window.Theme && window.Theme.isNoel());
    if (art && artTheme === noel) return art;
    artTheme = noel;
    const pad = 26, c = document.createElement('canvas');
    c.width = HX * 2 + pad * 2; c.height = HY * 2 + pad * 2;
    const g = c.getContext('2d');
    g.fillStyle = noel ? '#5b8f86' : '#8d3140'; g.beginPath(); g.roundRect(0, 0, c.width, c.height, 18); g.fill();
    g.translate(pad, pad);
    for (let r = 0; r < C.ROWS; r++) for (let q = 0; q < C.COLS; q++) {
      const odd = (q + r) & 1;
      g.fillStyle = noel ? (odd ? '#dcecf1' : '#cfe3ea') : (odd ? '#7fb069' : '#8abd72');
      g.fillRect(q * S, r * S, S, S);
      if (!C.hard(q, r)) continue;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(q * S + 5, r * S + 10, S - 4, S - 6);
      g.fillStyle = noel ? '#2b6a58' : '#5b6078'; g.beginPath(); g.roundRect(q * S + 2, r * S + 2, S - 4, S - 4, 9); g.fill();
      g.fillStyle = noel ? '#3f927a' : '#8b91ab'; g.beginPath(); g.roundRect(q * S + 4, r * S, S - 8, S - 16, 8); g.fill();
      g.fillStyle = noel ? '#f4fbff' : '#a9aec6'; g.beginPath(); g.roundRect(q * S + 4, r * S, S - 8, noel ? 16 : 10, 8); g.fill();
    }
    return (art = c);
  }
  function crate(g, x, y, k) {
    const noel = artTheme, w = (S - 8) * k;
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x - w / 2 + 3, y - w / 2 + 6, w, w);
    g.fillStyle = noel ? '#c8303f' : '#a86a32'; g.beginPath(); g.roundRect(x - w / 2, y - w / 2, w, w, 6); g.fill();
    if (noel) { // hộp quà
      g.fillStyle = '#ffd766'; g.fillRect(x - 5 * k, y - w / 2, 10 * k, w); g.fillRect(x - w / 2, y - 5 * k, w, 10 * k);
      g.strokeStyle = '#ffd766'; g.lineWidth = 4 * k; g.beginPath(); g.ellipse(x - 8 * k, y - w / 2, 8 * k, 5 * k, 0.4, 0, TAU); g.ellipse(x + 8 * k, y - w / 2, 8 * k, 5 * k, -0.4, 0, TAU); g.stroke();
    } else {
      g.strokeStyle = '#6f4119'; g.lineWidth = 4 * k; g.strokeRect(x - w / 2 + 4 * k, y - w / 2 + 4 * k, w - 8 * k, w - 8 * k);
      g.beginPath(); g.moveTo(x - w / 2 + 6 * k, y - w / 2 + 6 * k); g.lineTo(x + w / 2 - 6 * k, y + w / 2 - 6 * k); g.stroke();
    }
  }
  function bomb(g, x, y, now, age) {
    const hot = age > C.FUSE * 0.65, k = 1 + 0.09 * Math.sin(age * (hot ? 1.5 : 0.7));
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x, y + 18, 20, 8, 0, 0, TAU); g.fill();
    g.fillStyle = hot && Math.sin(age * 1.5) > 0 ? '#e2364c' : '#23263a'; g.beginPath(); g.arc(x, y, 21 * k, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.arc(x - 7, y - 8, 5, 0, TAU); g.fill();
    g.strokeStyle = '#c99a6a'; g.lineWidth = 4; g.beginPath(); g.moveTo(x + 8, y - 18); g.quadraticCurveTo(x + 14, y - 30, x + 20, y - 26); g.stroke();
    g.fillStyle = '#ffe27a'; g.beginPath(); g.arc(x + 20, y - 26, 4 + 3 * Math.abs(Math.sin(now / 50)), 0, TAU); g.fill();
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

    draw(k, list, now) {
      const g = k.g, W = k.W, img = ground();
      g.drawImage(img, -img.width / 2, -img.height / 2);
      for (const [c, o] of W.drops) {
        const [x, y] = C.xy(c), s = o.at ? Math.min(1, (now - o.at) / 200) : 1, up = Math.sin(now / 280 + c) * 3;
        g.fillStyle = o.kind === 'say' ? 'rgba(180,60,140,.85)' : 'rgba(20,26,60,.82)'; g.beginPath(); g.roundRect(x - 21 * s, y - 21 * s + up, 42 * s, 42 * s, 11); g.fill();
        g.strokeStyle = o.kind === 'say' ? '#ff9ad5' : '#ffcc4d'; g.lineWidth = 2.5; g.stroke();
        k.emoji(ITEM[o.kind][0], x, y + up, 25 * s);
      }
      for (const [c, at] of W.crates) { const [x, y] = C.xy(c); crate(g, x, y, at ? Math.min(1, (now - at) / 250) : 1); }
      for (const b of W.bombs.values()) { const [x, y] = C.xy(b.c); bomb(g, x, y, now, (now - b.at) / C.TICK); }
      W.fires = W.fires.filter((f) => now - f.at < 420);
      for (const f of W.fires) {
        const t = (now - f.at) / 420, q = S * (t < 0.15 ? t / 0.15 : 1 - Math.max(0, t - 0.6) * 1.6);
        for (const [m, col] of [[1, '#ff6a2b'], [0.72, '#ffc23d'], [0.4, '#fff7cf']]) {
          g.fillStyle = col;
          for (const c of f.cells) { const [x, y] = C.xy(c), w = Math.max(0, q * m + Math.sin(now / 35 + c * 3) * 4); g.beginPath(); g.roundRect(x - w / 2, y - w / 2, w, w, w * 0.32); g.fill(); }
        }
      }
      for (const m of list) {
        const [x, y] = m.pos;
        k.man(m, x, y - 4, now, { r: 23, alpha: m.f & F.shield ? 0.55 + 0.3 * Math.sin(now / 80) : 1, spin: m.f & F.dizzy ? Math.sin(now / 110) * 0.35 : 0 });
        if (m.f & F.armor) { g.strokeStyle = 'rgba(120,210,255,.9)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y - 4, 31, 0, TAU); g.stroke(); }
        if (m.f & F.dizzy) k.emoji('💫', x + Math.sin(now / 150) * 14, y - 34, 20);
      }
    },
    hud: (_k, me) => `<span>💣 <b>${me.max}</b></span><span>🔥 <b>${me.range}</b></span><span>👟 <b>${me.spd}</b></span>${me.f & F.armor ? '<span>🛡️</span>' : ''}${me.f & F.dizzy ? '<span>😵 đi ngược!</span>' : ''}`,
    idle(k, now, ended, w) {
      const g = k.g, img = ground();
      g.globalAlpha = 0.75; g.drawImage(img, -img.width / 2 - 30, -img.height / 2 - 30); g.globalAlpha = 1;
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
