/* Ảnh mặt người chơi, dùng chung cho các trò thời gian thực: chọn ảnh, cắt tròn, gửi cho cả phòng. */
(function () {
  const TAU = Math.PI * 2;
  const FACE_KEY = 'dom.face';
  const FACE_MAX = 14500; // máy chủ nhận tối đa 15.000 ký tự
  const isTouch = window.matchMedia('(pointer: coarse)').matches;

  const myFace = {
    get() { try { return localStorage.getItem(FACE_KEY); } catch (_) { return myFace.mem || null; } },
    set(v) { myFace.mem = v; try { v ? localStorage.setItem(FACE_KEY, v) : localStorage.removeItem(FACE_KEY); } catch (_) { /* chế độ riêng tư */ } },
  };

  // Tải ảnh rồi cắt sẵn thành hình tròn để vẽ lên canvas.
  function round(url) {
    const f = { url, round: null };
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'), n = 160;
      c.width = c.height = n;
      const g = c.getContext('2d');
      g.beginPath(); g.arc(n / 2, n / 2, n / 2, 0, TAU); g.clip();
      g.drawImage(img, 0, 0, n, n);
      f.round = c;
    };
    img.src = url;
    return f;
  }
  const load = (faces, pid, data) => { if (data) faces.set(pid, round(data)); else faces.delete(pid); };

  // Vào phòng thì gửi lại ảnh đã nhớ trên máy này.
  function send(ctx, faces) {
    const data = myFace.get();
    if (!data) return;
    load(faces, ctx.me, data);
    ctx.socket.emit('face', { data }, (r) => { if (r && !r.ok) ctx.toast(r.error); });
  }
  // faces là hàm trả về bảng mặt của phòng đang mở (người chơi có thể đã rời phòng khi chọn ảnh xong).
  function change(ctx, faces, data, onDone) {
    myFace.set(data);
    if (!faces()) return;
    load(faces(), ctx.me, data);
    ctx.socket.emit('face', { data }, (r) => {
      if (r && r.ok) ctx.toast(data ? 'Đã gắn mặt bạn vào game!' : 'Đã gỡ ảnh', true);
      else ctx.toast(r ? r.error : 'Mất kết nối');
    });
    onDone();
  }

  // Hộp chọn ảnh: kéo để canh mặt vào khung tròn, thanh trượt để phóng to.
  function openBox(ctx, faces, onDone) {
    document.querySelector('.rd-modal')?.remove();
    const el = document.createElement('div');
    el.className = 'rd-modal';
    el.innerHTML = `<div class="rd-dialog panel" role="dialog" aria-modal="true" aria-label="Gắn mặt mình">
      <h3>Gắn mặt mình vào game</h3>
      <canvas class="rd-crop" width="480" height="480"></canvas>
      <label class="rd-zoom hidden">Phóng to<input type="range" min="1" max="5" step="0.01" value="1" /></label>
      <p class="rd-note">Chọn ảnh thấy rõ mặt, rồi kéo ảnh cho mặt nằm giữa vòng tròn.</p>
      <div class="rd-btns">
        ${isTouch ? '<button class="btn gold" data-f="cam">Chụp selfie</button>' : ''}
        <button class="btn ${isTouch ? 'ghost' : 'gold'}" data-f="pick">Chọn ảnh</button>
        <button class="btn hidden" data-f="ok">Dùng ảnh này</button>
        ${myFace.get() ? '<button class="btn ghost" data-f="del">Gỡ ảnh</button>' : ''}
        <button class="btn ghost" data-f="close">Đóng</button>
      </div>
      <small class="muted">Người trong phòng sẽ thấy ảnh này. Máy chủ chỉ giữ tạm khi phòng còn mở; máy bạn nhớ ảnh để lần sau khỏi chọn lại.</small>
      <input type="file" accept="image/*" hidden data-i="pick" /><input type="file" accept="image/*" capture="user" hidden data-i="cam" />
    </div>`;
    document.body.appendChild(el);
    const crop = el.querySelector('.rd-crop'), g = crop.getContext('2d'), zoom = el.querySelector('input[type=range]');
    const N = crop.width, R = N * 0.44;
    let img = null, x = 0, y = 0, drag = null, fresh = false;
    const base = () => (2 * R) / Math.min(img.naturalWidth, img.naturalHeight);
    const clampPos = () => {
      const k = base() * zoom.value, mx = Math.max(0, img.naturalWidth * k / 2 - R), my = Math.max(0, img.naturalHeight * k / 2 - R);
      x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
    };
    const put = (c, n, r) => {
      const k = base() * zoom.value * (r / R);
      const w = img.naturalWidth * k, h = img.naturalHeight * k;
      c.drawImage(img, n / 2 + x * (r / R) - w / 2, n / 2 + y * (r / R) - h / 2, w, h);
    };
    const paint = () => {
      g.fillStyle = '#0b1026'; g.fillRect(0, 0, N, N);
      if (img) { clampPos(); put(g, N, R); } else {
        g.font = `${N * 0.4}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('🙂', N / 2, N / 2 + 12);
      }
      g.fillStyle = 'rgba(11,16,38,.72)';
      g.beginPath(); g.rect(0, 0, N, N); g.arc(N / 2, N / 2, R, 0, TAU, true); g.fill();
      g.strokeStyle = '#e8ff6b'; g.lineWidth = 6; g.beginPath(); g.arc(N / 2, N / 2, R, 0, TAU); g.stroke();
    };
    const load = (src, isNew, done) => {
      const im = new Image();
      im.onload = () => {
        img = im; x = y = 0; zoom.value = 1; fresh = isNew;
        el.querySelector('.rd-zoom').classList.toggle('hidden', !isNew);
        el.querySelector('[data-f=ok]').classList.toggle('hidden', !isNew);
        paint(); done && done();
      };
      im.onerror = () => { ctx.toast('Không đọc được ảnh này, thử ảnh JPG hoặc PNG nhé'); done && done(); };
      im.src = src;
    };
    const close = () => { el.remove(); window.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    paint();
    if (myFace.get()) load(myFace.get(), false);
    zoom.oninput = paint;
    crop.onpointerdown = (e) => { if (fresh) { drag = [e.clientX, e.clientY, x, y]; crop.setPointerCapture(e.pointerId); } };
    crop.onpointermove = (e) => {
      if (!drag) return;
      const k = N / crop.getBoundingClientRect().width;
      x = drag[2] + (e.clientX - drag[0]) * k; y = drag[3] + (e.clientY - drag[1]) * k; paint();
    };
    crop.onpointerup = crop.onpointercancel = () => { drag = null; };
    el.querySelectorAll('input[type=file]').forEach((f) => {
      f.onchange = () => {
        if (!f.files[0]) return;
        const url = URL.createObjectURL(f.files[0]);
        load(url, true, () => URL.revokeObjectURL(url));
        f.value = '';
      };
    });
    el.onclick = (e) => {
      if (e.target === el) return close();
      const b = e.target.closest('[data-f]');
      if (!b) return;
      if (b.dataset.f === 'pick' || b.dataset.f === 'cam') el.querySelector(`[data-i=${b.dataset.f}]`).click();
      else if (b.dataset.f === 'del') { change(ctx, faces, null, onDone); close(); }
      else if (b.dataset.f === 'close') close();
      else if (b.dataset.f === 'ok') {
        const c = document.createElement('canvas'), n = 160;
        c.width = c.height = n;
        const o = c.getContext('2d');
        o.fillStyle = '#fff'; o.fillRect(0, 0, n, n);
        put(o, n, n / 2);
        // Máy chủ chỉ nhận ảnh nhỏ: giảm chất lượng dần cho tới khi vừa.
        let q = 0.85, data;
        do { data = c.toDataURL('image/jpeg', q); q -= 0.1; } while (data.length > FACE_MAX && q > 0.1);
        change(ctx, faces, data, onDone);
        close();
      }
    };
  }

  window.Faces = { round, load, send, openBox };
})();
