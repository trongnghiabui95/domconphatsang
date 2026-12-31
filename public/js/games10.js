/* Cờ thú: bàn gỗ và quân sơn mài dựng 3D sẵn (img/thu). Khung bàn cờ, đồng hồ, đi lại… dùng chung với cờ tướng (chessTable ở games.js). */
(function () {
  const { chessTable } = window.GameUI;
  const NAME = { E: 'Voi', L: 'Sư tử', T: 'Hổ', P: 'Báo', W: 'Sói', D: 'Chó', C: 'Mèo', R: 'Chuột' };
  const RANK = { E: 8, L: 7, T: 6, P: 5, W: 4, D: 3, C: 2, R: 1 };
  const isTrap = (r, c) => ((r === 8 || r === 0) && (c === 2 || c === 4)) || ((r === 7 || r === 1) && c === 3);
  const inTrapOf = (r, c) => (r === undefined || !isTrap(r, c) ? null : r > 4 ? 'r' : 'b');
  const nextToDen = (r, c, col) => Math.abs(r - (col === 'r' ? 8 : 0)) + Math.abs(c - 3) === 1;
  const img = (p) => `<img src="img/thu/${p.c}${p.t}.webp" alt="" width="240" height="240" draggable="false">`;

  // Bàn dựng 3D sẵn, tên file là bên ở phía trên: người đi sau thấy hang Đỏ ở trên.
  const board = (flip = false) => `<img src="img/thu/ban-${flip ? 'r' : 'b'}.webp" alt="" width="1050" height="1350" draggable="false">`;

  const ranks = () => `<div class="ct-ranks" aria-label="Thứ tự mạnh yếu">${Object.keys(NAME).map((t, i) => `<span>${img({ t, c: i % 2 ? 'b' : 'r' })}<b>${RANK[t]}</b><small>${NAME[t]}</small></span>`).join('')}</div>`;
  const RULES = `<ul class="ct-rules">
    <li>Mỗi lượt đi một ô, ngang hoặc dọc. Mạnh ăn yếu, ngang cấp ăn nhau.</li>
    <li><b>Chuột ăn được Voi</b>, còn Voi không ăn được Chuột.</li>
    <li>Chỉ Chuột xuống sông. <b>Sư tử và Hổ nhảy qua sông</b>, có Chuột chắn giữa thì không nhảy được. Dưới nước và trên bờ không ăn nhau.</li>
    <li>Vào <b>bẫy</b> cạnh hang địch thì sức còn 0, quân nào của địch cũng ăn được.</li>
    <li><b>Vào hang địch</b> hoặc ăn hết quân là thắng. Một thế cờ lặp lại 3 lần là hòa.</li></ul>
    <p class="ct-src">Hình thú: <a href="https://game-icons.net" target="_blank" rel="noopener">game-icons.net</a> (Lorc, Delapouite và các tác giả khác), <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>, đã chỉnh sửa.</p>`;
  const help = () => `<details class="ct-help"><summary>Luật chơi và thứ tự quân</summary>${ranks()}${RULES}</details>`;

  const SKIN = {
    rows: 9, cols: 7, cls: 'ct', board, names: NAME, side: { r: 'Đỏ', b: 'Xanh' },
    note: { de: 'nghĩ 2 nước, hay đi lỏng', vua: 'tính trước 4 nước', kho: 'tính sâu, ít khi hở quân' },
    wait: () => `<div class="ct-intro">${ranks()}${RULES}</div>`,
    face: (p, r, c) => { const own = inTrapOf(r, c), weak = own && own !== p.c; return `${img(p)}<b class="${weak ? 'weak' : ''}">${weak ? 0 : RANK[p.t]}</b>`; },
    cap: (p) => `<i class="ct-cap ${p.c}">${img(p)}</i>`,
    dot: { r: '', b: '' },
    alarm: (p, r, c, g) => p.c !== g.turnColor && nextToDen(r, c, g.turnColor), // địch đang đứng sát hang
    checkText: 'Hang sắp bị chiếm!', shout: 'GIỮ HANG!',
    endShout: (res) => (/vào hang/.test(res) ? 'VÀO HANG!' : /ăn hết/.test(res) ? 'SẠCH QUÂN!' : null),
    side2: help,
  };
  window.GameUI.cothu = (area, g, ctx) => chessTable(area, g, ctx, SKIN);
})();
