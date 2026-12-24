/* Khung giao diện chung cho các trò hỗn chiến (Húc Đóm, Đặt Bom Đóm, Võ Đài Đóm): đồng bộ với máy chủ, dự đoán đường đi của mình,
   cần gạt cảm ứng, camera, bảng điểm, lớp phủ. Mỗi trò đưa vào phần riêng qua spec, xem games7.js và games8.js.
   Trò có nhiều nút, tự vẽ sân và thẻ riêng (keys, buttons, scene, card) thì xem games9.js. */
(function () {
  const { esc } = window.GameUI;
  const Faces = window.Faces, D = window.LiveDraw;
  const TAU = Math.PI * 2, TICK = 50, STICK = 52;
  const HUES = [68, 350, 195, 28, 285, 145, 325, 45, 220, 170];
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  const reduce = D.reduce;
  const snd = (n) => window.Sound && window.Sound.play(n);
  const hue = (m) => HUES[m.i % HUES.length];

  function make(spec) {
    let W = null, ctx = null, wired = false, root = null, cv = null, g2 = null, raf = 0, lastNow = 0;
    const input = { keys: {}, stick: null, tap: false, sent: null, sentAt: 0, log: [] };

    const newWorld = (code) => ({
      code, phase: null, synced: false, syncing: false, t: 0, base: 0, left: 0, ...D.clocks(), rttNew: 100, dpr: 1,
      men: new Map(), faces: new Map(), fx: [], feed: [], cam: { x: 0, y: 0 }, err: { x: 0, y: 0 }, shake: 0,
      killer: null, diedAt: 0, boardAt: 0, streak: 0, streakAt: 0, note: null, readyAt: 0,
    });
    const mine = () => { for (const m of W.men.values()) if (m.pid === ctx.me) return m; return null; };

    // Công cụ đưa cho phần riêng của từng trò.
    const kit = {
      esc, hue, snd, reduce, isTouch, TAU, HUES,
      get W() { return W; }, get g() { return g2; }, get ctx() { return ctx; }, mine,
      near: (x, y) => Math.abs(x - W.cam.x) < 650 && Math.abs(y - W.cam.y) < 560,
      shake: (v) => { if (!reduce) W.shake = Math.max(W.shake, v); },
      sparks(x, y, n, v, h) {
        if (reduce) return;
        const at = performance.now();
        for (let k = 0; k < n; k++) W.fx.push({ k: 'dot', x, y, a: Math.random() * TAU, v: v * (0.3 + Math.random()), h: h === null ? Math.random() * 360 : h, at, life: 300 + Math.random() * 400 });
      },
      ring: (x, y, r, h, life = 450) => W.fx.push({ k: 'ring', x, y, r, h, at: performance.now(), life }),
      text: (x, y, v, h = 60) => W.fx.push({ k: 'text', x, y, v, h, at: performance.now(), life: 900 }),
      fx: drawFx, get root() { return root; },
      resync() { W.synced = false; sync(); }, overlay: drawOverlay,
      man: drawMan, emoji: (e, x, y, size) => D.emoji(g2, e, x, y, size), light: (x, y, r, h, a) => D.light(g2, x, y, r, h, a), shadow: (x, y, rx, ry) => D.shadow(g2, x, y, rx, ry),
      get art() { return D.artScale(W.zoom || 1, W.dpr); }, // độ nét cho ảnh sân vẽ sẵn
    };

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
        W.t = r.t; W.left = r.l; W.base = performance.now() - r.t * TICK;
        W.men = new Map(r.men.map((m) => { const o = { ...m, hist: [[r.t, m.x, m.y]] }; if (m.row) spec.read(o, m.row); return [m.i, o]; }));
        spec.sync(kit, r);
        W.play = W.ct = null;
        W.synced = true;
        input.log = []; input.sent = null;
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
      for (const d of s.fresh || []) if (!W.men.has(d.i)) W.men.set(d.i, { ...d, kills: 0, deaths: 0, alive: false, hist: [] });
      for (const [i, x, y] of s.born || []) {
        const m = W.men.get(i);
        if (!m) continue;
        Object.assign(m, { alive: true, x, y, hist: [], bornAt: now });
        kit.ring(x, y, 60, hue(m));
        if (m === me) { W.killer = null; W.err = { x: 0, y: 0 }; input.log = []; input.sent = null; W.readyAt = 0; drawOverlay(); snd('turn'); }
      }
      for (const [i, x, y, ...row] of s.p) {
        const m = W.men.get(i);
        if (!m) continue;
        m.x = x; m.y = y; spec.read(m, row);
        m.hist.push([s.t, x, y]);
        if (m.hist.length > 14) m.hist.shift();
      }
      for (const [i, n] of s.ack || []) { const m = W.men.get(i); if (m) m.ack = n; }
      spec.snap(kit, s, now, me);
      for (const [i, by] of s.dead || []) died(W.men.get(i), W.men.get(by), now);
      // Dự đoán của mình lệch với máy chủ thì trôi về từ từ, không giật.
      if (before && me.alive) {
        const p = predict(me);
        W.err.x += before.x - p.x; W.err.y += before.y - p.y;
        if (Math.hypot(W.err.x, W.err.y) > 140) W.err = { x: 0, y: 0 };
      }
    }

    function died(m, by, now) {
      if (!m) return;
      const me = mine(), name = (o) => `<b style="color:hsl(${hue(o)} 90% 72%)">${esc(o.name)}</b>`;
      m.alive = false; m.deaths += 1; m.hist = [];
      if (by && by !== m) by.kills += 1;
      spec.died(kit, m, by, now);
      W.feed.push({ at: now, html: by && by !== m ? `${name(by)} ${spec.icon} ${name(m)}` : `${name(m)} ${spec.oops}` });
      W.feed = W.feed.slice(isTouch ? -3 : -5);
      if (m === me) { W.killer = by || m; W.diedAt = now; W.streak = 0; snd('error'); drawOverlay(); }
      else if (by && by === me) {
        W.streak = now - W.streakAt < 6000 ? W.streak + 1 : 1; W.streakAt = now;
        W.note = { at: now, text: W.streak >= 4 ? 'KHÔNG THỂ CẢN!' : W.streak === 3 ? 'HẠ BA!' : W.streak === 2 ? 'HẠ ĐÔI!' : `${spec.gotcha} ${m.name}!` };
        snd('capture');
      }
    }

    /* ----- Điều khiển ----- */
    const active = () => { const m = W && W.synced && W.phase === 'playing' && root && root.isConnected && mine(); return m && m.alive ? m : null; };
    function wire() {
      if (wired) return;
      wired = true;
      ctx.socket.on(spec.id, onSnap);
      ctx.socket.on('face', ({ pid, data }) => { if (W && pid !== ctx.me) { Faces.load(W.faces, pid, data); drawOverlay(); } });
      ctx.socket.on('disconnect', () => { if (W) { W.synced = false; W.rejoin = true; } });
      const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ...Object.keys(spec.keys || {})];
      window.addEventListener('keydown', (e) => {
        if (!W || W.phase !== 'playing' || !root || !root.isConnected || !mine() || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !KEYS.includes(e.code)) return;
        e.preventDefault();
        if (e.repeat) return;
        if (spec.keys && spec.keys[e.code]) { input.tap = spec.keys[e.code]; return; }
        if (e.code === 'Space') input.tap = true;
        delete input.keys[e.code]; input.keys[e.code] = true; // phím bấm sau được ưu tiên
      });
      window.addEventListener('keyup', (e) => { delete input.keys[e.code]; });
      window.addEventListener('blur', () => { input.keys = {}; });
    }
    function bindInput() {
      const at = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      cv.onpointerdown = (e) => {
        if (!active()) return;
        const [x, y] = at(e);
        if (e.pointerType === 'mouse') {
          if (e.button !== 0) return;
          if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
          input.tap = spec.buttons ? spec.buttons[0][0] : true; return;
        }
        e.preventDefault();
        if (!input.stick) input.stick = { id: e.pointerId, x, y, dx: 0, dy: 0 }; else if (!spec.buttons) input.tap = true;
      };
      cv.onpointermove = (e) => {
        const s = input.stick;
        if (!s || s.id !== e.pointerId) return;
        const [x, y] = at(e);
        s.dx = x - s.x; s.dy = y - s.y;
        const d = Math.hypot(s.dx, s.dy);
        if (d > STICK) { s.x += s.dx * (1 - STICK / d); s.y += s.dy * (1 - STICK / d); s.dx *= STICK / d; s.dy *= STICK / d; }
      };
      cv.onpointerup = cv.onpointercancel = (e) => { if (input.stick && input.stick.id === e.pointerId) input.stick = null; };
      cv.oncontextmenu = (e) => e.preventDefault();
      root.querySelectorAll('.rd-boost').forEach((b) => {
        b.onpointerdown = (e) => { e.preventDefault(); input.tap = b.dataset.act || true; };
        b.oncontextmenu = (e) => e.preventDefault();
      });
    }
    function wish() {
      if (input.stick) {
        const { dx, dy } = input.stick, d = Math.hypot(dx, dy);
        if (d < 8) return [0, 0];
        const v = Math.min(1, d / (STICK * 0.7));
        return [(dx / d) * v, (dy / d) * v];
      }
      const DIR = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
      const held = Object.keys(input.keys).filter((k) => DIR[k]);
      if (spec.fourWay) { // bốn hướng: phím bấm sau cùng là hướng chính, phím giữ trước là hướng phụ để rẽ
        const a = held.at(-1), o = held.at(-2);
        if (!a) return [0, 0];
        const [x, y] = DIR[a], [ox, oy] = o ? DIR[o] : [0, 0];
        return [x || ox * 0.6, y || oy * 0.6];
      }
      let x = 0, y = 0;
      for (const k of held) { x += DIR[k][0]; y += DIR[k][1]; }
      const d = Math.max(1, Math.hypot(x, y));
      return [x / d, y / d];
    }
    function sendInput(now) {
      if (!active()) { input.tap = false; return; }
      if (now - input.sentAt < TICK) return;
      const r = (v) => Math.round(v * 100) / 100, [x, y] = wish(), cmd = { x: r(x), y: r(y), b: input.tap }, s = input.sent;
      input.tap = false;
      if (!cmd.b && s && !s.b && s.x === cmd.x && s.y === cmd.y && now - input.sentAt < 1000) return;
      input.sent = cmd; input.sentAt = now;
      let act = false;
      if (cmd.b && now >= W.readyAt && spec.act) { const r = spec.act(kit, mine(), now, cmd.b); act = r === undefined ? true : r; }
      cmd.n = D.command(W, input, { x: cmd.x, y: cmd.y, act });
      const w = W;
      ctx.socket.emit('steer', cmd, () => { w.rttNew += (performance.now() - now - w.rttNew) * 0.15; });
    }

    const predict = (m) => D.replay(W, input, spec.copy(m), m.ack, (p, c, part, fresh) => {
      if (spec.predictAct) for (const f of fresh) if (f.act) spec.predictAct(p, f);
      spec.step(kit, p, c ? c.x : 0, c ? c.y : 0, part);
    });
    function posOf(m) {
      if (m.pid !== ctx.me) return D.sample(m, W.play);
      const p = predict(m);
      return [p.x + W.err.x, p.y + W.err.y];
    }

    /* ----- Vẽ ----- */
    // Nhân vật tròn có hai chân lon ton. o: {r, alpha, tint, squash, flip}
    function drawMan(m, x, y, now, o = {}) {
      const r = o.r || 26, h = hue(m), me = m.pid === ctx.me;
      const face = m.pid && W.faces.get(m.pid), member = m.pid && ctx.member(m.pid);
      const mv = m.last ? Math.hypot(x - m.last[0], y - m.last[1]) : 0;
      if (m.last && Math.abs(x - m.last[0]) > 0.3) m.look = Math.sign(x - m.last[0]);
      m.walk = (m.walk || 0) + Math.min(8, mv) * 0.06; m.last = [x, y];
      const hop = Math.abs(Math.sin(m.walk)) * r * 0.18, a = o.alpha === undefined ? 1 : o.alpha;
      // Chạy thì người hơi nghiêng theo hướng đi, chạm đất thì bẹp nhẹ.
      m.lean = (m.lean || 0) + ((mv > 0.4 ? (m.look || 1) * 0.1 : 0) - (m.lean || 0)) * 0.15;
      const sq = o.spin ? 0 : (1 - Math.abs(Math.sin(m.walk))) * Math.min(1, mv / 2) * 0.06;
      g2.save();
      if (me && !o.plain) D.light(g2, x, y + r * 0.5, r * 2.5, 68, 0.3 * a);
      g2.globalAlpha = a;
      D.shadow(g2, x, y + r * 0.98, r * (1.35 - hop / r), r * 0.5);
      if (me && !o.plain) { g2.strokeStyle = 'rgba(232,255,107,.9)'; g2.lineWidth = 3; g2.beginPath(); g2.ellipse(x, y + r * 0.95, r * 1.25, r * 0.5, 0, 0, TAU); g2.stroke(); }
      g2.translate(x, y - hop); g2.rotate(o.spin || m.lean);
      for (const s of [-1, 1]) {
        const fx = s * r * 0.42, fy = r * 0.92 + hop + s * Math.sin(m.walk) * r * 0.16;
        g2.fillStyle = `hsl(${h} 75% 20%)`; g2.beginPath(); g2.ellipse(fx, fy, r * 0.33, r * 0.23, 0, 0, TAU); g2.fill();
        g2.fillStyle = `hsl(${h} 72% 42%)`; g2.beginPath(); g2.ellipse(fx, fy - r * 0.04, r * 0.26, r * 0.15, 0, 0, TAU); g2.fill();
      }
      g2.scale(1 + sq, 1 - sq);
      D.drawBall(g2, 0, 0, r, h);
      if (face && face.round) { const q = r * 0.88; g2.drawImage(face.round, -q, -q, q * 2, q * 2); }
      else if (member) D.emoji(g2, member.avatar || '✨', 0, 0, r * 1.25);
      else {
        const l = (m.look || 1) * r * 0.14;
        for (const s of [-1, 1]) {
          g2.fillStyle = '#fff'; g2.beginPath(); g2.arc(s * r * 0.34 + l, -r * 0.14, r * 0.27, 0, TAU); g2.fill();
          g2.fillStyle = '#141414'; g2.beginPath(); g2.arc(s * r * 0.34 + l * 1.7, -r * 0.12, r * 0.13, 0, TAU); g2.fill();
        }
        g2.strokeStyle = '#141414'; g2.lineWidth = r * 0.08; g2.lineCap = 'round'; g2.beginPath(); g2.arc(l, r * 0.2, r * 0.26, 0.25, Math.PI - 0.25); g2.stroke();
      }
      if (o.tint) { g2.fillStyle = o.tint; g2.beginPath(); g2.arc(0, 0, r, 0, TAU); g2.fill(); }
      g2.restore();
    }

    function drawName(m, x, y, z, up) {
      if (m.pid === ctx.me) return;
      D.text(g2, m.name, x, y - up + 4 / z, 12, `hsl(${hue(m)} 90% 80%)`, z, W.dpr);
    }

    function drawFx(now, z) {
      W.fx = W.fx.filter((f) => now - f.at < f.life);
      for (const f of W.fx) {
        const t = Math.max(0, (now - f.at) / f.life);
        g2.globalAlpha = 1 - t;
        if (f.k === 'dot') { const d = (f.v * f.life * t * (2 - t)) / 2000; D.light(g2, f.x + Math.cos(f.a) * d, f.y + Math.sin(f.a) * d, 14 * (1 - t) + 2, f.h, 1 - t * t); }
        else if (f.k === 'text') { g2.globalAlpha = 1 - t * t * t; D.text(g2, f.v, f.x, f.y - 18 - t * 34, 19, `hsl(${f.h} 100% 75%)`, z, W.dpr, t < 0.12 ? 0.5 + t * 5 : t < 0.2 ? 1.1 - (t - 0.12) : 1); }
        else if (f.k === 'fall') { g2.globalAlpha = 1 - t * t; drawMan(f.m, f.x + f.vx * t, f.y + f.vy * t, now, { r: f.r * (1 - t * 0.85), spin: t * 9, plain: true, alpha: 1 - t * t }); }
        else { g2.strokeStyle = `hsl(${f.h} 100% 75%)`; g2.lineWidth = 9 * (1 - t) + 1; g2.beginPath(); g2.arc(f.x, f.y, f.r * Math.sqrt(t), 0, TAU); g2.stroke(); }
      }
      g2.globalAlpha = 1;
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
      const z = Math.sqrt((w * h) / (spec.area[0] * spec.area[1]));
      W.zoom = z;
      const live = W.phase === 'playing' && W.synced;
      if (!spec.scene) D.outside(g2, w, h, W.cam, z, D.isNoel(), W.phase === 'playing' && W.synced ? spec.covers((now - W.base) / TICK) : null);
      if (W.phase === 'playing' && W.synced) {
        W.err.x *= Math.exp(-dt * 9); W.err.y *= Math.exp(-dt * 9);
        D.runClocks(W, now, dt);
        for (const m of W.men.values()) m.pos = m.alive ? posOf(m) : null;
        sendInput(now);
        if (spec.scene) { spec.scene(kit, w, h, now, dt, live); drawStick(h, mine()); } else drawWorld(w, h, z, now, dt, mine());
        if (now - W.boardAt > 200) { W.boardAt = now; drawBoard(); drawHud(now, mine()); }
      } else if (spec.scene) spec.scene(kit, w, h, now, dt, live); else {
        g2.save(); g2.translate(w / 2, h * (W.phase === 'ended' ? 0.5 : 0.24)); g2.scale(z, z); spec.idle(kit, now, W.phase === 'ended', w / z); g2.restore();
      }
    }

    function drawWorld(w, h, z, now, dt, me) {
      const list = [...W.men.values()].filter((m) => m.alive);
      let who = me && me.alive ? me : null;
      const first = who && W.camOn !== who;
      if (!who) who = me ? (W.killer && W.killer.alive ? W.killer : null) : list.reduce((a, b) => (!a || b.kills > a.kills ? b : a), null);
      // Camera theo người, nhưng không nhìn quá ra ngoài sân.
      const lim = (v, half, view) => (view >= half ? 0 : Math.max(view - half, Math.min(half - view, v)));
      if (who) {
        const tx = lim(who.pos[0], spec.half[0], w / 2 / z), ty = lim(who.pos[1], spec.half[1], h / 2 / z);
        const k = who === me && !first && W.camLock ? 1 : 1 - Math.exp(-dt * 7);
        W.cam.x += (tx - W.cam.x) * k; W.cam.y += (ty - W.cam.y) * k;
        W.camLock = who === me && Math.hypot(tx - W.cam.x, ty - W.cam.y) < 10;
      }
      W.camOn = who;
      W.shake *= Math.exp(-dt * 9);
      g2.save(); g2.translate(w / 2 + (Math.random() - 0.5) * W.shake, h / 2 + (Math.random() - 0.5) * W.shake); g2.scale(z, z); g2.translate(-W.cam.x, -W.cam.y);
      list.sort((a, b) => a.pos[1] - b.pos[1]);
      spec.draw(kit, list, now, (now - W.base) / TICK);
      for (const m of list) drawName(m, m.pos[0], m.pos[1], z, spec.nameUp(m));
      drawFx(now, z);
      g2.restore();
      D.vignette(g2, w, h);
      if (W.note && now - W.note.at < 1300) {
        const t = Math.max(0, (now - W.note.at) / 1300);
        const c = D.label(W.note.text, Math.round(Math.min(32, w / 14)), '#e8ff6b', W.dpr, 800), k = t < 0.12 ? 0.6 + (t / 0.12) * 0.5 : t < 0.2 ? 1.1 - ((t - 0.12) / 0.08) * 0.1 : 1;
        g2.globalAlpha = Math.min(1, (1 - t) * 3); g2.drawImage(c, w / 2 - (c.w * k) / 2, h * 0.27 - (c.h * k) / 2, c.w * k, c.h * k); g2.globalAlpha = 1;
      }
      drawStick(h, me);
    }
    function drawStick(h, me) {
      if (isTouch && me && me.alive) {
        const s = input.stick, x = s ? s.x : 84, y = s ? s.y : h - 104;
        g2.fillStyle = 'rgba(8,12,34,.3)'; g2.strokeStyle = `rgba(255,255,255,${s ? 0.8 : 0.5})`; g2.lineWidth = 2; g2.beginPath(); g2.arc(x, y, STICK, 0, TAU); g2.fill(); g2.stroke();
        g2.fillStyle = s ? 'rgba(232,255,107,.85)' : 'rgba(255,255,255,.45)'; g2.beginPath(); g2.arc(x + (s ? s.dx : 0), y + (s ? s.dy : 0), 23, 0, TAU); g2.fill();
      }
    }

    /* ----- Bảng điểm, lớp phủ ----- */
    function drawHud(now, me) {
      const sec = Math.max(0, Math.ceil(W.left / 1000)), t = root.querySelector('.rd-time');
      t.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
      t.classList.toggle('hot', sec <= 10);
      D.put(root, '.rd-feed', W.feed.filter((f) => now - f.at < 5000).map((f) => `<div>${f.html}</div>`).join(''));
      D.put(root, '.rd-score', me ? `Hạ <b>${me.kills}</b> · Bị hạ <b>${me.deaths}</b>` : '');
      D.put(root, '.sg-gun', me && me.alive ? spec.hud(kit, me, now) : '');
      const cd = root.querySelector('.rd-cd');
      if (cd) cd.textContent = Math.max(1, Math.ceil(2.5 - (now - W.diedAt) / 1000));
    }
    function drawBoard() {
      const all = [...W.men.values()].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths), me = mine(), max = root.clientWidth < 600 ? 4 : 8;
      const row = (m, k) => `<li class="${m === me ? 'me' : ''} ${m.pid ? '' : 'wild'}"><i style="background:hsl(${hue(m)} 85% 60%)"></i><span>${k + 1}. ${esc(m.name)}</span><b>${m.kills}</b></li>`;
      let html = all.slice(0, max).map(row).join('');
      if (me && all.indexOf(me) >= max) html += row(me, all.indexOf(me));
      D.put(root, '.rd-rank', html);
    }
    const faceTag = (m) => {
      const f = m.pid && W.faces.get(m.pid), o = m.pid && ctx.member(m.pid);
      return `<span class="rd-av" style="border-color:hsl(${hue(m)} 85% 60%)">${f ? `<img src="${esc(f.url)}" alt="">` : esc(m.pid ? (o && o.avatar) || '✨' : '🤖')}</span>`;
    };
    const faceBtn = (cls) => `<button class="btn ${cls}" data-r="face">${W.faces.has(ctx.me) ? 'Đổi ảnh mặt' : 'Gắn mặt mình vào game'}</button>`;

    function drawOverlay() {
      if (!W || !root) return;
      const el = root.querySelector('.rd-over'), g = W.view;
      let cls = 'rd-over', html = '';
      if (spec.card && (W.phase === 'waiting' || (W.phase === 'ended' && g.result))) {
        cls += ' low'; html = spec.card(kit, g, faceTag, faceBtn);
      } else if (W.phase === 'waiting') {
        cls += ' low';
        html = `<div class="rd-card"><h3>${spec.icon} ${spec.name}</h3><p>${isTouch ? spec.howTouch : spec.howKeys} ${spec.rules}</p>
          <p class="muted">Mỗi người góp ${g.entry} xu. Hết ${Math.round(g.roundMs / 60000)} phút, ai hạ nhiều nhất ăn cả hũ.</p>${faceBtn('gold')}</div>`;
      } else if (W.phase === 'ended' && g.result) {
        html = `<div class="rd-card"><h3>Hết giờ!</h3><ol class="rd-final">${g.result.rows.map((m, k) => `
          <li class="${m.pid === ctx.me ? 'me' : ''}"><em>${g.result.winners.includes(m.pid) ? '🏆' : k + 1}</em>${faceTag(m)}<span>${esc(m.name)}${m.pid ? '' : ' <small>máy</small>'}</span><small>bị hạ ${m.deaths}</small><b>${m.kills}</b></li>`).join('')}</ol>${faceBtn('ghost')}</div>`;
      } else if (W.phase === 'playing' && W.synced) {
        const me = mine();
        if (!me) { cls += ' bar'; html = `<div class="rd-card row"><span>Bạn đang xem</span>${spec.canEnter && !spec.canEnter(kit) ? '' : `<button class="btn gold small" data-r="enter">${spec.enterText || 'Vào chơi'} (${g.entry} xu)</button>`}</div>`; }
        else if (!me.alive) { cls += ' pass low'; html = `<div class="rd-card"><h3>${spec.deadTitle}</h3><p>${W.killer && W.killer !== me ? `<b>${esc(W.killer.name)}</b> ${spec.deadBy}` : spec.deadSelf}. Vào lại sau <b class="rd-cd">3</b> giây.</p></div>`; }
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
    function letGo() { input.stick = null; input.tap = false; input.keys = {}; }
    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0; W = null; letGo();
      document.body.classList.remove('rd-full');
      document.querySelector('.rd-modal')?.remove();
    }

    function build(area) {
      area.innerHTML = `<div class="rd-root sg-root lk-root ${spec.id}-root"><canvas></canvas>
        <div class="rd-top"><div class="rd-score"></div><div class="rd-time"></div></div>
        <ol class="rd-rank"></ol><div class="rd-feed"></div><div class="sg-gun"></div>
        <div class="rd-tools"><button data-r="face" aria-label="Đổi ảnh mặt">🙂</button><button data-r="full" aria-label="Toàn màn hình">⛶</button></div>
        ${(spec.buttons || [['', spec.actIcon, spec.actName]]).map(([id, icon, name]) => `<button class="rd-boost" data-act="${id}" aria-label="${name}">${icon}</button>`).join('')}<div class="rd-over hidden"></div></div>`;
      area.onclick = null;
      root = area.firstElementChild;
      cv = root.querySelector('canvas'); g2 = cv.getContext('2d');
      root.onclick = (e) => {
        const b = e.target.closest('[data-r]');
        if (!b) { if (spec.click) spec.click(kit, e.target); return; }
        if (b.dataset.r === 'face') Faces.openBox(ctx, () => W && W.faces, drawOverlay);
        else if (b.dataset.r === 'full') setFull(!document.body.classList.contains('rd-full'));
        else if (b.dataset.r === 'enter') ctx.act({ type: 'enter' }, () => { if (isTouch) setFull(true); });
        b.blur();
      };
      bindInput();
    }

    // app.js gọi hàm này mỗi khi trạng thái phòng đổi; hình ảnh thì tự chạy bằng frame().
    return function (area, g, c) {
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
          Object.assign(W, { synced: false, feed: [], fx: [], killer: null, play: null, ct: null, note: null, streak: 0, cam: { x: 0, y: 0 } });
          if (document.activeElement) document.activeElement.blur();
          if (isTouch && g.players.includes(c.me)) setFull(true);
        }
        if (!W.synced) sync();
        c.status(`${g.players.includes(c.me) ? '' : 'Đang xem · '}Hũ <b>${g.pot} xu</b> · ${spec.goal || 'hạ nhiều nhất thì ăn'}`);
      } else {
        if (was === 'playing') { setFull(false); letGo(); }
        c.status(g.phase === 'ended' ? 'Chủ phòng bấm <b>Ván mới</b> để chơi tiếp.' : c.isHost ? 'Rủ bạn vào rồi bấm <b>Bắt đầu</b>. Thiếu người đã có máy.' : 'Chờ chủ phòng bấm <b>Bắt đầu</b>.');
      }
      drawOverlay();
      if (!raf) { lastNow = performance.now(); raf = requestAnimationFrame(frame); }
    };
  }

  window.LiveKit = { make };
})();
