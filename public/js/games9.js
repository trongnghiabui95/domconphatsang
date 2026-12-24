/* Võ Đài Đóm: vẽ võ sĩ, võ đài, thanh máu và thẻ chọn võ sĩ. Phần chung ở live-kit.js, luật ở vo-core.js. */
(function () {
  const C = window.VoCore, D = window.LiveDraw, TAU = Math.PI * 2, PI = Math.PI;
  const LOOK = {
    lua: { main: ['#e2472f', '#3b78e0'], dark: ['#8f2016', '#1f4390'], trim: '#ffd257' },
    vat: { main: ['#8a5f3a', '#3f8560'], dark: ['#50331c', '#1f4a34'], trim: '#ffe0a8' },
    ninja: { main: ['#3a4a86', '#8a3f86'], dark: ['#1b2450', '#4d1d4b'], trim: '#5fe0d0' },
    bep: { main: ['#f6f2ea', '#ffd3df'], dark: ['#a9a08f', '#b9778a'], trim: '#e2364c' },
  };
  const SKIN = '#f2bd8f', SKIN_D = '#a8683e';
  const HERO = Object.entries(C.HEROES);
  const lerp = (a, b, k) => a + (b - a) * k;
  const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

  /* ---------------- Tư thế ----------------
     Tọa độ tính từ gót chân, mặt quay phải. Mỗi tư thế: [tay trước, tay sau, chân trước, chân sau, hông, vai, đầu] */
  const STAND = [[27, -80], [15, -72], [15, 0], [-17, 0], [-2, -46], [2, -82], [6, -112]];
  // Độ vươn của đòn: thu người, bung ra, rồi rút về.
  function reach(v, t) {
    if (t < v.su) { const q = t / v.su; return q < 0.5 ? -0.7 * q : -0.35 + (q - 0.5) * 2.7; }
    return t < v.su + v.ac ? 1 : Math.max(0, 1 - (t - v.su - v.ac) / v.re);
  }
  function pose(m, st, t, now) {
    const P = STAND.map((p) => p.slice()), v = C.moveOf(st, m.hero), e = v ? reach(v, t) : 0, b = Math.sin(now / 190 + m.i * 2);
    const [HF, HB, FF, FB, HIP, SH, HD] = [0, 1, 2, 3, 4, 5, 6];
    const set = (o) => { for (const k in o) P[k] = o[k]; };
    const to = (o, k) => { for (const q in o) P[q] = mix(P[q], o[q], k); };
    const all = (dx, dy) => { for (const k of [HF, HB, HIP, SH, HD]) { P[k][0] += dx; P[k][1] += dy; } };
    if (st === 'idle') {
      const s = Math.max(-1, Math.min(1, (m.walk || 0)));
      if (Math.abs(s) > 0.15) { const w = Math.sin(m.stride); P[FF][0] = 4 + w * 22; P[FB][0] = -6 - w * 22; P[FF][1] = -Math.max(0, Math.cos(m.stride)) * 9; P[FB][1] = -Math.max(0, -Math.cos(m.stride)) * 9; all(s * 4, -Math.abs(w) * 3); } else all(0, b * 2);
    } else if (st === 'air') set({ [HF]: [24, -100], [HB]: [-20, -92], [FF]: [16, -24], [FB]: [-12, -12] });
    else if (st === 'guard') { set({ [HF]: [25, -96], [HB]: [21, -76], [FF]: [19, 0], [FB]: [-21, 0], [HIP]: [-6, -36], [SH]: [-2, -70], [HD]: [-1, -99] }); }
    else if (st === 'p1') { to({ [HF]: [76, -88], [SH]: [10, -82], [HD]: [13, -111], [FF]: [24, 0] }, e); }
    else if (st === 'p2') { to({ [HB]: [80, -80], [HF]: [14, -72], [SH]: [14, -80], [HD]: [17, -109], [FF]: [28, 0] }, e); }
    else if (st === 'p3') { to({ [HF]: [52, -134], [HB]: [-8, -66], [SH]: [12, -86], [HD]: [8, -117], [HIP]: [4, -50], [FF]: [26, 0], [FB]: [-14, -6] }, e); }
    else if (st === 'k') { to({ [FF]: [98, -74], [HIP]: [6, -52], [SH]: [-16, -80], [HD]: [-20, -109], [HF]: [6, -84], [HB]: [-34, -70], [FB]: [-6, 0] }, e); }
    else if (st === 'sw') { to({ [FF]: [96, -8], [FB]: [-14, 0], [HIP]: [-10, -26], [SH]: [-22, -56], [HD]: [-22, -86], [HF]: [2, -60], [HB]: [-42, -12] }, Math.max(0.35, e)); }
    else if (st === 'ak') { set({ [FF]: [66, -26], [FB]: [-12, -34], [HIP]: [4, -52], [SH]: [-10, -84], [HD]: [-10, -113], [HF]: [14, -92], [HB]: [-32, -88] }); }
    else if (st === 'hurt') { set({ [HF]: [18, -58], [HB]: [-14, -54], [SH]: [-14, -78], [HD]: [-24, -104], [FF]: [18, 0], [FB]: [-18, 0] }); all(Math.sin(now / 24) * 1.6, 0); }
    else if (st === 'win') { const j = Math.abs(Math.sin(now / 170)); set({ [HF]: [22, -138 - j * 6], [HB]: [-20, -138 - j * 6] }); for (const p of P) p[1] -= j * 13; }
    else if (st === 's') {
      if (m.hero === 'lua') to({ [HF]: [66, -76], [HB]: [62, -62], [SH]: [10, -78], [HD]: [12, -107], [FF]: [30, 0], [FB]: [-26, 0] }, e);
      else if (m.hero === 'vat') { if (t < v.su) { const q = Math.min(1, t / v.su * 1.4); to({ [HF]: [18, -146], [HB]: [-14, -146], [FF]: [24, -34 * q] }, q); } else to({ [HF]: [38, -12], [HB]: [-30, -12], [HIP]: [0, -28], [SH]: [6, -54], [HD]: [10, -80], [FF]: [34, 0], [FB]: [-34, 0] }, Math.max(0.2, e)); }
      else if (m.hero === 'ninja') to({ [HF]: [66, -70], [HB]: [-40, -84], [SH]: [20, -68], [HD]: [30, -94], [HIP]: [-4, -40], [FF]: [34, 0], [FB]: [-44, -8] }, Math.max(e, t > v.su ? 0 : 0.4));
      else { const a = t * 1.25; if (t >= v.su && t < v.su + v.ac) set({ [HF]: [Math.cos(a) * 66, -76 + Math.sin(a) * 10], [HB]: [-Math.cos(a) * 34, -72], [FF]: [Math.cos(a) * 16, 0], [FB]: [-Math.cos(a) * 16, 0] }); else to({ [HF]: [-40, -84] }, 0.8); }
    }
    return P;
  }

  // Tay chân hai đốt, tự gập ở khuỷu và gối.
  function limb(g, a, b, len, bend, w, col, edge) {
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, h = Math.sqrt(Math.max(0, len * len - (d * d) / 4)) * bend;
    const mx = (a[0] + b[0]) / 2 - (dy / d) * h, my = (a[1] + b[1]) / 2 + (dx / d) * h;
    for (const [c, q] of [[edge, w + 5], [col, w]]) { g.strokeStyle = c; g.lineWidth = q; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(mx, my); g.lineTo(b[0], b[1]); g.stroke(); }
  }
  function knob(g, p, r, col, edge) { g.fillStyle = edge; g.beginPath(); g.arc(p[0], p[1], r + 2.5, 0, TAU); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(p[0], p[1], r, 0, TAU); g.fill(); }

  function head(k, m, now, alt) {
    const g = k.g, r = 25, L = LOOK[m.hero], face = m.pid && k.W.faces.get(m.pid), who = m.pid && k.ctx.member(m.pid);
    g.fillStyle = SKIN_D; g.beginPath(); g.arc(0, 0, r + 2.5, 0, TAU); g.fill();
    g.fillStyle = SKIN; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    // Ảnh mặt luôn để đúng chiều, không bị lật khi quay sang trái.
    g.save(); g.scale(m.f, 1);
    if (face && face.round) g.drawImage(face.round, -r, -r, r * 2, r * 2);
    else if (who) k.emoji(who.avatar || '✨', 0, 1, r * 1.35);
    g.restore();
    if (!(face && face.round) && !who) {
      const hit = m.show === 'hurt' || m.show === 'down';
      g.lineCap = 'round'; g.strokeStyle = '#2b1a14'; g.lineWidth = 3.2;
      for (const x of [2, 15]) {
        if (hit) { g.beginPath(); g.moveTo(x - 4, -7); g.lineTo(x + 4, 1); g.moveTo(x + 4, -7); g.lineTo(x - 4, 1); g.stroke(); } else { g.fillStyle = '#2b1a14'; g.beginPath(); g.arc(x, -2, 3.4, 0, TAU); g.fill(); }
      }
      if (!hit) { g.beginPath(); g.moveTo(-3, -10); g.lineTo(6, -7); g.moveTo(20, -10); g.lineTo(12, -7); g.stroke(); }
      g.beginPath(); if (hit || m.show === 'win') g.arc(9, 11, 5, 0, TAU); else { g.moveTo(3, 12); g.lineTo(15, 12); } g.stroke();
    }
    // Đồ đội đầu của từng võ sĩ
    if (m.hero === 'bep') {
      g.fillStyle = '#c9c3b6'; g.beginPath(); g.roundRect(-20, -34, 40, 15, 4); g.fill();
      g.fillStyle = '#fff'; for (const [x, y, q] of [[-12, -42, 12], [0, -47, 14], [12, -42, 12]]) { g.beginPath(); g.arc(x, y, q, 0, TAU); g.fill(); }
      g.beginPath(); g.roundRect(-19, -37, 38, 15, 4); g.fill(); g.fillStyle = L.trim; g.fillRect(-19, -26, 38, 4);
    } else if (m.hero === 'vat') {
      g.fillStyle = '#2b1a14'; g.beginPath(); g.ellipse(-2, -21, 19, 9, 0, PI, TAU); g.fill(); g.beginPath(); g.ellipse(-3, -33, 8, 10, 0, 0, TAU); g.fill();
      g.fillStyle = L.trim; g.fillRect(-9, -27, 13, 4);
    } else {
      const c = m.hero === 'ninja' ? L.main[alt] : L.trim, wv = Math.sin(now / 90 + m.i) * 5, dr = Math.min(16, Math.abs(m.vx || 0) / 22);
      g.strokeStyle = c; g.lineWidth = 6; g.lineCap = 'round';
      for (const q of [0, 7]) { g.beginPath(); g.moveTo(-22, -12); g.quadraticCurveTo(-34 - dr, -12 + q + wv * 0.4, -44 - dr, -4 + q + wv); g.stroke(); }
      g.lineWidth = 8; g.lineCap = 'butt'; g.beginPath(); g.moveTo(-23.5, -12); g.quadraticCurveTo(0, -19, 23.5, -12); g.stroke();
      if (m.hero === 'ninja') { g.fillStyle = '#d6dbe8'; g.beginPath(); g.roundRect(0, -21, 17, 9, 2); g.fill(); }
    }
  }

  // Vẽ một võ sĩ ở (x, y). st, t là đòn đang ra.
  function fighter(k, m, x, y, st, t, now, dt, alpha = 1) {
    const g = k.g, L = LOOK[m.hero], alt = m.alt ? 1 : 0, main = L.main[alt], dark = L.dark[alt], big = m.hero === 'vat' ? 1.1 : m.hero === 'ninja' ? 0.96 : 1;
    m.show = st;
    const want = pose(m, st === 'down' ? 'hurt' : st, t, now);
    // Chuyển tư thế trôi mượt, riêng lúc bung đòn thì nhanh.
    const q = 1 - Math.exp(-dt * (C.moveOf(st, m.hero) ? 46 : 24));
    m.limbs = m.limbs && alpha === 1 ? m.limbs.map((p, i) => mix(p, want[i], q)) : alpha === 1 ? want : m.limbs || want;
    const [HF, HB, FF, FB, HIP, SH, HD] = m.limbs;
    // Ngã: người xoay nằm ra, sắp hết giờ thì bật dậy.
    const lie = st === 'down' ? Math.min(1, t / 5) * (m.lock > 5 ? 1 : Math.max(0, m.lock / 5)) : 0;
    m.lie = lerp(m.lie || 0, lie, alpha === 1 ? 1 - Math.exp(-dt * 22) : 0);
    g.save(); g.globalAlpha = alpha;
    if (alpha === 1) D.shadow(g, x, 4, 46 * Math.max(0.5, 1 + y / 400), 11);
    g.translate(x, y); g.scale(m.f * big, big);
    if (m.lie > 0.01) { g.translate(-26 * m.lie, -16 * m.lie); g.rotate(-1.45 * m.lie); }
    if (m.inv && st !== 'down') g.globalAlpha = alpha * (0.6 + 0.3 * Math.sin(now / 45));
    g.lineCap = 'round'; g.lineJoin = 'round';
    const sleeve = m.hero === 'vat' ? SKIN : main, sleeveD = m.hero === 'vat' ? SKIN_D : dark, glove = m.hero === 'vat' ? '#d8a06c' : m.hero === 'bep' ? SKIN : L.trim, shoe = m.hero === 'vat' ? SKIN : '#2a2438';
    const sh = [SH[0], SH[1] + 6];
    limb(g, [sh[0] - 6, sh[1]], HB, 29, 1, 12, sleeve, sleeveD); knob(g, HB, 9, glove, sleeveD);
    limb(g, [HIP[0] - 5, HIP[1]], FB, 27, -1, 15, m.hero === 'vat' ? SKIN : dark, m.hero === 'vat' ? SKIN_D : '#17122a');
    g.fillStyle = shoe; g.beginPath(); g.ellipse(FB[0] + 4, FB[1] - 4, 12, 7, 0, 0, TAU); g.fill();
    // Thân áo và đai
    g.strokeStyle = m.hero === 'vat' ? SKIN_D : dark; g.lineWidth = m.hero === 'vat' ? 46 : 38; g.beginPath(); g.moveTo(HIP[0], HIP[1] - 4); g.lineTo(sh[0], sh[1] + 6); g.stroke();
    g.strokeStyle = m.hero === 'vat' ? SKIN : main; g.lineWidth = m.hero === 'vat' ? 41 : 33; g.stroke();
    if (m.hero === 'lua' || m.hero === 'ninja') { g.strokeStyle = SKIN; g.lineWidth = 5; g.beginPath(); g.moveTo(sh[0] - 5, sh[1] - 8); g.lineTo(sh[0] + 5, sh[1] + 10); g.lineTo(sh[0] + 13, sh[1] - 8); g.stroke(); }
    if (m.hero === 'bep') { g.fillStyle = L.trim; for (const i of [0, 1, 2]) { g.beginPath(); g.arc(lerp(sh[0], HIP[0], i / 3) + 6, lerp(sh[1], HIP[1], i / 3) + 4, 2.6, 0, TAU); g.fill(); } }
    g.save(); g.translate(HIP[0], HIP[1] - 3); g.rotate(Math.atan2(SH[0] - HIP[0], HIP[1] - SH[1]));
    g.fillStyle = m.hero === 'vat' ? main : L.trim; g.beginPath(); g.roundRect(-20, m.hero === 'vat' ? -8 : -5, 40, m.hero === 'vat' ? 20 : 9, 4); g.fill();
    if (m.hero !== 'vat') g.fillRect(8, 2, 6, 15);
    g.restore();
    limb(g, [HIP[0] + 5, HIP[1]], FF, 27, -1, 16, m.hero === 'vat' ? SKIN : main, m.hero === 'vat' ? SKIN_D : dark);
    g.save(); g.translate(FF[0], FF[1] - 4); if (FF[1] < -20) g.rotate(-1.1); g.fillStyle = shoe; g.beginPath(); g.ellipse(4, 0, 13, 7.5, 0, 0, TAU); g.fill(); g.restore();
    g.save(); g.translate(HD[0], HD[1]); g.rotate((HD[0] - SH[0]) * 0.012 - 0.05); head(k, m, now, alt); g.restore();
    limb(g, [sh[0] + 5, sh[1]], HF, 30, 1, 13, sleeve, sleeveD); knob(g, HF, 10.5, glove, sleeveD);
    if (m.hero === 'bep') { // chảo luôn cầm trên tay
      const a = st === 's' ? Math.atan2(HF[1] + 76, HF[0]) : -0.9 + (HF[0] > 45 ? 0.7 : 0);
      g.save(); g.translate(HF[0], HF[1]); g.rotate(a); g.strokeStyle = '#5a3a22'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 0); g.lineTo(22, 0); g.stroke();
      g.fillStyle = '#23232e'; g.beginPath(); g.ellipse(38, 0, 18, 15, 0, 0, TAU); g.fill(); g.fillStyle = '#4c4c5e'; g.beginPath(); g.ellipse(38, -1, 13, 10, 0, 0, TAU); g.fill(); g.restore();
    }
    g.restore(); g.globalAlpha = 1;
  }

  /* ---------------- Võ đài ---------------- */
  const AW = 1600, TOP = -860, BOT = 560;
  function stage(scale) {
    const noel = D.isNoel();
    return D.sprite(`vo${noel}${scale}`, AW * scale, (BOT - TOP) * scale, (g) => {
      g.scale(scale, scale); g.translate(AW / 2, -TOP);
      const sky = g.createLinearGradient(0, TOP, 0, 0);
      (noel ? ['#050a24', '#12275a', '#3b5f96'] : ['#1a0b2e', '#5a1c46', '#d8693f']).forEach((c, i) => sky.addColorStop(i / 2, c));
      g.fillStyle = sky; g.fillRect(-AW / 2, TOP, AW, -TOP);
      for (let i = 0; i < 130; i++) { g.fillStyle = `rgba(255,255,255,${0.25 + (i % 5) * 0.12})`; g.beginPath(); g.arc(((i * 379) % AW) - AW / 2, TOP + ((i * 197) % 620), 1 + (i % 3) * 0.6, 0, TAU); g.fill(); }
      const mg = g.createRadialGradient(260, -430, 20, 260, -430, 190); mg.addColorStop(0, noel ? 'rgba(220,236,255,.5)' : 'rgba(255,214,130,.6)'); mg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = mg; g.fillRect(60, -630, 400, 400); g.fillStyle = noel ? '#eef6ff' : '#ffdf9a'; g.beginPath(); g.arc(260, -430, 48, 0, TAU); g.fill();
      // Núi xa, rồi nhà cửa
      for (const [c, h, s] of noel ? [['#25467c', 190, 210], ['#31578f', 120, 150]] : [['#6d2347', 180, 210], ['#7f2a3f', 115, 150]]) {
        g.fillStyle = c; g.beginPath(); g.moveTo(-AW / 2, 0);
        for (let x = -AW / 2; x <= AW / 2 + s; x += s) { g.lineTo(x + s / 2, -h - ((x * 7) % 5) * 9 - 60); g.lineTo(x + s, -h * 0.45 - 60); }
        g.lineTo(AW / 2, 0); g.fill();
      }
      for (let i = 0; i < 9; i++) {
        const x = -760 + i * 188, w = 108, h = 76 + (i % 3) * 20;
        g.fillStyle = noel ? '#1c2f55' : '#3a1230'; g.fillRect(x, -60 - h, w, h + 60);
        g.fillStyle = noel ? '#e9f4fb' : '#a83a2a'; g.beginPath(); g.moveTo(x - 20, -58 - h);
        if (noel) g.lineTo(x + w / 2, -112 - h); else { g.quadraticCurveTo(x + 14, -76 - h, x + 24, -98 - h); g.lineTo(x + w - 24, -98 - h); g.quadraticCurveTo(x + w - 14, -76 - h, x + w + 20, -58 - h); }
        g.lineTo(x + w + 20, -58 - h); g.fill();
        g.fillStyle = '#ffd77a'; for (const q of [20, 62]) { g.beginPath(); g.roundRect(x + q, -38 - h, 26, 28, 4); g.fill(); }
      }
      if (noel) for (let i = 0; i < 10; i++) { const x = -790 + i * 176, h = 150 + (i % 3) * 32; g.fillStyle = '#0f3a3c'; for (const q of [0, 1, 2]) { g.beginPath(); g.moveTo(x, -h - 40 + q * 42); g.lineTo(x - 26 - q * 13, -h + 26 + q * 42); g.lineTo(x + 26 + q * 13, -h + 26 + q * 42); g.fill(); } g.fillStyle = 'rgba(235,246,252,.85)'; for (const q of [0, 1, 2]) { g.beginPath(); g.moveTo(x, -h - 40 + q * 42); g.lineTo(x - 13 - q * 5, -h - 8 + q * 42); g.lineTo(x + 13 + q * 5, -h - 8 + q * 42); g.fill(); } }
      // Dây đèn
      g.strokeStyle = 'rgba(20,14,30,.8)'; g.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        const x = -800 + i * 400; g.beginPath(); g.moveTo(x, -330); g.quadraticCurveTo(x + 200, -230, x + 400, -330); g.stroke();
        for (let q = 1; q < 8; q++) {
          const u = q / 8, px = x + u * 400, py = -330 + 4 * u * (1 - u) * 50;
          if (noel) { const h = [0, 48, 120, 200][q % 4], l = g.createRadialGradient(px, py + 8, 1, px, py + 8, 22); l.addColorStop(0, `hsl(${h} 100% 75%)`); l.addColorStop(0.3, `hsl(${h} 100% 60% / .5)`); l.addColorStop(1, `hsl(${h} 100% 60% / 0)`); g.fillStyle = l; g.fillRect(px - 22, py - 14, 44, 44); } else if (q % 2) { g.fillStyle = '#e2362e'; g.beginPath(); g.ellipse(px, py + 26, 17, 20, 0, 0, TAU); g.fill(); g.fillStyle = '#ffd257'; g.fillRect(px - 9, py + 4, 18, 5); g.fillRect(px - 9, py + 43, 18, 5); g.fillRect(px - 1.5, py + 48, 3, 14); }
        }
      }
      // Sàn đấu: mặt gỗ, viền, rồi phần thân sàn
      const L = C.HALF + 76, fl = g.createLinearGradient(0, -14, 0, 64);
      (noel ? ['#dfeff7', '#a9cbe0'] : ['#d98a4a', '#a4552b']).forEach((c, i) => fl.addColorStop(i, c));
      g.fillStyle = noel ? '#27466f' : '#4a1630'; g.fillRect(-AW / 2, -60, AW, BOT + 60);
      g.fillStyle = noel ? '#1b3357' : '#371024'; g.fillRect(-AW / 2, 64, AW, BOT);
      g.fillStyle = fl; g.beginPath(); g.moveTo(-L + 40, -30); g.lineTo(L - 40, -30); g.lineTo(L + 30, 64); g.lineTo(-L - 30, 64); g.fill();
      g.strokeStyle = noel ? 'rgba(80,130,165,.35)' : 'rgba(90,35,15,.4)'; g.lineWidth = 2;
      for (let i = -9; i <= 9; i++) { g.beginPath(); g.moveTo(i * 51, -30); g.lineTo(i * 59, 64); g.stroke(); }
      g.strokeStyle = noel ? 'rgba(210,60,70,.7)' : 'rgba(255,214,110,.75)'; g.lineWidth = 4; g.beginPath(); g.ellipse(0, 16, 120, 26, 0, 0, TAU); g.stroke();
      const fr = g.createLinearGradient(0, 64, 0, 150); (noel ? ['#c7323f', '#7c1526'] : ['#b52530', '#5e0f1d']).forEach((c, i) => fr.addColorStop(i, c));
      g.fillStyle = fr; g.fillRect(-L - 30, 64, L * 2 + 60, 84);
      g.fillStyle = noel ? '#f6fcff' : '#ffd257'; g.fillRect(-L - 34, 60, L * 2 + 68, 10);
      if (noel) for (let i = 0; i < 28; i++) { g.beginPath(); g.ellipse(-L - 16 + i * ((L * 2 + 40) / 27), 71, 21, 7 + (i % 3) * 3, 0, 0, TAU); g.fill(); } else for (let i = 0; i < 17; i++) { g.beginPath(); g.arc(-L + 14 + i * ((L * 2 - 28) / 16), 106, 9, 0, TAU); g.fill(); }
      // Cột và dây hai đầu đài
      for (const s of [-1, 1]) { g.fillStyle = noel ? '#1f6a50' : '#8d1f2c'; g.fillRect(s * (L - 24) - 8, -118, 16, 104); g.fillStyle = '#ffd257'; g.beginPath(); g.arc(s * (L - 24), -122, 12, 0, TAU); g.fill(); }
    });
  }
  // Khán giả: ai trong phòng không đấu thì đứng xem sau võ đài, reo khi có đòn đẹp.
  function crowd(k, now) {
    const g = k.g, W = k.W, fans = k.ctx.members.filter((p) => ![...W.men.values()].some((m) => m.pid === p.id)).slice(0, 12), hype = W.hype && now - W.hype < 900 ? 1 : 0.25;
    g.fillStyle = D.isNoel() ? '#172c50' : '#2c0d22';
    for (let i = 0; i < 25; i++) { const x = -552 + i * 46, y = -44 - Math.abs(Math.sin(now / 170 + i * 1.7)) * 15 * hype; g.beginPath(); g.arc(x, y, 17, 0, TAU); g.fill(); g.beginPath(); g.roundRect(x - 24, y + 11, 48, -30 - y, [18, 18, 0, 0]); g.fill(); }
    fans.forEach((p, i) => {
      const x = (i - (fans.length - 1) / 2) * 66, y = -56 - Math.abs(Math.sin(now / 150 + i * 2.1)) * 18 * hype, f = W.faces.get(p.id);
      D.drawBall(g, x, y, 20, k.HUES[i % k.HUES.length]);
      if (f && f.round) g.drawImage(f.round, x - 17, y - 17, 34, 34); else k.emoji(p.avatar || '✨', x, y, 25);
    });
  }

  /* ---------------- Trạng thái đang hiện ---------------- */
  // Vị trí của mình có phần bù độ lệch nên không bao giờ về đúng 0; sát đất là coi như đứng trên đất.
  const flying = (y) => y < -5;
  // Đòn của mình hiện ngay lúc bấm, không chờ máy chủ báo về.
  function shown(k, m, now) {
    const W = k.W, own = m === k.mine(), age = (now - (W.snapAt || now)) / C.TICK, t = m.t + Math.min(3, Math.max(0, age));
    if (!own) return [m.st, t];
    const L = W.myAct;
    if (L) {
      const q = (now - L.at) / C.TICK;
      if (m.st === 'hurt' || m.st === 'down') W.myAct = null;
      else if (q < L.n && !(L.st === 'ak' && q > 3 && !flying(m.pos[1]))) return [L.st, q];
      else if (C.moveOf(m.st, m.hero) && now - L.at < L.n * C.TICK + W.rtt + 220) return ['idle', 0];
      else W.myAct = null;
    }
    if (m.st === 'hurt' || m.st === 'down' || m.st === 'win' || C.moveOf(m.st, m.hero)) return [m.st, t];
    return [flying(m.pos[1]) ? 'air' : W.rd.s === 'fight' && W.myY > 0.5 ? 'guard' : 'idle', t];
  }

  function hud(k, w, now) {
    const g = k.g, W = k.W, dpr = W.dpr, men = [...W.men.values()], small = w < 600, pad = small ? 10 : 16, mid = small ? 27 : 38, bw = Math.min(400, w / 2 - mid - pad), bh = small ? 14 : 18, y = small ? 12 : 16;
    const put = (s, x, yy, size, col, al = 'l') => { const c = D.label(s, size, col, dpr); g.drawImage(c, al === 'l' ? x - size * 0.35 : al === 'r' ? x - c.w + size * 0.35 : x - c.w / 2, yy - c.h / 2, c.w, c.h); };
    for (const m of men) {
      const s = m.i ? -1 : 1, x0 = w / 2 - s * (mid + bw), bar = (yy, h, v, col, back) => {
        g.fillStyle = back; g.fillRect(Math.min(x0, x0 + s * bw), yy, bw, h);
        const q = bw * Math.max(0, Math.min(1, v)), from = w / 2 - s * mid; g.fillStyle = col; g.fillRect(Math.min(from, from - s * q), yy, q, h);
      };
      m.red = m.red === undefined || m.red < m.hp ? m.hp : now - (m.hurtAt || 0) > 450 ? Math.max(m.hp, m.red - 1.6) : m.red;
      g.fillStyle = 'rgba(6,8,24,.85)'; g.fillRect(Math.min(x0, x0 + s * bw) - 3, y - 3, bw + 6, bh + 6);
      bar(y, bh, m.red / 100, '#fff2c4', '#4a1426');
      const q = bw * m.hp / 100, from = w / 2 - s * mid, gr = g.createLinearGradient(0, y, 0, y + bh), hot = m.hp <= 25;
      gr.addColorStop(0, hot ? '#ff9d7a' : '#e9ff8a'); gr.addColorStop(1, hot ? '#e02b45' : '#6fc02c'); g.fillStyle = gr; g.fillRect(Math.min(from, from - s * q), y, q, bh);
      // Nội lực và thế thủ
      const eh = small ? 7 : 8, ey = y + bh + 6, full = m.en >= C.COST;
      bar(ey, eh, m.en / 100, full ? (Math.sin(now / 90) > 0 ? '#ffb27a' : '#ff7a3d') : '#4a90e2', 'rgba(6,8,24,.75)');
      g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(w / 2 - s * (mid + bw / 2) - 1, ey, 2, eh);
      if (m.guard < 100) bar(ey + eh + 2, 3, m.guard / 100, '#8fdcff', 'rgba(6,8,24,.75)');
      const ny = ey + eh + (small ? 13 : 16), name = m.name.length > (small ? 12 : 20) ? `${m.name.slice(0, small ? 11 : 19)}…` : m.name;
      put(`${C.HEROES[m.hero].icon} ${name}`, x0, ny, small ? 12 : 15, m.pid === k.ctx.me ? '#e8ff6b' : '#fff', m.i ? 'r' : 'l');
      for (let i = 0; i < C.WINS; i++) { const px = w / 2 - s * (mid + 9 + i * 20), won = (W.rd.w[m.i] || 0) > i; g.fillStyle = won ? '#ffd257' : 'rgba(6,8,24,.7)'; g.strokeStyle = '#ffd257'; g.lineWidth = 2; g.beginPath(); g.arc(px, ny, 6, 0, TAU); g.fill(); g.stroke(); }
    }
    const sec = W.rd.s === 'fight' ? Math.ceil(W.rd.left / 20) : W.rd.s === 'intro' ? C.ROUND / 20 : null;
    if (sec !== null) W.sec = sec;
    put(String(W.sec === undefined ? 45 : W.sec), w / 2, y + bh / 2 + 3, small ? 24 : 32, W.sec <= 10 && W.rd.s === 'fight' ? '#ff7a8a' : '#fff', 'c');
  }

  function shout(k, w, h, now) {
    const W = k.W, r = W.rd, el = (now - (W.stageAt || now)) / 1000;
    let s = null, t = el;
    if (r.s === 'intro') { if (el < 1.5) s = r.n >= 5 ? 'HIỆP CUỐI' : `HIỆP ${r.n}`; else { s = 'SẴN SÀNG…'; t = el - 1.5; } } else if (r.s === 'fight') { if (el < 0.7) s = 'ĐÁNH!'; } else if (el < 1.3) s = r.how === 'ko' ? 'HẠ GỤC!' : 'HẾT GIỜ!'; else { t = el - 1.3; const m = W.men.get(r.win); s = m ? `${m.name} thắng hiệp!` : 'HÒA HIỆP!'; }
    if (!s) return;
    const c = D.label(s, Math.round(Math.min(56, w / Math.max(8, s.length * 0.72))), r.s === 'over' ? '#ffd257' : '#fff', W.dpr, 800), q = t < 0.14 ? 1.7 - t * 5 : 1;
    k.g.drawImage(c, w / 2 - c.w * q / 2, h * 0.32 - c.h * q / 2, c.w * q, c.h * q);
  }

  const picked = (k) => (k.W.view.picks || {})[k.ctx.me];
  const pickGrid = (k) => { const me = picked(k); return `<div class="vo-heroes">${HERO.map(([id, h]) => `<button data-hero="${id}" class="${me === id ? 'on' : ''}" title="${h.tip}"><span>${h.icon}</span><b>${h.name}</b></button>`).join('')}</div>`; };
  const heroTip = (k) => { const h = C.HEROES[picked(k)]; return h ? `<b>${h.name}:</b> ${h.tip}. Tuyệt chiêu <b>${h.skill}</b>.` : 'Chưa chọn thì được phát võ sĩ ngẫu nhiên.'; };

  const ui = window.LiveKit.make({
    id: 'vo', icon: '🥋', name: 'Võ Đài Đóm', area: [900, 560], goal: 'thắng 2 hiệp thì ăn', enterText: 'Vào thay máy',
    keys: { KeyJ: 'p', KeyK: 'k', KeyL: 's', KeyZ: 'p', KeyX: 'k', KeyC: 's', Space: 'p' },
    buttons: [['p', '👊', 'Đấm'], ['k', '🦶', 'Đá'], ['s', '💥', 'Tuyệt chiêu']],
    nameUp: () => 0, hud: () => '', died() {},
    canEnter: (k) => [...k.W.men.values()].some((m) => !m.pid),

    read(m, [vx, vy, f, st, t, lock, hp, en, guard, inv]) { Object.assign(m, { vx, vy, f, st, t, lock, hp, en, guard, inv }); },
    copy: (m) => ({ x: m.x, y: m.y, vx: m.vx || 0, vy: m.vy || 0, lock: m.lock || 0, st: m.st, t: m.t || 0, f: m.f, hero: m.hero }),
    step(k, p, x, y, part) {
      const on = k.W.rd && k.W.rd.s === 'fight', v = C.moveOf(p.st, p.hero);
      p.t += part;
      if (v && v.rush && p.t >= v.su && p.t < v.su + v.ac) p.vx = p.f * v.rush;
      C.step(p, on ? x : 0, on ? y : 0, part);
      k.W.myY = p.lock > 0 ? 0 : y;
    },
    act(k, me, now, id) {
      const W = k.W, foe = [...W.men.values()].find((m) => m !== me), L = W.myAct, q = L ? (now - L.at) / C.TICK : 99;
      if (W.rd.s !== 'fight' || !foe || !foe.pos || me.st === 'hurt' || me.st === 'down') return false;
      const next = id === 'p' && L && q >= 2.6 && Math.abs(foe.pos[0] - me.pos[0]) < 105 && { p1: 'p2', p2: 'p3' }[L.st];
      if (!next && ((L && q < L.n) || (!L && me.lock > 1))) return false;
      const st = next || C.choose({ y: flying(me.pos[1]) ? -1 : 0 }, id, W.myY || 0, me.en);
      if (!st) { k.text(me.pos[0], me.pos[1] - 120, 'CHƯA ĐỦ NỘI LỰC', 210); return false; }
      W.myAct = { st, at: now, n: C.total(C.moveOf(st, me.hero)) };
      k.snd('vut');
      return st;
    },
    predictAct(p, c) { const v = C.moveOf(c.act, p.hero); if (v) { p.st = c.act; p.t = 0; p.lock = C.total(v); if (v.lunge) p.vx = p.f * v.lunge; } },

    sync(k, r) {
      const W = k.W, l = [...W.men.values()];
      W.rd = r.rd; W.balls = r.balls; W.snapAt = W.stageAt = performance.now(); W.myAct = null; W.view3 = null;
      for (const m of l) { m.alt = m.i === 1 && l[0].hero === m.hero; m.red = m.hp; m.limbs = null; }
    },
    snap(k, s, now, me) {
      const W = k.W, was = W.rd.s;
      W.snapAt = now; W.balls = s.balls || [];
      for (const b of W.balls) { const o = (W.ballMap = W.ballMap || new Map()).get(b[0]); if (!o) W.ballMap.set(b[0], { at: now }); }
      if (was !== s.rd.s || W.rd.n !== s.rd.n) {
        W.stageAt = now;
        if (s.rd.s === 'intro') { for (const m of W.men.values()) { m.red = 100; m.hist = m.hist.slice(-1); } W.err = { x: 0, y: 0 }; W.myAct = null; k.snd('check'); }
        if (s.rd.s === 'fight') k.snd('call');
        if (s.rd.s === 'over') { W.hype = now + 1500; W.myAct = null; k.snd(s.rd.how === 'ko' ? 'boom' : 'check'); if (s.rd.how === 'ko') k.shake(16); }
      }
      W.rd = s.rd;
      for (const [i, by, dmg, x, y, kind, combo] of s.hit || []) {
        const m = W.men.get(i);
        if (!m) continue;
        if (kind === 1) { k.sparks(x, y, 5, 150, 195); k.ring(x, y, 34, 195, 220); k.snd('do'); continue; }
        if (kind === 2) { k.ring(x, y, 90, 195, 420); k.sparks(x, y, 22, 330, 195); k.text(m.x, m.y - 130, 'VỠ THỦ!', 195); k.snd('boom'); k.shake(9); W.hype = now; continue; }
        m.hurtAt = now;
        k.sparks(x, y, 6 + dmg, 140 + dmg * 14, dmg > 12 ? 24 : 48); k.ring(x, y, 22 + dmg * 3, 48, 260); W.fx.push({ k: 'dot', x, y, a: 0, v: 0, h: 48, at: now, life: 130 });
        k.shake(3 + dmg * 0.6); k.snd(dmg > 12 ? 'chum' : 'dam');
        if (dmg > 12) W.hype = now;
        if (combo > 1) { const o = W.men.get(by); W.combo = { i: by, n: combo, at: now }; if (combo >= 4) W.hype = now; if (o && o === me && combo === 3) k.snd('capture'); }
      }
      for (const [x, y] of s.poof || []) { k.ring(x, y, 80, 24); k.sparks(x, y, 26, 300, 24); k.snd('boom'); }
      if (s.swap) { const m = W.men.get(s.swap[0]); if (m) k.resync(); }
    },

    scene(k, w, h, now, dt, live) {
      const g = k.g, W = k.W, tall = h > w * 1.1;
      let men, z, cx = 0, gy;
      if (live) {
        men = [...W.men.values()].filter((m) => m.pos);
        const [a, b] = men, gap = a && b ? Math.abs(a.pos[0] - b.pos[0]) : 200;
        const V = (W.view3 = W.view3 || { z: 0, x: 0 }), wz = Math.min(h / 400, w / Math.max(tall ? 400 : 560, gap + (tall ? 170 : 260))), kz = V.z ? 1 - Math.exp(-dt * 5) : 1;
        V.z = lerp(V.z, wz, kz);
        const side = Math.max(0, C.HALF + 100 - w / 2 / V.z), mid = a && b ? (a.pos[0] + b.pos[0]) / 2 : 0;
        V.x = lerp(V.x, Math.max(-side, Math.min(side, mid)), V.z === wz ? 1 : 1 - Math.exp(-dt * 8));
        // Ai nhảy cao thì hạ cảnh xuống một chút cho khỏi khuất sau thanh máu.
        const base = h * (tall ? 0.56 : 0.8), top = Math.max(...men.map((m) => -m.pos[1])) + 165;
        V.y = lerp(V.y || 0, Math.min(h * 0.22, Math.max(0, top * V.z - (base - 74))), 1 - Math.exp(-dt * 14));
        z = V.z; cx = V.x; gy = base + V.y;
      } else {
        const me = picked(k) || 'lua', S = (k.demo = k.demo || [{ i: 0, f: 1 }, { i: 1, f: -1, pid: null }]);
        const res = W.phase === 'ended' && W.view.result;
        S[0].pid = k.ctx.me; S[0].hero = me; S[1].hero = me === 'vat' ? 'ninja' : 'vat';
        if (res) res.rows.forEach((r, i) => { S[i].pid = r.pid; S[i].hero = r.hero; S[i].alt = i === 1 && res.rows[0].hero === r.hero; }); else { S[1].pid = null; S[1].alt = false; }
        men = S; const gap = Math.min(150, w * 0.24);
        z = Math.min(w / 460, h / 440); gy = h * (tall ? 0.36 : 0.46);
        const beat = Math.floor(now / 900) % 4, t = ((now % 900) / 900) * 10;
        S.forEach((m, i) => { m.pos = [(i ? 1 : -1) * gap / 1.4, 0]; m.act = res ? [res.win === null ? 'idle' : res.win === i ? 'win' : 'guard', 0] : i === 0 && beat < 3 ? [['p1', 'k', 's'][beat], t] : ['idle', 0]; m.lock = 0; m.vx = 0; m.inv = 0; });
        if (!res && w > 0) S[1].act = beat < 3 && t > 2 && t < 6 ? ['guard', 0] : ['idle', 0];
      }
      W.cam.x = cx; W.cam.y = 0; W.zoom = z;
      W.shake *= Math.exp(-dt * 9);
      g.fillStyle = D.isNoel() ? '#050a24' : '#1a0b2e'; g.fillRect(0, 0, w, h);
      g.save(); g.translate(w / 2 + (Math.random() - 0.5) * W.shake, gy + (Math.random() - 0.5) * W.shake); g.scale(z, z); g.translate(-cx, 0);
      g.drawImage(stage(k.art), -AW / 2, TOP, AW, BOT - TOP);
      crowd(k, now);
      const order = men.map((m) => {
        const [st, t] = live ? shown(k, m, now) : m.act, [x, y] = m.pos;
        const mv = m.was === undefined ? 0 : (x - m.was) / Math.max(dt, 0.008); m.was = x;
        m.walk = lerp(m.walk || 0, Math.abs(mv) > 900 ? 0 : (mv * m.f) / 260, 0.25); m.stride = (m.stride || 0) + m.walk * dt * 13;
        return { m, st, t, x, y };
      });
      // Người đang ra đòn vẽ sau để đòn nằm trên.
      order.sort((a, b) => !!C.moveOf(a.st, a.m.hero) - !!C.moveOf(b.st, b.m.hero));
      if (live) for (const o of order) { const f = order.find((q) => q !== o); if (o.m === k.mine() && f && !flying(o.y) && !C.moveOf(o.st, o.m.hero) && o.st !== 'hurt' && o.st !== 'down') o.m.f = Math.sign(f.x - o.x) || o.m.f; }
      for (const { m, st, t, x, y } of order) {
        const v = C.moveOf(st, m.hero);
        if (st === 's') {
          if (m.hero === 'lua') { const q = Math.min(1, t / v.su); k.light(x + m.f * 40, y - 72, 40 + 60 * q, 20, 0.9 * (t < v.su + 3 ? 1 : 0.3)); }
          if (m.hero === 'vat' && t >= v.su && t < v.su + 5) { const q = (t - v.su) / 5; for (const s of [-1, 1]) { k.light(x + s * 210 * q, -14, 70 * (1.2 - q), 34, 1 - q); g.fillStyle = `rgba(255,220,150,${0.8 - 0.8 * q})`; g.beginPath(); g.ellipse(x + s * 210 * q, 0, 26, 40 * (1 - q) + 8, 0, PI, TAU); g.fill(); } if (!m.slam) { m.slam = true; k.shake(12); k.snd('boom'); } } else if (t < 2) m.slam = false;
          if (m.hero === 'ninja' && t >= v.su && t < v.su + v.ac + 2) { for (let i = 3; i > 0; i--) fighter(k, m, x - m.f * i * 34, y, st, t, now, dt, 0.13 * (4 - i)); g.strokeStyle = 'rgba(160,255,240,.7)'; g.lineWidth = 5; g.beginPath(); g.moveTo(x - m.f * 170, y - 70); g.lineTo(x + m.f * 60, y - 70); g.stroke(); }
          if (m.hero === 'bep' && t >= v.su && t < v.su + v.ac) { g.strokeStyle = 'rgba(255,240,200,.55)'; g.lineWidth = 10; const a = t * 1.25; g.beginPath(); g.ellipse(x, y - 74, 96, 22, 0, a - 2.2, a); g.stroke(); k.light(x, y - 70, 110, 40, 0.35); }
        }
        fighter(k, m, x, y, st, t, now, dt);
        // Vệt gió theo tay chân
        if (v && st !== 's' && t >= v.su - 0.4 && t < v.su + v.ac) { const P = m.limbs[st[0] === 'p' ? (st === 'p2' ? 1 : 0) : 2]; k.light(x + m.f * P[0], y + P[1], 34, st === 'p3' ? 24 : 48, 0.55); }
        if (st === 'guard') { g.strokeStyle = 'rgba(150,225,255,.75)'; g.lineWidth = 4; g.beginPath(); g.arc(x + m.f * 6, y - 62, 62, m.f > 0 ? -0.9 : PI - 0.9, m.f > 0 ? 0.9 : PI + 0.9); g.stroke(); }
        if (live && m.pid === k.ctx.me) D.text(g, '▼', x, y - 150 - (m.hero === 'bep' ? 24 : m.hero === 'vat' ? 20 : 0), 15, '#e8ff6b', z, W.dpr);
      }
      if (live) {
        for (const [id, bx, by, f] of W.balls) {
          const x = bx + f * 34 * Math.min(1.5, (now - W.snapAt) / C.TICK - 0.5);
          for (let i = 4; i >= 0; i--) k.light(x - f * i * 17, by + Math.sin(now / 40 + i + id) * 4, 62 - i * 9, 14 + i * 7, 0.95 - i * 0.16);
        }
      }
      k.fx(now, z);
      g.restore();
      D.vignette(g, w, h);
      if (!live) return;
      hud(k, w, now); shout(k, w, h, now);
      if (W.combo && now - W.combo.at < 1100) { const c = D.label(`${W.combo.n} đòn!`, w < 600 ? 22 : 30, '#ffb27a', W.dpr, 800), q = 1 + Math.max(0, 0.4 - (now - W.combo.at) / 300); g.drawImage(c, W.combo.i ? w - c.w * q - 14 : 14, h * 0.24, c.w * q, c.h * q); }
      const me = k.mine(), full = !!(me && me.en >= C.COST);
      if (W.fullCls !== full) { W.fullCls = full; k.root.classList.toggle('vo-full', full); }
    },

    card(k, g, faceTag, faceBtn) {
      if (k.W.phase === 'ended') {
        const r = g.result, win = r.win === null ? null : r.rows[r.win];
        return `<div class="rd-card"><h3>${win ? `🏆 ${k.esc(win.name)} thắng!` : 'Hòa!'}</h3><p class="vo-score">${k.esc(r.rows[0].name)} ${r.wins[0]} – ${r.wins[1]} ${k.esc(r.rows[1].name)}</p>${pickGrid(k)}<p class="muted">${heroTip(k)}</p>${faceBtn('ghost')}</div>`;
      }
      return `<div class="rd-card"><h3>🥋 Chọn võ sĩ</h3>${pickGrid(k)}<p>${heroTip(k)}</p>
        <p class="muted">${k.isTouch ? 'Kéo ngón trái: qua lại, lên để <b>nhảy</b>, xuống để <b>thủ</b>. Bấm 👊 👊 👊 ra chuỗi đòn, xuống + 🦶 gạt chân, 💥 tuyệt chiêu khi đủ nội lực.' : '<b>A D</b> đi, <b>W</b> nhảy, giữ <b>S</b> thủ. <b>J</b> đấm (bấm liền 3 cái ra chuỗi), <b>K</b> đá, <b>S + K</b> gạt chân, <b>L</b> tuyệt chiêu khi đủ nội lực. Dùng phím mũi tên thì đánh bằng <b>Z X C</b>.'}</p>${faceBtn('gold')}</div>`;
    },
    click(k, el) { const b = el.closest('[data-hero]'); if (b) { k.snd('click'); k.ctx.act({ type: 'pick', hero: b.dataset.hero }); } },
  });
  Object.assign(window.GameUI, { vo: ui });
})();
