/* Cập nhật giao diện mà không vẽ lại từ đầu: so HTML mới với trang đang có rồi chỉ sửa chỗ khác nhau.
   Nhờ vậy không chớp, không mất chữ đang gõ, không lỡ cú bấm, và hoạt cảnh đang chạy không bị phát lại.
   Quy ước trong HTML:
     data-key / data-id  nhận ra cùng một thứ dù đổi chỗ (quân cờ, lá bài, người chơi). Đổi key là làm mới hẳn.
     data-flip           đổi chỗ thì trượt sang chỗ mới (bảng xếp hạng)
     data-still          giữ nguyên bên trong khi giá trị không đổi (phần do JS tự vẽ, hoặc hình tĩnh nặng). */
(function () {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute('data-key') || n.getAttribute('data-id') : null);
  const kind = (n) => (n.nodeType === 1 ? n.nodeName + ((n.getAttribute('class') || '').trim().split(/\s+/)[0]) : n.nodeName);

  function morph(a, b) {
    if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    const still = b.getAttribute('data-still');
    if (still !== null && still === a.getAttribute('data-still')) return;
    // Đang lật bài: giữ độ trễ ban đầu, đổi giữa chừng thì hoạt cảnh nhảy cóc.
    const flipping = a.classList.contains('reveal') && b.classList.contains('reveal');
    for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value && !(flipping && name === 'style')) a.setAttribute(name, value);
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !(name === 'open' && a.nodeName === 'DETAILS')) a.removeAttribute(name);
    if (a.nodeName === 'INPUT' && a.type === 'checkbox') a.checked = b.hasAttribute('checked');
    kids(a, b);
  }

  function kids(a, b) {
    const keyed = new Map(), free = [];
    for (const c of a.childNodes) {
      const k = keyOf(c);
      if (k === null) free.push(c); else if (keyed.has(k)) keyed.get(k).push(c); else keyed.set(k, [c]);
    }
    const next = [...b.childNodes], out = next.map((n) => {
      const k = keyOf(n), t = kind(n);
      if (k !== null) { const l = keyed.get(k); return l && l.length && l[0].nodeName === n.nodeName ? l.shift() : null; }
      const i = free.findIndex((c) => kind(c) === t);
      return i < 0 ? null : free.splice(i, 1)[0];
    });
    for (const c of free) c.remove();
    for (const l of keyed.values()) for (const c of l) c.remove();
    let cur = a.firstChild;
    out.forEach((m, i) => {
      if (m) morph(m, next[i]); else m = next[i];
      if (m === cur) cur = cur.nextSibling; else a.insertBefore(m, cur);
    });
  }

  const size = (el) => (el.classList.contains('xs') ? 'xs' : el.classList.contains('sm') ? 'sm' : '');
  const movers = (root) => root.querySelectorAll('.card[data-id], [data-flip]');
  const nameOf = (el) => el.dataset.flip || el.dataset.id;

  /* patch(khu, html): cập nhật. Lá bài đổi chỗ thì bay từ chỗ cũ sang chỗ mới.
     from(lá) trả về bộ chọn CSS của nơi lá mới xuất phát (bộ nọc, ghế người đánh); không có thì hiện luôn. */
  function patch(root, html, from) {
    const old = new Map();
    if (!reduce) for (const el of movers(root)) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      old.set(nameOf(el) + size(el), r);
      if (!old.has(nameOf(el))) old.set(nameOf(el), r);
    }
    const t = document.createElement('template');
    t.innerHTML = html;
    kids(root, t.content);
    if (reduce || !root.animate) return;
    // Đo hết rồi mới cho chạy, để trình duyệt chỉ phải tính bố cục một lần.
    const go = [];
    let fresh = 0;
    for (const el of movers(root)) {
      if (el.classList.contains('reveal')) continue;
      let r = old.get(nameOf(el) + size(el)) || old.get(nameOf(el)), wait = 0;
      if (!r) {
        const sel = from && from(el), src = sel && !el.dataset.flip && root.querySelector(sel);
        if (!src) continue;
        const q = src.getBoundingClientRect(), w = Math.min(40, q.width);
        r = { left: q.left + q.width / 2 - w / 2, top: q.top + q.height / 2 - w * 0.7, width: w, isNew: true };
        wait = 34 * fresh++;
      }
      const n = el.getBoundingClientRect(), dx = r.left - n.left, dy = r.top - n.top, k = el.dataset.flip ? 1 : r.width / n.width;
      if (!n.width || (Math.abs(dx) < 2 && Math.abs(dy) < 2 && Math.abs(k - 1) < 0.02)) continue;
      go.push([el, dx, dy, k, wait, r.isNew]);
    }
    for (const [el, dx, dy, k, wait, isNew] of go) {
      el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${k})${isNew ? ' rotate(-14deg)' : ''}`, transformOrigin: '0 0', zIndex: 5, opacity: isNew ? 0.2 : 1 }, { transformOrigin: '0 0', zIndex: 5 }],
        { duration: 340, delay: wait, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
    }
  }

  window.patch = patch;
})();
