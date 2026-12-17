// Sticker meme tự vẽ: chú Đóm hoạt hình trong các tình huống vui.
(function () {
  // Nhân vật Đóm: thân tròn, mắt to, râu, cánh, đuôi phát sáng.
  function dom({ x = 60, y = 66, s = 1, mood = 'happy', glow = 1, flip = false, arms = 'down' } = {}) {
    const eyes = {
      happy: '<path d="M-11 -6 q4 -6 8 0 M3 -6 q4 -6 8 0" stroke="#1b1b1b" stroke-width="3" fill="none" stroke-linecap="round"/>',
      cry: '<circle cx="-7" cy="-5" r="4" fill="#1b1b1b"/><circle cx="7" cy="-5" r="4" fill="#1b1b1b"/><path d="M-9 -1 q-2 10 -1 16 M9 -1 q2 10 1 16" stroke="#6ec6ff" stroke-width="3.5" fill="none" stroke-linecap="round"/>',
      cool: '<rect x="-15" y="-10" width="12" height="8" rx="3" fill="#111"/><rect x="3" y="-10" width="12" height="8" rx="3" fill="#111"/><path d="M-3 -7 h6" stroke="#111" stroke-width="2"/>',
      shock: '<circle cx="-7" cy="-5" r="5" fill="#fff" stroke="#1b1b1b" stroke-width="2"/><circle cx="7" cy="-5" r="5" fill="#fff" stroke="#1b1b1b" stroke-width="2"/><circle cx="-7" cy="-5" r="2" fill="#1b1b1b"/><circle cx="7" cy="-5" r="2" fill="#1b1b1b"/>',
      star: '<path d="M-7 -11 l1.8 3.8 4 .5 -3 2.8 .8 4 -3.6 -2 -3.6 2 .8 -4 -3 -2.8 4 -.5z M7 -11 l1.8 3.8 4 .5 -3 2.8 .8 4 -3.6 -2 -3.6 2 .8 -4 -3 -2.8 4 -.5z" fill="#ffd23f" stroke="#b8860b" stroke-width="1"/>',
    }[mood];
    const mouth = {
      happy: '<path d="M-6 6 q6 7 12 0" stroke="#1b1b1b" stroke-width="2.5" fill="#ff7a8a"/>',
      cry: '<path d="M-6 10 q6 -6 12 0" stroke="#1b1b1b" stroke-width="2.5" fill="none" stroke-linecap="round"/>',
      cool: '<path d="M-5 6 q6 4 12 -1" stroke="#1b1b1b" stroke-width="2.5" fill="none" stroke-linecap="round"/>',
      shock: '<ellipse cx="0" cy="8" rx="4" ry="5" fill="#1b1b1b"/>',
      star: '<path d="M-7 5 q7 9 14 0z" fill="#1b1b1b"/>',
    }[mood];
    const arm = {
      down: '<path d="M-16 16 q-10 6 -12 14 M16 16 q10 6 12 14" stroke="#3b2a1a" stroke-width="4" fill="none" stroke-linecap="round"/>',
      up: '<path d="M-16 12 q-12 -6 -14 -20 M16 12 q12 -6 14 -20" stroke="#3b2a1a" stroke-width="4" fill="none" stroke-linecap="round"/>',
      point: '<path d="M-16 16 q-10 6 -12 14 M16 10 q14 -10 20 -26" stroke="#3b2a1a" stroke-width="4" fill="none" stroke-linecap="round"/>',
      hold: '<path d="M-16 16 q-4 10 2 16 M16 16 q4 10 -2 16" stroke="#3b2a1a" stroke-width="4" fill="none" stroke-linecap="round"/>',
    }[arms];
    const g = glow ? '#e8ff6b' : '#5a5f4a';
    return `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})">
      ${glow ? `<circle cx="0" cy="34" r="26" fill="${g}" opacity=".35"/>` : ''}
      <ellipse cx="-20" cy="2" rx="16" ry="10" fill="#fff" opacity=".8" transform="rotate(-25 -20 2)"/>
      <ellipse cx="20" cy="2" rx="16" ry="10" fill="#fff" opacity=".8" transform="rotate(25 20 2)"/>
      <ellipse cx="0" cy="34" rx="14" ry="13" fill="${g}" stroke="#9fb52a" stroke-width="2"/>
      ${arm}
      <path d="M-6 -20 q-6 -16 -14 -18 M6 -20 q6 -16 14 -18" stroke="#3b2a1a" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="-20" cy="-38" r="3.5" fill="${g}"/><circle cx="20" cy="-38" r="3.5" fill="${g}"/>
      <circle cx="0" cy="0" r="21" fill="#6b4a2b" stroke="#3b2a1a" stroke-width="2.5"/>
      <ellipse cx="0" cy="2" rx="16" ry="15" fill="#f6d7b0"/>
      <circle cx="-12" cy="6" r="3" fill="#ff9aa8" opacity=".7"/><circle cx="12" cy="6" r="3" fill="#ff9aa8" opacity=".7"/>
      ${eyes}${mouth}
    </g>`;
  }
  const star = (x, y, r = 5, c = '#fff6b0') => `<path transform="translate(${x} ${y}) scale(${r / 5})" d="M0 -5 l1.5 3.2 3.5 .4 -2.6 2.4 .7 3.5 -3.1 -1.8 -3.1 1.8 .7 -3.5 -2.6 -2.4 3.5 -.4z" fill="${c}"/>`;
  const bg = (c1, c2) => `<defs><radialGradient id="g${c1.slice(1)}" cx="50%" cy="40%"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient></defs><rect width="120" height="120" rx="22" fill="url(#g${c1.slice(1)})"/>`;
  const wrap = (inner) => `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

  const ART = {
    // Nhìn lên bầu trời, vì tinh tú mang tên J97
    tinhtu: wrap(bg('#2a3580', '#0b1026') +
      '<polyline points="18,18 30,18 24,18 24,40 18,46 12,42" fill="none" stroke="#e8ff6b" stroke-width="1.5" stroke-dasharray="3 2"/>' +
      '<polyline points="48,20 56,16 62,24 56,32 48,30 46,24 48,20" fill="none" stroke="#e8ff6b" stroke-width="1.5" stroke-dasharray="3 2"/>' +
      '<polyline points="62,24 60,42 54,48" fill="none" stroke="#e8ff6b" stroke-width="1.5" stroke-dasharray="3 2"/>' +
      '<polyline points="74,18 92,18 82,46" fill="none" stroke="#e8ff6b" stroke-width="1.5" stroke-dasharray="3 2"/>' +
      star(18, 18, 3) + star(30, 18, 3) + star(12, 42, 4) + star(56, 16, 4) + star(54, 48, 3) + star(92, 18, 5) + star(82, 46, 3) + star(108, 30, 2) +
      dom({ x: 66, y: 82, s: .62, mood: 'star', arms: 'point' })),
    // Đom Đóm tắt đèn
    tatden: wrap(bg('#3a3f5c', '#141827') + dom({ x: 60, y: 60, s: .8, mood: 'cry', glow: 0 }) +
      '<text x="88" y="104" font-size="16">💡</text><path d="M92 92 l10 14" stroke="#ff4d4d" stroke-width="3"/>'),
    // Sóng gió
    songgio: wrap(bg('#5ab4ff', '#1d4f9a') +
      '<path d="M38 82 h44 l-8 12 h-28z" fill="#c8722b" stroke="#6b3a12" stroke-width="2"/><path d="M60 82 v-20 l14 14z" fill="#fff"/>' +
      dom({ x: 48, y: 62, s: .5, mood: 'shock', arms: 'up' }) +
      '<path d="M0 98 q15 -14 30 0 t30 0 t30 0 t30 0 v22 h-120z" fill="#2b7cd3"/><path d="M0 106 q15 -10 30 0 t30 0 t30 0 t30 0" stroke="#fff" stroke-width="3" fill="none"/>'),
    // Bạc phận: ví rỗng, xu bay đi
    bacphan: wrap(bg('#7a6a8f', '#2b2238') + dom({ x: 54, y: 58, s: .72, mood: 'cry', arms: 'hold' }) +
      '<rect x="40" y="86" width="28" height="18" rx="4" fill="#8b5a2b" stroke="#4a2c10" stroke-width="2"/><text x="47" y="100" font-size="10" fill="#fff">0đ</text>' +
      '<circle cx="92" cy="40" r="7" fill="#ffcc4d" stroke="#b8860b" stroke-width="2"/><circle cx="104" cy="24" r="5" fill="#ffcc4d" stroke="#b8860b" stroke-width="2"/><circle cx="86" cy="18" r="4" fill="#ffcc4d"/>' +
      '<path d="M76 54 q10 -6 12 -10 M88 34 q8 -6 12 -6" stroke="#fff" stroke-width="1.5" fill="none" stroke-dasharray="2 2"/>'),
    // Lì xì đâu
    lixi: wrap(bg('#ff6b6b', '#9b1027') + dom({ x: 60, y: 54, s: .74, mood: 'shock', arms: 'hold' }) +
      '<rect x="46" y="84" width="28" height="34" rx="4" fill="#d7263d" stroke="#ffcc4d" stroke-width="2.5"/><circle cx="60" cy="96" r="6" fill="#ffcc4d"/><text x="56" y="100" font-size="8" fill="#9b1027" font-weight="900">福</text>' +
      '<text x="88" y="38" font-size="22" font-weight="900" fill="#fff">?</text><text x="18" y="34" font-size="16" font-weight="900" fill="#ffcc4d">?</text>'),
    // Gánh team
    ganh: wrap(bg('#ffd56b', '#d98a1a') +
      '<path d="M8 50 L112 50" stroke="#7a4a1a" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M16 50 v12 M104 50 v12" stroke="#7a4a1a" stroke-width="1.5"/>' +
      dom({ x: 16, y: 78, s: .34, mood: 'happy', arms: 'up' }) + dom({ x: 104, y: 78, s: .34, mood: 'happy', arms: 'up' }) +
      dom({ x: 60, y: 70, s: .6, mood: 'cool', arms: 'up' })),
    // Em gì ơi
    emgi: wrap(bg('#ff9ad5', '#a43c86') + dom({ x: 54, y: 66, s: .8, mood: 'happy', arms: 'point' }) +
      '<path d="M84 22 q16 -10 26 6 q4 14 -14 14 l-8 8 2 -9 q-14 -4 -6 -19z" fill="#fff"/><text x="90" y="34" font-size="13">👋</text>'),
    // Thiên lý ơi: đứng trên đồi nhìn xa
    thienly: wrap(bg('#9be7a0', '#2e8b57') +
      '<circle cx="96" cy="26" r="12" fill="#fff4a8"/><path d="M0 92 q30 -30 60 -6 t60 -10 v44 h-120z" fill="#3f9a4f"/><path d="M0 104 q40 -16 80 0 t40 -4 v20 h-120z" fill="#2c7a3a"/>' +
      dom({ x: 50, y: 62, s: .58, mood: 'happy', arms: 'point', flip: true })),
    // Thắng: Đóm đội vương miện, sáng rực
    win: wrap(bg('#fff3a0', '#f5a623') +
      '<g opacity=".7">' + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<rect x="58" y="4" width="4" height="22" fill="#fff" transform="rotate(${a} 60 60)"/>`).join('') + '</g>' +
      dom({ x: 60, y: 66, s: .82, mood: 'star', arms: 'up' }) +
      '<path d="M44 26 l6 -14 10 10 10 -10 6 14z" fill="#ffcc4d" stroke="#b8860b" stroke-width="2"/>' + star(20, 98, 6) + star(100, 96, 5)),
    // Thua: Đóm tắt đèn ngồi khóc dưới mưa
    lose: wrap(bg('#5b6385', '#1c2033') +
      '<ellipse cx="70" cy="18" rx="30" ry="12" fill="#8890aa"/><ellipse cx="50" cy="22" rx="20" ry="10" fill="#9aa2bb"/>' +
      [24, 40, 56, 72, 88].map((x, i) => `<path d="M${x} ${34 + (i % 2) * 6} l-3 8" stroke="#9ad4ff" stroke-width="2"/>`).join('') +
      dom({ x: 60, y: 72, s: .72, mood: 'cry', glow: 0, arms: 'hold' })),
  };
  const CAPTION = {
    tinhtu: 'Tinh tú mang tên J97', tatden: 'Đom Đóm tắt đèn', songgio: 'Sóng gió', bacphan: 'Bạc phận',
    lixi: 'Lì xì đâu?', ganh: 'Gánh team', emgi: 'Em gì ơi', thienly: 'Thiên lý ơi',
  };
  window.StickerArt = { ART, CAPTION, dom };
})();
