// Chủ đề theo mùa: Noel hoặc Tết. Nạp ở <head> để trang không nháy màu khi mở.
// Tháng 12 mặc định là Noel, các tháng khác là Tết; ai bấm nút đổi thì giữ lựa chọn đó tới hết mùa.
(function () {
  const now = new Date();
  const season = now.getMonth() === 11 ? 'noel' : 'tet';
  const KEY = `dom.theme.${season}.${now.getFullYear()}`;
  const TITLE = { noel: 'Đóm Con Phát Sáng · Sân chơi Noel', tet: 'Đóm Con Phát Sáng · Sân chơi Tết' };
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* trình duyệt chặn lưu trữ */ }
  let theme = TITLE[saved] ? saved : season;

  function apply() {
    document.documentElement.dataset.theme = theme;
    document.title = TITLE[theme];
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'noel' ? '#071a24' : '#0b1026';
  }
  apply();
  window.Theme = {
    get: () => theme,
    isNoel: () => theme === 'noel',
    toggle() {
      theme = theme === 'noel' ? 'tet' : 'noel';
      try { localStorage.setItem(KEY, theme); } catch { /* bỏ qua */ }
      apply();
      window.dispatchEvent(new Event('themechange'));
    },
  };
})();
