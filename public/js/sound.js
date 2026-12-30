// Âm thanh tự tạo bằng Web Audio: nhạc nền theo mùa (Tết ngũ cung, Noel chuông) + tiếng động trong game.
(function () {
  const store = {
    get music() { return localStorage.getItem('dom.music') !== '0'; },
    set music(v) { localStorage.setItem('dom.music', v ? '1' : '0'); },
    get sfx() { return localStorage.getItem('dom.sfx') !== '0'; },
    set sfx(v) { localStorage.setItem('dom.sfx', v ? '1' : '0'); },
  };
  let ctx = null, master, musicGain, sfxGain, musicTimer = null, step = 0, nextTime = 0;

  function init() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.22; musicGain.connect(master);
    sfxGain = ctx.createGain(); sfxGain.gain.value = 0.6; sfxGain.connect(master);
    return ctx;
  }

  // Một nốt gảy kiểu đàn tranh: sóng tam giác + bội âm, tắt dần nhanh.
  function pluck(freq, t, dur = 0.9, vol = 0.5, out = musicGain, bend = false) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o2.type = 'sine';
    o.frequency.setValueAtTime(freq, t); o2.frequency.setValueAtTime(freq * 2, t);
    if (bend) { o.frequency.setValueAtTime(freq * 0.94, t); o.frequency.exponentialRampToValueAtTime(freq, t + 0.12); }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const g2 = ctx.createGain(); g2.gain.value = 0.25;
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(out);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  function noise(t, dur, vol, out = sfxGain, freq = 2000, q = 1) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(out); src.start(t);
  }
  function tone(freq, t, dur, vol, type = 'sine', out = sfxGain, to = null) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
  }

  /* ----- Nhạc nền: giai điệu ngũ cung vui tươi, lặp 8 ô nhịp ----- */
  // Thang ngũ cung (Do Re Mi Sol La) quanh C5.
  const N = { C4: 261.6, D4: 293.7, E4: 329.6, G4: 392, A4: 440, C5: 523.3, D5: 587.3, E5: 659.3, G5: 784, A5: 880, C6: 1046.5, _: 0 };
  const MELODY = [
    'E5', 'G5', 'A5', 'G5', 'E5', 'D5', 'C5', '_', 'D5', 'E5', 'G5', 'E5', 'D5', '_', 'C5', '_',
    'A4', 'C5', 'D5', 'E5', 'G5', 'E5', 'D5', 'C5', 'D5', '_', 'A4', 'C5', 'D5', '_', '_', '_',
    'E5', 'G5', 'A5', 'C6', 'A5', 'G5', 'E5', '_', 'G5', 'A5', 'G5', 'E5', 'D5', 'E5', 'G5', '_',
    'A5', 'G5', 'E5', 'D5', 'C5', 'D5', 'E5', 'G5', 'E5', 'D5', 'C5', 'A4', 'C5', '_', '_', '_',
  ];
  const BASS = ['C4', 'C4', 'A4', 'A4', 'G4', 'G4', 'C4', 'C4']; // mỗi ô nhịp một nốt (hạ quãng tám)
  const STEP = 0.2; // giây mỗi nốt móc đơn

  /* ----- Nhạc hội chợ cho lô tô: đàn organ + trống cha-cha nhún nhảy, tự soạn ----- */
  const FAIR = [
    'C5', '_', 'E5', 'G5', 'A5', '_', 'G5', 'E5', 'D5', '_', 'E5', 'D5', 'C5', '_', 'A4', '_',
    'C5', '_', 'D5', 'E5', 'G5', '_', 'E5', 'G5', 'A5', '_', 'C6', 'A5', 'G5', '_', '_', '_',
    'A5', '_', 'G5', 'A5', 'C6', '_', 'A5', 'G5', 'E5', '_', 'G5', 'E5', 'D5', '_', 'C5', '_',
    'D5', '_', 'E5', 'G5', 'E5', 'D5', 'C5', 'D5', 'C5', '_', 'G4', 'A4', 'C5', '_', '_', '_',
  ];
  const FAIR_BASS = ['C4', 'C4', 'A4', 'A4', 'G4', 'G4', 'C4', 'G4'];
  const FAIR_STEP = 0.16;
  // Đàn organ điện tử kiểu ban nhạc hội chợ: sóng vuông + răng cưa qua lọc thấp, rung nhẹ.
  function organ(freq, t, dur, vol, out = musicGain) {
    const g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 2600; f.Q.value = 0.7;
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 6; lg.gain.value = freq * 0.006;
    [['square', 1, 0.5], ['sawtooth', 2, 0.25], ['sine', 0.5, 0.5]].forEach(([type, mul, v]) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq * mul, t); og.gain.value = v;
      lfo.connect(lg); lg.connect(o.frequency);
      o.connect(og); og.connect(f); o.start(t); o.stop(t + dur + 0.05);
    });
    lfo.start(t); lfo.stop(t + dur + 0.05);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.setValueAtTime(vol * 0.8, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g); g.connect(out);
  }
  function kick(t, out = musicGain) { tone(130, t, 0.22, 0.6, 'sine', out, 45); }
  function fairStep(i, t) {
    const n = FAIR[i % FAIR.length];
    if (n !== '_') organ(N[n], t, FAIR_STEP * 1.7, 0.16);
    const bar = Math.floor((i % FAIR.length) / 8);
    const root = N[FAIR_BASS[bar % FAIR_BASS.length]] / 2;
    const b = i % 8;
    // Bass nhún: gốc - quãng năm - gốc - quãng năm.
    if (b === 0 || b === 4) pluck(b === 0 ? root : root * 1.5, t, 0.35, 0.5);
    if (b === 6 || b === 7) pluck(root * (b === 6 ? 1.5 : 1.68), t, 0.2, 0.35);
    // Hợp âm đệm nảy ở phách nghịch.
    if (b === 2 || b === 6) [1, 1.25, 1.5].forEach((m) => organ(root * 2 * m, t, 0.12, 0.05));
    // Trống cha-cha: trống cái phách 1 và 3, trống con phách 2 và 4, chũm chọe mỗi nửa phách, "cha-cha" cuối ô.
    if (b === 0 || b === 4) kick(t);
    if (b === 2 || b === 6) noise(t, 0.12, 0.35, musicGain, 1800, 0.8);
    noise(t, 0.03, b % 2 ? 0.08 : 0.14, musicGain, 8000, 1.5);
    if (b === 7) { noise(t, 0.05, 0.25, musicGain, 2600, 4); noise(t + FAIR_STEP / 2, 0.05, 0.25, musicGain, 2600, 4); }
    if (b === 3) tone(800, t, 0.06, 0.12, 'square', musicGain, 780); // mõ gõ
  }

  /* ----- Nhạc Noel: chuông ngân, bass êm và lục lạc xe tuần lộc, hết bài này sang bài kia ----- */
  let song = 0;
  function bell(freq, t, dur, vol) {
    [[1, 1, 1], [2, 0.35, 0.7], [4.2, 0.12, 0.25]].forEach(([mul, v, d]) => tone(freq * mul, t, dur * d, vol * v, 'sine', musicGain));
  }
  function noelStep(t) {
    const s = window.NoelSongs[song];
    const n = s.at[step], b = step % s.bar, waltz = s.bar === 6;
    if (n) bell(n.f, t, Math.max(0.9, n.dur * s.step + 0.7), 0.4);
    const h = s.harmony[Math.floor(step / s.bar)];
    const c = h[h.length > 1 && b >= s.bar / 2 ? 1 : 0];
    if (!s.drums) { // bài êm: rải hợp âm
      if (b === 0) tone(c[0] / 2, t, s.step * 6, 0.35, 'sine', musicGain);
      tone(c[[0, 1, 2, 2, 1, 1][b]], t, 0.9, 0.13, 'triangle', musicGain);
      return;
    }
    if (b === 0 || (!waltz && b === 4)) tone(b && h.length < 2 ? c[2] / 2 : c[0] / 2, t, 0.45, 0.5, 'triangle', musicGain);
    if (waltz ? b === 2 || b === 4 : b === 2 || b === 6) c.forEach((f) => tone(f, t, 0.28, 0.1, 'triangle', musicGain));
    if (b % 2 === 0) noise(t, 0.09, b === 0 ? 0.3 : 0.2, musicGain, 7800, 3);
    else noise(t, 0.05, 0.08, musicGain, 9200, 3);
  }

  const baseMode = () => (window.Theme.isNoel() ? 'noel' : 'normal');
  const barLen = () => (mode === 'noel' ? window.NoelSongs[song].bar : 8);
  let mode = baseMode(), wantMode = mode;
  function schedule() {
    while (nextTime < ctx.currentTime + 0.6) {
      // Chỉ đổi bài ở đầu ô nhịp cho khỏi hụt nhịp.
      if (wantMode !== mode && step % barLen() === 0) { mode = wantMode; step = 0; }
      if (mode === 'fair') { fairStep(step, nextTime); step++; nextTime += FAIR_STEP; continue; }
      if (mode === 'noel') {
        const s = window.NoelSongs[song];
        noelStep(nextTime);
        nextTime += s.step;
        if (++step >= s.length) { step = 0; song = (song + 1) % window.NoelSongs.length; nextTime += 0.6; }
        continue;
      }
      const i = step % MELODY.length;
      const n = MELODY[i];
      if (n !== '_') pluck(N[n], nextTime, 0.8, 0.35, musicGain, i % 8 === 0);
      if (i % 8 === 0) {
        const b = N[BASS[Math.floor(i / 8) % BASS.length]] / 2;
        pluck(b, nextTime, 1.6, 0.4);
        pluck(b * 1.5, nextTime + STEP * 2, 1.0, 0.18);
      }
      // Trống nhỏ + phách gõ kiểu múa lân nhẹ.
      if (i % 4 === 0) { tone(110, nextTime, 0.18, 0.35, 'sine', musicGain, 55); }
      if (i % 4 === 2) noise(nextTime, 0.05, 0.12, musicGain, 3500, 3);
      step++;
      nextTime += STEP;
    }
  }
  function startMusic() {
    if (!init() || musicTimer) return;
    nextTime = ctx.currentTime + 0.1;
    musicTimer = setInterval(schedule, 120);
  }
  function stopMusic() { clearInterval(musicTimer); musicTimer = null; }
  function setMode(m) {
    wantMode = m === 'fair' ? 'fair' : baseMode();
    if (ctx && musicTimer && wantMode !== mode && step % barLen() !== 0) step = Math.ceil(step / barLen()) * barLen(); // vào bài mới ngay ô kế
  }
  // Hạ nhỏ nhạc khi nhà cái đang hô cho nghe rõ.
  function duck(on) {
    if (!ctx) return;
    const t = ctx.currentTime;
    musicGain.gain.cancelScheduledValues(t);
    musicGain.gain.setValueAtTime(musicGain.gain.value, t);
    musicGain.gain.linearRampToValueAtTime(on ? 0.07 : 0.22, t + (on ? 0.15 : 0.6));
  }

  /* ----- Tiếng động ----- */
  const SFX = {
    click: (t) => tone(880, t, 0.06, 0.25, 'triangle'),
    stone: (t) => { tone(220, t, 0.09, 0.6, 'sine', sfxGain, 120); noise(t, 0.04, 0.3, sfxGain, 1800, 2); },
    piece: (t) => { tone(160, t, 0.12, 0.7, 'sine', sfxGain, 90); noise(t, 0.06, 0.5, sfxGain, 1200, 1.5); },
    card: (t) => noise(t, 0.12, 0.6, sfxGain, 4000, 0.8),
    deal: (t) => { for (let i = 0; i < 4; i++) noise(t + i * 0.07, 0.08, 0.45, sfxGain, 4200, 0.8); },
    chip: (t) => { tone(2400, t, 0.05, 0.25, 'square'); tone(3100, t + 0.03, 0.05, 0.18, 'square'); },
    shake: (t) => { for (let i = 0; i < 10; i++) noise(t + i * 0.06, 0.05, 0.5, sfxGain, 900 + Math.random() * 600, 2); },
    turn: (t) => { pluck(N.G5, t, 0.5, 0.4, sfxGain); pluck(N.C6, t + 0.1, 0.6, 0.4, sfxGain); },
    // Đồng hồ cờ: gõ mỗi giây, 3 giây cuối gõ cao hơn, và tiếng báo sắp hết giờ.
    tick: (t) => tone(1000, t, 0.07, 0.35, 'triangle'),
    tickHi: (t) => tone(1500, t, 0.12, 0.5, 'triangle'),
    warn: (t) => { tone(740, t, 0.16, 0.45, 'triangle'); tone(740, t + 0.2, 0.16, 0.45, 'triangle'); },
    pop: (t) => tone(500, t, 0.12, 0.4, 'sine', sfxGain, 1200),
    win: (t) => {
      ['C5', 'E5', 'G5', 'C6', 'G5', 'C6'].forEach((n, i) => pluck(N[n], t + i * 0.11, 0.7, 0.5, sfxGain));
      for (let i = 0; i < 6; i++) noise(t + 0.7 + i * 0.09 + Math.random() * 0.05, 0.08, 0.7, sfxGain, 2500, 0.6); // pháo nổ lách tách
    },
    lose: (t) => ['G4', 'E4', 'D4', 'C4'].forEach((n, i) => tone(N[n], t + i * 0.2, 0.35, 0.35, 'triangle', sfxGain, N[n] * 0.97)),
    // Kèn "tò te" mở màn trước mỗi lần hô số.
    call: (t) => ['G4', 'C5', 'E5', 'G5'].forEach((n, i) => organ(N[n], t + i * 0.09, i === 3 ? 0.45 : 0.12, 0.3, sfxGain)),
    // Chiếu tướng: hai tiếng trống dồn + tiếng chiêng ngắn.
    check: (t) => { tone(150, t, 0.2, 0.7, 'sine', sfxGain, 60); tone(150, t + 0.16, 0.25, 0.7, 'sine', sfxGain, 60); tone(330, t + 0.32, 0.9, 0.25, 'triangle', sfxGain, 300); tone(495, t + 0.32, 0.7, 0.12, 'sine', sfxGain, 470); },
    capture: (t) => { tone(200, t, 0.12, 0.8, 'sine', sfxGain, 90); noise(t, 0.08, 0.7, sfxGain, 1500, 1.2); noise(t + 0.06, 0.05, 0.4, sfxGain, 3000, 2); },
    error: (t) => tone(180, t, 0.15, 0.3, 'square', sfxGain, 140),
    // Đấu Súng Đóm
    luc: (t) => { noise(t, 0.09, 0.55, sfxGain, 1500, 0.8); tone(420, t, 0.09, 0.35, 'square', sfxGain, 110); },
    lien: (t) => { noise(t, 0.05, 0.4, sfxGain, 2200, 0.8); tone(520, t, 0.05, 0.22, 'square', sfxGain, 180); },
    chum: (t) => { noise(t, 0.2, 0.9, sfxGain, 900, 0.6); tone(190, t, 0.18, 0.6, 'sine', sfxGain, 55); },
    ngam: (t) => { noise(t, 0.28, 0.8, sfxGain, 2600, 0.5); tone(900, t, 0.25, 0.35, 'sawtooth', sfxGain, 90); },
    phao: (t) => { noise(t, 0.3, 0.5, sfxGain, 700, 1); tone(260, t, 0.3, 0.3, 'triangle', sfxGain, 700); },
    boom: (t) => { noise(t, 0.5, 1, sfxGain, 380, 0.5); tone(110, t, 0.45, 0.9, 'sine', sfxGain, 32); },
    hurt: (t) => { tone(240, t, 0.1, 0.45, 'sawtooth', sfxGain, 120); },
    // Võ Đài Đóm
    vut: (t) => { noise(t, 0.1, 0.28, sfxGain, 1100, 1.6); },
    dam: (t) => { noise(t, 0.09, 0.9, sfxGain, 700, 0.8); tone(170, t, 0.12, 0.8, 'sine', sfxGain, 60); },
    do: (t) => { noise(t, 0.05, 0.4, sfxGain, 2600, 2); tone(520, t, 0.07, 0.25, 'triangle', sfxGain, 380); },
    hitmark: (t) => { tone(1700, t, 0.04, 0.22, 'square'); },
  };
  function play(name) {
    if (!store.sfx || !init() || !SFX[name]) return;
    if (ctx.state === 'suspended') ctx.resume();
    SFX[name](ctx.currentTime + 0.01);
  }

  // Trình duyệt chỉ cho phát âm thanh sau lần chạm đầu tiên.
  function unlock() {
    if (!init()) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (store.music) startMusic();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  }
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend(); else ctx.resume();
  });

  function drawToggles() {
    const box = document.getElementById('soundBox');
    const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const IC = {
      theme: svg('<path d="M12 3l5 7h-3l4 6H6l4-6H7zM12 16v5"/>'),
      music: svg(`<path d="M9 18V6l10-2v11"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/>${store.music ? '' : '<path d="M3 3l18 18"/>'}`),
      sfx: svg(`<path d="M4 10v4h4l5 4V6L8 10z"/>${store.sfx ? '<path d="M16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11"/>' : '<path d="M17 10l4 4m0-4l-4 4"/>'}`),
    };
    if (!box) return;
    const noel = window.Theme.isNoel();
    box.innerHTML = `<button class="snd" data-k="theme" title="${noel ? 'Đổi sang giao diện Tết' : 'Đổi sang giao diện Noel'}" aria-label="${noel ? 'Đổi sang giao diện Tết' : 'Đổi sang giao diện Noel'}">${IC.theme}</button>`
      + `<button class="snd ${store.music ? 'on' : ''}" data-k="music" title="Nhạc nền" aria-pressed="${store.music}">${IC.music}</button>`
      + `<button class="snd ${store.sfx ? 'on' : ''}" data-k="sfx" title="Tiếng động" aria-pressed="${store.sfx}">${IC.sfx}</button>`;
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#soundBox [data-k]');
    if (!b) return;
    if (b.dataset.k === 'theme') { window.Theme.toggle(); return; }
    init();
    if (b.dataset.k === 'music') {
      store.music = !store.music;
      if (store.music) { if (ctx.state === 'suspended') ctx.resume(); startMusic(); } else stopMusic();
    } else { store.sfx = !store.sfx; play('click'); }
    drawToggles();
  });
  drawToggles();
  window.addEventListener('themechange', () => {
    drawToggles();
    if (wantMode !== 'fair') setMode('normal');
  });
  window.Sound = { play, setMode, duck };
})();
