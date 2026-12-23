/* Vật lý Húc Đóm, máy chủ và trình duyệt dùng chung. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.HucCore = make();
})(typeof self !== 'undefined' ? self : this, function () {
  const TICK = 50, DT = TICK / 1000;
  const BIG = 460, SMALL = 270; // bán kính sân lúc rộng nhất, hẹp nhất
  const R = 27, R_GIANT = 43;
  const ACCEL = 900, DRAG = 3.1, DASH = 540, DASH_CD = 26;
  // Cờ trạng thái gửi qua mạng
  const F = { shield: 1, giant: 2, chili: 4, frozen: 8, dash: 16 };

  // Sân co giãn theo chu kỳ 40 giây: rộng 10s, co 14s, hẹp 10s, nở lại 6s.
  function arena(t) {
    const s = ((t * DT) % 40 + 40) % 40;
    const k = s < 10 ? 0 : s < 24 ? (s - 10) / 14 : s < 34 ? 1 : 1 - (s - 34) / 6;
    return BIG - (BIG - SMALL) * k;
  }
  const radius = (f) => (f & F.giant ? R_GIANT : R);

  function step(s, mx, my, f, part = 1) {
    const dt = DT * part, ice = f & F.frozen;
    if (!ice) { const a = ACCEL * (f & F.giant ? 0.85 : 1); s.vx += mx * a * dt; s.vy += my * a * dt; }
    const k = Math.exp(-(ice ? 0.9 : DRAG) * dt);
    s.vx *= k; s.vy *= k;
    s.x += s.vx * dt; s.y += s.vy * dt;
    return s;
  }
  function dash(s, mx, my) {
    let d = Math.hypot(mx, my), x = mx, y = my;
    if (d < 0.1) { x = s.vx; y = s.vy; d = Math.hypot(x, y); }
    if (d < 1e-6) { x = 1; y = 0; d = 1; }
    s.vx += (x / d) * DASH; s.vy += (y / d) * DASH;
  }
  return { TICK, DT, BIG, SMALL, R, DASH_CD, F, arena, radius, step, dash };
});
