// Đóm Ong: linh vật bay lượn góc màn hình, nói nhảm khi bấm, ăn mừng khi thắng.
(function () {
  const el = document.getElementById('mascot');
  const bubble = document.getElementById('mascotBubble');
  const LINES = {
    idle: [
      'Bzzz… vô bàn đi chờ chi!', 'Năm Mùi chúc cả nhà phát sáng ✨', 'Ai chơi caro hông, Ong chấp 2 nước 🐝',
      'Lì xì xong chưa mà ngồi đây? 🧧', 'Đom Đóm đâu, điểm danh coi!', 'Ong chỉ chích người thua thôi 😤',
      'Bánh chưng ăn chưa? Ăn rồi thì đánh bài!', 'Tối nay ai sáng nhất? 💡',
    ],
    win: [
      'Sáng nhất đêm nay ✨', 'Đom Đóm lên đèn rồi! 💡', 'Lì xì về túi nha 🧧', 'Gánh team như gánh bánh chưng 💪',
      'Ong vàng chích nhẹ một phát 🐝', 'Đỉnh nóc kịch trần! 🎆',
    ],
    lose: [
      'Đom Đóm tắt đèn rồi 😭', 'Hết pin rồi, sạc xíu nha 🔋', 'Ván sau gỡ, Tết còn dài!', 'Thua ván này, thắng ván Tết 🌸',
      'Không sao, Ong vẫn thương 🐝', 'Bình tĩnh, uống ly trà đá đã 🧊',
    ],
  };
  let timer;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  function say(kind = 'idle') {
    bubble.textContent = pick(LINES[kind] || LINES.idle);
    el.classList.remove('jump', 'sad');
    void el.offsetWidth;
    el.classList.add('talk', kind === 'win' ? 'jump' : kind === 'lose' ? 'sad' : 'x');
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('talk', 'jump', 'sad'), 3800);
  }
  el.addEventListener('click', () => say('idle'));
  setTimeout(() => say('idle'), 2500);
  window.Mascot = { say };
})();
