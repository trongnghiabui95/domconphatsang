// Hiệu ứng ăn mừng khi thắng.
(function () {
  // Đang chơi trò thời gian thực thì linh vật đứng yên, nhường máy cho game.
  setInterval(() => {
    const live = document.querySelector('.rd-live');
    document.body.classList.toggle('live-on', !!(live && live.getClientRects().length));
  }, 500);

  // Pháo hoa nhỏ khi thắng.
  window.burst = function (emoji = '🎆') {
    const fl = document.getElementById('floaters');
    for (let i = 0; i < 10; i++) {
      const el = document.createElement('div');
      el.className = 'floater';
      el.textContent = emoji;
      el.style.left = 10 + Math.random() * 80 + 'vw';
      el.style.animationDelay = Math.random() * 0.6 + 's';
      el.addEventListener('animationend', () => el.remove());
      fl.appendChild(el);
    }
  };
})();
