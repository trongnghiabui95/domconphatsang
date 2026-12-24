/* Luật di chuyển và bảng đòn của Võ Đài Đóm, máy chủ và trình duyệt dùng chung.
   Mặt đất ở y = 0, lên cao là số âm. Thời gian đòn tính bằng nhịp 50 ms. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.VoCore = make();
})(typeof self !== 'undefined' ? self : this, function () {
  const TICK = 50, DT = TICK / 1000;
  const HALF = 430; // nửa chiều dài võ đài
  const GRAV = 2700, JUMP = 1010;
  const COST = 50;  // nội lực cho một tuyệt chiêu
  const ROUND = 900; // một hiệp 45 giây
  const WINS = 2;

  // speed: tốc độ đi; power: sức đánh; tough: máu mất nhân với số này
  const HEROES = {
    lua: { name: 'Thầy Lửa', icon: '🔥', speed: 265, power: 1, tough: 1, skill: 'Chưởng lửa', tip: 'Cân bằng, bắn cầu lửa từ xa' },
    vat: { name: 'Đô Vật', icon: '🪨', speed: 218, power: 1.1, tough: 0.93, skill: 'Dậm đất', tip: 'Chậm mà trâu, dậm đất hất ngã' },
    ninja: { name: 'Ninja Gió', icon: '🌪️', speed: 330, power: 0.95, tough: 1.03, skill: 'Lướt chém', tip: 'Nhanh, lướt xuyên qua đối thủ' },
    bep: { name: 'Đầu Bếp', icon: '🍳', speed: 272, power: 1, tough: 1, skill: 'Xoay chảo', tip: 'Xoay chảo đánh liên hoàn' },
  };

  // su: ra đòn, ac: trúng được, re: thu đòn; reach: tầm; kb: đẩy lùi; stun: choáng; gd: trừ thế thủ; up: hất ngã; lunge: nhoài tới khi ra đòn
  const MOVES = {
    p1: { su: 1, ac: 2, re: 2, reach: 82, dmg: 5, kb: 90, stun: 6, gd: 10, lunge: 130 },
    p2: { su: 1, ac: 2, re: 2, reach: 86, dmg: 5, kb: 90, stun: 6, gd: 10, lunge: 130 },
    p3: { su: 2, ac: 2, re: 5, reach: 88, dmg: 9, kb: 330, stun: 8, gd: 18, up: 640, lunge: 190 },
    k: { su: 2, ac: 2, re: 4, reach: 106, dmg: 9, kb: 360, stun: 7, gd: 20, lunge: 70 },
    sw: { su: 2, ac: 2, re: 5, reach: 104, dmg: 7, kb: 150, stun: 8, gd: 16, up: 300, low: true },
    ak: { su: 1, ac: 7, re: 1, reach: 80, dmg: 9, kb: 280, stun: 8, gd: 18 },
    s_lua: { su: 4, ac: 1, re: 6, reach: 0, dmg: 19, kb: 420, stun: 9, gd: 40 },
    s_vat: { su: 7, ac: 2, re: 8, reach: 210, dmg: 16, kb: 260, stun: 9, gd: 45, up: 680, low: true, round: true },
    s_ninja: { su: 3, ac: 6, re: 5, reach: 58, dmg: 19, kb: 200, stun: 9, gd: 40, up: 420, round: true, rush: 1150 },
    s_bep: { su: 2, ac: 13, re: 4, reach: 94, dmg: 5, kb: 90, stun: 5, gd: 14, round: true, rush: 190, every: 3 },
  };
  const total = (v) => v.su + v.ac + v.re;
  const moveOf = (st, hero) => MOVES[st === 's' ? `s_${hero}` : st] || null;

  // s: {x, y, vx, vy, lock, hero}. lock > 0 là đang ra đòn hoặc choáng, không điều khiển được.
  function step(s, mx, my, part = 1) {
    const dt = DT * part, ground = s.y >= 0;
    if (s.lock > 0) {
      s.lock -= part;
      if (ground) s.vx *= Math.exp(-7 * dt);
    } else {
      const want = my > 0.5 && ground ? 0 : Math.max(-1, Math.min(1, mx)) * HEROES[s.hero].speed;
      s.vx += (want - s.vx) * Math.min(1, (ground ? 18 : 5) * dt);
      if (ground && my < -0.5) { s.vy = -JUMP; s.y = -0.01; }
    }
    if (s.y < 0) {
      s.vy += GRAV * dt; s.y += s.vy * dt;
      if (s.y >= 0) { s.y = 0; s.vy = 0; }
    }
    s.x = Math.max(-HALF, Math.min(HALF, s.x + s.vx * dt));
    return s;
  }
  // Đòn mà bấm nút này sẽ ra, tính cả đang đứng, ngồi hay nhảy. null là chưa ra được.
  function choose(s, act, my, en) {
    const air = s.y < 0;
    if (act === 's') return !air && en >= COST ? 's' : null;
    if (air) return 'ak';
    if (act === 'k') return my > 0.5 ? 'sw' : 'k';
    return 'p1';
  }
  return { TICK, DT, HALF, COST, ROUND, WINS, HEROES, MOVES, total, moveOf, step, choose };
});
