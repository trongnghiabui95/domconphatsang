/* Luật di chuyển của Rắn Đóm, dùng chung cho máy chủ và trình duyệt.
   Trình duyệt chạy lại đúng các công thức này để rắn của mình bẻ lái ngay, không chờ mạng. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.RanCore = make();
})(typeof self !== 'undefined' ? self : this, function () {
  const TICK = 50; // ms mỗi nhịp
  const DT = TICK / 1000;
  const WORLD = 1500; // bán kính sân
  const SPEED = 165;
  const BOOST = 290;
  const START_MASS = 20;
  const BOOST_MIN = 14; // nhỏ hơn mức này thì hết sức tăng tốc

  const radius = (m) => 13 + Math.min(17, Math.sqrt(m) * 0.75);
  const bodyLen = (m) => 90 + m * 3.2;
  const turnRate = (m) => 4.8 / (1 + (radius(m) - 14) / 26);
  const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };

  // Đi một nhịp (hoặc một phần nhịp): s = {x, y, a, m}.
  function step(s, target, boost, part = 1) {
    const max = turnRate(s.m) * DT * part;
    const d = wrap(target - s.a);
    s.a = wrap(s.a + Math.max(-max, Math.min(max, d)));
    const v = (boost && s.m > BOOST_MIN ? BOOST : SPEED) * DT * part;
    s.x += Math.cos(s.a) * v;
    s.y += Math.sin(s.a) * v;
    return s;
  }

  // Vệt thân: mảng phẳng [x, y, x, y...], đuôi trước đầu sau. Cắt bớt đuôi khi dài quá.
  function pushTrail(t, x, y, max) {
    t.push(x, y);
    let len = 0;
    for (let i = t.length - 2; i >= 2; i -= 2) {
      len += Math.hypot(t[i] - t[i - 2], t[i + 1] - t[i - 1]);
      if (len > max) { t.splice(0, i - 2); break; }
    }
  }

  return { TICK, DT, WORLD, SPEED, BOOST, START_MASS, BOOST_MIN, radius, bodyLen, turnRate, wrap, step, pushTrail };
});
