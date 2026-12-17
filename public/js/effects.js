// Hiệu ứng nền: đom đóm bay lượn + hoa mai, hoa đào rơi.
(function () {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cv = document.getElementById('fireflies');
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, flies = [];
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(70, (W * H) / 22000));
    flies = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H, a: Math.random() * Math.PI * 2,
      s: 0.2 + Math.random() * 0.5, r: 1.2 + Math.random() * 2.2, p: Math.random() * Math.PI * 2,
      hue: Math.random() < 0.8 ? '232,255,107' : '255,204,77',
    }));
  }
  function tick(t) {
    ctx.clearRect(0, 0, W, H);
    for (const f of flies) {
      f.a += (Math.random() - 0.5) * 0.2;
      f.x += Math.cos(f.a) * f.s; f.y += Math.sin(f.a) * f.s;
      if (f.x < -10) f.x = W + 10; if (f.x > W + 10) f.x = -10;
      if (f.y < -10) f.y = H + 10; if (f.y > H + 10) f.y = -10;
      const glow = 0.35 + 0.65 * Math.abs(Math.sin(t / 900 + f.p));
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 7);
      g.addColorStop(0, `rgba(${f.hue},${glow})`);
      g.addColorStop(0.3, `rgba(${f.hue},${glow * 0.35})`);
      g.addColorStop(1, `rgba(${f.hue},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 7, 0, Math.PI * 2); ctx.fill();
    }
    if (!reduce) requestAnimationFrame(tick);
  }
  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(tick);

  const box = document.getElementById('petals');
  function petal() {
    if (document.hidden || box.childElementCount > 18) return;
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
