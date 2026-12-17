// Âm thanh tự tạo bằng Web Audio: nhạc nền ngũ cung ngày Tết + tiếng động trong game.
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

  function schedule() {
    while (nextTime < ctx.currentTime + 0.6) {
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
    pop: (t) => tone(500, t, 0.12, 0.4, 'sine', sfxGain, 1200),
    win: (t) => {
      ['C5', 'E5', 'G5', 'C6', 'G5', 'C6'].forEach((n, i) => pluck(N[n], t + i * 0.11, 0.7, 0.5, sfxGain));
      for (let i = 0; i < 6; i++) noise(t + 0.7 + i * 0.09 + Math.random() * 0.05, 0.08, 0.7, sfxGain, 2500, 0.6); // pháo nổ lách tách
    },
    lose: (t) => ['G4', 'E4', 'D4', 'C4'].forEach((n, i) => tone(N[n], t + i * 0.2, 0.35, 0.35, 'triangle', sfxGain, N[n] * 0.97)),
    error: (t) => tone(180, t, 0.15, 0.3, 'square', sfxGain, 140),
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
    if (!box) return;
    box.innerHTML = `<button class="snd ${store.music ? 'on' : ''}" data-k="music" title="Nhạc nền" aria-pressed="${store.music}">${store.music ? '🎵' : '🔇'}</button>`
      + `<button class="snd ${store.sfx ? 'on' : ''}" data-k="sfx" title="Tiếng động" aria-pressed="${store.sfx}">${store.sfx ? '🔔' : '🔕'}</button>`;
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#soundBox [data-k]');
    if (!b) return;
    init();
    if (b.dataset.k === 'music') {
      store.music = !store.music;
      if (store.music) { if (ctx.state === 'suspended') ctx.resume(); startMusic(); } else stopMusic();
    } else { store.sfx = !store.sfx; play('click'); }
    drawToggles();
  });
  drawToggles();
  window.Sound = { play };
})();
