/* Đấu Súng Đóm: vẽ sân bằng canvas, chạy và ngắm bằng bàn phím + chuột hoặc hai cần gạt cảm ứng. */
(function () {
  const { esc } = window.GameUI;
  const C = window.SungCore, Faces = window.Faces, D = window.LiveDraw;
  const TAU = Math.PI * 2;
  const HUES = [68, 350, 195, 28, 285, 145, 325, 45, 220, 170];
  const TEAM_HUE = [205, 354], TEAM_NAME = ['Xanh', 'Đỏ'];
  const STICK = 52;
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  const reduce = D.reduce;
  const snd = (n) => window.Sound && window.Sound.play(n);

  let W = null, ctx = null, wired = false;
  let root = null, cv = null, g2 = null, raf = 0, lastNow = 0;
  const input = { a: 0, mx: 0, my: 0, fire: false, tap: false, keys: {}, mouse: null, move: null, aim: null, log: [], sent: null, sentAt: 0 };
  const hue = (m) => (m.team === null || m.team === undefined ? HUES[m.i % HUES.length] : TEAM_HUE[m.team]);

  /* ---------------- Dữ liệu từ máy chủ ---------------- */
  const newWorld = (code) => ({
    code, phase: null, synced: false, syncing: false, t: 0, base: 0, left: 0, ...D.clocks(), rttNew: 100, dpr: 1, mode: 'solo',
    men: new Map(), pads: [], shots: new Map(), ghosts: [], fx: [], feed: [], faces: new Map(),
    cam: { x: 0, y: 0 }, err: { x: 0, y: 0 }, shake: 0, killer: null, diedAt: 0, boardAt: 0, streak: 0, streakAt: 0, coolAt: 0, note: null,
  });
  const mine = () => { for (const m of W.men.values()) if (m.pid === ctx.me) return m; return null; };
  const foes = (a, b) => a !== b && (a.team === null || a.team !== b.team);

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
      W.play = W.ct = null;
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
    const now = performance.now(), me = mine(), before = me && me.alive ? predict(me) : null;
    W.t = s.t; W.left = s.l;
    D.onSnap(W, s.t, now);
    W.rtt = W.rttNew; // chỉ đổi ở đây để độ lệch được bù êm ở cuối hàm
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
    for (const [i, n] of s.ack || []) { const m = W.men.get(i); if (m) m.ack = n; }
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
      const p = predict(me);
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
    const b = makeShot(by, gun, x, y, a, now);
    if (!own) b.tick = t - 1; // đạn người khác chạy theo đồng hồ của họ
    W.shots.set(id, b);
    if (!own) by.shotAt = now + Math.max(0, (t - 1 - W.play) * C.TICK);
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
    b.killAt = now + 900;
  }
  const shotAge = (b, now) => (b.tick === undefined ? now - b.at : (W.play - b.tick) * C.TICK); // ms đã bay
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
    cmd.n = D.command(W, input, { x: cmd.x, y: cmd.y });
    const w = W;
    ctx.socket.emit('steer', cmd, () => { w.rttNew += (performance.now() - now - w.rttNew) * 0.15; });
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

  const predict = (m) => D.replay(W, input, { x: m.x, y: m.y }, m.ack, (p, c, part) => { if (c) C.move(p, c.x, c.y, part); });
  function posOf(m) {
    if (m.pid !== ctx.me) return D.sample(m, W.play);
    const p = predict(m);
    return [p.x + W.err.x, p.y + W.err.y, input.a];
  }

  /* ---------------- Vẽ ---------------- */
  let mapArt = null, mapKey = null;
  // Sân và tường không đổi nên vẽ một lần ra ảnh riêng.
  function mapImage(scale) {
    const noel = D.isNoel(), key = `${noel}${scale}`;
    if (mapArt && mapKey === key) return mapArt;
    mapKey = key;
    const pad = 34, c = document.createElement('canvas');
    c.w = C.HW * 2 + pad * 2; c.h = C.HH * 2 + pad * 2;
    c.width = c.w * scale; c.height = c.h * scale;
    const g = c.getContext('2d');
    g.scale(scale, scale); g.translate(C.HW + pad, C.HH + pad);
    const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    const grad = (x0, y0, x1, y1, ...cs) => { const q = g.createLinearGradient(x0, y0, x1, y1); cs.forEach((v, i) => q.addColorStop(i / (cs.length - 1), v)); return q; };
    // Bờ rào quanh sân
    g.fillStyle = noel ? '#1d4a48' : '#5c1424'; rr(-C.HW - pad, -C.HH - pad, c.w, c.h, 26);
    g.fillStyle = noel ? grad(0, -C.HH - pad, 0, C.HH, '#f4fbff', '#b9d9e4') : grad(0, -C.HH - pad, 0, C.HH, '#e2ad4c', '#a8752a'); rr(-C.HW - pad + 5, -C.HH - pad + 3, c.w - 10, c.h - 14, 22);
    g.save(); g.beginPath(); g.roundRect(-C.HW, -C.HH, C.HW * 2, C.HH * 2, 10); g.clip();
    // Nền gạch: mỗi viên lệch màu một chút, có mạch và ánh sáng ở cạnh trên.
    for (let y = -C.HH, j = 0; y < C.HH; y += 100, j++) for (let x = -C.HW, i = 0; x < C.HW; x += 100, i++) {
      const v = ((i * 37 + j * 53) % 7) * 0.5 + ((i + j) & 1 ? 2.5 : 0);
      g.fillStyle = noel ? `hsl(196 38% ${19 + v}%)` : `hsl(231 42% ${20 + v}%)`; g.fillRect(x, y, 100, 100);
      g.fillStyle = 'rgba(255,255,255,.045)'; g.fillRect(x + 2, y + 2, 96, 2);
      g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x, y + 98, 100, 2); g.fillRect(x + 98, y, 2, 100);
    }
    const sun = g.createRadialGradient(0, 0, 60, 0, 0, 1150);
    sun.addColorStop(0, noel ? 'rgba(150,225,255,.2)' : 'rgba(255,190,110,.18)'); sun.addColorStop(0.55, 'rgba(0,0,0,0)'); sun.addColorStop(1, 'rgba(0,0,12,.38)');
    g.fillStyle = sun; g.fillRect(-C.HW, -C.HH, C.HW * 2, C.HH * 2);
    // Vạch giữa sân và ngôi sao
    g.strokeStyle = noel ? 'rgba(210,240,255,.2)' : 'rgba(255,214,110,.22)'; g.lineWidth = 5;
    g.beginPath(); g.arc(0, 0, 190, 0, TAU); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 174, 0, TAU); g.stroke();
    g.setLineDash([26, 18]); g.lineWidth = 4; g.beginPath(); g.moveTo(0, -C.HH); g.lineTo(0, -190); g.moveTo(0, 190); g.lineTo(0, C.HH); g.stroke(); g.setLineDash([]);
    // Đống tuyết / cánh hoa lác đác, vị trí cố định
    for (let k = 0; k < 70; k++) {
      const x = ((k * 733) % 1960) - 980, y = ((k * 397) % 1360) - 680;
      if (!C.free(x, y, 16)) continue;
      if (noel) { g.fillStyle = 'rgba(225,243,250,.13)'; g.beginPath(); g.ellipse(x, y, 10 + (k % 5) * 5, 5 + (k % 4) * 2.5, 0, 0, TAU); g.fill(); }
      else { g.fillStyle = k % 3 ? 'rgba(255,179,199,.32)' : 'rgba(255,204,77,.36)'; g.beginPath(); g.ellipse(x, y, 6, 3.4, k, 0, TAU); g.fill(); }
    }
    g.restore();
    // Bóng tường mềm
    g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 22 * scale; g.shadowOffsetX = 7 * scale; g.shadowOffsetY = 13 * scale; g.fillStyle = '#000';
    for (const [x, y, w, h] of C.WALLS) rr(x, y, w, h, 8);
    g.restore();
    g.fillStyle = noel ? '#1f5a4b' : '#611527';
    for (const [x, y, w, h] of C.WALLS) rr(x, y, w, h, 8);
    // Thân tường kẻ gạch, mặt trên nhô cao hơn: nhìn ra khối.
    for (const [x, y, w, h] of C.WALLS) {
      g.fillStyle = noel ? grad(0, y + h - 20, 0, y + h, '#3a8a72', '#1f5a4b') : grad(0, y + h - 20, 0, y + h, '#a32c40', '#611527'); rr(x, y + h - 26, w, 26, 8);
      g.fillStyle = 'rgba(0,0,0,.2)'; for (let k = x + 26; k < x + w - 8; k += 30) g.fillRect(k, y + h - 13, 2, 11);
    }
    for (const [x, y, w, h] of C.WALLS) {
      g.fillStyle = noel ? grad(0, y - 8, 0, y + h - 12, '#ffffff', '#c4e0ea') : grad(0, y - 8, 0, y + h - 12, '#ffd982', '#c98a2c'); rr(x, y - 8, w, h - 5, 9);
      g.fillStyle = noel ? grad(0, y, 0, y + h, '#e6f5fa', '#d3eaf2') : grad(0, y, 0, y + h, '#cf4152', '#a32a3c'); rr(x + 7, y - 1, w - 14, h - 19, 5);
    }
    return (mapArt = c);
  }
  const drawMapImage = (scale) => { const img = mapImage(scale); g2.drawImage(img, -img.w / 2, -img.h / 2, img.w, img.h); };

  const medSprite = () => D.sprite('med', 68, 68, (g) => {
    g.fillStyle = '#b9c4d6'; g.beginPath(); g.roundRect(6, 10, 56, 54, 12); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(6, 5, 56, 54, 12); g.fill();
    g.fillStyle = '#e2364c'; g.beginPath(); g.roundRect(28, 14, 12, 36, 3); g.roundRect(16, 26, 36, 12, 3); g.fill();
  });
  // dài, dày, màu, màu sáng ở mặt trên
  const GUN_LOOK = { luc: [26, 8, '#9aa6c2', '#e6ecfa'], lien: [32, 9, '#4fb3e6', '#c8efff'], chum: [31, 13, '#b8743a', '#f2c184'], ngam: [46, 7, '#5fc983', '#d4ffdf'], phao: [34, 17, '#e0567f', '#ffc2d3'] };
  function drawMan(m, x, y, a, now, r = C.R) {
    const h = hue(m), dx = Math.cos(a), dy = Math.sin(a), me = m.pid === ctx.me;
    const face = m.pid && W.faces.get(m.pid), member = m.pid && ctx.member(m.pid);
    const alpha = m.shield ? 0.6 + 0.25 * Math.sin(now / 80) : 1;
    D.shadow(g2, x + 3, y + r * 0.85, r * 1.5, r * 0.8);
    if (me) {
      D.light(g2, x, y, r * 3.1, 68, 0.3);
      g2.strokeStyle = 'rgba(232,255,107,.85)'; g2.lineWidth = 2.5; g2.setLineDash([r * 0.7, r * 0.42]); g2.lineDashOffset = -now / 45;
      g2.beginPath(); g2.arc(x, y, r * 1.6, 0, TAU); g2.stroke(); g2.setLineDash([]);
    }
    if (m.shield) D.light(g2, x, y, r * 2.4, 195, 0.5);
    g2.globalAlpha = alpha;
    // Súng: mỗi loại dài và dày khác nhau, giật nhẹ khi bắn.
    const [len, thick, col, lit] = GUN_LOOK[m.gun] || GUN_LOOK.luc;
    const since = m.shotAt && now >= m.shotAt ? now - m.shotAt : 999, back = since < 120 ? 7 * (1 - since / 120) : 0, k = r / C.R;
    g2.save(); g2.translate(x, y); g2.rotate(a); g2.scale(k, k);
    g2.fillStyle = '#0c1026'; g2.beginPath(); g2.roundRect(9 - back, 3 - thick / 2 - 2.5, len + 6, thick + 5, 4); g2.fill();
    g2.fillStyle = col; g2.beginPath(); g2.roundRect(11 - back, 3 - thick / 2, len, thick, 3); g2.fill();
    g2.fillStyle = lit; g2.fillRect(13 - back, 3 - thick / 2 + 1, len - 5, Math.max(2, thick * 0.28));
    g2.fillStyle = '#0c1026'; g2.beginPath(); g2.arc(20 - back, 10, 6.8, 0, TAU); g2.fill();
    g2.fillStyle = `hsl(${h} 80% 68%)`; g2.beginPath(); g2.arc(20 - back, 10, 5, 0, TAU); g2.fill();
    g2.restore();
    if (since < 90) { const q = (len + 20) * k; D.light(g2, x + dx * q - dy * 3 * k, y + dy * q + dx * 3 * k, (m.gun === 'chum' || m.gun === 'phao' ? 34 : 24) * k * (1 - since / 130), 45); g2.globalAlpha = alpha; }
    const big = r * (m.pid ? 1.25 : 1.05), hot = m.hurtAt && now - m.hurtAt < 110;
    D.drawBall(g2, x, y, big, h, hot);
    if (face && face.round) {
      const q = big * 0.86;
      if (hot) g2.globalAlpha *= 0.5;
      g2.drawImage(face.round, x - q, y - q, q * 2, q * 2);
    } else if (member) D.emoji(g2, member.avatar || '✨', x, y, big * 1.2);
    else for (const s of [-1, 1]) {
      const ex = x + dx * big * 0.35 - dy * s * big * 0.4, ey = y + dy * big * 0.35 + dx * s * big * 0.4;
      g2.fillStyle = '#fff'; g2.beginPath(); g2.arc(ex, ey, big * 0.3, 0, TAU); g2.fill();
      g2.fillStyle = '#141414'; g2.beginPath(); g2.arc(ex + dx * big * 0.1, ey + dy * big * 0.1, big * 0.15, 0, TAU); g2.fill();
    }
    g2.globalAlpha = 1;
  }

  function drawTag(m, x, y, z) {
    const w = 46, top = y - C.R * 1.25 - 15;
    // Vạch máu tụt từ từ, phần vừa mất hiện màu trắng cho dễ thấy.
    m.hpv = m.hpv === undefined || m.hpv < m.hp ? m.hp : Math.max(m.hp, m.hpv - 1.6);
    if (m.pid !== ctx.me || m.hp < 100) {
      g2.fillStyle = 'rgba(5,8,22,.8)'; g2.beginPath(); g2.roundRect(x - w / 2 - 2, top - 2, w + 4, 10, 5); g2.fill();
      const bar = (v, c) => { if (v > 0) { g2.fillStyle = c; g2.beginPath(); g2.roundRect(x - w / 2, top, Math.max(5, (w * v) / 100), 6, 3); g2.fill(); } };
      if (m.hpv > m.hp) bar(m.hpv, 'rgba(255,255,255,.85)');
      bar(m.hp, m.hp > 55 ? '#4ade80' : m.hp > 25 ? '#ffcc4d' : '#ff5a6e');
    }
    if (m.pid !== ctx.me) D.text(g2, m.name, x, top - 1, 12, `hsl(${hue(m)} 90% 80%)`, z, W.dpr);
  }

  function drawShot(b, now) {
    const g = C.GUNS[b.gun], age = shotAge(b, now), d = Math.min(b.max, C.MUZZLE + (age / 1000) * g.speed);
    if (age < 0 || d < C.MUZZLE) return false;
    const big = b.gun === 'phao', tail = Math.max(C.MUZZLE * 0.7, d - (b.gun === 'ngam' ? 170 : big ? 30 : 44));
    const x = b.x + b.dx * d, y = b.y + b.dy * d, tx = b.x + b.dx * tail, ty = b.y + b.dy * tail;
    // Vệt đạn nhọn dần về đuôi, đầu đạn có quầng sáng.
    const w = big ? 8 : 4, nx = -b.dy * w, ny = b.dx * w;
    g2.fillStyle = `hsl(${b.h} 100% 62% / .42)`; g2.beginPath(); g2.moveTo(tx, ty); g2.lineTo(x + nx, y + ny); g2.lineTo(x - nx, y - ny); g2.fill();
    g2.fillStyle = `hsl(${b.h} 100% 86%)`; g2.beginPath(); g2.moveTo(tx, ty); g2.lineTo(x + nx * 0.5, y + ny * 0.5); g2.lineTo(x - nx * 0.5, y - ny * 0.5); g2.fill();
    D.light(g2, x, y, big ? 28 + Math.sin(now / 30) * 5 : 15, b.h);
    return d >= b.max;
  }

  // Dùng mốc giờ của khung hình (ts) chứ không phải lúc hàm chạy, để bước đi đều theo màn hình.
  function frame(ts) {
    raf = 0;
    if (!W || !root || !root.isConnected || !root.getClientRects().length) { stop(); return; }
    raf = requestAnimationFrame(frame);
    const now = ts, dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
    if (W.phase === 'playing') D.tune(now - lastNow);
    lastNow = now;
    const [w, h, dpr] = D.fit(cv, g2, root);
    W.dpr = dpr;
    // Cùng diện tích nhìn cho mọi cỡ màn hình, để điện thoại không bị thiệt.
    const z = Math.sqrt((w * h) / (1000 * 680));
    if (W.phase === 'playing' && W.synced) {
      W.err.x *= Math.exp(-dt * 9); W.err.y *= Math.exp(-dt * 9);
      D.runClocks(W, now, dt);
      for (const m of W.men.values()) m.pos = m.alive ? posOf(m) : null;
      sendInput(now);
      const me = mine();
      if (me && me.alive) me.pos[2] = input.a;
      drawWorld(w, h, z, now, dt, me);
      if (now - W.boardAt > 200) { W.boardAt = now; drawBoard(); drawHud(now, me); }
    } else drawIdle(w, h, z, now);
  }

  const inField = (x, y) => Math.abs(x) < C.HW - 20 && Math.abs(y) < C.HH - 20;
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
    D.outside(g2, w, h, W.cam, z, D.isNoel(), inField);
    g2.save(); g2.translate(w / 2 + sx, h / 2 + sy); g2.scale(z, z); g2.translate(-W.cam.x, -W.cam.y);
    drawMapImage(D.artScale(z, W.dpr));

    for (const p of W.pads) {
      const med = p.kind === 'mau', y = p.y + Math.sin(now / 350 + p.x) * 3;
      g2.fillStyle = 'rgba(5,8,22,.5)'; g2.strokeStyle = p.kind ? (med ? '#4ade80' : '#ffcc4d') : 'rgba(255,255,255,.16)'; g2.lineWidth = 3;
      g2.beginPath(); g2.ellipse(p.x, p.y + 8, 25, 17, 0, 0, TAU); g2.fill(); g2.stroke();
      if (!p.kind) continue;
      D.light(g2, p.x, p.y + 2, 46 + Math.sin(now / 300 + p.y) * 5, med ? 142 : 45, 0.42);
      D.shadow(g2, p.x, p.y + 10, 17, 7);
      if (med) g2.drawImage(medSprite(), p.x - 17, y - 21, 34, 34); else D.emoji(g2, C.GUNS[p.kind].icon, p.x, y - 4, 27);
    }

    // Đường ngắm mờ cho người cầm súng ngắm hoặc đang kéo cần ngắm.
    if (me && me.alive && (me.gun === 'ngam' || input.aim)) {
      const [x, y, a] = me.pos, r = C.GUNS[me.gun].range, d = C.castWall(x, y, Math.cos(a) * r, Math.sin(a) * r) * r;
      g2.strokeStyle = 'rgba(232,255,107,.28)'; g2.lineWidth = 2; g2.setLineDash([8, 8]);
      g2.beginPath(); g2.moveTo(x + Math.cos(a) * 40, y + Math.sin(a) * 40); g2.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); g2.stroke(); g2.setLineDash([]);
    }

    for (const [id, b] of W.shots) {
      const end = drawShot(b, now);
      if ((end && b.done) || (b.killAt && now > b.killAt) || now - b.at > 4500) {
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
    D.vignette(g2, w, h);

    // Viền đỏ khi trúng đạn, đậm hơn về phía kẻ bắn.
    const hurt = W.hurtAt ? 1 - (now - W.hurtAt) / 450 : 0;
    if (hurt > 0 && W.hurtFrom !== undefined) {
      const x = w / 2 + Math.cos(W.hurtFrom) * w * 0.6, y = h / 2 + Math.sin(W.hurtFrom) * h * 0.6, r = Math.max(w, h) * 0.55;
      const gr = g2.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(255,50,80,${0.55 * hurt})`); gr.addColorStop(1, 'rgba(255,50,80,0)');
      g2.fillStyle = gr; g2.fillRect(0, 0, w, h);
    }
    if (W.note && now - W.note.at < 1300) {
      const t = Math.max(0, (now - W.note.at) / 1300);
      const c = D.label(W.note.text, Math.round(Math.min(32, w / 13)), '#e8ff6b', W.dpr, 800), k = t < 0.12 ? 0.6 + (t / 0.12) * 0.5 : t < 0.2 ? 1.1 - ((t - 0.12) / 0.08) * 0.1 : 1;
      g2.globalAlpha = Math.min(1, (1 - t) * 3); g2.drawImage(c, w / 2 - (c.w * k) / 2, h * 0.27 - (c.h * k) / 2, c.w * k, c.h * k); g2.globalAlpha = 1;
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
      if (f.k === 'dot') { const d = (f.v * f.life * t * (2 - t)) / 2000; D.light(g2, f.x + Math.cos(f.a) * d, f.y + Math.sin(f.a) * d, 13 * (1 - t) + 2, f.h, 1 - t * t); continue; }
      if (f.k === 'num') { g2.globalAlpha = 1 - t * t; D.text(g2, String(f.v), f.x + 22, f.y - t * 28 + 8, 17, f.v >= 60 ? '#ff7a8a' : '#ffe27a', z, W.dpr, t < 0.15 ? 1.5 - t * 3.3 : 1); g2.globalAlpha = 1; continue; }
      if (f.k === 'boom') { D.light(g2, f.x, f.y, f.r * (1.1 + t * 0.6), 28, 1 - t); D.light(g2, f.x, f.y, f.r * 0.7 * (1 - t), 48, 1 - t); }
      g2.globalAlpha = 1 - t; g2.strokeStyle = f.k === 'boom' ? '#ffe2a0' : `hsl(${f.h} 100% 75%)`; g2.lineWidth = 10 * (1 - t) + 1;
      g2.beginPath(); g2.arc(f.x, f.y, f.r * Math.sqrt(t), 0, TAU); g2.stroke();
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
    g2.globalAlpha = 0.6; g2.translate(0, -350); drawMapImage(D.artScale(z, W.dpr)); g2.globalAlpha = 1;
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
    D.put(root, '.rd-feed', W.feed.filter((f) => now - f.at < 5000).map((f) => `<div>${f.html}</div>`).join(''));
    D.put(root, '.rd-score', me ? `Hạ <b>${me.kills}</b> · Bị hạ <b>${me.deaths}</b>` : '');
    const g = me && me.alive ? C.GUNS[me.gun] : null;
    D.put(root, '.sg-gun', g ? `<div class="sg-hp"><i class="${me.hp > 55 ? '' : me.hp > 25 ? 'mid' : 'low'}" style="width:${me.hp}%"></i></div><b>${me.hp}</b><span>${g.icon} ${g.name}</span><b>${me.ammo < 0 ? '∞' : me.ammo}</b>` : '');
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
    D.put(root, '.rd-rank', html);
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
        Object.assign(W, { synced: false, feed: [], fx: [], killer: null, play: null, ct: null, note: null, streak: 0, hurtAt: 0, cam: { x: 0, y: 0 } });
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
