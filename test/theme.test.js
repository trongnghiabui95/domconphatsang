const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const src = (f) => fs.readFileSync(path.join(__dirname, '../public/js', f), 'utf8');

function themeOn(iso, saved = {}) {
  const now = new Date(iso);
  const window = { dispatchEvent() {} };
  vm.runInNewContext(src('theme.js'), {
    window, Event: class {}, Date: class extends Date { constructor() { super(now); } },
    localStorage: { getItem: (k) => saved[k] || null, setItem() {} },
    document: { documentElement: { dataset: {} }, querySelector: () => null },
  });
  return window.Theme.get();
}
test('Noel tới hết 25/12, sau đó là Tết', () => {
  assert.equal(themeOn('2026-12-01T12:00:00'), 'noel');
  assert.equal(themeOn('2026-12-25T12:00:00'), 'noel');
  assert.equal(themeOn('2026-12-26T12:00:00'), 'tet');
  assert.equal(themeOn('2027-01-10T12:00:00'), 'tet');
  assert.equal(themeOn('2026-12-29T12:00:00', { 'dom.theme.noel.2026': 'noel' }), 'tet', 'lựa chọn mùa cũ không giữ lại Noel');
  assert.equal(themeOn('2027-01-10T12:00:00', { 'dom.theme.tet.2027': 'noel' }), 'noel');
});

test('tờ lịch đếm ngày tới mùng 1 Tết Đinh Mùi theo giờ Việt Nam', () => {
  const el = () => ({ classList: { remove() {}, add() {} }, addEventListener() {} });
  const window = { innerWidth: 400 };
  vm.runInNewContext(src('tet.js'), { window, document: { querySelector: el }, setInterval() {} });
  const at = (iso) => { const l = window.TetLich(Date.parse(iso)); return `${l.top} ${l.num} ${l.bot}`; };
  assert.equal(at('2026-12-29T17:00:00+07:00'), 'Còn 39 ngày');
  assert.equal(at('2027-02-04T23:59:00+07:00'), 'Còn 2 ngày');
  assert.equal(at('2027-02-05T00:00:00+07:00'), 'Còn 24 giờ');
  assert.equal(at('2027-02-05T23:30:00+07:00'), 'Còn 1 giờ');
  assert.equal(at('2027-02-06T00:00:00+07:00'), 'Mùng 1 Tết');
  assert.equal(at('2027-02-08T10:00:00+07:00'), 'Mùng 3 Tết');
  assert.equal(at('2027-02-20T10:00:00+07:00'), 'Xuân Mùi 2027');
});
