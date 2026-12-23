/* Rắn Đóm: vẽ sân bằng canvas, lái bằng chuột/cảm ứng/phím, gắn ảnh mặt lên đầu rắn. */
(function () {
  const { esc } = window.GameUI;
  const Faces = window.Faces;
  const C = window.RanCore;
  const TAU = Math.PI * 2;
  const HUES = [68, 350, 195, 28, 285, 145, 45, 325, 220, 10, 170, 255];
  const DELAY = [1.4, 6]; // rắn người khác vẽ trễ chừng này nhịp: mạng êm thì ít, mạng chập chờn thì nhiều hơn
  const AHEAD_MAX = 16; // rắn của mình tự bò tiếp tối đa chừng này nhịp khi chờ máy chủ
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const snd = (n) => window.Sound && window.Sound.play(n);
  const nf = (n) => Math.round(n).toLocaleString('vi-VN');

  let W = null;      // thế giới của phòng đang mở
  let ctx = null;    // ngữ cảnh do app.js đưa vào
  let wired = false;
  let root = null, cv = null, g2 = null, raf = 0;
  const input = { a: 0, boost: false, sentA: null, sentB: null, sentAt: 0, seq: 0, log: [], keys: {}, stick: null };

  /* ---------------- Hình vẽ sẵn ---------------- */
  const sprites = {};
  function sprite(key, size, draw) {
    if (!sprites[key]) {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      draw(c.getContext('2d'), size);
      sprites[key] = c;
    }
    return sprites[key];
  }
  // px là cỡ sẽ hiện trên màn hình, để rắn to vẫn nét.
  const bodySprite = (c, alt, px) => sprite(`b${c}${alt}${px > 150 ? 'L' : px > 72 ? 'M' : 'S'}`, px > 150 ? 256 : px > 72 ? 128 : 64, (g, s) => {
    const h = HUES[c], m = s / 2, r = g.createRadialGradient(m * 0.8, m * 0.7, 2, m, m, m);
    r.addColorStop(0, `hsl(${h} 95% ${alt ? 88 : 76}%)`);
    r.addColorStop(0.6, `hsl(${h} 85% ${alt ? 68 : 54}%)`);
    r.addColorStop(1, `hsl(${h} 80% 30%)`);
    g.fillStyle = r; g.beginPath(); g.arc(m, m, m - 1, 0, TAU); g.fill();
  });
  const glowSprite = (c) => sprite(`g${c}`, 64, (g, s) => {
    const h = HUES[c], m = s / 2, r = g.createRadialGradient(m, m, 0, m, m, m);
    r.addColorStop(0, '#fff'); r.addColorStop(0.16, `hsl(${h} 100% 78%)`);
    r.addColorStop(0.4, `hsl(${h} 100% 60% / .35)`); r.addColorStop(1, `hsl(${h} 100% 60% / 0)`);
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  });
  const emojiSprite = (e) => sprite(`e${e}`, 192, (g, s) => {
    g.font = `${s * 0.7}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    g.fillText(e, s / 2, s * 0.54);
  });

  /* ---------------- Ảnh mặt (phần chung ở faces.js) ---------------- */
  const builtin = {}; // mặt có sẵn của rắn hoang, tải một lần
  const faceOf = (s) => (s.pid ? W.faces.get(s.pid) : s.face ? (builtin[s.face] = builtin[s.face] || Faces.round(s.face)) : null);
  const loadFace = (pid, data) => Faces.load(W.faces, pid, data);
  const openFaceBox = () => Faces.openBox(ctx, () => W && W.faces, drawOverlay);

  /* ---------------- Dữ liệu từ máy chủ ---------------- */
  const newWorld = (code) => ({
    code, phase: null, synced: false, syncing: false, t: 0, base: null, left: 0, rtt: 100,
    snakes: new Map(), food: new Map(), faces: new Map(), fly: [], sparks: [], feed: [],
    cam: { x: 0, y: 0, z: 1 }, names: new Map(), play: null, ct: null, jit: 40, err: { x: 0, y: 0 }, deadBy: null, diedAt: 0, boardAt: 0,
  });
  const mine = () => { for (const s of W.snakes.values()) if (s.pid === ctx.me) return s; return null; };

  function sync() {
    if (!W || W.syncing) return;
    const w = W;
    w.syncing = true;
    ctx.socket.emit('liveSync', {}, (r) => {
      w.syncing = false;
      if (w !== W || !r || !r.ok) return;
      for (const [p, d] of Object.entries(r.faces)) if (!W.faces.has(p) || W.faces.get(p).url !== d) loadFace(p, d);
      for (const p of [...W.faces.keys()]) if (!(p in r.faces) && p !== ctx.me) W.faces.delete(p);
      if (r.phase !== 'playing') return drawOverlay();
      W.t = r.t; W.left = r.l; W.base = performance.now() - r.t * C.TICK;
      W.snakes = new Map(r.snakes.map((s) => [s.i, { ...s, f: 0 }]));
      W.food = new Map(r.food.map((f) => [f[0], food(f)]));
      W.synced = true;
      const me = mine();
      W.play = W.ct = null; W.err = { x: 0, y: 0 };
      if (me) { input.a = me.a; input.sentA = null; }
      drawOverlay(); drawBoard();
    });
  }
  const food = (f) => ({ x: f[1], y: f[2], v: f[3], c: f[4], p: (f[0] * 1.7) % TAU });

  function onSnap(m) {
    if (!W || !W.synced || m.t <= W.t) return;
    if (m.t !== W.t + 1) { W.synced = false; return sync(); }
    const me = mine(), before = me && me.alive ? predict(me) : null;
    W.t = m.t; W.left = m.l;
    const off = performance.now() - m.t * C.TICK;
    W.base += (off - W.base) * (off < W.base ? 0.25 : 0.04);
    W.jit = Math.max(off - W.base, W.jit * 0.995); // gói tin hay tới muộn bao nhiêu ms
    for (const d of m.fresh || []) if (!W.snakes.has(d.i)) W.snakes.set(d.i, { ...d, kills: 0, best: 0, alive: false, trail: [], f: 0 });
    for (const [i, x, y, a, mass] of m.born || []) {
      const s = W.snakes.get(i);
      if (!s) continue;
      s.alive = true; s.x = x; s.y = y; s.a = a; s.m = s.vm = mass; s.va = a; s.vt = null; s.trail = [];
      for (let k = Math.ceil(C.bodyLen(mass) / 8); k >= 0; k--) s.trail.push(x - Math.cos(a) * k * 8, y - Math.sin(a) * k * 8);
      if (s.pid === ctx.me) { W.deadBy = null; W.err = { x: 0, y: 0 }; input.a = a; input.sentA = null; input.log = []; drawOverlay(); snd('turn'); }
    }
    for (const [i, x, y, a, mass, f, ack] of m.s) {
      const s = W.snakes.get(i);
      if (!s) continue;
      s.x = x; s.y = y; s.a = a; s.m = mass; s.f = f; s.ack = ack || 0; s.best = Math.max(s.best, mass);
      C.pushTrail(s.trail, x, y, C.bodyLen(mass) + 260);
    }
    for (const f of m.add || []) W.food.set(f[0], food(f));
    const del = m.del || [];
    for (let k = 0; k < del.length; k += 2) {
      const f = W.food.get(del[k]), s = W.snakes.get(del[k + 1]);
      W.food.delete(del[k]);
      if (f && s && !(f.hid && s === me)) ate(f, s);
    }
    for (const [i, by] of m.dead || []) died(W.snakes.get(i), W.snakes.get(by));
    // Dự đoán của mình lệch với máy chủ thì trôi về từ từ, không giật.
    if (before && me.alive) {
      const after = predict(me);
      W.err.x += before.x - after.x; W.err.y += before.y - after.y;
      if (Math.hypot(W.err.x, W.err.y) > 160) { W.err = { x: 0, y: 0 }; me.vt = null; }
    }
  }

  function ate(f, s) {
    const at = performance.now();
    W.fly.push({ ...f, s, at });
    if (s.pid === ctx.me && at - (W.ateAt || 0) > 140) { W.ateAt = at; snd('click'); }
  }

  function died(s, by) {
    if (!s) return;
    s.alive = false;
    if (by) by.kills += 1;
    if (!reduce) for (let k = 0; k < 22; k++) W.sparks.push({ x: s.x, y: s.y, a: Math.random() * TAU, v: 60 + Math.random() * 220, c: s.color, at: performance.now() });
    s.trail = [];
    if (s.pid || (by && by.pid)) {
      W.feed.push({ at: performance.now(), html: by ? `<b>${esc(by.name)}</b> hạ <b>${esc(s.name)}</b>` : `<b>${esc(s.name)}</b> tông mép sân` });
      W.feed = W.feed.slice(-4);
    }
    if (s.pid === ctx.me) { W.deadBy = by || 'wall'; W.diedAt = performance.now(); input.boost = false; snd('error'); drawOverlay(); }
    else if (by && by.pid === ctx.me) snd('capture');
  }

  function wire() {
    if (wired) return;
    wired = true;
    ctx.socket.on('ran', onSnap);
    ctx.socket.on('face', ({ pid, data }) => { if (W && pid !== ctx.me) { loadFace(pid, data); drawOverlay(); } });
    ctx.socket.on('disconnect', () => { if (W) { W.synced = false; W.rejoin = true; } });
    const typing = (e) => /INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName);
    window.addEventListener('keydown', (e) => {
      if (!playingNow() || typing(e)) return;
      if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Space', 'ArrowUp', 'KeyW'].includes(e.code)) { input.keys[e.code] = true; e.preventDefault(); }
    });
    window.addEventListener('keyup', (e) => { delete input.keys[e.code]; });
    window.addEventListener('blur', () => { input.keys = {}; input.boost = false; });
  }
  const playingNow = () => { const s = W && W.synced && W.phase === 'playing' && root && root.isConnected && mine(); return !!(s && s.alive); };

  /* ---------------- Điều khiển ---------------- */
  function bindInput() {
    // Chuột: rắn bò về phía con trỏ, giữ chuột để tăng tốc. Cảm ứng: kéo ngón tay như cần gạt.
    cv.onpointerdown = (e) => {
      if (e.pointerType === 'mouse') { input.boost = true; aim(e); return; }
      e.preventDefault();
      if (input.stick) { input.boost = true; input.second = e.pointerId; return; }
      const r = cv.getBoundingClientRect();
      input.stick = { id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top, dx: 0, dy: 0 };
    };
    cv.onpointermove = (e) => {
      if (e.pointerType === 'mouse') return aim(e);
      const s = input.stick;
      if (!s || s.id !== e.pointerId) return;
      const r = cv.getBoundingClientRect();
      s.dx = e.clientX - r.left - s.x; s.dy = e.clientY - r.top - s.y;
      const d = Math.hypot(s.dx, s.dy);
      if (d > 8) input.a = Math.atan2(s.dy, s.dx);
      if (d > 60) { s.x += s.dx * (1 - 60 / d); s.y += s.dy * (1 - 60 / d); s.dx *= 60 / d; s.dy *= 60 / d; }
    };
    const up = (e) => {
      if (e.pointerType === 'mouse') { input.boost = false; return; }
      if (input.second === e.pointerId) { input.boost = false; input.second = null; }
      if (input.stick && input.stick.id === e.pointerId) input.stick = null;
    };
    cv.onpointerup = up; cv.onpointercancel = up; cv.onpointerleave = (e) => { if (e.pointerType === 'mouse') input.boost = false; };
    cv.oncontextmenu = (e) => e.preventDefault();
    const b = root.querySelector('.rd-boost');
    b.onpointerdown = (e) => { e.preventDefault(); input.boost = true; b.setPointerCapture(e.pointerId); };
    b.onpointerup = b.onpointercancel = () => { input.boost = false; };
    b.oncontextmenu = (e) => e.preventDefault();
  }
  function aim(e) {
    const r = cv.getBoundingClientRect();
    const dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2;
    if (Math.hypot(dx, dy) > 6) input.a = Math.atan2(dy, dx);
  }
  function sendInput(dt) {
    const now = performance.now(), k = input.keys, me = mine();
    if (!me || !me.alive) return;
    const lr = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
    if (lr) input.a = C.wrap(input.a + lr * 4.2 * dt);
    const boost = !!(input.boost || k.Space || k.ArrowUp || k.KeyW);
    if (now - input.sentAt < C.TICK) return;
    if (input.sentA !== null && Math.abs(C.wrap(input.a - input.sentA)) < 0.01 && boost === input.sentB && now - input.sentAt < 1000) return;
    input.sentA = input.a; input.sentB = boost; input.sentAt = now;
    // Lệnh gửi lúc này tới máy chủ kịp cho nhịp thứ k.
    input.log.push({ n: ++input.seq, k: Math.ceil(W.ct === null ? W.t : W.ct), a: input.a, b: boost });
    if (input.log.length > 40) input.log.shift();
    const w = W;
    ctx.socket.emit('steer', { a: Math.round(input.a * 1000) / 1000, b: boost, n: input.seq }, () => { w.rtt += (performance.now() - now - w.rtt) * 0.15; });
  }

  // Hai đồng hồ tính bằng nhịp máy chủ: play cho rắn người khác (trễ một chút), ct cho rắn mình (đi trước một vòng mạng).
  // Mạng nhanh chậm thì chỉ chạy lẹ hoặc chậm hơn chút xíu để bắt kịp, không nhảy cóc.
  function runClocks(now, dt) {
    const at = (now - W.base) / C.TICK;
    const delay = Math.min(DELAY[1], Math.max(DELAY[0], 1.1 + W.jit / C.TICK));
    const go = (cur, want) => {
      if (cur === null || Math.abs(want - cur) > 8) return want;
      const step = dt * 1000 / C.TICK;
      return cur + step * (1 + Math.max(-0.12, Math.min(0.12, (want - cur - step) * 0.12)));
    };
    W.play = go(W.play, at - delay);
    W.ct = go(W.ct, at + W.rtt / C.TICK);
  }

  // Rắn của mình: từ vị trí máy chủ gửi, chạy lại đúng từng nhịp với các lệnh lái chưa kịp phản hồi.
  function predict(s) {
    const p = { x: s.x, y: s.y, a: s.a, m: s.m, pts: [] };
    const end = Math.min(W.ct === null ? W.t : W.ct, W.t + AHEAD_MAX), ack = s.ack || 0;
    for (let k = W.t + 1; k - 1 < end; k++) {
      let cmd = null;
      for (const c of input.log) if (c.n <= ack || c.k <= k) cmd = c;
      C.step(p, cmd ? cmd.a : s.a, cmd ? cmd.b : !!(s.f & 1), Math.min(1, end - k + 1));
      p.pts.push(p.x, p.y);
    }
    return p;
  }

  /* ---------------- Vẽ ---------------- */
  const turnTo = (s, a, k) => { s.va = s.va === undefined ? a : C.wrap(s.va + C.wrap(a - s.va) * k); };

  // Trả về đường thân từ đầu xuống đuôi: mảng phẳng đã chia đều.
  function pathOf(s, dt) {
    s.vm = s.vm === undefined ? s.m : s.vm + (s.m - s.vm) * (1 - Math.exp(-dt * 8)); // ăn thì lớn dần, không phình cái một
    let x, y, t, i; // đầu ở (x, y), thân là các điểm của t từ i trở về trước
    if (s.pid === ctx.me) {
      const p = predict(s);
      x = p.x + W.err.x; y = p.y + W.err.y;
      turnTo(s, p.a, 1 - Math.exp(-dt * 30));
      // Thân bò đúng theo vệt đầu đã vẽ, nên máy chủ chỉnh lại vị trí thì thân không rung.
      t = s.vt;
      if (!t || Math.hypot(x - t[t.length - 2], y - t[t.length - 1]) > 90) t = s.vt = s.trail.concat(p.pts);
      else if (Math.hypot(x - t[t.length - 2], y - t[t.length - 1]) > 4) C.pushTrail(t, x, y, C.bodyLen(s.vm) + 60);
      i = t.length - 2;
    } else {
      t = s.trail;
      const last = t.length / 2 - 1, at = last - (W.t - W.play);
      const lo = Math.max(0, Math.min(last, Math.floor(at)));
      i = lo * 2; x = t[i]; y = t[i + 1];
      let a = s.a;
      if (lo < last) {
        const f = Math.max(0, at - lo), dx = t[i + 2] - x, dy = t[i + 3] - y;
        x += dx * f; y += dy * f;
        if (dx || dy) a = Math.atan2(dy, dx);
      } else {
        // Gói tin tới muộn: cho bò thẳng tiếp vài nhịp thay vì đứng khựng.
        const d = Math.min(3, Math.max(0, at - last)) * C.DT * (s.f & 1 ? C.BOOST : C.SPEED);
        x += Math.cos(s.a) * d; y += Math.sin(s.a) * d;
      }
      turnTo(s, a, 1 - Math.exp(-dt * 20));
    }
    const gap = C.radius(s.vm) * 0.5, max = C.bodyLen(s.vm), out = [x, y];
    let total = 0, need = gap;
    while (i >= 0 && total + gap <= max) {
      const nx = t[i], ny = t[i + 1], d = Math.hypot(nx - x, ny - y);
      if (d < need) { need -= d; x = nx; y = ny; i -= 2; continue; }
      x += (nx - x) * (need / d); y += (ny - y) * (need / d);
      total += gap; need = gap;
      out.push(x, y);
    }
    out.rest = Math.min(1, (max - total) / gap); // phần lẻ ở đuôi, để đuôi dài ra từ từ
    return out;
  }

  function drawSnake(s, path, now, seen) {
    const r = C.radius(s.vm || s.m), n = path.length / 2, boost = s.f & 1, px = r * 2 * W.scale;
    g2.globalAlpha = s.f & 2 ? 0.55 + 0.3 * Math.sin(now / 90) : 1;
    if (boost) {
      g2.globalCompositeOperation = 'lighter';
      const gl = glowSprite(s.color);
      for (let k = n - 1; k >= 0; k--) if (k % 3 === 0 && seen(path[k * 2], path[k * 2 + 1])) g2.drawImage(gl, path[k * 2] - r * 2.4, path[k * 2 + 1] - r * 2.4, r * 4.8, r * 4.8);
      g2.globalCompositeOperation = 'source-over';
    }
    const a = bodySprite(s.color, 0, px), b = bodySprite(s.color, 1, px), rest = path.rest || 0;
    for (let k = n - 1; k >= 0; k--) {
      if (!seen(path[k * 2], path[k * 2 + 1])) continue;
      const q = r * Math.min(1, 0.25 + (n - 1 - k + rest) / 9); // đuôi thon lại
      g2.drawImage(k % 8 < 3 ? b : a, path[k * 2] - q, path[k * 2 + 1] - q, q * 2, q * 2);
    }
    // Đốm sáng ở đuôi, đúng kiểu đom đóm.
    const gl = glowSprite(0), tr = r * (1.6 + 0.5 * Math.sin(now / 260 + s.i));
    g2.globalCompositeOperation = 'lighter';
    g2.drawImage(gl, path[(n - 1) * 2] - tr, path[(n - 1) * 2 + 1] - tr, tr * 2, tr * 2);
    g2.globalCompositeOperation = 'source-over';
    if (seen(path[0], path[1])) drawHead(s, path[0], path[1], r);
    g2.globalAlpha = 1;
  }

  function drawHead(s, x, y, r) {
    const a = s.va || 0, hue = HUES[s.color], dx = Math.cos(a), dy = Math.sin(a);
    const face = faceOf(s);
    const member = s.pid && ctx.member(s.pid);
    const big = r * (s.pid || face ? 1.75 : 1.25);
    // Hai râu chỉ hướng đang bò.
    g2.strokeStyle = `hsl(${hue} 80% 45%)`; g2.lineWidth = r * 0.16; g2.lineCap = 'round';
    for (const k of [-0.42, 0.42]) {
      const bx = x + Math.cos(a + k) * big * 0.9, by = y + Math.sin(a + k) * big * 0.9;
      const tx = x + Math.cos(a + k * 0.9) * big * 1.5, ty = y + Math.sin(a + k * 0.9) * big * 1.5;
      g2.beginPath(); g2.moveTo(bx, by); g2.lineTo(tx, ty); g2.stroke();
      g2.fillStyle = `hsl(${hue} 100% 80%)`; g2.beginPath(); g2.arc(tx, ty, r * 0.19, 0, TAU); g2.fill();
    }
    g2.drawImage(bodySprite(s.color, 0, big * 2 * W.scale), x - big, y - big, big * 2, big * 2);
    if (face && face.round) {
      // Mặt luôn đứng thẳng cho dễ nhận ra, chỉ nghiêng nhẹ theo hướng rẽ.
      g2.save(); g2.translate(x, y); g2.rotate(dy * 0.22 * (dx < 0 ? -1 : 1));
      const q = big * 0.9;
      g2.drawImage(face.round, -q, -q, q * 2, q * 2);
      g2.restore();
    } else if (member) {
      const q = big * 0.9;
      g2.drawImage(emojiSprite(member.avatar || '✨'), x - q, y - q, q * 2, q * 2);
    } else {
      for (const k of [-1, 1]) {
        const ex = x + dx * big * 0.35 - dy * k * big * 0.42, ey = y + dy * big * 0.35 + dx * k * big * 0.42;
        g2.fillStyle = '#fff'; g2.beginPath(); g2.arc(ex, ey, big * 0.33, 0, TAU); g2.fill();
        g2.fillStyle = '#141414'; g2.beginPath(); g2.arc(ex + dx * big * 0.12, ey + dy * big * 0.12, big * 0.17, 0, TAU); g2.fill();
      }
    }
  }

  // Tên vẽ sẵn một lần rồi dán lại, vì viết chữ có viền lên canvas mỗi khung hình rất tốn máy.
  function nameTag(s) {
    const own = s.pid === ctx.me, d = W.dpr, key = `${s.name}|${own}|${d}|${document.fonts ? document.fonts.status : ''}`;
    let c = W.names.get(key);
    if (!c) {
      c = document.createElement('canvas');
      const g = c.getContext('2d'), font = '700 13px "Be Vietnam Pro", system-ui, sans-serif';
      g.font = font;
      c.w = Math.ceil(g.measureText(s.name).width) + 8; c.h = 22;
      c.width = Math.ceil(c.w * d); c.height = Math.ceil(c.h * d);
      g.scale(d, d); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = 3; g.strokeStyle = 'rgba(5,8,22,.8)'; g.strokeText(s.name, c.w / 2, c.h / 2);
      g.fillStyle = own ? '#e8ff6b' : '#f5f1e6'; g.fillText(s.name, c.w / 2, c.h / 2);
      W.names.set(key, c);
    }
    return c;
  }
  function drawName(s, x, y, z) {
    const c = nameTag(s);
    g2.drawImage(c, x - c.w / 2 / z, y + C.radius(s.vm) * 1.75 + 1 / z, c.w / z, c.h / z);
  }

  // Máy yếu vẽ không kịp thì giảm độ nét một nấc; giảm mà không nhanh hơn (máy khóa 30 hình/giây) thì trả lại như cũ.
  const perf = { q: 1, n: 0, ms: 0, last: 0, done: false };
  function tune(ms) {
    if (perf.done || ms > 100) return;
    perf.ms += ms;
    if (++perf.n < 90) return;
    const avg = perf.ms / perf.n;
    perf.n = perf.ms = 0;
    if (perf.last && avg > perf.last * 0.88) { perf.q /= 0.75; perf.done = true; return; }
    if (avg < 21) { perf.last = 0; return; }
    if (Math.min(window.devicePixelRatio || 1, 2) * perf.q * 0.75 < 0.75) { perf.done = true; return; }
    perf.last = avg; perf.q *= 0.75;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * perf.q, w = root.clientWidth, h = root.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    g2.setTransform(dpr, 0, 0, dpr, 0, 0);
    W.dpr = W.scale = dpr;
    return [w, h];
  }

  let lastNow = 0;
  // Dùng mốc giờ của khung hình (ts) chứ không phải lúc hàm chạy, để bước đi đều theo màn hình.
  function frame(ts) {
    raf = 0;
    if (!W || !root || !root.isConnected || !root.getClientRects().length) { stop(); return; }
    raf = requestAnimationFrame(frame);
    const now = ts, dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
    if (W.phase === 'playing') tune(now - lastNow);
    lastNow = now;
    const [w, h] = resize();
    g2.fillStyle = '#0a1030'; g2.fillRect(0, 0, w, h);
    if (W.phase === 'playing' && W.synced) { runClocks(now, dt); sendInput(dt); drawWorld(w, h, now, dt); drawHud(now); }
    else drawIdle(w, h, now);
  }

  function drawGrid(w, h, cam) {
    // Chấm sáng thưa để thấy mình đang di chuyển.
    const st = 70, x0 = cam.x - w / 2 / cam.z, y0 = cam.y - h / 2 / cam.z, x1 = cam.x + w / 2 / cam.z, y1 = cam.y + h / 2 / cam.z;
    g2.fillStyle = 'rgba(150,170,255,.17)';
    for (let y = Math.floor(y0 / st) * st; y < y1 + st; y += st) {
      const o = (Math.round(y / st) & 1) * st / 2;
      for (let x = Math.floor(x0 / st) * st + o; x < x1 + st; x += st) g2.fillRect(x - 2, y - 2, 4, 4);
    }
  }

  function drawWorld(w, h, now, dt) {
    const me = mine();
    W.err.x *= Math.exp(-dt * 9); W.err.y *= Math.exp(-dt * 9);
    const list = [...W.snakes.values()].filter((s) => s.alive && s.trail.length > 3);
    for (const s of list) s.path = pathOf(s, dt);
    // Camera: theo mình; chết thì nhìn con hạ mình; người xem thì theo con dài nhất.
    const cam = W.cam;
    let who = me && me.alive ? me : null;
    if (!who && W.deadBy && W.deadBy !== 'wall' && W.deadBy.alive) who = W.deadBy;
    if (!who && !me) who = list.reduce((a, b) => (!a || b.m > a.m ? b : a), null);
    if (who && who.path) {
      const jump = who === me && W.camOn === who ? 1 : 1 - Math.exp(-dt * 6);
      cam.x += (who.path[0] - cam.x) * jump; cam.y += (who.path[1] - cam.y) * jump;
      if (Math.hypot(who.path[0] - cam.x, who.path[1] - cam.y) < 12 || (who === me && W.camOn === undefined)) { W.camOn = who; if (who === me) { cam.x = who.path[0]; cam.y = who.path[1]; } }
    }
    if (!who || W.camOn !== who) W.camOn = null;
    const want = Math.max(w / 1000, h / 760) * (1 - Math.min(0.32, ((who ? who.vm : 20) - 20) / 1400));
    cam.z += (want - cam.z) * (1 - Math.exp(-dt * 2.5));
    W.scale = W.dpr * cam.z;
    const z = cam.z, hw = w / 2 / z + 60, hh = h / 2 / z + 60;
    const seen = (x, y, pad = 0) => Math.abs(x - cam.x) < hw + pad && Math.abs(y - cam.y) < hh + pad;
    g2.save();
    g2.translate(w / 2, h / 2); g2.scale(z, z); g2.translate(-cam.x, -cam.y);
    drawGrid(w, h, cam);

    g2.globalCompositeOperation = 'lighter';
    // Đốm mình vừa chạm thì ăn luôn trên màn hình; quá lâu máy chủ không xác nhận thì hiện lại.
    const reach = me && me.alive && me.path ? C.radius(me.m) * 1.5 + 4 : 0;
    for (const f of W.food.values()) {
      if (!seen(f.x, f.y)) continue;
      if (f.hid && now - f.hid < 900) continue;
      if (reach && Math.hypot(f.x - me.path[0], f.y - me.path[1]) < reach) { f.hid = now; ate(f, me); continue; }
      const r = (9 + Math.min(16, f.v * 2.2)) * (1 + 0.18 * Math.sin(now / 300 + f.p));
      g2.drawImage(glowSprite(f.c), f.x - r, f.y - r, r * 2, r * 2);
    }
    W.fly = W.fly.filter((f) => now - f.at < 160 && f.s.alive && f.s.path);
    for (const f of W.fly) {
      const k = Math.max(0, now - f.at) / 160, x = f.x + (f.s.path[0] - f.x) * k, y = f.y + (f.s.path[1] - f.y) * k, r = 12 * (1 - k * 0.6);
      g2.drawImage(glowSprite(f.c), x - r, y - r, r * 2, r * 2);
    }
    g2.globalCompositeOperation = 'source-over';

    list.sort((a, b) => a.m - b.m || a.i - b.i);
    const vis = list.filter((s) => { for (let i = 0; i < s.path.length; i += 8) if (seen(s.path[i], s.path[i + 1])) return true; return false; });
    for (const s of vis) drawSnake(s, s.path, now, seen);
    for (const s of vis) drawName(s, s.path[0], s.path[1], z);

    g2.globalCompositeOperation = 'lighter';
    W.sparks = W.sparks.filter((p) => now - p.at < 700);
    for (const p of W.sparks) {
      const k = Math.max(0, now - p.at) / 700, d = p.v * k * (2 - k) * 0.6, r = 16 * (1 - k);
      g2.drawImage(glowSprite(p.c), p.x + Math.cos(p.a) * d - r, p.y + Math.sin(p.a) * d - r, r * 2, r * 2);
    }
    g2.globalCompositeOperation = 'source-over';

    // Mép sân: chạm vào là tắt đèn.
    g2.beginPath(); g2.arc(0, 0, C.WORLD + 2000, 0, TAU); g2.arc(0, 0, C.WORLD, 0, TAU, true);
    g2.fillStyle = 'rgba(120,10,35,.55)'; g2.fill();
    g2.beginPath(); g2.arc(0, 0, C.WORLD, 0, TAU); g2.strokeStyle = '#ff5a6e'; g2.lineWidth = 7; g2.stroke();
    g2.restore();

    drawMap(w, h, list, me);
    if (input.stick && me && me.alive) {
      const s = input.stick;
      g2.strokeStyle = 'rgba(255,255,255,.35)'; g2.lineWidth = 2; g2.beginPath(); g2.arc(s.x, s.y, 60, 0, TAU); g2.stroke();
      g2.fillStyle = 'rgba(232,255,107,.55)'; g2.beginPath(); g2.arc(s.x + s.dx, s.y + s.dy, 24, 0, TAU); g2.fill();
    }
  }

  function drawMap(w, h, list, me) {
    const r = w < 600 ? 38 : 54, x = r + 12, y = h - r - 12, k = r / C.WORLD;
    g2.fillStyle = 'rgba(8,12,34,.7)'; g2.strokeStyle = 'rgba(255,255,255,.25)'; g2.lineWidth = 1.5;
    g2.beginPath(); g2.arc(x, y, r, 0, TAU); g2.fill(); g2.stroke();
    for (const s of list) {
      const own = s === me;
      g2.fillStyle = own ? '#e8ff6b' : s.pid ? '#ffcc4d' : 'rgba(255,255,255,.45)';
      g2.beginPath(); g2.arc(x + s.path[0] * k, y + s.path[1] * k, own ? 4 : s.pid ? 3 : 2, 0, TAU); g2.fill();
    }
  }

  // Màn chờ: con rắn mang mặt mình uốn lượn cho xem trước.
  function drawIdle(w, h, now) {
    const cam = { x: 0, y: 0, z: 1 };
    g2.save(); g2.translate(w / 2, h / 2); drawGrid(w, h, cam);
    if (W.phase !== 'ended') {
      const t = reduce ? 0 : now / 1000, r = C.radius(150), path = [], ax = Math.min(w * 0.34, 260);
      const at = (u) => [Math.sin(u * 0.7) * ax, -h * 0.29 + Math.sin(u * 1.4) * h * 0.1];
      for (let k = 0, u = t, [px, py] = at(u); k < 34; u -= 0.004) {
        const [x, y] = at(u);
        if (!k || Math.hypot(x - px, y - py) >= r * 0.5) { path.push(x, y); px = x; py = y; k++; }
      }
      const s = { i: 0, pid: ctx.me, color: 0, m: 150, f: 0 };
      s.va = Math.atan2(path[1] - path[3], path[0] - path[2]);
      drawSnake(s, path, now, () => true);
    }
    g2.restore();
  }

  /* ---------------- Bảng điểm, lớp phủ ---------------- */
  function drawHud(now) {
    if (now - W.boardAt < 250) return;
    W.boardAt = now;
    drawBoard();
    const sec = Math.max(0, Math.ceil((W.left - 0) / 1000));
    const t = root.querySelector('.rd-time');
    t.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    t.classList.toggle('hot', sec <= 10);
    put('.rd-feed', W.feed.filter((f) => now - f.at < 5000).map((f) => `<div>${f.html}</div>`).join(''));
    const cd = root.querySelector('.rd-cd');
    if (cd) cd.textContent = Math.max(1, Math.ceil(3 - (now - W.diedAt) / 1000));
  }
  // Chỉ đụng tới trang khi chữ thật sự đổi.
  function put(sel, html) { const el = root.querySelector(sel); if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; } }
  function drawBoard() {
    const all = [...W.snakes.values()].filter((s) => s.alive).sort((a, b) => b.m - a.m);
    const me = mine(), top = all.slice(0, root.clientWidth < 600 ? 4 : 7);
    const row = (s, k) => `<li class="${s === me ? 'me' : ''} ${s.pid ? '' : 'wild'}"><i style="background:hsl(${HUES[s.color]} 85% 60%)"></i><span>${k + 1}. ${esc(s.name)}</span><b>${nf(s.m)}</b></li>`;
    let html = top.map(row).join('');
    const at = all.indexOf(me);
    if (at >= top.length) html += row(me, at);
    put('.rd-rank', html);
    put('.rd-score', me ? `Dài <b>${nf(me.alive ? me.m : 0)}</b> · Cao nhất <b>${nf(me.best)}</b> · Hạ <b>${me.kills}</b>` : '');
  }

  const faceTag = (row) => {
    const { pid, color } = row, f = faceOf(row), m = ctx.member(pid);
    return `<span class="rd-av" style="border-color:hsl(${HUES[color || 0]} 85% 60%)">${f ? `<img src="${esc(f.url)}" alt="">` : esc(pid ? (m && m.avatar) || '✨' : '🐍')}</span>`;
  };
  const faceBtn = (cls = 'gold') => `<button class="btn ${cls}" data-r="face">${W.faces.has(ctx.me) ? 'Đổi ảnh mặt' : 'Gắn mặt mình lên rắn'}</button>`;

  function drawOverlay() {
    if (!W || !root) return;
    const el = root.querySelector('.rd-over'), g = W.view;
    let cls = 'rd-over', html = '';
    if (W.phase === 'waiting') {
      cls += ' low';
      html = `<div class="rd-card"><h3>🐍 Rắn Đóm</h3>
        <p>${isTouch ? 'Kéo ngón tay trên sân để lái, giữ nút ⚡ để tăng tốc.' : 'Rắn bò theo con trỏ chuột, giữ chuột hoặc phím cách để tăng tốc.'}
        Ăn đốm sáng cho dài ra. Đâm đầu vào thân rắn khác hoặc mép sân là tắt đèn, 3 giây sau sống lại.</p>
        <p class="muted">Mỗi người góp ${g.entry} xu. Hết ${Math.round(g.roundMs / 60000)} phút, ai từng dài nhất ăn cả hũ.</p>${faceBtn()}</div>`;
    } else if (W.phase === 'ended' && g.result) {
      html = `<div class="rd-card"><h3>Hết giờ!</h3><ol class="rd-final">${g.result.rows.slice(0, 10).map((r, k) => `
        <li class="${r.pid === ctx.me ? 'me' : ''}"><em>${g.result.winners.includes(r.pid) ? '🏆' : k + 1}</em>${faceTag(r)}<span>${esc(r.name)}${r.pid ? '' : ' <small>rắn hoang</small>'}</span><small>hạ ${r.kills}</small><b>${nf(r.best)}</b></li>`).join('')}</ol>${faceBtn('ghost')}</div>`;
    } else if (W.phase === 'playing' && W.synced) {
      const me = mine();
      if (!me) { cls += ' bar'; html = `<div class="rd-card row"><span>Bạn đang xem</span><button class="btn gold small" data-r="enter">Vào chơi (${g.entry} xu)</button></div>`; }
      else if (!me.alive) { cls += ' pass'; html = `<div class="rd-card"><h3>Tắt đèn rồi 😭</h3><p>${W.deadBy && W.deadBy !== 'wall' ? `<b>${esc(W.deadBy.name)}</b> hạ bạn` : 'Bạn tông mép sân'}. Sáng lại sau <b class="rd-cd">3</b> giây.</p></div>`; }
    } else if (W.phase === 'playing') html = '<div class="rd-card"><p>Đang vào sân…</p></div>';
    el.className = cls + (html ? '' : ' hidden');
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    root.classList.toggle('rd-live', W.phase === 'playing');
    root.classList.toggle('steering', !!(mine() && W.phase === 'playing'));
  }

  function setFull(on) {
    document.body.classList.toggle('rd-full', on);
    const b = root && root.querySelector('[data-r=full]');
    if (b) { b.textContent = on ? '✕' : '⛶'; b.setAttribute('aria-label', on ? 'Thu nhỏ' : 'Toàn màn hình'); }
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0; W = null; input.stick = null; input.boost = false;
    document.body.classList.remove('rd-full');
    document.querySelector('.rd-modal')?.remove();
  }

  function build(area) {
    area.innerHTML = `<div class="rd-root"><canvas></canvas>
      <div class="rd-top"><div class="rd-score"></div><div class="rd-time"></div></div>
      <ol class="rd-rank"></ol><div class="rd-feed"></div>
      <div class="rd-tools"><button data-r="face" aria-label="Đổi ảnh mặt">🙂</button><button data-r="full" aria-label="Toàn màn hình">⛶</button></div>
      <button class="rd-boost" aria-label="Tăng tốc">⚡</button>
      <div class="rd-over hidden"></div></div>`;
    area.onclick = null;
    root = area.firstElementChild;
    cv = root.querySelector('canvas'); g2 = cv.getContext('2d', { alpha: false });
    root.onclick = (e) => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      if (b.dataset.r === 'face') openFaceBox();
      else if (b.dataset.r === 'full') setFull(!document.body.classList.contains('rd-full'));
      else if (b.dataset.r === 'enter') ctx.act({ type: 'enter' }, () => { if (isTouch) setFull(true); });
      b.blur();
    };
    bindInput();
  }

  // app.js gọi hàm này mỗi khi trạng thái phòng đổi; hình ảnh thì tự chạy bằng frame().
  function ran(area, g, c) {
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
        W.synced = false; W.feed = []; W.sparks = []; W.fly = []; W.deadBy = null; W.camOn = undefined; W.t = 0;
        if (isTouch && g.players.includes(c.me)) setFull(true);
      }
      if (!W.synced) sync();
      c.status(g.players.includes(c.me) ? `Hũ <b>${g.pot} xu</b> · ai dài nhất thì ăn` : `Đang xem · hũ <b>${g.pot} xu</b>`);
    } else {
      if (was === 'playing') setFull(false);
      c.status(g.phase === 'ended' ? 'Chủ phòng bấm <b>Ván mới</b> để chơi tiếp.' : c.isHost ? 'Gắn mặt xong thì bấm <b>Bắt đầu</b>. Thiếu người đã có rắn hoang.' : 'Chờ chủ phòng bấm <b>Bắt đầu</b>.');
    }
    drawOverlay();
    if (!raf) { lastNow = performance.now(); raf = requestAnimationFrame(frame); }
  }

  Object.assign(window.GameUI, { ran });
})();
