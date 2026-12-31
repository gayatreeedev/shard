// Generative soundtrack, synthesised live with the Web Audio API.
// Every note is generated in the browser, so there are no audio files and nothing to license.
// Four songs to choose from; each loops a 32-bar arrangement (intro → full → breakdown → full).
window.Music = (() => {
  const SONGS = [
    { name: "Glitch Pulse", bpm: 124, desc: "Minimal techno. Clicky glitch percussion, deep sub bass, bleeps that echo around." },
    { name: "Neon Arp",     bpm: 112, desc: "Synthwave / electro. Rolling arpeggios over a pumping bass and big snare." },
    { name: "Acid Line",    bpm: 128, desc: "Acid house. A squelchy, sweeping 303-style bassline with a four-on-the-floor kick." },
    { name: "Chip Bounce",  bpm: 140, desc: "8-bit chiptune. Bouncy square-wave melody and arps, playful and pixel-y." },
  ];
  const LOOP = 32;

  let ac, out, bus, rev, dly, analyser, noise, timer = null, stopTimer = null;
  let si = 0, step = 0, bar = 0, next = 0, on = false, pat = {}, acidPrev = null;

  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  function rng(a) {
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // ---------- graph ----------
  function setup() {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    out = ac.createGain(); out.gain.value = 0;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    analyser = ac.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.75;
    bus = ac.createGain();
    bus.connect(comp); comp.connect(out); out.connect(analyser); analyser.connect(ac.destination);

    rev = ac.createConvolver(); rev.buffer = impulse(2.4, 2.8);
    const revOut = ac.createGain(); revOut.gain.value = 0.3; rev.connect(revOut); revOut.connect(bus);

    dly = ac.createDelay(2);
    const fb = ac.createGain(); fb.gain.value = 0.38;
    const tone = ac.createBiquadFilter(); tone.type = "lowpass"; tone.frequency.value = 3200;
    dly.connect(tone); tone.connect(fb); fb.connect(dly);
    const dOut = ac.createGain(); dOut.gain.value = 0.3; tone.connect(dOut); dOut.connect(bus);

    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function impulse(sec, decay) {
    const len = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  }
  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function send(node, dest, amount) { const s = ac.createGain(); s.gain.value = amount; node.connect(s); s.connect(dest); }
  function outChain(node, t, o) {
    const g = ac.createGain(); env(g, t, o.a ?? 0.003, o.peak ?? 0.2, o.d ?? 0.2); node.connect(g);
    const p = ac.createStereoPanner(); p.pan.value = o.pan || 0; g.connect(p); p.connect(bus);
    if (o.dly) send(p, dly, o.dly);
    if (o.rv) send(p, rev, o.rv);
  }

  // ---------- generic voices ----------
  // o: type, f (Hz), f0 (start Hz, glides to f), glide, a, d, peak, cut, cutEnd, cutTime, q, pan, dly, rv, detune
  function voice(t, o) {
    const osc = ac.createOscillator(); osc.type = o.type || "sine";
    osc.frequency.setValueAtTime(o.f0 ?? o.f, t);
    if (o.f0 != null) osc.frequency.exponentialRampToValueAtTime(o.f, t + (o.glide || 0.05));
    if (o.detune) osc.detune.value = o.detune;
    let node = osc;
    if (o.cut) {
      const fl = ac.createBiquadFilter(); fl.type = "lowpass"; fl.Q.value = o.q || 1;
      fl.frequency.setValueAtTime(o.cut, t);
      if (o.cutEnd) fl.frequency.exponentialRampToValueAtTime(o.cutEnd, t + (o.cutTime || o.d || 0.2));
      osc.connect(fl); node = fl;
    }
    outChain(node, t, o);
    osc.start(t); osc.stop(t + (o.a ?? 0.003) + (o.d ?? 0.2) + 0.05);
  }
  function hiss(t, o) {
    const s = ac.createBufferSource(); s.buffer = noise;
    const f = ac.createBiquadFilter(); f.type = o.ftype || "highpass"; f.frequency.value = o.f || 8000; f.Q.value = o.q || 1;
    s.connect(f); outChain(f, t, { a: 0.001, ...o });
    s.start(t, Math.random() * 0.5); s.stop(t + (o.d || 0.05) + 0.05);
  }
  const kick = (t, peak = 0.85) => voice(t, { f0: 150, f: 42, glide: 0.12, d: 0.32, peak, a: 0.002 });
  const hat = (t, open, peak) => hiss(t, { f: 7600, d: open ? 0.15 : 0.03, peak: peak ?? (open ? 0.07 : 0.045) });
  const click = (t, r) => hiss(t, { ftype: "bandpass", f: 3000 + r() * 6000, q: 9, d: 0.012, peak: 0.12, pan: r() * 1.4 - 0.7 });
  function clap(t) {
    [0, 0.011, 0.022].forEach(o => hiss(t + o, { ftype: "bandpass", f: 1400, q: 1.2, d: 0.012, peak: 0.16 }));
    hiss(t + 0.03, { ftype: "bandpass", f: 1300, q: 1, d: 0.16, peak: 0.1, rv: 0.3 });
  }
  function snare(t, big) {
    hiss(t, { ftype: "bandpass", f: 1900, q: 0.8, d: big ? 0.22 : 0.14, peak: 0.13, rv: big ? 0.45 : 0.2 });
    voice(t, { f0: 240, f: 165, glide: 0.06, d: 0.09, peak: 0.14 });
  }
  function riser(t, dur) {
    const s = ac.createBufferSource(); s.buffer = noise; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 5;
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(7000, t + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    s.connect(f); f.connect(g); g.connect(bus); send(g, rev, 0.4); s.start(t); s.stop(t + dur + 0.1);
  }
  function chord(t, notes, o) { notes.forEach((m, i) => [-7, 7].forEach(dt => voice(t, { type: "sawtooth", f: mtof(m), detune: dt, pan: (i - 1) * 0.3, ...o }))); }

  // ---------- songs ----------
  const SONG_FX = [
    { // 0 · Glitch Pulse — A minor
      init(r) {
        const pent = [0, 3, 5, 7, 10];
        return { bleeps: Array.from({ length: 32 }, (_, i) => r() < (i % 4 === 0 ? 0.45 : 0.22) ? 81 + pent[Math.floor(r() * 5)] + (r() < 0.3 ? 12 : 0) : null) };
      },
      play(t, s, b, spb, r, full) {
        if (full && s % 4 === 0) kick(t);
        if (full && b >= 4 && (s === 4 || s === 12)) clap(t);
        if (s % 4 === 2) hat(t, false);
        if (s % 2 === 1 && r() < 0.35) click(t, r);
        if (full && [3, 6, 10, 11, 14].includes(s)) {
          const m = 33 + (b % 4 === 3 ? 3 : 0);
          voice(t, { f: mtof(m), d: spb * 1.3, peak: 0.42 });
          voice(t, { type: "triangle", f: mtof(m + 12), d: spb * 1.1, peak: 0.16, cut: 500 });
        }
        const n = pat.bleeps[(b % 2) * 16 + s];
        if (n && b >= 1) voice(t, { f: mtof(n), d: 0.08, peak: 0.11, pan: r() * 1.2 - 0.6, dly: 0.5, rv: 0.2 });
        if (b % 4 === 3 && s >= 12) [0, 0.5].forEach(k => voice(t + spb * k, { type: "square", f: mtof(93), d: 0.02, peak: 0.04, cut: 4000 }));
        if (s === 0 && b % 4 === 0) chord(t, [57, 60, 64], { a: 0.8, d: spb * 16 * 3, peak: 0.022, cut: 900, rv: 0.5 });
      },
    },
    { // 1 · Neon Arp — F#m · D · A · E
      init() { return { prog: [[54, [0, 3, 7]], [50, [0, 4, 7]], [57, [0, 4, 7]], [52, [0, 4, 7]]], seq: [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0, 1, 2, 3, 4, 5] }; },
      play(t, s, b, spb, r, full) {
        const [root, tones] = pat.prog[b % 4];
        const i = pat.seq[s], m = root + 12 + tones[i % 3] + 12 * Math.floor(i / 3);
        const sweep = 1400 + 1100 * Math.sin(b / 4 * Math.PI);
        voice(t, { type: "sawtooth", f: mtof(m), d: spb * 0.9, peak: 0.075, cut: sweep * 1.6, cutEnd: 420, q: 3, pan: s % 2 ? 0.3 : -0.3, dly: 0.35 });
        if (full && s % 2 === 0) voice(t, { type: "sawtooth", f: mtof(root - 12 + (s % 4 === 2 ? 12 : 0)), d: spb * 1.6, peak: 0.24, cut: 750, cutEnd: 180, q: 4 });
        if (full && (s === 0 || s === 8 || s === 10)) kick(t, 0.8);
        if (b >= 2 && (s === 4 || s === 12)) snare(t, true);
        if (full && s % 2 === 0 && s % 4 !== 0) hat(t, s === 14);
        if (s === 0) chord(t, tones.map(x => root + x), { a: 0.25, d: spb * 14, peak: 0.022, cut: 1300, rv: 0.4 });
      },
    },
    { // 2 · Acid Line — E
      init(r) {
        const notes = [0, 0, 12, 3, 7, 10, 0, 15, 5];
        return { acid: Array.from({ length: 16 }, () => ({ on: r() < 0.78, m: 40 + notes[Math.floor(r() * notes.length)], acc: r() < 0.3, slide: r() < 0.22 })) };
      },
      play(t, s, b, spb, r, full) {
        const n = pat.acid[s];
        if (n.on) {
          const base = 220 + 1300 * (0.5 + 0.5 * Math.sin((b * 16 + s) / (16 * 16) * Math.PI * 2));   // 16-bar filter sweep
          const f = mtof(n.m);
          voice(t, { type: "sawtooth", f, f0: n.slide && acidPrev ? acidPrev : undefined, glide: 0.06, d: spb * (n.slide ? 1.6 : 0.85),
            peak: n.acc ? 0.26 : 0.17, cut: base * (n.acc ? 5 : 3), cutEnd: base, cutTime: spb * 0.9, q: 16, dly: 0.15 });
          acidPrev = f;
        }
        if (full && s % 4 === 0) kick(t);
        if (full && s % 4 === 2) hat(t, true);
        if (b >= 1) hat(t, false, 0.025);
        if (full && b >= 4 && (s === 4 || s === 12)) clap(t);
        if (b % 2 === 1 && s === 14) chord(t, [64, 67, 71], { d: spb * 0.6, peak: 0.03, cut: 2200, cutEnd: 600, dly: 0.5, rv: 0.2 });
      },
    },
    { // 3 · Chip Bounce — C · Am · F · G
      init(r) {
        const pent = [0, 2, 4, 7, 9]; let d = 5;
        return {
          prog: [[60, [0, 4, 7]], [57, [0, 3, 7]], [53, [0, 4, 7]], [55, [0, 4, 7]]],
          mel: Array.from({ length: 32 }, (_, i) => {
            if (r() > (i % 4 === 0 ? 0.8 : 0.4)) return null;
            d = Math.max(0, Math.min(9, d + Math.round((r() - 0.5) * 4)));
            return { m: 72 + pent[d % 5] + 12 * Math.floor(d / 5), long: r() < 0.3 };
          }),
        };
      },
      play(t, s, b, spb, r, full) {
        const [root, tones] = pat.prog[b % 4];
        // fast arpeggio: three notes per 16th, the classic chiptune chord
        tones.forEach((x, k) => voice(t + k * spb / 3, { type: "square", f: mtof(root + 12 + x), d: spb / 3 * 0.8, peak: 0.025, a: 0.001 }));
        const n = pat.mel[(b % 2) * 16 + s];
        if (n && b >= 2) voice(t, { type: "square", f: mtof(n.m), d: spb * (n.long ? 1.8 : 0.8), peak: 0.05, a: 0.002, dly: 0.2 });
        if (full && s % 2 === 0) voice(t, { type: "triangle", f: mtof(root - 24 + (s % 4 === 2 ? 12 : 0)), d: spb * 0.9, peak: 0.3, a: 0.002 });
        if (full && (s === 0 || s === 6 || s === 8)) voice(t, { type: "square", f0: 320, f: 50, glide: 0.06, d: 0.08, peak: 0.16, cut: 1800 });
        if (b >= 2 && (s === 4 || s === 12)) hiss(t, { ftype: "lowpass", f: 6000, d: 0.09, peak: 0.12 });
        if (s % 2 === 0) hiss(t, { f: 9000, d: 0.015, peak: 0.03 });
      },
    },
  ];

  function select(i) {
    si = ((i % SONGS.length) + SONGS.length) % SONGS.length;
    bar = 0; step = 0; acidPrev = null;
    pat = SONG_FX[si].init(rng(1000 + si * 77));
    if (ac) {
      dly.delayTime.setValueAtTime((60 / SONGS[si].bpm) * 0.75, ac.currentTime);
      if (timer) next = ac.currentTime + 0.06;
    }
  }

  const songRng = rng(4242);
  function schedule(t) {
    const spb = 60 / SONGS[si].bpm / 4, s = step % 16, b = bar % LOOP;
    const full = b >= 2 && !(b >= 24 && b < 28);           // intro and breakdown drop the drums
    if (b === 27 && s === 0) riser(t, spb * 16);
    SONG_FX[si].play(t, s, b, spb, songRng, full);
  }
  function tick() {
    const ahead = document.hidden ? 1.5 : 0.15;
    while (next < ac.currentTime + ahead) {
      schedule(next);
      next += 60 / SONGS[si].bpm / 4;
      step++;
      if (step % 16 === 0) bar++;
    }
  }

  // ---------- public ----------
  function start() {
    if (!ac) { setup(); select(si); }
    clearTimeout(stopTimer);
    ac.resume();
    if (!timer) { next = ac.currentTime + 0.06; timer = setInterval(tick, 25); }
    const t = ac.currentTime;
    out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t);
    out.gain.linearRampToValueAtTime(0.85, t + 0.8);
    on = true;
  }
  function stop() {
    if (!ac) return;
    on = false;
    const t = ac.currentTime;
    out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t);
    out.gain.linearRampToValueAtTime(0, t + 0.4);
    stopTimer = setTimeout(() => { clearInterval(timer); timer = null; ac.suspend(); }, 500);
  }
  const bins = new Uint8Array(128);
  function levels() { if (!analyser) return null; analyser.getByteFrequencyData(bins); return bins; }

  select(0);
  return {
    songs: SONGS,
    select, start, stop,
    toggle() { on ? stop() : start(); return on; },
    get on() { return on; },
    get song() { return si; },
    levels,
  };
})();
