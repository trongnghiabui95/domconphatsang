/* Luật chung của Đấu Súng Đóm: bản đồ, di chuyển, đạn. Máy chủ và trình duyệt dùng cùng một file
   để nhân vật của mình chạy và bắn ngay, không chờ mạng. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.SungCore = make();
})(typeof self !== 'undefined' ? self : this, function () {
  const TICK = 50;
  const DT = TICK / 1000;
  const HW = 1000, HH = 700; // nửa chiều rộng, nửa chiều cao sân
  const R = 20; // bán kính nhân vật
  const HIT = R + 5; // đạn trúng rộng tay hơn một chút cho dễ chơi
  const SPEED = 230;
  const MUZZLE = 32;

  // Nửa bản đồ; nửa kia xoay 180 độ cho hai phía công bằng. [x, y, rộng, cao]
  const HALF = [
    [-700, -450, 60, 260], [-700, -450, 240, 60], [-640, 150, 60, 300], [-380, -160, 60, 320],
    [-250, -480, 300, 60], [250, -420, 60, 220], [440, -620, 60, 180], [560, -200, 220, 60],
    [-880, -60, 140, 60], [-450, 330, 260, 60], [-100, 250, 60, 200],
  ];
  const WALLS = [[-120, -40, 240, 80], ...HALF, ...HALF.map(([x, y, w, h]) => [-x - w, -y - h, w, h])];

  // Chỗ hiện súng và hộp máu.
  const mirror = (l) => l.concat(l.map(([x, y]) => [-x, -y]));
  const GUN_PADS = mirror([[0, -110], [-560, -300], [-820, 60], [-250, 480], [820, -520]]);
  const MED_PADS = mirror([[-480, 0], [-150, -600], [-880, -600]]);

  // cd, tầm bay tính bằng nhịp và đơn vị sân; spread là góc lệch, fan là góc giữa các viên bắn một lượt.
  const GUNS = {
    luc: { name: 'Súng lục', icon: '🔫', cd: 6, dmg: 18, speed: 1250, range: 620, n: 1, spread: 0.03, ammo: Infinity },
    lien: { name: 'Tiểu liên', icon: '⚡', cd: 2, dmg: 9, speed: 950, range: 560, n: 1, spread: 0.1, ammo: 60 },
    chum: { name: 'Súng chùm', icon: '💥', cd: 16, dmg: 12, speed: 900, range: 330, n: 7, fan: 0.075, spread: 0, ammo: 12 },
    ngam: { name: 'Súng ngắm', icon: '🎯', cd: 24, dmg: 75, speed: 1700, range: 1200, n: 1, spread: 0, ammo: 6 },
    phao: { name: 'Pháo hoa', icon: '🎆', cd: 22, dmg: 70, speed: 560, range: 800, n: 1, spread: 0, ammo: 5, blast: 120 },
  };

  const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };

  const free = (x, y, r = R) => Math.abs(x) <= HW - r && Math.abs(y) <= HH - r
    && !WALLS.some(([wx, wy, w, h]) => {
      const dx = x - Math.max(wx, Math.min(wx + w, x)), dy = y - Math.max(wy, Math.min(wy + h, y));
      return dx * dx + dy * dy < r * r;
    });

  // Đi một nhịp (hoặc một phần nhịp); đụng tường thì trượt theo tường.
  function move(s, mx, my, part = 1) {
    const d = Math.hypot(mx, my);
    if (d > 0.05) {
      const k = (SPEED * DT * part * Math.min(1, d)) / d;
      s.x += mx * k; s.y += my * k;
    }
    for (const [wx, wy, w, h] of WALLS) {
      const cx = Math.max(wx, Math.min(wx + w, s.x)), cy = Math.max(wy, Math.min(wy + h, s.y));
      const dx = s.x - cx, dy = s.y - cy, q = dx * dx + dy * dy;
      if (q >= R * R) continue;
      if (q > 0) { const l = Math.sqrt(q); s.x = cx + (dx / l) * R; s.y = cy + (dy / l) * R; } else {
        // Lọt vào trong tường thì đẩy ra cạnh gần nhất.
        const o = [[s.x - wx + R, -1, 0], [wx + w - s.x + R, 1, 0], [s.y - wy + R, 0, -1], [wy + h - s.y + R, 0, 1]].sort((a, b) => a[0] - b[0])[0];
        s.x += o[0] * o[1]; s.y += o[0] * o[2];
      }
    }
    s.x = Math.max(R - HW, Math.min(HW - R, s.x)); s.y = Math.max(R - HH, Math.min(HH - R, s.y));
    return s;
  }

  // Đoạn thẳng (x,y)->(x+dx,y+dy) chạm tường ở đâu: trả về 0..1, không chạm thì 1.
  function castWall(x, y, dx, dy) {
    let best = 1;
    for (const [wx, wy, w, h] of WALLS) {
      let t0 = 0, t1 = best;
      for (const [p, d, lo, hi] of [[x, dx, wx, wx + w], [y, dy, wy, wy + h]]) {
        if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { t1 = -1; break; } continue; }
        const a = (lo - p) / d, b = (hi - p) / d;
        t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
      }
      if (t0 <= t1) best = Math.min(best, t0);
    }
    for (const [p, d, lim] of [[x, dx, HW], [y, dy, HH]]) {
      if (p + d > lim) best = Math.min(best, Math.max(0, (lim - p) / d));
      if (p + d < -lim) best = Math.min(best, Math.max(0, (-lim - p) / d));
    }
    return best;
  }
  const sees = (ax, ay, bx, by) => castWall(ax, ay, bx - ax, by - ay) >= 1;

  // Đoạn thẳng chạm hình tròn: 0..1 hoặc -1.
  function castCircle(x, y, dx, dy, cx, cy, r) {
    const fx = x - cx, fy = y - cy, a = dx * dx + dy * dy, b = fx * dx + fy * dy, c = fx * fx + fy * fy - r * r;
    if (c <= 0) return 0;
    const q = b * b - a * c;
    if (a === 0 || q < 0) return -1;
    const t = (-b - Math.sqrt(q)) / a;
    return t >= 0 && t <= 1 ? t : -1;
  }

  return { TICK, DT, HW, HH, R, HIT, SPEED, MUZZLE, WALLS, GUN_PADS, MED_PADS, GUNS, wrap, free, move, castWall, castCircle, sees };
});
