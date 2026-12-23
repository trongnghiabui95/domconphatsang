// Bốn bài Noel cổ điển đã thuộc phạm vi công cộng, phối lại bằng Web Audio (không lời, không dùng bản thu của ai).
// Mỗi nốt ghi "tên:số nốt móc đơn", "_" là lặng, "|" ngăn ô nhịp. Hợp âm mỗi ô một cái, "G/C" là đổi giữa ô.
(function (root) {
  const JINGLE_HOOK = 'E5:2 E5:2 E5:4 | E5:2 E5:2 E5:4 | E5:2 G5:2 C5:3 D5:1 | E5:8 | F5:2 F5:2 F5:3 F5:1 | F5:2 E5:2 E5:2 E5:1 E5:1';
  const DECK_A = 'G5:3 F5:1 E5:2 D5:2 | C5:2 D5:2 E5:2 C5:2 | D5:1 E5:1 F5:1 D5:1 E5:3 D5:1 | C5:2 B4:2 C5:4';
  const SONGS = [
    {
      name: 'Jingle Bells', bar: 8, step: 0.15, drums: true,
      notes: `G4:2 E5:2 D5:2 C5:2 | G4:6 G4:1 G4:1 | G4:2 E5:2 D5:2 C5:2 | A4:8 | A4:2 F5:2 E5:2 D5:2 | B4:8 | G5:2 G5:2 F5:2 D5:2 | E5:8 |
        G4:2 E5:2 D5:2 C5:2 | G4:8 | G4:2 E5:2 D5:2 C5:2 | A4:8 | A4:2 F5:2 E5:2 D5:2 | G5:2 G5:2 G5:2 G5:2 | A5:2 G5:2 F5:2 D5:2 | C5:4 G5:4 |
        ${JINGLE_HOOK} | E5:2 D5:2 D5:2 E5:2 | D5:4 G5:4 | ${JINGLE_HOOK} | G5:2 G5:2 F5:2 D5:2 | C5:8`,
      chords: 'C C C F F G G C C C C F F G G C C C C C F C D G C C C C F C G C',
    },
    {
      name: 'We Wish You a Merry Christmas', bar: 6, step: 0.17, drums: true,
      notes: `_:4 G4:2 | C5:2 C5:1 D5:1 C5:1 B4:1 | A4:2 A4:2 A4:2 | D5:2 D5:1 E5:1 D5:1 C5:1 | B4:2 G4:2 G4:2 |
        E5:2 E5:1 F5:1 E5:1 D5:1 | C5:2 A4:2 G4:1 G4:1 | A4:2 D5:2 B4:2 | C5:4 G4:2 |
        C5:2 C5:2 C5:2 | B4:4 B4:2 | C5:2 B4:2 A4:2 | G4:4 D5:2 | E5:2 D5:2 C5:2 | G5:2 G4:2 G4:1 G4:1 | A4:2 D5:2 B4:2 | C5:6`,
      chords: 'C C F D G E Am G C C G D G C C G C',
    },
    {
      name: 'Silent Night', bar: 6, step: 0.29, drums: false,
      notes: `G4:3 A4:1 G4:2 | E4:6 | G4:3 A4:1 G4:2 | E4:6 | D5:4 D5:2 | B4:6 | C5:4 C5:2 | G4:6 |
        A4:4 A4:2 | C5:3 B4:1 A4:2 | G4:3 A4:1 G4:2 | E4:6 | A4:4 A4:2 | C5:3 B4:1 A4:2 | G4:3 A4:1 G4:2 | E4:6 |
        D5:4 D5:2 | F5:3 D5:1 B4:2 | C5:6 | E5:6 | C5:2 G4:2 E4:2 | G4:3 F4:1 D4:2 | C4:6 | _:6`,
      chords: 'C C C C G G C C F F C C F F C C G G C C C G C C',
    },
    {
      name: 'Deck the Halls', bar: 8, step: 0.15, drums: true,
      notes: `${DECK_A} | ${DECK_A} | D5:3 E5:1 F5:2 D5:2 | E5:3 F5:1 G5:2 D5:2 | E5:1 F#5:1 G5:2 A5:1 B5:1 C6:2 | B5:2 A5:2 G5:4 |
        G5:3 F5:1 E5:2 D5:2 | C5:2 D5:2 E5:2 C5:2 | A5:1 A5:1 A5:1 A5:1 G5:3 F5:1 | E5:2 D5:2 C5:4`,
      chords: 'C C G/C G/C C C G/C G/C G C C D/G C C F/C G/C',
    },
  ];
  const SEMI = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  const freq = (name) => {
    const m = /^([A-G]#?)(\d)$/.exec(name);
    return 440 * 2 ** ((SEMI[m[1]] + (Number(m[2]) - 4) * 12 - 9) / 12);
  };
  const chord = (c) => { // ba nốt hợp âm, gốc nằm trong quãng tám 3
    const base = freq(c.replace('m', '') + '3');
    return [0, c.endsWith('m') ? 3 : 4, 7].map((s) => base * 2 ** (s / 12));
  };
  for (const s of SONGS) {
    s.at = {}; // bước -> { f, dur }
    let pos = 0;
    s.bars = s.notes.split('|').map((b) => {
      let len = 0;
      for (const tok of b.trim().split(/\s+/)) {
        const [n, d] = tok.split(':');
        if (n !== '_') s.at[pos] = { f: freq(n), dur: Number(d) };
        pos += Number(d); len += Number(d);
      }
      return len;
    });
    s.length = pos;
    s.harmony = s.chords.split(' ').map((c) => c.split('/').map(chord));
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = SONGS;
  else root.NoelSongs = SONGS;
})(this);
