// Chủ đề theo mùa: Noel hoặc Tết. Nạp ở <head> để trang không nháy màu khi mở.
// Từ 1 tới 25 tháng 12 mặc định là Noel, qua Noel là về Tết; ai bấm nút đổi thì giữ lựa chọn đó tới hết mùa.
(function () {
  const now = new Date();
  const dec = now.getMonth() === 11;
  const season = dec && now.getDate() <= 25 ? 'noel' : 'tet';
  // Cuối tháng 12 đã tính là mùa Tết của năm sau, nên lựa chọn Noel cũ không giữ trang ở lại Noel
  const KEY = `dom.theme.${season}.${now.getFullYear() + (dec && season === 'tet' ? 1 : 0)}`;
  const TITLE = { noel: 'Đóm Con Phát Sáng · Sân chơi Noel', tet: 'Đóm Con Phát Sáng · Sân chơi Tết' };
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* trình duyệt chặn lưu trữ */ }
  let theme = TITLE[saved] ? saved : season;

  function apply() {
    document.documentElement.dataset.theme = theme;
    document.title = TITLE[theme];
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'noel' ? '#0f1746' : '#1b0b3a';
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
