/* Hình 3D cho từng trò: ảnh dựng sẵn trong img/toy, tên file trùng id của trò.
   Trò mới chưa có ảnh thì trả về rỗng, trang chủ sẽ hiện icon của trò đó. */
(function () {
  const TOYS = new Set(['caro', 'cotuong', 'cothu', 'baucua', 'xidach', 'tienlen', 'phom', 'loto', 'vongquay', 'doangia', 'tracnghiem', 'duxuan', 'ran', 'sung', 'huc', 'bom', 'vo']);
  window.gameArt = (id) => (TOYS.has(id) ? `<img class="gart" src="img/toy/${id}.webp" alt="" width="440" height="440" decoding="async">` : '');
})();
