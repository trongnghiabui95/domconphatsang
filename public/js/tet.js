// Trang trí Tết ở trang chủ: tờ lịch đếm ngày tới mùng 1, cánh đào cánh mai rơi, chú dê biết kêu.
(function () {
  // Mùng 1 Tết Đinh Mùi 2027 theo giờ Việt Nam. Năm sau đổi ngày này (và ảnh con giáp) là dùng lại được.
  const MUNG1 = Date.UTC(2027, 1, 5, 17);
  const DAY = 864e5;
  const $ = (s) => document.querySelector(s);

  function lich(now = Date.now()) {
    const left = MUNG1 - now;
    const days = Math.floor((now - MUNG1) / DAY); // 0 là mùng 1; âm là chưa tới Tết
    if (days < -1) return { top: 'Còn', num: -days, bot: 'ngày', head: 'Sắp Tết rồi cả nhà ơi!', sub: 'Mùng 1 Tết Đinh Mùi rơi vào thứ Bảy, 6/2/2027.' };
    if (days === -1) {
      const h = Math.ceil(left / 36e5);
      return { top: 'Còn', num: h, bot: 'giờ', head: 'Đêm nay giao thừa!', sub: 'Vào bàn với cả nhà, chờ năm Dê gõ cửa.' };
    }
    if (days < 10) return { top: 'Mùng', num: days + 1, bot: 'Tết', head: 'Chúc mừng năm mới Đinh Mùi!', sub: 'Đóm chúc cả nhà năm Dê khỏe re, sáng rực cả năm.' };
    return { top: 'Xuân', num: 'Mùi', bot: '2027', head: 'Xuân Đinh Mùi 2027', sub: 'Hết Tết nhưng bàn vẫn mở, cả nhà vào chơi tiếp.' };
  }
  function drawLich() {
    const l = lich();
    $('#lichTop').textContent = l.top; $('#lichNum').textContent = l.num; $('#lichBot').textContent = l.bot;
    $('#lichHead').textContent = l.head; $('#lichSub').textContent = l.sub;
  }
  drawLich();
  setInterval(drawLich, 60000);

  const rnd = (a, b) => a + Math.random() * (b - a);
  const n = window.innerWidth <= 640 ? 14 : 28;
  $('#hoaRoi').innerHTML = Array.from({ length: n }, (_, i) => {
    const t = rnd(11, 19);
    return `<i class="${i % 3 ? '' : 'mai'}" style="--x:${((i + Math.random()) / n * 100).toFixed(1)}%;--s:${rnd(9, 17).toFixed(1)}px;--t:${t.toFixed(1)}s;--l:${rnd(2.4, 4.4).toFixed(1)}s;--d:-${rnd(0, t).toFixed(1)}s"></i>`;
  }).join('');

  $('#cuoiDe').addEventListener('click', () => {
    const el = $('#cuoiDe');
    el.classList.remove('nhay'); void el.offsetWidth; el.classList.add('nhay');
    window.Mascot && window.Mascot.say('de');
  });
  window.TetLich = lich;
})();
