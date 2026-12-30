/* Cờ thú: bàn cỏ, sông, bẫy, hang và mặt thú 3D (img/thu). Khung bàn cờ, đồng hồ, đi lại… dùng chung với cờ tướng (chessTable ở games.js). */
(function () {
  const { chessTable } = window.GameUI;
  const NAME = { E: 'Voi', L: 'Sư tử', T: 'Hổ', P: 'Báo', W: 'Sói', D: 'Chó', C: 'Mèo', R: 'Chuột' };
  const RANK = { E: 8, L: 7, T: 6, P: 5, W: 4, D: 3, C: 2, R: 1 };
  const isTrap = (r, c) => ((r === 8 || r === 0) && (c === 2 || c === 4)) || ((r === 7 || r === 1) && c === 3);
  const inTrapOf = (r, c) => (r === undefined || !isTrap(r, c) ? null : r > 4 ? 'r' : 'b');
  const nextToDen = (r, c, col) => Math.abs(r - (col === 'r' ? 8 : 0)) + Math.abs(c - 3) === 1;
  const img = (t) => `<img src="img/thu/${t}.webp" alt="" width="192" height="192" draggable="false">`;

  function board(flip = false) {
    const wet = (r, c) => r >= 3 && r <= 5 && c !== 0 && c !== 3 && c !== 6;
    const INK = { r: '#c8152f', b: '#1d57c9' };
    let s = `<svg viewBox="0 0 700 900" aria-hidden="true"><defs>
      <linearGradient id="ctWater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5cc3f2"/><stop offset="1" stop-color="#2f93dc"/></linearGradient></defs>
      <rect width="700" height="900" fill="#8fce6a"/>`;
    for (let r = 0; r < 9; r++) for (let c = 0; c < 7; c++) {
      if (!wet(r, c) && (r + c) % 2) s += `<rect x="${c * 100}" y="${r * 100}" width="100" height="100" fill="#7fc25b"/>`;
    }
    // Bụi cỏ nhỏ cho mặt đất đỡ trống
    s += '<g stroke="#5a9f3d" stroke-width="5" stroke-linecap="round" fill="none">';
    for (const [x, y] of [[30, 180], [660, 130], [70, 470], [340, 330], [360, 590], [640, 460], [40, 780], [655, 730], [250, 260], [445, 660]]) s += `<path d="M${x} ${y}q-3-12-10-18M${x + 6} ${y}v-22M${x + 12} ${y}q3-12 10-18"/>`;
    s += '</g>';
    for (const x of [100, 400]) {
      s += `<rect x="${x + 4}" y="304" width="192" height="292" rx="34" fill="url(#ctWater)" stroke="#e9d9a0" stroke-width="8"/>
        <path d="M${x + 100} 312V588M${x + 12} 400H${x + 188}M${x + 12} 500H${x + 188}" stroke="#fff" stroke-opacity=".28" stroke-width="3"/>
        <g stroke="#fff" stroke-opacity=".6" stroke-width="5" stroke-linecap="round" fill="none">`;
      for (const [dx, dy] of [[24, 340], [126, 372], [30, 455], [122, 470], [28, 560], [126, 545]]) s += `<path d="M${x + dx} ${dy}q12-10 24 0t24 0"/>`;
      s += '</g>';
    }
    for (const top of [true, false]) {
      const own = top === !flip ? 'b' : 'r', y = (r) => (top ? r : 8 - r) * 100, k = INK[own];
      for (const [r, c] of [[0, 2], [0, 4], [1, 3]]) {
        const cx = c * 100 + 50, cy = y(r) + 50;
        s += `<circle cx="${cx}" cy="${cy}" r="41" fill="#6b4a2b" fill-opacity=".5"/><circle cx="${cx}" cy="${cy}" r="41" fill="none" stroke="${k}" stroke-width="6"/>
          <g stroke="#f6e6c2" stroke-width="4" stroke-linecap="round">${[-22, 0, 22].map((d) => { const h = Math.sqrt(35 * 35 - d * d).toFixed(0); return `<path d="M${cx + d} ${cy - h}V${cy + +h}M${cx - h} ${cy + d}H${cx + +h}"/>`; }).join('')}</g>`;
      }
      const cy = y(0);
      s += `<rect x="306" y="${cy + 6}" width="88" height="88" rx="16" fill="${k}"/><path d="M318 ${cy + 86}V${cy + 54}a32 34 0 0 1 64 0V${cy + 86}Z" fill="#2a1710"/>
        <text x="350" y="${cy + 76}" font-size="25" font-weight="800" fill="#ffe08a" text-anchor="middle" font-family="'Baloo 2', sans-serif">Hang</text>`;
    }
    s += '<g stroke="#3f7d2a" stroke-opacity=".35" stroke-width="2">';
    for (let r = 1; r < 9; r++) s += r > 3 && r < 6 ? `<path d="M0 ${r * 100}H100M300 ${r * 100}H400M600 ${r * 100}H700"/>` : `<path d="M0 ${r * 100}H700"/>`;
    for (let c = 1; c < 7; c++) s += c === 2 || c === 5 ? `<path d="M${c * 100} 0V300M${c * 100} 600V900"/>` : `<path d="M${c * 100} 0V900"/>`;
    return s + '</g></svg>';
  }

  const ranks = () => `<div class="ct-ranks" aria-label="Thứ tự mạnh yếu">${Object.keys(NAME).map((t) => `<span>${img(t)}<b>${RANK[t]}</b><small>${NAME[t]}</small></span>`).join('')}</div>`;
  const RULES = `<ul class="ct-rules">
    <li>Mỗi lượt đi một ô, ngang hoặc dọc. Mạnh ăn yếu, ngang cấp ăn nhau.</li>
    <li><b>Chuột ăn được Voi</b>, còn Voi không ăn được Chuột.</li>
    <li>Chỉ Chuột xuống sông. <b>Sư tử và Hổ nhảy qua sông</b>, có Chuột chắn giữa thì không nhảy được. Dưới nước và trên bờ không ăn nhau.</li>
    <li>Vào <b>bẫy</b> cạnh hang địch thì sức còn 0, quân nào của địch cũng ăn được.</li>
    <li><b>Vào hang địch</b> hoặc ăn hết quân là thắng. Một thế cờ lặp lại 3 lần là hòa.</li></ul>`;
  const help = () => `<details class="ct-help"><summary>Luật chơi và thứ tự quân</summary>${ranks()}${RULES}</details>`;

  const SKIN = {
    rows: 9, cols: 7, cls: 'ct', board, names: NAME, side: { r: 'Đỏ', b: 'Xanh' },
    note: { de: 'nghĩ 2 nước, hay đi lỏng', vua: 'tính trước 4 nước', kho: 'tính sâu, ít khi hở quân' },
    wait: () => `<div class="ct-intro">${ranks()}${RULES}</div>`,
    face: (p, r, c) => { const own = inTrapOf(r, c), weak = own && own !== p.c; return `${img(p.t)}<b class="${weak ? 'weak' : ''}">${weak ? 0 : RANK[p.t]}</b>`; },
    cap: (p) => `<i class="ct-cap ${p.c}">${img(p.t)}</i>`,
    dot: { r: '', b: '' },
    alarm: (p, r, c, g) => p.c !== g.turnColor && nextToDen(r, c, g.turnColor), // địch đang đứng sát hang
    checkText: 'Hang sắp bị chiếm!', shout: 'GIỮ HANG!',
    endShout: (res) => (/vào hang/.test(res) ? 'VÀO HANG!' : /ăn hết/.test(res) ? 'SẠCH QUÂN!' : null),
    side2: help,
  };
  window.GameUI.cothu = (area, g, ctx) => chessTable(area, g, ctx, SKIN);
})();
