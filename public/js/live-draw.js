/* Đồ dùng chung cho các trò vẽ bằng canvas (Đấu Súng, Húc, Đặt Bom): đồng hồ nối chuyển động, dự đoán đường đi của mình,
   hình vẽ sẵn (nhân vật, quầng sáng, chữ, emoji) và tự giảm độ nét trên máy yếu. */
(function () {
  const TAU = Math.PI * 2, TICK = 50;
  const DELAY = [1.4, 6]; // người khác vẽ trễ chừng này nhịp: mạng êm thì ít, mạng chập chờn thì nhiều hơn
  const AHEAD_MAX = 12;   // mình tự đi tiếp tối đa chừng này nhịp khi chờ máy chủ
  const FONT = '"Be Vietnam Pro", system-ui, sans-serif';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ----- Thời gian ----- */
  // play: đồng hồ cho người khác (trễ một chút). ct: cho mình (đi trước một vòng mạng). Đơn vị là nhịp máy chủ.
  const clocks = () => ({ play: null, ct: null, jit: 40, rtt: 100 });
  function onSnap(W, t, now) {
    const off = now - t * TICK;
    W.base += (off - W.base) * (off < W.base ? 0.25 : 0.04);
    W.jit = Math.max(off - W.base, W.jit * 0.995); // gói tin hay tới muộn bao nhiêu ms
  }
  // Mạng nhanh chậm thì chỉ chạy lẹ hoặc chậm hơn chút xíu để bắt kịp, không nhảy cóc.
  function runClocks(W, now, dt) {
    const at = (now - W.base) / TICK, step = (dt * 1000) / TICK;
    const go = (cur, want) => (cur === null || Math.abs(want - cur) > 8 ? want
      : cur + step * (1 + Math.max(-0.12, Math.min(0.12, (want - cur - step) * 0.12))));
    W.play = go(W.play, at - Math.min(DELAY[1], Math.max(DELAY[0], 1.1 + W.jit / TICK)));
    W.ct = go(W.ct, at + W.rtt / TICK);
  }

  // Vị trí người khác ở nhịp W.play. hist: [[nhịp, x, y, góc?], ...]. Gói tin tới muộn thì cho đi tiếp vài nhịp thay vì khựng.
  function sample(m, play) {
    const h = m.hist, n = h.length - 1;
    if (n < 0) return [m.x, m.y, m.a || 0];
    let k = n;
    while (k > 0 && h[k][0] > play) k--;
    const p = h[k], q = h[k + 1];
    if (q) {
      const f = Math.max(0, Math.min(1, (play - p[0]) / (q[0] - p[0])));
      return [p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f, turn(p[3], q[3], f)];
    }
    const o = h[n - 1];
    if (!o) return [p[1], p[2], p[3] || 0];
    const f = Math.min(2.5, Math.max(0, play - p[0]));
    return [p[1] + (p[1] - o[1]) * f, p[2] + (p[2] - o[2]) * f, p[3] || 0];
  }
  const turn = (a = 0, b = 0, f) => { const d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; return a + d * f; };

  // Ghi lệnh vừa gửi: n là số thứ tự, k là nhịp máy chủ sẽ nhận được nó.
  function command(W, input, cmd) {
    input.seq = (input.seq || 0) + 1;
    input.log.push({ n: input.seq, k: Math.ceil(W.ct === null ? W.t : W.ct), ...cmd });
    if (input.log.length > 40) input.log.shift();
    return input.seq;
  }
  // Mình: từ trạng thái máy chủ gửi, chạy lại đúng từng nhịp với các lệnh chưa kịp phản hồi.
  function replay(W, input, p, ack, step) {
    const end = Math.min(W.ct === null ? W.t : W.ct, W.t + AHEAD_MAX);
    let done = ack || 0;
    for (let k = W.t + 1; k - 1 < end; k++) {
      let cmd = null; const fresh = [];
      for (const c of input.log) if (c.n <= done || c.k <= k) { cmd = c; if (c.n > done) fresh.push(c); }
      if (cmd) done = Math.max(done, cmd.n);
      step(p, cmd, Math.min(1, end - k + 1), fresh);
    }
    return p;
  }

  /* ----- Độ nét ----- */
  // Máy yếu vẽ không kịp thì giảm độ nét đúng mức thiếu và bỏ lớp trang trí phủ kín màn hình;
  // giảm mà không nhanh hơn (máy khóa 30 hình/giây) thì trả lại như cũ.
  const perf = { q: 1, n: 0, ms: 0, last: 0, was: 1, done: false };
  function tune(ms) {
    if (perf.done || ms > 300 || ms <= 0) return;
    perf.ms += ms;
    if (++perf.n < 90 && perf.ms < 1200) return;
    const avg = perf.ms / perf.n, dpr = Math.min(window.devicePixelRatio || 1, 2);
    perf.n = perf.ms = 0;
    if (perf.last && avg > perf.last * 0.88) { perf.q = perf.was; perf.done = true; return; }
    if (avg < 21) { perf.last = 0; return; }
    const q = Math.max(0.75 / dpr, perf.q * Math.max(0.5, Math.min(0.8, Math.sqrt(17 / avg))));
    if (q > perf.q * 0.95) { perf.done = true; return; }
    perf.last = avg; perf.was = perf.q; perf.q = q;
  }
  const rich = () => perf.q === 1;
  function fit(cv, g, root) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * perf.q, w = root.clientWidth, h = root.clientHeight;
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return [w, h, dpr];
  }

  /* ----- Hình vẽ sẵn: vẽ một lần rồi dán lại mỗi khung hình ----- */
  const sprites = new Map();
  function sprite(key, w, h, draw) {
    let c = sprites.get(key);
    if (!c) {
      if (sprites.size > 400) sprites.clear();
      c = document.createElement('canvas');
      c.width = Math.ceil(w); c.height = Math.ceil(h);
      draw(c.getContext('2d'), c.width, c.height);
      sprites.set(key, c);
    }
    return c;
  }
  const glow = (h) => sprite(`glow${h}`, 64, 64, (g, s) => {
    const m = s / 2, r = g.createRadialGradient(m, m, 0, m, m, m);
    r.addColorStop(0, '#fff'); r.addColorStop(0.18, `hsl(${h} 100% 76%)`);
    r.addColorStop(0.42, `hsl(${h} 100% 60% / .36)`); r.addColorStop(1, `hsl(${h} 100% 60% / 0)`);
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  });
  // Quầng sáng cộng dồn, dùng cho lửa, đạn, tia sáng.
  function light(g, x, y, r, h, alpha = 1) {
    if (r <= 0 || alpha <= 0) return;
    g.globalAlpha = alpha; g.globalCompositeOperation = 'lighter';
    g.drawImage(glow(Math.round(h)), x - r, y - r, r * 2, r * 2);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  const shadowSprite = () => sprite('shadow', 96, 48, (g, w, h) => {
    g.scale(1, h / w);
    const m = w / 2, r = g.createRadialGradient(m, m, 0, m, m, m);
    r.addColorStop(0, 'rgba(0,0,0,.5)'); r.addColorStop(0.55, 'rgba(0,0,0,.34)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
  const shadow = (g, x, y, rx, ry) => g.drawImage(shadowSprite(), x - rx, y - ry, rx * 2, ry * 2);

  // Thân tròn bóng như viên kẹo: sáng ở góc trên trái, viền đậm, ánh hắt ở đáy. r tính cả viền.
  const BALL = 128;
  const ball = (h, hot) => sprite(`ball${h}${hot ? 'x' : ''}`, BALL, BALL, (g, s) => {
    const m = s / 2, R = m - 1;
    g.fillStyle = hot ? '#fff' : `hsl(${h} 75% 24%)`; g.beginPath(); g.arc(m, m, R, 0, TAU); g.fill();
    if (hot) return;
    const q = R * 0.92, r = g.createRadialGradient(m - q * 0.35, m - q * 0.42, q * 0.08, m, m, q);
    r.addColorStop(0, `hsl(${h} 100% 80%)`); r.addColorStop(0.45, `hsl(${h} 90% 60%)`); r.addColorStop(1, `hsl(${h} 82% 40%)`);
    g.fillStyle = r; g.beginPath(); g.arc(m, m, q, 0, TAU); g.fill();
    g.strokeStyle = `hsl(${h} 100% 82% / .55)`; g.lineWidth = s * 0.03; g.lineCap = 'round';
    g.beginPath(); g.arc(m, m, q * 0.86, Math.PI * 0.18, Math.PI * 0.62); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(m - q * 0.42, m - q * 0.56, q * 0.24, q * 0.13, -0.6, 0, TAU); g.fill();
  });
  const drawBall = (g, x, y, r, h, hot) => { const q = r * 1.06; g.drawImage(ball(h, hot), x - q, y - q, q * 2, q * 2); };

  const emojiSprite = (e) => sprite(`e${e}`, 128, 128, (g, s) => {
    g.font = `${s * 0.76}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    g.fillText(e, s / 2, s * 0.55);
  });
  // size bằng cỡ chữ như fillText.
  const emoji = (g, e, x, y, size) => { const q = size / 0.76; g.drawImage(emojiSprite(e), x - q / 2, y - q / 2, q, q); };

  // Chữ có viền: viết lên canvas mỗi khung hình rất tốn máy nên vẽ sẵn theo cỡ chữ. Trả về {c, w, h} tính bằng px màn hình.
  const probe = document.createElement('canvas').getContext('2d');
  function label(text, size, color, dpr, weight = 700) {
    const key = `t${text}|${size}|${color}|${dpr}|${weight}`;
    let c = sprites.get(key);
    if (c) return c;
    const font = `${weight} ${size}px ${FONT}`, pad = Math.ceil(size * 0.35);
    probe.font = font;
    const w = Math.ceil(probe.measureText(text).width) + pad * 2, h = Math.ceil(size * 1.6);
    c = sprite(key, w * dpr, h * dpr, (g) => {
      g.scale(dpr, dpr); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = Math.max(3, size * 0.22); g.strokeStyle = 'rgba(8,8,24,.88)'; g.strokeText(text, w / 2, h / 2);
      g.fillStyle = color; g.fillText(text, w / 2, h / 2);
    });
    c.w = w; c.h = h;
    return c;
  }
  // Dán chữ vào sân đang phóng z lần: cỡ chữ trên màn hình không đổi. (x, y) là giữa, đáy chữ.
  function text(g, str, x, y, size, color, z, dpr, k = 1) {
    const c = label(str, size, color, dpr), w = (c.w * k) / z, h = (c.h * k) / z;
    g.drawImage(c, x - w / 2, y - h, w, h);
  }

  // Ngoài sân: nền trời đêm có tuyết hoặc hoa rơi rớt, thay cho khoảng đen trống.
  // hidden(x, y): điểm đó của sân có che kín không; ô nền nào khuất hẳn thì khỏi vẽ.
  function outside(g, w, h, cam, z, noel, hidden) {
    const S = 260, tile = sprite(`out${noel}`, S, S, (q) => {
      q.fillStyle = noel ? '#0b2430' : '#1a1030'; q.fillRect(0, 0, S, S);
      const pts = [[30, 40], [110, 20], [190, 70], [60, 120], [150, 140], [230, 180], [40, 210], [120, 230], [205, 240]];
      pts.forEach(([x, y], i) => {
        if (i % 3 === 0) {
          if (noel) { // cây thông nhỏ phủ tuyết
            q.fillStyle = '#123c3a'; for (const k of [0, 1, 2]) { q.beginPath(); q.moveTo(x, y - 20 + k * 9); q.lineTo(x - 9 - k * 4, y + 2 + k * 9); q.lineTo(x + 9 + k * 4, y + 2 + k * 9); q.fill(); }
            q.fillStyle = 'rgba(220,240,248,.35)'; q.beginPath(); q.moveTo(x, y - 20); q.lineTo(x - 5, y - 8); q.lineTo(x + 5, y - 8); q.fill();
          } else { // bông mai
            q.fillStyle = 'rgba(255,204,77,.3)'; for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; q.beginPath(); q.arc(x + Math.cos(a) * 6, y + Math.sin(a) * 6, 5, 0, TAU); q.fill(); }
          }
        } else { q.fillStyle = noel ? 'rgba(220,240,248,.22)' : 'rgba(255,190,120,.2)'; q.beginPath(); q.arc(x, y, 2 + (i % 2), 0, TAU); q.fill(); }
      });
    });
    const step = S * z, ox = w / 2 - cam.x * z, oy = h / 2 - cam.y * z;
    for (let y = ((oy % step) + step) % step - step; y < h; y += step) for (let x = ((ox % step) + step) % step - step; x < w; x += step) {
      const x0 = (Math.max(0, x) - ox) / z, y0 = (Math.max(0, y) - oy) / z, x1 = (Math.min(w, x + step) - ox) / z, y1 = (Math.min(h, y + step) - oy) / z;
      if (hidden && hidden(x0, y0) && hidden(x1, y0) && hidden(x0, y1) && hidden(x1, y1)) continue;
      g.drawImage(tile, x, y, step + 1, step + 1);
    }
  }

  // Viền tối quanh màn hình cho sân có chiều sâu.
  function vignette(g, w, h) {
    if (!rich()) return;
    const c = sprite('vig', 128, 128, (q, s) => {
      const r = q.createRadialGradient(s / 2, s / 2, s * 0.34, s / 2, s / 2, s * 0.72);
      r.addColorStop(0, 'rgba(4,6,20,0)'); r.addColorStop(1, 'rgba(4,6,20,.55)');
      q.fillStyle = r; q.fillRect(0, 0, s, s);
    });
    g.drawImage(c, 0, 0, w, h);
  }

  // Chỉ đụng tới trang khi chữ thật sự đổi.
  function put(root, sel, html) {
    const el = root.querySelector(sel);
    if (el && el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
  }
  const isNoel = () => !!(window.Theme && window.Theme.isNoel());
  // Ảnh sân vẽ sẵn: đủ nét cho màn hình đang dùng nhưng không quá nặng.
  const artScale = (z, dpr) => Math.max(1, Math.min(1.5, Math.ceil(z * dpr * 4) / 4));

  window.LiveDraw = {
    TAU, TICK, FONT, reduce, clocks, onSnap, runClocks, sample, command, replay, tune, rich, fit, sprite, glow, light, shadow, drawBall, emoji, label, text, outside, vignette, put, isNoel, artScale,
  };
})();
