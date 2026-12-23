'use strict';
const test = require('node:test');
const assert = require('node:assert');
const SONGS = require('../public/js/noelsongs');

test('nhạc Noel: ô nhịp đủ phách và mỗi ô có hợp âm', () => {
  for (const s of SONGS) {
    s.bars.forEach((len, i) => assert.equal(len, s.bar, `${s.name} ô ${i + 1}`));
    assert.equal(s.harmony.length, s.bars.length, s.name);
    for (const f of [...Object.values(s.at).map((n) => n.f), ...s.harmony.flat(2)]) assert.ok(f > 100 && f < 1100, `${s.name}: ${f}`);
  }
});
