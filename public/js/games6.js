/* Đấu Súng Đóm: vẽ sân bằng canvas, chạy và ngắm bằng bàn phím + chuột hoặc hai cần gạt cảm ứng. */
(function () {
  const { esc } = window.GameUI;
  const C = window.SungCore, Faces = window.Faces;
  const TAU = Math.PI * 2;
  const HUES = [68, 350, 195, 28, 285, 145, 325, 45, 220, 170];
  const TEAM_HUE = [205, 354], TEAM_NAME = ['Xanh', 'Đỏ'];
  const DELAY = 2; // vẽ người khác trễ chừng này nhịp cho mượt
  const STICK = 52;
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const snd = (n) => window.Sound && window.Sound.play(n);

  let W = null, ctx = null, wired = false;
  let root = null, cv = null, g2 = null, raf = 0, lastNow = 0;
  const input = { a: 0, mx: 0, my: 0, fire: false, tap: false, keys: {}, mouse: null, move: null, aim: null, log: [], sent: null, sentAt: 0 };
  const hue = (m) => (m.team === null || m.team === undefined ? HUES[m.i % HUES.length] : TEAM_HUE[m.team]);

  /* ---------------- Dữ liệu từ máy chủ ---------------- */
  const newWorld = (code) => ({
    code, phase: null, synced: false, syncing: false, t: 0, base: 0, left: 0, rtt: 100, mode: 'solo',
    men: new Map(), pads: [], shots: new Map(), ghosts: [], fx: [], feed: [], faces: new Map(),
    cam: { x: 0, y: 0 }, err: { x: 0, y: 0 }, shake: 0, killer: null, diedAt: 0, boardAt: 0, streak: 0, streakAt: 0, coolAt: 0, note: null,
  });
  const mine = () => { for (const m of W.men.values()) if (m.pid === ctx.me) return m; return null; };
  const foes = (a, b) => a !== b && (a.team === null || a.team !== b.team);
  const tickNow = (now) => (now - W.base) / C.TICK; // nhịp máy chủ ước tính

  function sync() {
    if (!W || W.syncing) return;
    const w = W;
    w.syncing = true;
    ctx.socket.emit('liveSync', {}, (r) => {
      w.syncing = false;
      if (w !== W || !r || !r.ok) return;
      for (const [p, d] of Object.entries(r.faces)) if (!W.faces.has(p) || W.faces.get(p).url !== d) Faces.load(W.faces, p, d);
      for (const p of [...W.faces.keys()]) if (!(p in r.faces) && p !== ctx.me) W.faces.delete(p);
      if (r.phase !== 'playing') return drawOverlay();
      W.t = r.t; W.left = r.l; W.base = performance.now() - r.t * C.TICK; W.mode = r.mode;
      W.men = new Map(r.men.map((m) => [m.i, { ...m, hist: [[r.t, m.x, m.y, m.a]] }]));
      W.pads = r.pads.map(([x, y, kind]) => ({ x, y, kind }));
      W.shots.clear(); W.ghosts = [];
      W.synced = true;
      input.log = []; input.sent = null;
      const me = mine();
      if (me) input.a = me.a;
      drawOverlay(); drawBoard();
    });
  }

  function onSnap(s) {
    if (!W || !W.synced || s.t <= W.t) return;
    if (s.t !== W.t + 1) { W.synced = false; return sync(); }
    const now = performance.now(), me = mine(), before = me && me.alive ? predict(me, now) : null;
    W.t = s.t; W.left = s.l;
    const off = now - s.t * C.TICK;
    W.base += (off - W.base) * (off < W.base ? 0.25 : 0.04);
    for (const d of s.fresh || []) if (!W.men.has(d.i)) W.men.set(d.i, { ...d, kills: 0, deaths: 0, alive: false, hp: 100, gun: 'luc', ammo: -1, hist: [] });
    for (const [i, x, y, a] of s.born || []) {
      const m = W.men.get(i);
      if (!m) continue;
      Object.assign(m, { alive: true, x, y, a, hp: 100, gun: 'luc', ammo: -1, hist: [] });
      W.fx.push({ k: 'ring', x, y, h: hue(m), at: now, life: 500, r: 60 });
      if (m === me) { W.killer = null; W.err = { x: 0, y: 0 }; W.cam = { x, y }; input.log = []; input.sent = null; W.ghosts = []; if (!isTouch) aimMouse(); else input.a = a; drawOverlay(); snd('turn'); }
    }
    for (const [i, x, y, a, hp, gun, ammo, shield] of s.p) {
      const m = W.men.get(i);
      if (!m) continue;
      Object.assign(m, { x, y, a, hp, gun, ammo, shield });
      m.hist.push([s.t, x, y, a]);
      if (m.hist.length > 14) m.hist.shift();
    }
    for (const [k, kind, by] of s.pad || []) {
      if (!W.pads[k]) continue;
      W.pads[k].kind = kind;
      if (by !== undefined && me && by === me.i) snd('pop');
    }
    for (const [id, by, gun, x, y, a] of s.fire || []) shotFired(id, W.men.get(by), gun, x, y, a, s.t, now);
    for (const [id, x, y, who] of s.end || []) shotEnded(id, x, y, who, now);
    for (const [x, y] of s.boom || []) {
      W.fx.push({ k: 'boom', x, y, at: now, life: 550, r: C.GUNS.phao.blast });
      sparks(x, y, 28, 340, now, null);
      if (near(x, y)) { snd('boom'); if (!reduce) W.shake = 10; }
    }
    const hits = new Map();
    for (const [i, dmg, by] of s.hit || []) { const k = `${i}/${by}`; hits.set(k, (hits.get(k) || 0) + dmg); }
    for (const [k, dmg] of hits) {
      const [i, by] = k.split('/').map(Number), m = W.men.get(i);
      if (!m) continue;
      m.hurtAt = now;
      if (me && by === me.i && m !== me) { W.fx.push({ k: 'num', x: m.x, y: m.y - 34, v: dmg, at: now, life: 700 }); snd('hitmark'); }
      if (m === me) { snd('hurt'); W.hurtAt = now; const o = W.men.get(by); if (o && o !== me) W.hurtFrom = Math.atan2(o.y - me.y, o.x - me.x); }
    }
    for (const [i, by, gun] of s.dead || []) died(W.men.get(i), W.men.get(by), gun, now);
    // Dự đoán của mình lệch với máy chủ thì trôi về từ từ, không giật.
    if (before && me.alive) {
      const p = predict(me, now);
      W.err.x += before.x - p.x; W.err.y += before.y - p.y;
      if (Math.hypot(W.err.x, W.err.y) > 120) W.err = { x: 0, y: 0 };
    }
  }

  const near = (x, y) => Math.abs(x - W.cam.x) < 700 && Math.abs(y - W.cam.y) < 560;

  function shotFired(id, by, gun, x, y, a, t, now) {
    if (!by) return;
    const own = by.pid === ctx.me;
    // Đạn của mình đã vẽ ngay lúc bấm; chỉ cần nối với mã đạn của máy chủ.
    const k = own ? W.ghosts.findIndex((g) => !g.id && g.gun === gun) : -1;
    if (k >= 0) { const g = W.ghosts[k]; W.ghosts.splice(k, 1); g.id = id; W.shots.set(id, g); return; }
    W.shots.set(id, makeShot(by, gun, x, y, a, own ? now : W.base + (t + DELAY) * C.TICK));
    if (!own && near(x, y) && now - (W.sndAt || 0) > 60) { W.sndAt = now; snd(gun); }
  }
  function makeShot(by, gun, x, y, a, at) {
    const g = C.GUNS[gun], dx = Math.cos(a), dy = Math.sin(a);
    return { gun, x, y, dx, dy, at, h: hue(by), max: C.castWall(x, y, dx * g.range, dy * g.range) * g.range };
  }
  function shotEnded(id, x, y, who, now) {
    const b = W.shots.get(id);
    if (!b) return;
    // Để đạn bay nốt tới chỗ trúng rồi mới tắt.
    b.max = Math.min(b.max, Math.hypot(x - b.x, y - b.y)); b.done = true; b.hit = who >= 0;
    b.killAt = now + 600;
  }
  function sparks(x, y, n, v, now, h) {
    if (reduce) return;
    for (let k = 0; k < n; k++) W.fx.push({ k: 'dot', x, y, a: Math.random() * TAU, v: v * (0.3 + Math.random()), h: h === null ? Math.random() * 360 : h, at: now, life: 300 + Math.random() * 400 });
  }

  function died(m, by, gun, now) {
    if (!m) return;
    const me = mine();
    m.alive = false; m.deaths += 1; m.hist = [];
    sparks(m.x, m.y, 26, 260, now, hue(m));
    if (by && by !== m) by.kills += 1;
    const name = (o) => `<b style="color:hsl(${hue(o)} 90% 72%)">${esc(o.name)}</b>`;
    W.feed.push({ at: now, html: by && by !== m ? `${name(by)} ${C.GUNS[gun].icon} ${name(m)}` : `${name(m)} tự nổ 🎆` });
    W.feed = W.feed.slice(isTouch ? -3 : -5);
    if (m === me) { W.killer = by || m; W.diedAt = now; W.streak = 0; snd('error'); drawOverlay(); }
    else if (by && by === me) {
      W.streak = now - W.streakAt < 5000 ? W.streak + 1 : 1; W.streakAt = now;
      W.note = { at: now, text: W.streak >= 4 ? 'KHÔNG THỂ CẢN!' : W.streak === 3 ? 'HẠ BA!' : W.streak === 2 ? 'HẠ ĐÔI!' : `Hạ ${m.name}` };
      snd('capture');
    }
  }

  /* ---------------- Điều khiển ---------------- */
  const active = () => { const m = W && W.synced && W.phase === 'playing' && root && root.isConnected && mine(); return m && m.alive ? m : null; };
  function wire() {
    if (wired) return;
    wired = true;
    ctx.socket.on('sung', onSnap);
    ctx.socket.on('face', ({ pid, data }) => { if (W && pid !== ctx.me) { Faces.load(W.faces, pid, data); drawOverlay(); } });
    ctx.socket.on('disconnect', () => { if (W) { W.synced = false; W.rejoin = true; } });
    const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
    window.addEventListener('keydown', (e) => {
      if (!W || W.phase !== 'playing' || !root || !root.isConnected || !mine() || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (KEYS.includes(e.code)) { if (e.code === 'Space' && !e.repeat) input.tap = true; input.keys[e.code] = true; e.preventDefault(); }
    });
    window.addEventListener('keyup', (e) => { delete input.keys[e.code]; });
    window.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') input.fire = false; });
    window.addEventListener('blur', () => { input.keys = {}; input.fire = false; });
  }
  function aimMouse() {
    if (!input.mouse || !root) return;
    const dx = input.mouse[0] - root.clientWidth / 2, dy = input.mouse[1] - root.clientHeight / 2;
    if (Math.hypot(dx, dy) > 4) input.a = Math.atan2(dy, dx);
  }
  function bindInput() {
    const at = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.onpointerdown = (e) => {
      const [x, y] = at(e);
      if (e.pointerType === 'mouse') {
        if (e.button !== 0 || !active()) return;
        // Đang gõ chat mà bấm vào sân thì trả bàn phím về cho game.
        if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
        input.mouse = [x, y]; aimMouse(); input.fire = true; input.tap = true; return;
      }
      if (!active()) return;
      e.preventDefault();
      const s = { id: e.pointerId, x, y, dx: 0, dy: 0 };
      // Nửa trái: chạy. Nửa phải: kéo để ngắm và bắn, chạm nhẹ thì tự bắn kẻ gần nhất.
      if (x < root.clientWidth / 2) input.move = input.move || s; else if (!input.aim) { input.aim = s; s.downAt = performance.now(); }
    };
    cv.onpointermove = (e) => {
      const [x, y] = at(e);
      if (e.pointerType === 'mouse') { input.mouse = [x, y]; aimMouse(); return; }
      for (const s of [input.move, input.aim]) {
        if (!s || s.id !== e.pointerId) continue;
        s.dx = x - s.x; s.dy = y - s.y;
        const d = Math.hypot(s.dx, s.dy);
        if (d > STICK) { if (s === input.move) { s.x += s.dx * (1 - STICK / d); s.y += s.dy * (1 - STICK / d); } s.dx *= STICK / d; s.dy *= STICK / d; }
      }
    };
    const up = (e) => {
      if (e.pointerType === 'mouse') { input.fire = false; return; }
      if (input.move && input.move.id === e.pointerId) input.move = null;
      if (input.aim && input.aim.id === e.pointerId) {
        const s = input.aim, me = active();
        if (me && e.type === 'pointerup' && Math.hypot(s.dx, s.dy) < 12 && performance.now() - s.downAt < 300) { const a = bestAim(me, null); if (a !== null) input.a = a; input.tap = true; }
        input.aim = null;
      }
    };
    cv.onpointerup = up; cv.onpointercancel = up;
    cv.oncontextmenu = (e) => e.preventDefault();
  }
  // Cảm ứng khó ngắm hơn chuột: kéo gần trúng ai đang thấy thì hút nhẹ về phía họ. a = null thì chọn kẻ gần nhất.
  function bestAim(me, a) {
    let best = a, score = a === null ? 700 : 0.24;
    for (const m of W.men.values()) {
      if (!m.alive || !foes(me, m) || !m.pos) continue;
      const dx = m.pos[0] - me.pos[0], dy = m.pos[1] - me.pos[1], d = Math.hypot(dx, dy), q = Math.atan2(dy, dx);
      if (d > Math.min(750, C.GUNS[me.gun].range + 60) || !C.sees(me.pos[0], me.pos[1], m.pos[0], m.pos[1])) continue;
      const v = a === null ? d : Math.abs(C.wrap(q - a));
      if (v < score) { score = v; best = q; }
    }
    return best;
  }

  function sendInput(now) {
    const me = active(), k = input.keys;
    if (!me || !me.pos) return;
    let mx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0), my = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0);
    let fire = input.fire || !!k.Space;
    if (input.move) {
      const d = Math.hypot(input.move.dx, input.move.dy);
      if (d > 8) { const v = Math.min(1, d / (STICK * 0.7)); mx = (input.move.dx / d) * v; my = (input.move.dy / d) * v; }
    }
    if (input.aim) {
      const d = Math.hypot(input.aim.dx, input.aim.dy);
      if (d > 12) { input.a = bestAim(me, Math.atan2(input.aim.dy, input.aim.dx)); fire = d > STICK * 0.45; }
    } else if (isTouch && !input.tap && !fire && (mx || my)) input.a = Math.atan2(my, mx);
    const l = Math.max(1, Math.hypot(mx, my));
    mx /= l; my /= l;
    if (fire || input.tap) shootNow(me, now);
    const r = (v) => Math.round(v * 100) / 100;
    const cmd = { a: r(input.a), b: fire || input.tap, x: r(mx), y: r(my) }, s = input.sent;
    if (now - input.sentAt < C.TICK) return;
    if (s && s.a === cmd.a && s.b === cmd.b && s.x === cmd.x && s.y === cmd.y && now - input.sentAt < 1000) return;
    input.sent = cmd; input.sentAt = now; input.tap = false;
    input.log.push({ at: now, x: cmd.x, y: cmd.y });
    if (input.log.length > 40) input.log.shift();
    const w = W;
    ctx.socket.emit('steer', cmd, () => { w.rtt += (performance.now() - now - w.rtt) * 0.15; });
  }
  // Vẽ đạn của mình ngay lúc bấm; trúng hay không vẫn do máy chủ quyết định.
  function shootNow(me, now) {
    if (now < W.coolAt) return;
    const g = C.GUNS[me.gun];
    W.coolAt = now + g.cd * C.TICK;
    for (let n = 0; n < g.n; n++) {
      const a = input.a + (g.fan ? (n - (g.n - 1) / 2) * g.fan : 0) + (Math.random() - 0.5) * 2 * g.spread;
      const b = makeShot(me, me.gun, me.pos[0], me.pos[1], a, now);
      b.killAt = now + 900 + W.rtt;
      W.ghosts.push(b);
    }
    me.shotAt = now;
    snd(me.gun);
    if (!reduce && (me.gun === 'chum' || me.gun === 'ngam')) W.shake = Math.max(W.shake, 4);
  }

  // Mình: từ vị trí máy chủ gửi, chạy tiếp các lệnh chưa kịp phản hồi.
  function predict(m, now) {
    const ahead = Math.min(300, W.rtt + Math.max(0, now - (W.base + W.t * C.TICK)));
    const p = { x: m.x, y: m.y };
    let t = now - ahead;
    for (let left = ahead; left > 0; left -= C.TICK) {
      let cmd = null;
      for (const c of input.log) if (c.at <= t) cmd = c;
      if (cmd) C.move(p, cmd.x, cmd.y, Math.min(1, left / C.TICK));
      t += C.TICK;
    }
    return p;
  }
  function posOf(m, now) {
    if (m.pid === ctx.me) { const p = predict(m, now); return [p.x + W.err.x, p.y + W.err.y, input.a]; }
    const t = tickNow(now) - DELAY, h = m.hist;
    if (!h.length) return [m.x, m.y, m.a];
    let k = h.length - 1;
    while (k > 0 && h[k][0] > t) k--;
    const p = h[k], q = h[k + 1];
    if (!q) return [p[1], p[2], p[3]];
    const f = Math.max(0, Math.min(1, (t - p[0]) / (q[0] - p[0])));
    return [p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f, p[3] + C.wrap(q[3] - p[3]) * f];
  }

  /* ---------------- Vẽ ---------------- */
  let mapArt = null, mapTheme = null;
  // Sân và tường không đổi nên vẽ một lần ra ảnh riêng.
  function mapImage() {
    const noel = !!(window.Theme && window.Theme.isNoel());
    if (mapArt && mapTheme === noel) return mapArt;
    mapTheme = noel;
    const pad = 30, c = document.createElement('canvas');
    c.width = C.HW * 2 + pad * 2; c.height = C.HH * 2 + pad * 2;
    const g = c.getContext('2d');
    g.translate(C.HW + pad, C.HH + pad);
    g.fillStyle = noel ? '#5b8f86' : '#8d3140'; g.fillRect(-C.HW - pad, -C.HH - pad, c.width, c.height);
    for (let y = -C.HH; y < C.HH; y += 100) for (let x = -C.HW; x < C.HW; x += 100) {
      const odd = ((x + y) / 100) & 1;
      g.fillStyle = noel ? (odd ? '#16323d' : '#193945') : (odd ? '#1b2148' : '#1f2652');
      g.fillRect(x, y, 100, 100);
    }
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, 190, 0, TAU); g.moveTo(0, -C.HH); g.lineTo(0, C.HH); g.stroke();
    const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    g.fillStyle = 'rgba(0,0,0,.35)';
    for (const [x, y, w, h] of C.WALLS) rr(x + 5, y + 10, w, h, 8);
    g.fillStyle = noel ? '#2b6a58' : '#7a1d30';
    for (const [x, y, w, h] of C.WALLS) rr(x, y, w, h, 7);
    // Mặt trên nhô cao hơn: nhìn ra khối tường.
    for (const [x, y, w, h] of C.WALLS) {
      g.fillStyle = noel ? '#eef8fb' : '#d9a441'; rr(x, y - 6, w, h - 6, 7);
      g.fillStyle = noel ? '#cfe6ec' : '#b5313f'; rr(x + 7, y + 1, w - 14, h - 20, 4);
    }
    return (mapArt = c);
  }

  function drawMan(m, x, y, a, now, r = C.R) {
    const h = hue(m), dx = Math.cos(a), dy = Math.sin(a), me = m.pid === ctx.me;
    const face = m.pid && W.faces.get(m.pid), member = m.pid && ctx.member(m.pid);
    g2.globalAlpha = m.shield ? 0.55 + 0.3 * Math.sin(now / 80) : 1;
    g2.fillStyle = 'rgba(0,0,0,.35)'; g2.beginPath(); g2.ellipse(x + 3, y + r * 0.8, r * 1.1, r * 0.6, 0, 0, TAU); g2.fill();
    if (me) { g2.strokeStyle = 'rgba(232,255,107,.75)'; g2.lineWidth = 2.5; g2.beginPath(); g2.arc(x, y, r * 1.55, 0, TAU); g2.stroke(); }
    // Súng: mỗi loại dài và dày khác nhau, giật nhẹ khi bắn.
    const [len, thick, col] = { luc: [26, 8, '#cfd6e6'], lien: [32, 9, '#9fe0ff'], chum: [31, 13, '#e0a45c'], ngam: [46, 7, '#b9f5c5'], phao: [34, 17, '#ff8fb0'] }[m.gun] || [26, 8, '#ccc'];
    const back = m.shotAt && now - m.shotAt < 90 ? 6 : 0, k = r / C.R;
    g2.save(); g2.translate(x, y); g2.rotate(a); g2.scale(k, k);
    g2.fillStyle = '#10142c'; g2.fillRect(10 - back, 3 - thick / 2 - 2, len + 4, thick + 4);
    g2.fillStyle = col; g2.fillRect(12 - back, 3 - thick / 2, len, thick);
    g2.fillStyle = `hsl(${h} 80% 70%)`; g2.beginPath(); g2.arc(20 - back, 10, 5.5, 0, TAU); g2.fill();
    if (back) { g2.fillStyle = '#fff3b0'; g2.beginPath(); g2.arc(18 + len, 3, 8, 0, TAU); g2.fill(); }
    g2.restore();
    const big = r * (m.pid ? 1.25 : 1.05), hot = m.hurtAt && now - m.hurtAt < 110;
    g2.fillStyle = hot ? '#fff' : `hsl(${h} 85% 58%)`; g2.strokeStyle = `hsl(${h} 80% 28%)`; g2.lineWidth = 2.5;
    g2.beginPath(); g2.arc(x, y, big, 0, TAU); g2.fill(); g2.stroke();
    if (face && face.round) {
      const q = big * 0.86;
      if (hot) g2.globalAlpha *= 0.5;
      g2.drawImage(face.round, x - q, y - q, q * 2, q * 2);
    } else if (member) {
      g2.font = `${big * 1.2}px serif`; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillStyle = '#fff';
      g2.fillText(member.avatar || '✨', x, y + big * 0.08);
    } else for (const s of [-1, 1]) {
      const ex = x + dx * big * 0.35 - dy * s * big * 0.4, ey = y + dy * big * 0.35 + dx * s * big * 0.4;
      g2.fillStyle = '#fff'; g2.beginPath(); g2.arc(ex, ey, big * 0.3, 0, TAU); g2.fill();
      g2.fillStyle = '#141414'; g2.beginPath(); g2.arc(ex + dx * big * 0.1, ey + dy * big * 0.1, big * 0.15, 0, TAU); g2.fill();
    }
    g2.globalAlpha = 1;
  }

  function drawTag(m, x, y, z) {
    const w = 44, top = y - C.R * 1.25 - 13;
    if (m.pid !== ctx.me || m.hp < 100) {
      g2.fillStyle = 'rgba(5,8,22,.75)'; g2.fillRect(x - w / 2 - 1.5, top - 1.5, w + 3, 8);
      g2.fillStyle = m.hp > 55 ? '#4ade80' : m.hp > 25 ? '#ffcc4d' : '#ff5a6e'; g2.fillRect(x - w / 2, top, (w * Math.max(0, m.hp)) / 100, 5);
    }
    if (m.pid === ctx.me) return;
    g2.font = `700 ${12 / z}px "Be Vietnam Pro", system-ui, sans-serif`; g2.textAlign = 'center'; g2.textBaseline = 'bottom';
    g2.lineJoin = 'round'; g2.lineWidth = 3 / z; g2.strokeStyle = 'rgba(5,8,22,.85)';
    g2.strokeText(m.name, x, top - 3); g2.fillStyle = `hsl(${hue(m)} 90% 80%)`; g2.fillText(m.name, x, top - 3);
  }

  function drawShot(b, now) {
    const g = C.GUNS[b.gun], d = Math.min(b.max, C.MUZZLE + ((now - b.at) / 1000) * g.speed);
    if (now < b.at || d < C.MUZZLE) return d >= b.max;
    const tail = Math.max(C.MUZZLE * 0.7, d - (b.gun === 'ngam' ? 130 : b.gun === 'phao' ? 26 : 34));
    const x = b.x + b.dx * d, y = b.y + b.dy * d;
    g2.lineCap = 'round';
    for (const [w, c] of [[b.gun === 'phao' ? 15 : 9, `hsl(${b.h} 100% 60% / .35)`], [b.gun === 'phao' ? 8 : 4, `hsl(${b.h} 100% 85%)`]]) {
      g2.strokeStyle = c; g2.lineWidth = w; g2.beginPath(); g2.moveTo(b.x + b.dx * tail, b.y + b.dy * tail); g2.lineTo(x, y); g2.stroke();
    }
    return d >= b.max;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = root.clientWidth, h = root.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    g2.setTransform(dpr, 0, 0, dpr, 0, 0);
    return [w, h];
  }

  function frame() {
    raf = 0;
    if (!W || !root || !root.isConnected || !root.getClientRects().length) { stop(); return; }
    raf = requestAnimationFrame(frame);
    const now = performance.now(), dt = Math.min(0.1, (now - lastNow) / 1000);
    lastNow = now;
    const [w, h] = resize();
    g2.fillStyle = '#070b20'; g2.fillRect(0, 0, w, h);
    // Cùng diện tích nhìn cho mọi cỡ màn hình, để điện thoại không bị thiệt.
    const z = Math.sqrt((w * h) / (1000 * 680));
    if (W.phase === 'playing' && W.synced) {
      W.err.x *= Math.exp(-dt * 9); W.err.y *= Math.exp(-dt * 9);
      for (const m of W.men.values()) m.pos = m.alive ? posOf(m, now) : null;
      sendInput(now);
      const me = mine();
      if (me && me.alive) me.pos[2] = input.a;
      drawWorld(w, h, z, now, dt, me);
      if (now - W.boardAt > 200) { W.boardAt = now; drawBoard(); drawHud(now, me); }
    } else drawIdle(w, h, z, now);
  }

  function drawWorld(w, h, z, now, dt, me) {
    // Camera: theo mình; bị hạ thì nhìn kẻ hạ mình; người xem thì theo người dẫn đầu.
    const list = [...W.men.values()].filter((m) => m.alive);
    let who = me && me.alive ? me : null, k = 1;
    if (!who) {
      k = 1 - Math.exp(-dt * 5);
      who = me ? (W.killer && W.killer.alive ? W.killer : null) : list.reduce((a, b) => (!a || b.kills > a.kills ? b : a), null);
    }
    if (who) { W.cam.x += (who.pos[0] - W.cam.x) * k; W.cam.y += (who.pos[1] - W.cam.y) * k; }
    W.shake *= Math.exp(-dt * 9);
    const sx = (Math.random() - 0.5) * W.shake, sy = (Math.random() - 0.5) * W.shake;
    g2.save(); g2.translate(w / 2 + sx, h / 2 + sy); g2.scale(z, z); g2.translate(-W.cam.x, -W.cam.y);
    const img = mapImage();
    g2.drawImage(img, -img.width / 2, -img.height / 2);

    for (const p of W.pads) {
      const med = p.kind === 'mau';
      g2.strokeStyle = p.kind ? (med ? 'rgba(74,222,128,.8)' : 'rgba(255,204,77,.8)') : 'rgba(255,255,255,.15)'; g2.lineWidth = 3;
      g2.fillStyle = 'rgba(5,8,22,.45)'; g2.beginPath(); g2.arc(p.x, p.y, 23, 0, TAU); g2.fill(); g2.stroke();
      if (!p.kind) continue;
      const y = p.y + Math.sin(now / 350 + p.x) * 2;
      if (med) { g2.fillStyle = '#fff'; g2.fillRect(p.x - 13, y - 13, 26, 26); g2.fillStyle = '#e2364c'; g2.fillRect(p.x - 3.5, y - 9, 7, 18); g2.fillRect(p.x - 9, y - 3.5, 18, 7); } else {
        g2.font = '25px serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillStyle = '#fff'; g2.fillText(C.GUNS[p.kind].icon, p.x, y + 2);
      }
    }

    // Đường ngắm mờ cho người cầm súng ngắm hoặc đang kéo cần ngắm.
    if (me && me.alive && (me.gun === 'ngam' || input.aim)) {
      const [x, y, a] = me.pos, r = C.GUNS[me.gun].range, d = C.castWall(x, y, Math.cos(a) * r, Math.sin(a) * r) * r;
      g2.strokeStyle = 'rgba(232,255,107,.28)'; g2.lineWidth = 2; g2.setLineDash([8, 8]);
      g2.beginPath(); g2.moveTo(x + Math.cos(a) * 40, y + Math.sin(a) * 40); g2.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); g2.stroke(); g2.setLineDash([]);
    }

    for (const [id, b] of W.shots) {
      const end = drawShot(b, now);
      if ((end && b.done) || (b.killAt && now > b.killAt) || now - b.at > 4000) {
        W.shots.delete(id);
        if (b.done && b.gun !== 'phao') sparks(b.x + b.dx * b.max, b.y + b.dy * b.max, b.hit ? 7 : 4, b.hit ? 170 : 110, now, b.hit ? 50 : b.h);
      }
    }
    W.ghosts = W.ghosts.filter((b) => { drawShot(b, now); return now < b.killAt; });

    list.sort((a, b) => (a === me) - (b === me) || a.pos[1] - b.pos[1]);
    for (const m of list) drawMan(m, m.pos[0], m.pos[1], m.pos[2], now);
    for (const m of list) drawTag(m, m.pos[0], m.pos[1], z);
    drawFx(now, z);
    g2.restore();

    // Viền đỏ khi trúng đạn, đậm hơn về phía kẻ bắn.
    const hurt = W.hurtAt ? 1 - (now - W.hurtAt) / 450 : 0;
    if (hurt > 0 && W.hurtFrom !== undefined) {
      const x = w / 2 + Math.cos(W.hurtFrom) * w * 0.6, y = h / 2 + Math.sin(W.hurtFrom) * h * 0.6, r = Math.max(w, h) * 0.55;
      const gr = g2.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(255,50,80,${0.55 * hurt})`); gr.addColorStop(1, 'rgba(255,50,80,0)');
      g2.fillStyle = gr; g2.fillRect(0, 0, w, h);
    }
    if (W.note && now - W.note.at < 1300) {
      const t = (now - W.note.at) / 1300;
      g2.globalAlpha = Math.min(1, (1 - t) * 3); g2.font = `800 ${Math.min(30, w / 13)}px "Be Vietnam Pro", system-ui, sans-serif`; g2.textAlign = 'center'; g2.textBaseline = 'middle';
      g2.lineWidth = 5; g2.lineJoin = 'round'; g2.strokeStyle = 'rgba(5,8,22,.85)'; g2.strokeText(W.note.text, w / 2, h * 0.27); g2.fillStyle = '#e8ff6b'; g2.fillText(W.note.text, w / 2, h * 0.27); g2.globalAlpha = 1;
    }
    drawMap(w, h, me);
    if (isTouch && me && me.alive) {
      drawStick(input.move, 78, h - 96, 'CHẠY'); drawStick(input.aim, w - 78, h - 130, 'BẮN');
    }
  }

  function drawFx(now, z) {
    W.fx = W.fx.filter((f) => now - f.at < f.life);
    for (const f of W.fx) {
      const t = Math.max(0, (now - f.at) / f.life);
      g2.globalAlpha = 1 - t;
      if (f.k === 'dot') { const d = (f.v * f.life * t * (2 - t)) / 2000; g2.fillStyle = `hsl(${f.h} 100% 72%)`; g2.beginPath(); g2.arc(f.x + Math.cos(f.a) * d, f.y + Math.sin(f.a) * d, 4 * (1 - t) + 1, 0, TAU); g2.fill(); }
      else if (f.k === 'num') { g2.font = `800 ${17 / z}px "Be Vietnam Pro", system-ui, sans-serif`; g2.textAlign = 'center'; g2.lineWidth = 3 / z; g2.strokeStyle = '#1b1020'; g2.strokeText(f.v, f.x + 22, f.y - t * 26); g2.fillStyle = f.v >= 60 ? '#ff7a8a' : '#ffe27a'; g2.fillText(f.v, f.x + 22, f.y - t * 26); }
      else { g2.strokeStyle = f.k === 'boom' ? '#ffd27a' : `hsl(${f.h} 100% 75%)`; g2.lineWidth = 10 * (1 - t) + 1; if (f.k === 'boom') { g2.fillStyle = 'rgba(255,170,60,.4)'; } g2.beginPath(); g2.arc(f.x, f.y, f.r * Math.sqrt(t), 0, TAU); if (f.k === 'boom') g2.fill(); g2.stroke(); }
    }
    g2.globalAlpha = 1;
  }

  function drawStick(s, x, y, label) {
    if (s) { x = s.x; y = s.y; }
    g2.fillStyle = 'rgba(255,255,255,.07)'; g2.strokeStyle = `rgba(255,255,255,${s ? 0.45 : 0.22})`; g2.lineWidth = 2;
    g2.beginPath(); g2.arc(x, y, STICK, 0, TAU); g2.fill(); g2.stroke();
    g2.fillStyle = s ? 'rgba(232,255,107,.65)' : 'rgba(255,255,255,.16)'; g2.beginPath(); g2.arc(x + (s ? s.dx : 0), y + (s ? s.dy : 0), 23, 0, TAU); g2.fill();
    if (!s) { g2.fillStyle = 'rgba(255,255,255,.75)'; g2.font = '700 11px system-ui, sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(label, x, y); }
  }

  // Bản đồ nhỏ: tường, mình và đồng đội. Không hiện đối thủ.
  function drawMap(w, h, me) {
    if (isTouch && h < 500) return; // điện thoại nằm ngang: chật quá, bản đồ sẽ che nhân vật
    const mw = w < 600 ? 92 : 130, k = mw / (C.HW * 2), mh = C.HH * 2 * k;
    const x = isTouch ? w / 2 - mw / 2 : w - mw - 12, y = h - mh - (!isTouch ? 66 : w < 600 ? 12 : 58); // máy tính: nằm trên hai nút góc phải
    g2.fillStyle = 'rgba(8,12,34,.7)'; g2.fillRect(x, y, mw, mh);
    g2.fillStyle = 'rgba(255,255,255,.3)';
    for (const [wx, wy, ww, wh] of C.WALLS) g2.fillRect(x + (wx + C.HW) * k, y + (wy + C.HH) * k, ww * k, wh * k);
    for (const m of W.men.values()) {
      if (!m.alive || (me && m !== me && foes(me, m))) continue;
      g2.fillStyle = m === me ? '#e8ff6b' : `hsl(${hue(m)} 90% 65%)`; g2.beginPath(); g2.arc(x + (m.pos[0] + C.HW) * k, y + (m.pos[1] + C.HH) * k, m === me ? 3.5 : 2.5, 0, TAU); g2.fill();
    }
  }

  // Màn chờ: mình đấu tay đôi với một máy cho vui mắt.
  function drawIdle(w, h, z, now) {
    g2.save(); g2.translate(w / 2, h / 2); g2.scale(z, z);
    const img = mapImage(); g2.globalAlpha = 0.6; g2.drawImage(img, -img.width / 2, -img.height / 2 - 350); g2.globalAlpha = 1;
    g2.restore();
    if (W.phase === 'ended') return;
    const t = reduce ? 0.35 : now / 1000, y = h * 0.2, d = Math.min(w * 0.3, 230), by = Math.sin(t * 2) * 14;
    const a = { i: 0, pid: ctx.me, team: null, gun: 'lien', hp: 100 }, b = { i: 1, pid: null, team: null, gun: 'chum', hp: 100 };
    const f = (t * 1.6) % 1, who = Math.floor(t * 1.6) % 2, x0 = who ? d - 60 : -d + 60, x1 = who ? -d + 40 : d - 40, x = x0 + (x1 - x0) * f;
    g2.lineCap = 'round'; g2.strokeStyle = `hsl(${HUES[who]} 100% 75%)`; g2.lineWidth = 6;
    g2.beginPath(); g2.moveTo(w / 2 + x, y); g2.lineTo(w / 2 + x + (who ? 26 : -26), y); g2.stroke();
    drawMan(a, w / 2 - d, y + by, 0, now, 34); drawMan(b, w / 2 + d, y - by, Math.PI, now, 34);
  }

  /* ---------------- Bảng điểm, lớp phủ ---------------- */
  function drawHud(now, me) {
    const sec = Math.max(0, Math.ceil(W.left / 1000)), t = root.querySelector('.rd-time');
    t.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    t.classList.toggle('hot', sec <= 10);
    root.querySelector('.rd-feed').innerHTML = W.feed.filter((f) => now - f.at < 5000).map((f) => `<div>${f.html}</div>`).join('');
    root.querySelector('.rd-score').innerHTML = me ? `Hạ <b>${me.kills}</b> · Bị hạ <b>${me.deaths}</b>` : '';
    const g = me && me.alive ? C.GUNS[me.gun] : null;
    root.querySelector('.sg-gun').innerHTML = g ? `<div class="sg-hp"><i class="${me.hp > 55 ? '' : me.hp > 25 ? 'mid' : 'low'}" style="width:${me.hp}%"></i></div><b>${me.hp}</b><span>${g.icon} ${g.name}</span><b>${me.ammo < 0 ? '∞' : me.ammo}</b>` : '';
    const cd = root.querySelector('.rd-cd');
    if (cd) cd.textContent = Math.max(1, Math.ceil(3 - (now - W.diedAt) / 1000));
  }
  function drawBoard() {
    const all = [...W.men.values()].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths), me = mine();
    const max = root.clientWidth < 600 ? 4 : 8, top = all.slice(0, max);
    const row = (m, k) => `<li class="${m === me ? 'me' : ''} ${m.pid ? '' : 'wild'}"><i style="background:hsl(${hue(m)} 85% 60%)"></i><span>${k + 1}. ${esc(m.name)}</span><b>${m.kills}</b></li>`;
    let html = top.map(row).join('');
    if (me && all.indexOf(me) >= max) html += row(me, all.indexOf(me));
    if (W.mode === 'team') {
      const s = [0, 1].map((t) => all.filter((m) => m.team === t).reduce((n, m) => n + m.kills, 0));
      html = `<li class="sg-teams"><span class="sg-t0">${TEAM_NAME[0]} ${s[0]}</span><b class="sg-t1">${s[1]} ${TEAM_NAME[1]}</b></li>${html}`;
    }
    root.querySelector('.rd-rank').innerHTML = html;
  }

  const faceTag = (m) => {
    const f = m.pid && W.faces.get(m.pid), o = m.pid && ctx.member(m.pid);
    return `<span class="rd-av" style="border-color:hsl(${hue(m)} 85% 60%)">${f ? `<img src="${esc(f.url)}" alt="">` : esc(m.pid ? (o && o.avatar) || '✨' : '🤖')}</span>`;
  };
  const faceBtn = (cls) => `<button class="btn ${cls}" data-r="face">${W.faces.has(ctx.me) ? 'Đổi ảnh mặt' : 'Gắn mặt mình vào game'}</button>`;
  const modes = (g) => `<div class="sg-modes">${[['solo', '⚔️ Loạn đấu'], ['team', '🛡️ Chia 2 đội']].map(([m, n]) => `<button data-mode="${m}" class="${g.mode === m ? 'on' : ''}" ${ctx.isHost ? '' : 'disabled'}>${n}</button>`).join('')}</div>`;

  function drawOverlay() {
    if (!W || !root) return;
    const el = root.querySelector('.rd-over'), g = W.view;
    let cls = 'rd-over', html = '';
    if (W.phase === 'waiting') {
      cls += ' low';
      html = `<div class="rd-card"><h3>🔫 Đấu Súng Đóm</h3>${modes(g)}
        <p>${isTouch ? 'Ngón trái kéo để <b>chạy</b>, ngón phải kéo để <b>ngắm và bắn</b>. Chạm nhẹ bên phải để bắn kẻ gần nhất.' : '<b>W A S D</b> hoặc phím mũi tên để chạy, <b>chuột</b> để ngắm, giữ chuột trái để bắn.'}
        Chạy qua vòng vàng để nhặt súng xịn, vòng xanh để hồi máu.</p>
        <p class="muted">Mỗi người góp ${g.entry} xu. Hết ${Math.round(g.roundMs / 60000)} phút, ${g.mode === 'team' ? 'đội hạ nhiều hơn chia hũ' : 'ai hạ nhiều nhất ăn cả hũ'}.</p>${faceBtn('gold')}</div>`;
    } else if (W.phase === 'ended' && g.result) {
      const r = g.result, title = r.mode !== 'team' ? 'Hết giờ!' : r.winTeam === null ? 'Hòa!' : `Đội ${TEAM_NAME[r.winTeam]} thắng!`;
      html = `<div class="rd-card"><h3>${title}</h3>${r.mode === 'team' ? `<p><b class="sg-t0">${TEAM_NAME[0]} ${r.score[0]}</b> – <b class="sg-t1">${r.score[1]} ${TEAM_NAME[1]}</b></p>` : ''}<ol class="rd-final">${r.rows.slice(0, 10).map((m, k) => `
        <li class="${m.pid === ctx.me ? 'me' : ''}"><em>${r.winners.includes(m.pid) ? '🏆' : k + 1}</em>${faceTag(m)}<span>${esc(m.name)}${m.pid ? '' : ' <small>máy</small>'}</span><small>bị hạ ${m.deaths}</small><b>${m.kills}</b></li>`).join('')}</ol>${modes(g)}${faceBtn('ghost')}</div>`;
    } else if (W.phase === 'playing' && W.synced) {
      const me = mine();
      if (!me) { cls += ' bar'; html = `<div class="rd-card row"><span>Bạn đang xem</span><button class="btn gold small" data-r="enter">Vào chơi (${g.entry} xu)</button></div>`; }
      else if (!me.alive) { cls += ' pass low'; html = `<div class="rd-card"><h3>Bạn bị hạ!</h3><p>${W.killer && W.killer !== me ? `<b>${esc(W.killer.name)}</b> hạ bạn` : 'Pháo hoa nổ trúng chính bạn'}. Vào lại sau <b class="rd-cd">3</b> giây.</p></div>`; }
    } else if (W.phase === 'playing') html = '<div class="rd-card"><p>Đang vào sân…</p></div>';
    el.className = cls + (html ? '' : ' hidden');
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    root.classList.toggle('rd-live', W.phase === 'playing');
    root.classList.toggle('steering', !!(W.phase === 'playing' && mine()));
  }

  function setFull(on) {
    document.body.classList.toggle('rd-full', on);
    const b = root && root.querySelector('[data-r=full]');
    if (b) { b.textContent = on ? '✕' : '⛶'; b.setAttribute('aria-label', on ? 'Thu nhỏ' : 'Toàn màn hình'); }
  }
  function letGo() { input.move = input.aim = null; input.fire = input.tap = false; input.keys = {}; }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0; W = null; letGo();
    document.body.classList.remove('rd-full');
    document.querySelector('.rd-modal')?.remove();
  }

  function build(area) {
    area.innerHTML = `<div class="rd-root sg-root"><canvas></canvas>
      <div class="rd-top"><div class="rd-score"></div><div class="rd-time"></div></div>
      <ol class="rd-rank"></ol><div class="rd-feed"></div><div class="sg-gun"></div>
      <div class="rd-tools"><button data-r="face" aria-label="Đổi ảnh mặt">🙂</button><button data-r="full" aria-label="Toàn màn hình">⛶</button></div>
      <div class="rd-over hidden"></div></div>`;
    area.onclick = null;
    root = area.firstElementChild;
    cv = root.querySelector('canvas'); g2 = cv.getContext('2d');
    root.onclick = (e) => {
      const m = e.target.closest('[data-mode]');
      if (m) { ctx.act({ type: 'mode', mode: m.dataset.mode }); return; }
      const b = e.target.closest('[data-r]');
      if (!b) return;
      if (b.dataset.r === 'face') Faces.openBox(ctx, () => W && W.faces, drawOverlay);
      else if (b.dataset.r === 'full') setFull(!document.body.classList.contains('rd-full'));
      else if (b.dataset.r === 'enter') ctx.act({ type: 'enter' }, () => { if (isTouch) setFull(true); });
      b.blur();
    };
    bindInput();
  }

  // app.js gọi hàm này mỗi khi trạng thái phòng đổi; hình ảnh thì tự chạy bằng frame().
  function sung(area, g, c) {
    ctx = c;
    wire();
    if (!root || root.parentNode !== area) build(area);
    const isNew = !W || W.code !== c.code;
    if (isNew) W = newWorld(c.code);
    const was = W.phase;
    W.phase = g.phase; W.view = g;
    if (isNew || W.rejoin) { W.rejoin = false; Faces.send(ctx, W.faces); if (g.phase !== 'playing') sync(); }
    if (g.phase === 'playing') {
      if (was !== 'playing') {
        letGo();
        Object.assign(W, { synced: false, feed: [], fx: [], killer: null, note: null, streak: 0, hurtAt: 0, cam: { x: 0, y: 0 } });
        if (document.activeElement) document.activeElement.blur();
        if (isTouch && g.players.includes(c.me)) setFull(true);
      }
      if (!W.synced) sync();
      const goal = g.mode === 'team' ? 'đội hạ nhiều hơn chia hũ' : 'hạ nhiều nhất thì ăn';
      c.status(`${g.players.includes(c.me) ? '' : 'Đang xem · '}Hũ <b>${g.pot} xu</b> · ${goal}`);
    } else {
      if (was === 'playing') { setFull(false); letGo(); }
      c.status(g.phase === 'ended' ? 'Chủ phòng bấm <b>Ván mới</b> để đấu tiếp.' : c.isHost ? 'Chọn kiểu chơi rồi bấm <b>Bắt đầu</b>. Thiếu người đã có máy.' : 'Chờ chủ phòng bấm <b>Bắt đầu</b>.');
    }
    drawOverlay();
    if (!raf) { lastNow = performance.now(); raf = requestAnimationFrame(frame); }
  }

  Object.assign(window.GameUI, { sung });
})();
