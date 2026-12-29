// Chú Đóm: linh vật đom đóm bay lượn góc màn hình, nói nhảm khi bấm, ăn mừng khi thắng.
(function () {
  const el = document.getElementById('mascot');
  const bubble = document.getElementById('mascotBubble');
  const LINES = {
    idle: [
      'Lập lòe lập lòe… vô bàn đi chờ chi!', 'Năm Mùi chúc cả nhà phát sáng ✨', 'Ai chơi caro hông, Đóm chấp 2 nước 💡',
      'Lì xì xong chưa mà ngồi đây? 🧧', 'Đom Đóm đâu, điểm danh coi!', 'Đóm chỉ soi đèn cho người thắng thôi 😤',
      'Bánh chưng ăn chưa? Ăn rồi thì đánh bài!', 'Tối nay ai sáng nhất? 💡',
      'Em gì ơi, vô bàn đi! 👋', 'Thiên lý ơi, bàn còn trống ghế nè 🏞️', 'Trạm dừng chân: lì xì xong rồi chơi tiếp 🧧',
      'Nhìn lên bầu trời đi, có tinh tú mang tên J97 đó ⭐',
    ],
    sky: [
      'Ước đi! Sao băng vừa bay qua chòm J97 🌠', 'Tinh tú mang tên J97 đang soi đường cho bạn thắng ⭐',
      'Đom Đóm dưới đất, J97 trên trời ✨', 'Ước một ván tứ quý heo đi 🌠',
    ],
    de: [
      'Be be! Năm Dê vui re, thắng khỏe re 🐐', 'Cưỡi dê đi chúc Tết, ai ra mở cửa coi! 🧧', 'Dê vàng tới ngõ, lộc vào nhà 🌸',
      'Đinh Mùi phát sáng, cả năm phát tài ✨', 'Dê này ăn lá dong, đừng để gần bánh chưng 😅', 'Be be là tiếng dê nói chúc mừng năm mới đó 🎆',
    ],
    win: [
      'Sáng nhất đêm nay ✨', 'Đom Đóm lên đèn rồi! 💡', 'Lì xì về túi nha 🧧', 'Gánh team như gánh bánh chưng 💪',
      'Đóm bật đèn pha luôn nè 🔦', 'Đỉnh nóc kịch trần! 🎆',
      'Hoa hải đường nở, lì xì về nhà 🌺', 'Là một thằng con trai, phải thắng vậy chứ! 💪', 'Ngôi sao sáng nhất bàn hôm nay ⭐',
    ],
    lose: [
      'Đom Đóm tắt đèn rồi 😭', 'Hết pin rồi, sạc xíu nha 🔋', 'Ván sau gỡ, Tết còn dài!', 'Thua ván này, thắng ván Tết 🌸',
      'Không sao, Đóm vẫn soi đường cho 💡', 'Bình tĩnh, uống ly trà đá đã 🧊',
      'Bạc phận quá trời ơi 😭', 'Sóng gió cuộc đời, chỉ là ván bài thôi 🌊', 'Hồng nhan thì bạc phận, kệ, ván sau gỡ!',
    ],
  };
  // Mùa Noel nói câu Noel, trộn với vài câu quanh năm.
  const NOEL = {
    idle: [
      'Giáng Sinh an lành nha cả nhà 🎄', 'Đóm xin làm đèn trên cây thông 💡', 'Ông già Noel kẹt xe rồi, chơi ván đã 🎅',
      'Treo tất chưa? Treo rồi thì vô bàn! 🧦', 'Mũi tuần lộc đỏ, đuôi Đóm sáng, đủ bộ 🦌', 'Lạnh vậy phải ngồi sát vô bàn chơi nè ❄️',
      'Ai chơi caro hông, Đóm chấp 2 nước 💡', 'Nhìn lên bầu trời đi, có tinh tú mang tên J97 đó ⭐',
    ],
    win: [
      'Quà Noel về túi rồi 🎁', 'Sáng hơn ngôi sao trên cây thông ⭐', 'Đom Đóm lên đèn rồi! 💡', 'Ông già Noel cũng phải nể 🎅',
      'Đỉnh nóc kịch trần! 🎆', 'Năm nay chắc ngoan lắm nên thắng 😇',
    ],
    lose: [
      'Đom Đóm tắt đèn rồi 😭', 'Thua ván này, còn quà Noel an ủi 🎁', 'Lạnh quá, tay run nên thua thôi 🥶', 'Ván sau gỡ, đêm Noel còn dài!',
      'Tuần lộc chở xu đi mất rồi 🦌', 'Không sao, Đóm vẫn soi đường cho 💡',
    ],
  };
  let timer;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  function say(kind = 'idle') {
    const set = window.Theme.isNoel() ? { ...LINES, ...NOEL } : LINES;
    bubble.textContent = pick(set[kind] || set.idle);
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
