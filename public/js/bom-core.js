/* Bản đồ và cách đi của Đặt Bom Đóm, máy chủ và trình duyệt dùng chung. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.BomCore = make();
})(typeof self !== 'undefined' ? self : this, function () {
  const TICK = 50, DT = TICK / 1000;
  const COLS = 17, ROWS = 13, S = 60, N = COLS * ROWS;
  const F = { shield: 1, armor: 2, dizzy: 4 };
  const FUSE = 46;
  const hard = (c, r) => c < 0 || r < 0 || c >= COLS || r >= ROWS || ((c & 1) === 1 && (r & 1) === 1);
  const at = (c, r) => c + r * COLS;
  const colOf = (x) => Math.max(0, Math.min(COLS - 1, Math.round(x / S + (COLS - 1) / 2)));
  const rowOf = (y) => Math.max(0, Math.min(ROWS - 1, Math.round(y / S + (ROWS - 1) / 2)));
  const X = (c) => (c - (COLS - 1) / 2) * S, Y = (r) => (r - (ROWS - 1) / 2) * S;
  const cell = (x, y) => at(colOf(x), rowOf(y));
  const xy = (i) => [X(i % COLS), Y(Math.floor(i / COLS))];
  const speed = (lvl) => 165 + lvl * 26;

  // Đi theo một trục, tự canh vào giữa lối; cấn góc thì trượt qua góc cho dễ rẽ.
  function axis(s, hor, sgn, d, solid) {
    const c = colOf(s.x), r = rowOf(s.y), u = hor ? 'x' : 'y', v = hor ? 'y' : 'x';
    const mu = hor ? X(c) : Y(r), mv = hor ? Y(r) : X(c), off = s[v] - mv;
    const open = (k) => { const cc = hor ? c + sgn : c + k, rr = hor ? r + k : r + sgn; return !hard(cc, rr) && !solid(at(cc, rr)); };
    const side = (k) => { const cc = hor ? c : c + k, rr = hor ? r + k : r; return !hard(cc, rr) && !solid(at(cc, rr)); };
    const align = () => { const q = Math.min(d, Math.abs(off)); s[v] -= Math.sign(off) * q; d -= q; return q; };
    if (open(0)) { const q = align(); s[u] += sgn * d; return q + d > 0; }
    const room = (mu - s[u]) * sgn;
    if (room > 0.01) { align(); const q = Math.min(d, room); s[u] += sgn * q; return true; }
    const k = Math.sign(off);
    if (Math.abs(off) > S * 0.2 && side(k) && open(k)) { s[v] += k * d; return true; }
    return false;
  }
  function step(s, mx, my, lvl, solid, part = 1) {
    if (Math.hypot(mx, my) < 0.2) return s;
    const d = speed(lvl) * DT * part, hor = Math.abs(mx) >= Math.abs(my);
    if (axis(s, hor, Math.sign(hor ? mx : my), d, solid)) return s;
    const o = hor ? my : mx; // hướng chính bị chặn thì thử hướng phụ
    if (Math.abs(o) > 0.3) axis(s, !hor, Math.sign(o), d, solid);
    return s;
  }

  // Các ô lửa của một quả bom: dừng ở cột đá, phá được một thùng rồi dừng.
  function blast(i, range, crate) {
    const c = i % COLS, r = Math.floor(i / COLS), out = [i];
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 1; k <= range; k++) {
      if (hard(c + dc * k, r + dr * k)) break;
      const j = at(c + dc * k, r + dr * k);
      out.push(j);
      if (crate(j)) break;
    }
    return out;
  }
  return { TICK, DT, COLS, ROWS, S, N, F, FUSE, hard, at, cell, xy, speed, step, blast };
});
