// Hiệu ứng nền: đom đóm bay lượn + hoa mai, hoa đào rơi (Tết) hoặc tuyết rơi (Noel).
(function () {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cv = document.getElementById('fireflies');
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, flies = [], snow = [], checkedAt = -1e9, paused = false;
  // Quầng sáng vẽ sẵn một lần rồi dán lại, nhẹ hơn nhiều so với tô chuyển màu từng con mỗi khung hình.
  const glowOf = (rgb) => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), k = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    k.addColorStop(0, `rgba(${rgb},1)`); k.addColorStop(0.12, `rgba(${rgb},.75)`); k.addColorStop(0.35, `rgba(${rgb},.25)`); k.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = k; g.fillRect(0, 0, 64, 64);
    return c;
  };
  const GLOW = [glowOf('232,255,107'), glowOf('255,204,77')];
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    cv.width = W; cv.height = H; // đốm mờ không cần nét gấp đôi trên màn hình dày điểm ảnh
    const n = Math.round(Math.min(50, (W * H) / 24000));
    flies = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H, a: Math.random() * Math.PI * 2,
      s: 0.2 + Math.random() * 0.5, r: 1.2 + Math.random() * 2.2, p: Math.random() * Math.PI * 2,
      img: GLOW[Math.random() < 0.8 ? 0 : 1],
    }));
    snow = Array.from({ length: Math.round(Math.min(110, (W * H) / 9000)) }, () => ({
      x: Math.random() * W, y: Math.random() * H, r: 0.8 + Math.random() * 2.4, p: Math.random() * Math.PI * 2,
    }));
  }
  function drawSnow(t, k) {
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.beginPath();
    for (const s of snow) {
      s.y += (0.25 + s.r * 0.35) * k; s.x += Math.sin(t / 1600 + s.p) * 0.4 * k;
      if (s.y > H + 5) { s.y = -5; s.x = Math.random() * W; }
      ctx.moveTo(s.x + s.r, s.y); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  let drawnAt = 0;
  function tick(t) {
    if (!reduce) requestAnimationFrame(tick);
    // Đang chơi trò thời gian thực thì nền đứng yên, nhường máy cho game.
    if (t - checkedAt > 400) {
      checkedAt = t;
      const live = document.querySelector('.rd-live');
      paused = !!(live && live.getClientRects().length);
      document.body.classList.toggle('live-on', paused);
    }
    // Nền trôi chậm nên 30 hình/giây là đủ, phần máy còn lại dành cho bàn chơi.
    if (paused || (!reduce && t - drawnAt < 30)) return;
    const k = Math.min(4, (t - drawnAt) / 16.7);
    drawnAt = t;
    ctx.clearRect(0, 0, W, H);
    for (const f of flies) {
      f.a += (Math.random() - 0.5) * 0.2 * k;
      f.x += Math.cos(f.a) * f.s * k; f.y += Math.sin(f.a) * f.s * k;
      if (f.x < -10) f.x = W + 10; if (f.x > W + 10) f.x = -10;
      if (f.y < -10) f.y = H + 10; if (f.y > H + 10) f.y = -10;
      ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t / 900 + f.p));
      ctx.drawImage(f.img, f.x - f.r * 7, f.y - f.r * 7, f.r * 14, f.r * 14);
    }
    ctx.globalAlpha = 1;
    if (window.Theme.isNoel()) drawSnow(t, k);
  }
  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(tick);
  if (reduce) window.addEventListener('themechange', () => requestAnimationFrame(tick));

  const box = document.getElementById('petals');
  function petal() {
    if (paused || window.Theme.isNoel() || document.hidden || box.childElementCount > 18) return;
    const el = document.createElement('div');
    el.className = 'petal' + (Math.random() < 0.4 ? ' dao' : '');
    el.style.left = Math.random() * 100 + 'vw';
    el.style.setProperty('--dx', (Math.random() * 200 - 60) + 'px');
    el.style.animationDuration = 9 + Math.random() * 8 + 's';
    const sz = 9 + Math.random() * 8;
    el.style.width = el.style.height = sz + 'px';
    el.addEventListener('animationend', () => el.remove());
    box.appendChild(el);
  }
  if (!reduce) setInterval(petal, 1400);

  // Pháo hoa nhỏ khi thắng.
  window.burst = function (emoji = '🎆') {
    const fl = document.getElementById('floaters');
    for (let i = 0; i < 10; i++) {
      const el = document.createElement('div');
      el.className = 'floater';
      el.textContent = i % 2 ? emoji : '✨';
      el.style.left = 10 + Math.random() * 80 + 'vw';
      el.style.animationDelay = Math.random() * 0.6 + 's';
      el.addEventListener('animationend', () => el.remove());
      fl.appendChild(el);
    }
  };
})();
