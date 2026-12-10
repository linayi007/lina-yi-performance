/* =========================================================
   LINA YI — An Immersive Sonic Performance
   Web Audio engine + immersive stage visuals + show logic
   ---------------------------------------------------------
   To use real audio files later: set `src: "audio/xxx.mp3"`
   on a track in WORKS — the player auto-switches from the
   built-in synth demo to file playback.
   ========================================================= */

'use strict';

/* ---------------- Track data ----------------
   light: [r,g,b] stage palette per track (lighting cue)
   mode: particle/light behavior — mist | pulse | fall | beat */
/* ---------------- External profiles ----------------
   Fill in the URLs and everything activates automatically:
   - xhs.url    → the RED button links out; xhs.qr shown when the QR image exists
   - track.links → per-track platform chips (QQ Music / Spotify / …)            */
const SOCIALS = {
  xhs: {
    handle: '10K+ followers — scan or tap to say hi',
    url: 'https://xhslink.com/o/26L1jWxxgJ',
    qr: 'assets/xhs-qr.png',
  },
  qqArtist: 'https://y.qq.com/n/ryqq/singer/002DWmdq3aSuUE',
};

const WORKS = [
  {
    title: '十年之后',
    cat: 'album',
    dur: 236,
    desc: 'Ten Years Later · album «Hi,LUCY!» (2019)',
    mood: 'soundtrack',
    light: [224, 138, 150],
    mode: 'beat',
    src: null,
    links: [{ label: 'QQ Music', url: 'https://y.qq.com/n/ryqq/songDetail/002t03Hi2cKmsS' }],
  },
  {
    title: '机器新娘',
    cat: 'album',
    dur: 295,
    desc: 'The Machine Bride · album «Hi,LUCY!» (2019)',
    mood: 'electronic',
    light: [255, 107, 156],
    mode: 'pulse',
    src: null,
    links: [{ label: 'QQ Music', url: 'https://y.qq.com/n/ryqq/songDetail/003NSgMl1gqzJu' }],
  },
  {
    title: '七月',
    cat: 'album',
    dur: 240,
    desc: 'July · album «Hi,LUCY!» (2019)',
    mood: 'piano',
    light: [243, 226, 196],
    mode: 'fall',
    src: null,
    links: [{ label: 'QQ Music', url: 'https://y.qq.com/n/ryqq/songDetail/000qnk2p19KeGg' }],
  },
  {
    title: '存在',
    cat: 'album',
    dur: 223,
    desc: 'Existence · album «Hi,LUCY!» (2019)',
    mood: 'ambient',
    light: [166, 184, 240],
    mode: 'mist',
    src: null,
    links: [{ label: 'QQ Music', url: 'https://y.qq.com/n/ryqq/songDetail/003P30gU1kNB8o' }],
  },
  {
    title: '跟我一样的你',
    cat: 'single',
    dur: 237,
    desc: 'Someone Like Me · single, from «Lina»',
    mood: 'piano',
    light: [244, 181, 189],
    mode: 'fall',
    src: null,
    links: [{ label: 'QQ Music', url: 'https://y.qq.com/n/ryqq/songDetail/002IT4gc4Y219M' }],
  },
  {
    title: '北京北',
    cat: 'single',
    dur: 272,
    desc: 'North of Beijing · single',
    mood: 'ambient',
    light: [166, 184, 240],
    mode: 'mist',
    src: null,
    links: [{ label: 'QQ Music', url: 'https://y.qq.com/n/ryqq/songDetail/002BSA3q2FeAH6' }],
  },
  {
    title: 'Monsters',
    cat: 'single',
    dur: 247,
    desc: 'Monsters · single',
    mood: 'electronic',
    light: [255, 140, 180],
    mode: 'pulse',
    src: null,
    links: [{ label: 'QQ Music', url: 'https://y.qq.com/n/ryqq/songDetail/0002JlAu3mMISn' }],
  },
];

const DEFAULT_LIGHT = [244, 181, 189];

/* ---------------- Audio engine ---------------- */
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.analyser = null;
    this.volume = 0.8;
    this.muted = false;

    this.fileEl = null;

    this.synthNodes = [];
    this.synthTimer = null;
    this.startedAt = 0;
    this.pauseOffset = 0;
    this.currentDur = 0;
    this.isPlaying = false;
    this.usingFile = false;
  }

  ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.scratch = this.ctx.createBiquadFilter(); // vinyl scratch lowpass
      this.scratch.type = 'lowpass';
      this.scratch.frequency.value = 19000;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.master.connect(this.scratch);
      this.scratch.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.master.gain.value = this.volume;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = this.muted ? 0 : v;
    if (this.fileEl) this.fileEl.volume = v;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
    if (this.fileEl) this.fileEl.muted = this.muted;
    return this.muted;
  }

  play(track, offset = 0) {
    this.ensureCtx();
    this.stopInternal();
    this.currentDur = track.dur;

    if (track.src) {
      this.usingFile = true;
      this.fileEl = new Audio(track.src);
      this.fileEl.crossOrigin = 'anonymous';
      const src = this.ctx.createMediaElementSource(this.fileEl);
      src.connect(this.master);
      this.fileEl.volume = this.volume;
      this.fileEl.muted = this.muted;
      this.fileEl.currentTime = offset;
      this.fileEl.play();
      this.fileEl.onloadedmetadata = () => {
        if (isFinite(this.fileEl.duration)) this.currentDur = this.fileEl.duration;
      };
      this.synthNodes = [src];
    } else {
      this.usingFile = false;
      this.startSynth(track.mood, track.dur, offset);
    }

    this.startedAt = this.ctx.currentTime - offset;
    this.pauseOffset = offset;
    this.isPlaying = true;
  }

  pause() {
    if (!this.isPlaying) return;
    this.pauseOffset = this.getTime();
    this.stopInternal();
    this.isPlaying = false;
  }

  resume(track) {
    this.play(track, this.pauseOffset);
  }

  stopInternal() {
    if (this.fileEl) {
      this.fileEl.pause();
      this.fileEl = null;
    }
    this.synthNodes.forEach(n => { try { n.stop ? n.stop() : n.disconnect(); } catch (e) {} });
    this.synthNodes = [];
    if (this.synthTimer) { clearInterval(this.synthTimer); this.synthTimer = null; }
  }

  getTime() {
    if (!this.isPlaying) return this.pauseOffset;
    if (this.usingFile && this.fileEl) return this.fileEl.currentTime;
    if (!this.ctx) return 0;
    return Math.min(this.ctx.currentTime - this.startedAt, this.currentDur);
  }

  seek(t, track) {
    const clamped = Math.max(0, Math.min(t, this.currentDur - 0.1));
    if (this.isPlaying) this.play(track, clamped);
    else this.pauseOffset = clamped;
  }

  /* ============ Generative synth demos ============ */
  startSynth(mood, dur, offset) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.master);
    out.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 1.2);
    this.synthNodes.push(out);

    const startFrom = ctx.currentTime;
    const total = dur - offset;

    const builders = {
      ambient:     () => this.buildAmbient(out, startFrom, total),
      electronic:  () => this.buildElectronic(out, startFrom, total),
      piano:       () => this.buildPiano(out, startFrom, total),
      soundtrack:  () => this.buildSoundtrack(out, startFrom, total),
    };
    (builders[mood] || builders.ambient)();

    const endTimer = setTimeout(() => {
      if (this.onEnded) this.onEnded();
    }, total * 1000);
    this.synthNodes.push({ stop: () => clearTimeout(endTimer), disconnect() {} });
  }

  tone(dest, freq, t0, t1, type = 'sine', peak = 0.2) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.4, (t1 - t0) * 0.3));
    g.gain.linearRampToValueAtTime(0.0001, t1);
    osc.connect(g).connect(dest);
    osc.start(t0);
    osc.stop(t1 + 0.05);
    this.synthNodes.push(osc, g);
  }

  buildAmbient(out, t0, total) {
    const root = 110;
    [1, 1.5, 2, 2.997].forEach((ratio, i) => {
      const seg = 8;
      for (let t = 0; t < total; t += seg) {
        this.tone(out, root * ratio * (i % 2 ? 1.122 : 1), t0 + t, t0 + t + seg + 2, 'sine', 0.09);
      }
    });
    for (let t = 4; t < total; t += 8) {
      this.tone(out, 880, t0 + t, t0 + t + 3.5, 'sine', 0.06);
      this.tone(out, 1320, t0 + t, t0 + t + 2.5, 'sine', 0.025);
    }
  }

  buildElectronic(out, t0, total) {
    const beat = 0.5;
    const bassSeq = [55, 55, 82.4, 65.4, 55, 55, 98, 73.4];
    const arpSeq = [440, 554.4, 659.3, 880, 659.3, 554.4];
    for (let t = 0; t < total; t += beat) {
      const i = Math.round(t / beat);
      if (i % 2 === 0) this.tone(out, bassSeq[(i / 2) % bassSeq.length], t0 + t, t0 + t + 0.42, 'sawtooth', 0.11);
      if (i % 4 === 0) this.tone(out, 60, t0 + t, t0 + t + 0.12, 'sine', 0.32);
      this.tone(out, arpSeq[i % arpSeq.length] * 2, t0 + t, t0 + t + 0.16, 'square', 0.03);
    }
  }

  buildPiano(out, t0, total) {
    const chords = [
      [261.6, 329.6, 392.0],
      [220.0, 261.6, 329.6],
      [174.6, 220.0, 261.6],
      [196.0, 246.9, 293.7],
    ];
    const bar = 3.2;
    for (let t = 0, i = 0; t < total; t += bar, i++) {
      const chord = chords[i % chords.length];
      chord.forEach((f, j) => {
        this.tone(out, f, t0 + t + j * 0.06, t0 + t + bar * 0.95, 'triangle', 0.12);
        this.tone(out, f * 2, t0 + t + j * 0.06, t0 + t + bar * 0.6, 'sine', 0.04);
      });
      const mel = chord[2] * 2;
      this.tone(out, mel, t0 + t + bar * 0.5, t0 + t + bar, 'sine', 0.07);
    }
  }

  buildSoundtrack(out, t0, total) {
    const root = 73.4;
    for (let t = 0; t < total; t += 8) {
      [1, 1.189, 1.498].forEach(r => {
        this.tone(out, root * r * 2, t0 + t, t0 + t + 9, 'sawtooth', 0.035);
        this.tone(out, root * r * 4, t0 + t, t0 + t + 9, 'sine', 0.05);
      });
    }
    for (let t = 0; t < total; t += 1) {
      this.tone(out, 50, t0 + t, t0 + t + 0.1, 'sine', 0.28);
      this.tone(out, 50, t0 + t + 0.22, t0 + t + 0.3, 'sine', 0.18);
    }
  }

  /* average frequency energy 0..1 for stage visuals */
  getEnergy() {
    if (!this.analyser || !this.isPlaying) return 0;
    const arr = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(arr);
    let sum = 0;
    const n = Math.floor(arr.length * 0.7);
    for (let i = 0; i < n; i++) sum += arr[i];
    return sum / (n * 255);
  }

  getAnalyserData(arr) {
    if (!this.analyser) return null;
    this.analyser.getByteFrequencyData(arr);
    return arr;
  }
}

/* ---------------- App state ---------------- */
const engine = new AudioEngine();
let currentIndex = -1;
let visibleIndices = WORKS.map((_, i) => i);

/* ---------------- DOM refs ---------------- */
const $ = id => document.getElementById(id);
const trackList = $('trackList');
const player = $('player');
const playBtn = $('playBtn');
const prevBtn = $('prevBtn');
const nextBtn = $('nextBtn');
const muteBtn = $('muteBtn');
const volumeSlider = $('volumeSlider');
const playerTitle = $('playerTitle');
const playerCat = $('playerCat');
const progressWrap = $('progressWrap');
const progressFill = $('progressFill');
const timeLabel = $('timeLabel');
const vizCanvas = $('vizCanvas');
const stageCanvas = $('stage');
const nav = $('nav');
const heroPlayBtn = $('heroPlayBtn');
const performerVideo = $('performerVideo');
const encoreBtn = $('encoreBtn');
const encoreOverlay = $('encoreOverlay');
const encoreBackdrop = $('encoreBackdrop');
const encoreClose = $('encoreClose');
const performerFigure = document.querySelector('.performer');
/* ---------------- Icons (inline SVG — identical on every device) ---------------- */
const ICONS = {
  play:  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z"/></svg>',
  prev:  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h2.4v14H6zM18 5.5v13L8.6 12z"/></svg>',
  next:  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.6 5H18v14h-2.4zM6 5.5v13l9.4-6.5z"/></svg>',
  vol:   '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 9v6h4l5 4.5v-15L8 9H4z"/><path d="M16 8.6a4.4 4.4 0 010 6.8l-1-1.2a2.8 2.8 0 000-4.4l1-1.2zM18.2 6a8 8 0 010 12l-1-1.2a6.4 6.4 0 000-9.6l1-1.2z"/></svg>',
  mute:  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 9v6h4l5 4.5v-15L8 9H4z"/><path d="M16.2 9.4l1.4 1.4 1.4-1.4 1.1 1.1-1.4 1.5 1.4 1.5-1.1 1.1-1.4-1.4-1.4 1.4-1.1-1.1 1.4-1.5-1.4-1.5z"/></svg>',
};

const HERO_IDLE = `${ICONS.play}<span>&nbsp;Begin the Performance</span>`;
const HERO_PAUSE = `${ICONS.pause}<span>&nbsp;Pause the Performance</span>`;

/* ---------------- Helpers ---------------- */
const fmt = s => {
  s = Math.max(0, Math.floor(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/* ---------------- Render programme ---------------- */
function renderTracks() {
  trackList.innerHTML = '';
  WORKS.forEach((w, i) => {
    const li = document.createElement('li');
    li.className = 'track';
    li.dataset.index = i;
    li.dataset.cat = w.cat;
    li.innerHTML = `
      <span class="track__no">${String(i + 1).padStart(2, '0')}</span>
      <button class="track__play" aria-label="Play ${w.title}">${ICONS.play}</button>
      <div class="track__info">
        <div class="track__title">${w.title}</div>
        <div class="track__desc">${w.desc}</div>
        ${Array.isArray(w.links) && w.links.length
          ? `<div class="track__links">${w.links.map(l =>
              `<a class="track__link" href="${l.url}" target="_blank" rel="noopener" data-link>${l.label} ↗</a>`
            ).join('')}</div>`
          : ''}
      </div>
      <div class="track__eq"><i></i><i></i><i></i><i></i></div>
      <div class="track__meta">
        <span class="track__cat">${w.cat}</span><br/>
        <span>${fmt(w.dur)}</span>
      </div>`;
    li.addEventListener('click', () => onTrackClick(i));
    li.querySelectorAll('[data-link]').forEach(a =>
      a.addEventListener('click', e => e.stopPropagation()));
    trackList.appendChild(li);
  });
}

function refreshTrackStates() {
  document.querySelectorAll('.track').forEach(el => {
    const i = Number(el.dataset.index);
    const active = i === currentIndex && engine.isPlaying;
    el.classList.toggle('is-playing', active);
    el.querySelector('.track__play').innerHTML = active ? ICONS.pause : ICONS.play;
  });
  heroPlayBtn.innerHTML = engine.isPlaying ? HERO_PAUSE : HERO_IDLE;
  const vinylArmEl = $('vinylArm');
  if (vinylArmEl) vinylArmEl.classList.toggle('is-on', engine.isPlaying);
  // she sings while the music plays; the spotlight follows the music
  if (performerVideo) {
    if (engine.isPlaying) {
      const p = performerVideo.play();
      if (p) p.catch(() => {});
    } else {
      performerVideo.pause();
    }
  }
  if (performerFigure) {
    performerFigure.classList.toggle('is-live', engine.isPlaying);
  }
  // lighting cue — switch the stage palette to the current track
  if (engine.isPlaying && currentIndex >= 0) {
    targetLight = WORKS[currentIndex].light || DEFAULT_LIGHT;
    stageMode = WORKS[currentIndex].mode || 'drift';
  } else {
    targetLight = DEFAULT_LIGHT;
    stageMode = 'drift';
  }
}

/* ---------------- Playback control ---------------- */
function playTrack(i, offset = 0) {
  currentIndex = i;
  const track = WORKS[i];
  engine.play(track, offset);
  engine.onEnded = () => nextTrack();
  playerTitle.textContent = track.title;
  playerCat.textContent = track.cat;
  playBtn.innerHTML = ICONS.pause;
  player.classList.add('is-visible');
  if ($('vinylName')) {
    $('vinylName').textContent = track.title;
    $('vinylSide').textContent = `No.${String(i + 1).padStart(2, '0')} · ${track.cat}`;
  }
  player.setAttribute('aria-hidden', 'false');
  refreshTrackStates();
}

function togglePlay() {
  if (currentIndex < 0) { playTrack(0); return; }
  if (engine.isPlaying) {
    engine.pause();
    playBtn.innerHTML = ICONS.play;
  } else {
    engine.resume(WORKS[currentIndex]);
    engine.onEnded = () => nextTrack();
    playBtn.innerHTML = ICONS.pause;
  }
  refreshTrackStates();
}

function onTrackClick(i) {
  if (i === currentIndex) togglePlay();
  else playTrack(i);
}

function stepThroughVisible(dir) {
  if (!visibleIndices.length) return;
  const pos = visibleIndices.indexOf(currentIndex);
  const nextPos = pos < 0
    ? 0
    : (pos + dir + visibleIndices.length) % visibleIndices.length;
  playTrack(visibleIndices[nextPos]);
}

const nextTrack = () => stepThroughVisible(1);
const prevTrack = () => stepThroughVisible(-1);

/* ---------------- Filters ---------------- */
$('filters').addEventListener('click', e => {
  const btn = e.target.closest('.chip');
  if (!btn) return;
  document.querySelectorAll('.chip').forEach(c => c.classList.remove('is-active'));
  btn.classList.add('is-active');
  const f = btn.dataset.filter;

  visibleIndices = [];
  document.querySelectorAll('.track').forEach(el => {
    const match = f === 'all' || el.dataset.cat === f;
    el.classList.toggle('is-hidden', !match);
    if (match) visibleIndices.push(Number(el.dataset.index));
  });
});

/* ---------------- Player events ---------------- */
playBtn.addEventListener('click', togglePlay);
nextBtn.addEventListener('click', nextTrack);
prevBtn.addEventListener('click', prevTrack);

muteBtn.addEventListener('click', () => {
  muteBtn.innerHTML = engine.toggleMute() ? ICONS.mute : ICONS.vol;
});

volumeSlider.addEventListener('input', e => {
  engine.setVolume(e.target.value / 100);
  if (engine.muted && e.target.value > 0) {
    engine.muted = false;
    engine.setVolume(e.target.value / 100);
    muteBtn.innerHTML = ICONS.vol;
  }
});

progressWrap.addEventListener('click', e => {
  if (currentIndex < 0) return;
  const rect = progressWrap.getBoundingClientRect();
  const ratio = (e.clientX - rect.left) / rect.width;
  engine.seek(ratio * engine.currentDur, WORKS[currentIndex]);
});

heroPlayBtn.addEventListener('click', () => {
  if (currentIndex < 0) {
    playTrack(0);
    // jump to her photo — the performance begins
    document.getElementById('about').scrollIntoView({ behavior: 'smooth' });
  } else {
    togglePlay();
  }
});

/* ---------------- Encore reveal ---------------- */
function openEncore() {
  encoreOverlay.classList.add('is-on');
  encoreOverlay.setAttribute('aria-hidden', 'false');
  if (currentIndex < 0) playTrack(0); // the band starts as she returns
}

function closeEncore() {
  encoreOverlay.classList.remove('is-on');
  encoreOverlay.setAttribute('aria-hidden', 'true');
}

if (encoreBtn) {
  encoreBtn.addEventListener('click', openEncore);
  encoreClose.addEventListener('click', closeEncore);
  encoreBackdrop.addEventListener('click', closeEncore);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && encoreOverlay.classList.contains('is-on')) closeEncore();
  });
}

document.addEventListener('keydown', e => {
  const gate = $('gate');
  if (gate && gate.dataset.open === 'false') return;
  if (e.code === 'Space' && !/INPUT|TEXTAREA/.test(e.target.tagName)) {
    e.preventDefault();
    togglePlay();
  }
});

/* ---------------- Progress loop ---------------- */
setInterval(() => {
  if (currentIndex < 0) return;
  const t = engine.getTime();
  const d = engine.currentDur || 1;
  progressFill.style.width = `${Math.min(100, (t / d) * 100)}%`;
  timeLabel.textContent = `${fmt(t)} / ${fmt(d)}`;
}, 150);

/* ---------------- Player visualizer ---------------- */
const vizCtx = vizCanvas.getContext('2d');
const vizData = new Uint8Array(128);

function drawViz() {
  requestAnimationFrame(drawViz);
  const w = vizCanvas.width = vizCanvas.offsetWidth * devicePixelRatio;
  const h = vizCanvas.height = vizCanvas.offsetHeight * devicePixelRatio;
  vizCtx.clearRect(0, 0, w, h);
  if (!engine.isPlaying) return;

  engine.getAnalyserData(vizData);
  const bars = 48;
  const bw = w / bars;
  vizCtx.fillStyle = 'rgba(244, 181, 189, 0.75)';
  for (let i = 0; i < bars; i++) {
    const v = vizData[Math.floor((i / bars) * vizData.length * 0.7)] / 255;
    const bh = Math.max(2, v * h);
    vizCtx.fillRect(i * bw + bw * 0.2, h - bh, bw * 0.6, bh);
  }
}
drawViz();

/* ---------------- Immersive stage (audio-reactive) ---------------- */
const stageCtx = stageCanvas.getContext('2d');
const particles = Array.from({ length: 90 }, () => ({
  x: Math.random(), y: Math.random(),
  r: Math.random() * 2 + 0.4,
  vx: (Math.random() - 0.5) * 0.0006,
  vy: (Math.random() - 0.5) * 0.0006,
  a: Math.random() * 0.5 + 0.15,
}));
let smoothEnergy = 0;

/* lighting cue state */
let targetLight = DEFAULT_LIGHT;
let curLight = [...DEFAULT_LIGHT];
let stageMode = 'drift';

/* note ripples (from the playable piano) */
const ripples = [];
function addRipple(nx, ny) {
  ripples.push({ x: nx, y: ny, r: 0, a: 0.75 });
}

function drawStage(time) {
  requestAnimationFrame(drawStage);
  const dpr = Math.min(devicePixelRatio, 2);
  const w = stageCanvas.width = innerWidth * dpr;
  const h = stageCanvas.height = innerHeight * dpr;
  stageCtx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h * 0.5;
  const t = time * 0.001;

  // smooth lighting cue transitions
  for (let i = 0; i < 3; i++) curLight[i] += (targetLight[i] - curLight[i]) * 0.035;
  const col = a => `rgba(${curLight[0] | 0},${curLight[1] | 0},${curLight[2] | 0},${a})`;

  // smoothed audio energy (idle breathing when silent)
  const target = engine.isPlaying
    ? engine.getEnergy()
    : 0.12 + Math.sin(t * 0.8) * 0.05;
  smoothEnergy += (target - smoothEnergy) * 0.08;
  const energy = smoothEnergy;

  // radial glow
  const glow = stageCtx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.6);
  glow.addColorStop(0, col(0.06 + energy * 0.22));
  glow.addColorStop(1, col(0));
  stageCtx.fillStyle = glow;
  stageCtx.fillRect(0, 0, w, h);

  // heartbeat factor for soundtrack mode
  const beatPulse = stageMode === 'beat'
    ? 1 + 0.12 * Math.pow(Math.max(0, Math.sin(t * 6.4)), 6)
    : 1;

  // concentric sound rings
  const rings = 5;
  const baseR = Math.min(w, h) * 0.14;
  for (let i = 0; i < rings; i++) {
    const phase = t * (0.25 + i * 0.07);
    const r = (baseR + i * Math.min(w, h) * 0.09 + energy * Math.min(w, h) * 0.16 * Math.sin(phase + i)) * beatPulse;
    const alpha = Math.max(0, 0.16 - i * 0.025) * (0.5 + energy * 2);
    stageCtx.beginPath();
    stageCtx.arc(cx, cy, Math.max(10, r), 0, Math.PI * 2);
    stageCtx.strokeStyle = col(Math.min(alpha, 0.5));
    stageCtx.lineWidth = (1 + energy * 4) * dpr * 0.6;
    stageCtx.stroke();
  }

  // particle behavior per lighting cue
  const speedBase = stageMode === 'mist' ? 0.45 : 1;
  const speedGain = stageMode === 'pulse' ? 10 : 6;
  particles.forEach(p => {
    const vx = p.vx * speedBase * (1 + energy * speedGain);
    const vy = stageMode === 'fall'
      ? 0.0005 + p.vy * 0.3
      : p.vy * speedBase * (1 + energy * speedGain);
    p.x = (p.x + vx + 1) % 1;
    p.y = (p.y + vy + 1) % 1;
    const pr = p.r * (1 + energy * 2.4) * dpr;
    stageCtx.beginPath();
    stageCtx.arc(p.x * w, p.y * h, pr, 0, Math.PI * 2);
    stageCtx.fillStyle = col(Math.min(p.a * (0.4 + energy * 2.2), 0.9));
    stageCtx.fill();
  });

  // expanding note ripples
  for (let i = ripples.length - 1; i >= 0; i--) {
    const rp = ripples[i];
    rp.r += 3.2 * dpr;
    rp.a *= 0.945;
    if (rp.a < 0.02) { ripples.splice(i, 1); continue; }
    stageCtx.beginPath();
    stageCtx.arc(rp.x * w, rp.y * h, rp.r, 0, Math.PI * 2);
    stageCtx.strokeStyle = col(rp.a);
    stageCtx.lineWidth = 1.4 * dpr;
    stageCtx.stroke();
  }
}
requestAnimationFrame(drawStage);

/* ---------------- Kinetic typography ---------------- */
document.querySelectorAll('.kinetic').forEach(el => {
  const text = el.textContent;
  el.textContent = '';
  [...text].forEach((ch, i) => {
    const span = document.createElement('span');
    span.className = 'char';
    span.style.setProperty('--d', `${i * 0.045}s`);
    span.textContent = ch === ' ' ? ' ' : ch;
    el.appendChild(span);
  });
});

/* ---------------- Act dots ---------------- */
const actsNav = $('acts');
const scenes = document.querySelectorAll('.scene[data-act]');
scenes.forEach(scene => {
  const dot = document.createElement('button');
  dot.className = 'acts__dot';
  dot.dataset.act = scene.dataset.act;
  dot.setAttribute('aria-label', scene.dataset.act);
  dot.addEventListener('click', () => {
    scene.scrollIntoView({ behavior: 'smooth' });
  });
  actsNav.appendChild(dot);
});

const actIO = new IntersectionObserver(entries => {
  entries.forEach(en => {
    if (!en.isIntersecting) return;
    const act = en.target.dataset.act;
    document.querySelectorAll('.acts__dot').forEach(d => {
      d.classList.toggle('is-active', d.dataset.act === act);
    });
  });
}, { threshold: 0.4 });
scenes.forEach(s => actIO.observe(s));

/* ---------------- Nav + reveal on scroll ---------------- */
window.addEventListener('scroll', () => {
  nav.classList.toggle('is-scrolled', window.scrollY > 40);
}, { passive: true });

const io = new IntersectionObserver(entries => {
  entries.forEach(en => {
    if (en.isIntersecting) {
      en.target.classList.add('is-in');
      io.unobserve(en.target);
    }
  });
}, { threshold: 0.15 });
document.querySelectorAll('.reveal, .kinetic').forEach(el => io.observe(el));

/* ---------------- Playable piano ---------------- */
const PIANO_NOTES = [
  { f: 261.63, key: 'a', black: false },
  { f: 277.18, key: 'w', black: true, afterWhite: 0 },
  { f: 293.66, key: 's', black: false },
  { f: 311.13, key: 'e', black: true, afterWhite: 1 },
  { f: 329.63, key: 'd', black: false },
  { f: 349.23, key: 'f', black: false },
  { f: 369.99, key: 't', black: true, afterWhite: 3 },
  { f: 392.00, key: 'g', black: false },
  { f: 415.30, key: 'y', black: true, afterWhite: 4 },
  { f: 440.00, key: 'h', black: false },
  { f: 466.16, key: 'u', black: true, afterWhite: 5 },
  { f: 493.88, key: 'j', black: false },
  { f: 523.25, key: 'k', black: false },
];

function playNote(freq) {
  engine.ensureCtx();
  const t0 = engine.ctx.currentTime;
  engine.tone(engine.master, freq, t0, t0 + 1.4, 'triangle', 0.22);
  engine.tone(engine.master, freq * 2, t0, t0 + 0.8, 'sine', 0.06);
  addRipple(0.3 + Math.random() * 0.4, 0.3 + Math.random() * 0.3);
  duetListen(freq);
}

(function buildPiano() {
  const wrap = $('pianoKeys');
  if (!wrap) return;
  const whiteCount = PIANO_NOTES.filter(n => !n.black).length;

  PIANO_NOTES.forEach(note => {
    const b = document.createElement('button');
    b.className = 'pkey' + (note.black ? ' pkey--black' : '');
    b.dataset.freq = note.f;
    b.dataset.key = note.key;
    b.setAttribute('aria-label', `Piano key ${note.key.toUpperCase()}`);
    if (note.black) {
      b.style.left = `calc(${((note.afterWhite + 1) / whiteCount) * 100}% - 3.5%)`;
    }
    const press = e => {
      e.preventDefault();
      playNote(note.f);
      b.classList.add('is-down');
      setTimeout(() => b.classList.remove('is-down'), 160);
    };
    b.addEventListener('pointerdown', press);
    wrap.appendChild(b);
  });

  document.addEventListener('keydown', e => {
    if (e.repeat || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const note = PIANO_NOTES.find(n => n.key === e.key.toLowerCase());
    if (!note) return;
    playNote(note.f);
    const el = wrap.querySelector(`[data-key="${note.key}"]`);
    if (el) {
      el.classList.add('is-down');
      setTimeout(() => el.classList.remove('is-down'), 160);
    }
  });
})();

/* ---------------- Spotlight (mouse + touch + idle drift) ---------------- */
(function initSpotlight() {
  const spot = $('spotlight');
  if (!spot) return;
  let tx = innerWidth / 2, ty = innerHeight * 0.38;
  let x = tx, y = ty, lastMove = 0;

  const move = (cx, cy) => { tx = cx; ty = cy; lastMove = performance.now(); };
  document.addEventListener('mousemove', e => move(e.clientX, e.clientY), { passive: true });
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    if (t) move(t.clientX, t.clientY);
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    const t = e.touches[0];
    if (t) move(t.clientX, t.clientY);
  }, { passive: true });

  function frame(now) {
    requestAnimationFrame(frame);
    // no finger / cursor for a while — the beam roams the stage by itself
    if (now - lastMove > 2500) {
      const t = now * 0.00016;
      tx = innerWidth * (0.5 + 0.34 * Math.sin(t * 1.7));
      ty = innerHeight * (0.42 + 0.26 * Math.sin(t * 2.3 + 1.2));
    }
    x += (tx - x) * 0.08;
    y += (ty - y) * 0.08;
    spot.style.setProperty('--mx', `${x}px`);
    spot.style.setProperty('--my', `${y}px`);
  }
  requestAnimationFrame(frame);
})();

/* ---------------- Ticket gate ---------------- */
(function initGate() {
  const gate = $('gate');
  const enter = $('gateEnter');
  if (!gate || !enter) return;

  // block spacebar play until the gate is torn
  gate.dataset.open = 'false';

  enter.addEventListener('click', () => {
    gate.querySelector('.gate__ticket').classList.add('is-torn');
    engine.ensureCtx();
    const ctx = engine.ctx;
    const t0 = ctx.currentTime;

    // the rip — bright tearing noise
    const nb = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / nd.length);
    const nsrc = ctx.createBufferSource();
    nsrc.buffer = nb;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2400;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22, t0);
    ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
    nsrc.connect(hp).connect(ng).connect(engine.master);
    nsrc.start(t0);

    // blackout beat — card sinks into the dark, then the shockwave hits
    setTimeout(() => gate.classList.add('is-lit'), 380);

    // low-end impact as the wave shatters the dark
    const t1 = t0 + 0.42;
    engine.tone(engine.master, 48, t1, t1 + 1.1, 'sine', 0.5);        // sub thump
    engine.tone(engine.master, 96, t1 + 0.02, t1 + 0.5, 'sine', 0.22);
    // house lights rise — rising chord after the hit
    [261.63, 329.63, 392.0, 523.25].forEach((f, i) => {
      engine.tone(engine.master, f, t1 + 0.3 + i * 0.07, t1 + 2.2, 'triangle', 0.1);
    });
    engine.tone(engine.master, 1046.5, t1 + 0.7, t1 + 2.6, 'sine', 0.05); // sparkle on top

    // wave passed — fade the gate, burst the stage awake
    setTimeout(() => {
      gate.classList.add('is-open');
      gate.dataset.open = 'true';
      smoothEnergy = 1.15;                       // the stage jolts awake
      for (let i = 0; i < 5; i++) addRipple(0.5, 0.42);
      // replay the hero entrance — it played hidden behind the gate
      document.querySelectorAll('.scene--hero .reveal, .scene--hero .kinetic').forEach(el => {
        el.classList.remove('is-in');
        void el.offsetWidth;
        el.classList.add('is-in');
      });
    }, 1500);
  });
})();

/* ---------------- Vinyl deck — spins, slows down, scratch on drag ---------------- */
(function initVinyl() {
  const wrap = $('vinyl'), disc = $('vinylDisc');
  if (!wrap || !disc) return;
  let angle = 0, speed = 0, last = performance.now();
  let dragging = false, prevA = 0, lastMoveT = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!dragging) {
      const target = engine.isPlaying ? 150 : 0; // deg/s — ease to a stop on pause
      speed += (target - speed) * 0.045;
      angle = (angle + speed * dt) % 360;
      disc.style.transform = `rotate(${angle}deg)`;
    }
  }
  requestAnimationFrame(frame);

  const angleAt = e => {
    const r = wrap.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
  };

  wrap.addEventListener('pointerdown', e => {
    e.preventDefault();
    wrap.setPointerCapture(e.pointerId);
    dragging = true;
    prevA = angleAt(e);
    lastMoveT = performance.now();
    engine.ensureCtx();
  });
  wrap.addEventListener('pointermove', e => {
    if (!dragging) return;
    const a = angleAt(e);
    let d = a - prevA;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    prevA = a;
    angle = (angle + d + 360) % 360;
    disc.style.transform = `rotate(${angle}deg)`;
    const now = performance.now();
    const v = d / Math.max(1, now - lastMoveT); // deg per ms
    lastMoveT = now;
    if (engine.scratch) {
      // harder scratch → filter closes down, that classic muffled sweep
      const f = Math.max(500, 19000 - Math.min(18500, Math.abs(v) * 1600));
      engine.scratch.frequency.setTargetAtTime(f, engine.ctx.currentTime, 0.03);
    }
    if (engine.usingFile && engine.fileEl) {
      engine.fileEl.playbackRate = Math.max(0.4, Math.min(2.4, 1 + v * 0.35));
    }
  });
  const release = () => {
    if (!dragging) return;
    dragging = false;
    if (engine.scratch) engine.scratch.frequency.setTargetAtTime(19000, engine.ctx.currentTime, 0.12);
    if (engine.usingFile && engine.fileEl) engine.fileEl.playbackRate = 1;
  };
  wrap.addEventListener('pointerup', release);
  wrap.addEventListener('pointercancel', release);
})();

/* ---------------- AI Duet — you play a phrase, LINA answers ---------------- */
let duetOn = false;
const duetHistory = [];
let duetTimer = null;
const duetBtn = $('duetBtn');
const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

if (duetBtn) {
  duetBtn.addEventListener('click', () => {
    duetOn = !duetOn;
    duetBtn.classList.toggle('is-on', duetOn);
    duetBtn.setAttribute('aria-pressed', String(duetOn));
    duetBtn.textContent = duetOn ? 'AI Duet · On' : 'AI Duet · Off';
    $('duetHint').classList.toggle('is-on', duetOn);
  });
}

function duetListen(freq) {
  if (!duetOn) return;
  duetHistory.push(freq);
  if (duetHistory.length > 6) duetHistory.shift();
  clearTimeout(duetTimer);
  duetTimer = setTimeout(duetAnswer, 850); // let the visitor finish the phrase
}

function duetAnswer() {
  engine.ensureCtx();
  const ctx = engine.ctx;
  const last = duetHistory[duetHistory.length - 1] || 440;
  // start from the pentatonic degree nearest to the visitor's last note, her register
  let deg = 0, best = Infinity;
  PENTA.forEach((f, i) => {
    const d = Math.abs(Math.log2(f / (last * 2)));
    if (d < best) { best = d; deg = i; }
  });
  const phraseLen = 3 + Math.floor(Math.random() * 3); // 3–5 note answer
  let t = ctx.currentTime + 0.18;
  for (let n = 0; n < phraseLen; n++) {
    deg = Math.max(0, Math.min(PENTA.length - 1,
      deg + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
    const f = PENTA[deg];
    const dur = n === phraseLen - 1 ? 1.2 : 0.28 + Math.random() * 0.3;
    engine.tone(engine.master, f, t, t + dur + 0.5, 'sine', 0.15);
    engine.tone(engine.master, f * 2, t, t + dur * 0.7, 'sine', 0.035);
    duetFlashKey(f, (t - ctx.currentTime) * 1000);
    addRipple(0.55 + Math.random() * 0.25, 0.25 + Math.random() * 0.3);
    t += dur;
  }
}

function duetFlashKey(freq, delay) {
  setTimeout(() => {
    let el = null, best = Infinity;
    document.querySelectorAll('.pkey').forEach(k => {
      const d = Math.abs(Math.log2(Number(k.dataset.freq) / freq));
      if (d < best) { best = d; el = k; }
    });
    if (el) {
      el.classList.add('is-down');
      setTimeout(() => el.classList.remove('is-down'), 220);
    }
  }, delay);
}

/* ---------------- Waveform poster — a keepsake PNG per track ---------------- */
(function initPoster() {
  const btn = $('posterBtn');
  if (!btn) return;
  const seedFrom = s => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  const rng = seed => () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };

  btn.addEventListener('click', () => {
    if (currentIndex < 0) {
      btn.textContent = 'Pick a track first ↑';
      setTimeout(() => { btn.textContent = 'Waveform Poster ↓'; }, 1400);
      return;
    }
    const w = WORKS[currentIndex];
    const rand = rng(seedFrom(w.title));
    const [r, g, b] = w.light || DEFAULT_LIGHT;
    const col = a => `rgba(${r},${g},${b},${a})`;
    const cv = document.createElement('canvas');
    cv.width = 1080; cv.height = 1350; // 4:5 — RED / feed friendly
    const c = cv.getContext('2d');

    c.fillStyle = '#0A0A0A'; c.fillRect(0, 0, 1080, 1350);
    c.strokeStyle = 'rgba(244,181,189,.25)'; c.lineWidth = 2;
    c.strokeRect(48, 48, 984, 1254);

    c.textAlign = 'center';
    c.fillStyle = '#F4B5BD';
    c.font = '500 26px Inter, sans-serif';
    c.fillText('A N   I M M E R S I V E   S O N I C   P E R F O R M A N C E', 540, 150);
    c.fillStyle = '#F5F3F2';
    c.font = '900 110px Inter, sans-serif';
    c.fillText('LINA YI', 540, 290);

    // deterministic waveform — same track, same poster
    const mid = 700, bars = 96, bw = 900 / bars;
    for (let i = 0; i < bars; i++) {
      const env = Math.sin((i / bars) * Math.PI);
      const v = (0.25 + rand() * 0.75) * env;
      const h = Math.max(6, v * 300);
      c.fillStyle = col(0.35 + v * 0.65);
      c.fillRect(90 + i * bw, mid - h, bw * 0.55, h * 2);
    }
    c.strokeStyle = col(0.5); c.lineWidth = 1;
    c.beginPath(); c.moveTo(90, mid); c.lineTo(990, mid); c.stroke();

    c.fillStyle = '#F5F3F2';
    c.font = '700 84px "PingFang SC", "Microsoft YaHei", Inter, sans-serif';
    c.fillText(w.title, 540, 950);
    c.fillStyle = 'rgba(245,243,242,.55)';
    c.font = '400 30px Inter, sans-serif';
    c.fillText(w.desc, 540, 1010, 900);
    c.fillStyle = '#F4B5BD';
    c.font = '500 28px Inter, sans-serif';
    c.fillText(`No.${String(currentIndex + 1).padStart(2, '0')}  ·  ${w.cat === 'album' ? 'ALBUM «HI,LUCY!»' : 'SINGLE'}  ·  ${fmt(w.dur)}`, 540, 1120);
    c.fillStyle = 'rgba(245,243,242,.45)';
    c.font = '400 24px Inter, sans-serif';
    c.fillText('Full track on QQ Music  ·  linayi007.github.io/lina-yi-performance', 540, 1250);

    const finish = () => cv.toBlob(blob => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `LINA-YI-No${String(currentIndex + 1).padStart(2, '0')}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');

    // RED QR in the corner — the poster spreads her channel too
    const qr = new Image();
    qr.onload = () => {
      c.fillStyle = '#fff'; c.fillRect(120, 1160, 118, 118);
      c.drawImage(qr, 124, 1164, 110, 110);
      c.fillStyle = 'rgba(245,243,242,.5)';
      c.font = '400 20px Inter, sans-serif';
      c.textAlign = 'left';
      c.fillText('RED · 小红书', 120, 1300);
      finish();
    };
    qr.onerror = finish;
    qr.src = SOCIALS.xhs.qr;
  });
})();

/* ---------------- Applause — clap to light the crowd, bring her back ---------------- */
(function initApplause() {
  const btn = $('applauseBtn'), meter = $('applauseMeter'), canvas = $('crowdCanvas');
  if (!btn || !canvas) return;
  const c = canvas.getContext('2d');
  const lights = [];
  let level = 0, summoned = false, holdTimer = null, noiseBuf = null;

  function clap(t, pan) {
    const ctx = engine.ctx;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1200 + Math.random() * 1600;
    bp.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22 + Math.random() * 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    src.connect(bp).connect(g);
    let tail = g;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      tail = p;
    }
    tail.connect(engine.master);
    src.start(t);
    src.stop(t + 0.1);
  }

  function burst() {
    engine.ensureCtx();
    const ctx = engine.ctx;
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.1, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t0 = ctx.currentTime;
    const n = 8 + Math.floor(Math.random() * 6);
    for (let i = 0; i < n; i++) clap(t0 + Math.random() * 0.35, Math.random() * 1.6 - 0.8);

    for (let i = 0; i < 7; i++) {
      lights.push({
        x: Math.random(), y: Math.random(),
        r: 1 + Math.random() * 2.2,
        ph: Math.random() * Math.PI * 2,
        warm: Math.random() < 0.6,
        a: 0,
      });
    }
    if (lights.length > 420) lights.splice(0, lights.length - 420);

    if (level < 8) {
      level++;
      meter.textContent = level < 8
        ? `The crowd is warming up… ${level} / 8`
        : 'She heard the crowd — encore!';
      meter.classList.toggle('is-hot', level >= 5);
    }
    if (level >= 8 && !summoned) {
      summoned = true;
      openEncore(); // the applause itself brings her back
    }
  }

  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    btn.classList.add('is-clapping');
    burst();
    holdTimer = setInterval(burst, 260); // hold = continuous applause
  });
  const stop = () => {
    btn.classList.remove('is-clapping');
    clearInterval(holdTimer);
    holdTimer = null;
  };
  btn.addEventListener('pointerup', stop);
  btn.addEventListener('pointerleave', stop);
  btn.addEventListener('pointercancel', stop);

  function frame(now) {
    requestAnimationFrame(frame);
    const dpr = Math.min(devicePixelRatio, 2);
    const w = canvas.width = innerWidth * dpr;
    const h = canvas.height = innerHeight * dpr;
    c.clearRect(0, 0, w, h);
    const t = now * 0.001;
    lights.forEach(L => {
      L.a = Math.min(0.85, L.a + 0.03); // bloom in, then stay as a light sea
      const tw = 0.55 + 0.45 * Math.sin(t * 2.2 + L.ph);
      const a = L.a * tw;
      const x = L.x * w, y = L.y * h, r = L.r * dpr;
      const rgb = L.warm ? '255,224,190' : '244,181,189';
      const glow = c.createRadialGradient(x, y, 0, x, y, r * 7);
      glow.addColorStop(0, `rgba(${rgb},${a})`);
      glow.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = glow;
      c.fillRect(x - r * 7, y - r * 7, r * 14, r * 14);
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fillStyle = `rgba(${rgb},${Math.min(1, a + 0.2)})`;
      c.fill();
    });
  }
  requestAnimationFrame(frame);
})();

/* ---------------- Socials ---------------- */
(function initSocials() {
  const btn = $('xhsLink');
  const qrWrap = $('xhsQrBtn');
  if (!btn) return;
  if (SOCIALS.xhs.url) {
    btn.href = SOCIALS.xhs.url;
  } else {
    btn.closest('.social').style.display = 'none'; // no profile URL yet — hide the whole card
  }
  if (qrWrap && SOCIALS.xhs.url) qrWrap.classList.remove('social__qr--hidden');
})();

/* ---------------- RED notes — tappable card wall, likes, QR lightbox, count-up ---------------- */
(function initXhsNotes() {
  const wrap = $('xhsNotes');
  if (!wrap || !SOCIALS.xhs.url) return;

  // real RED notes first (each links to its own note), then her channel pillars
  const NOTES = [
    { img: 'assets/note-wasai.jpeg', title: '音乐启蒙小游戏 · 我怎么没早发现', tag: 'RED Note ↗',
      url: 'https://xhslink.com/o/NuSpJlA5y4' },
    { img: 'assets/note-ear.jpeg', title: '视唱练耳 App · 零基础有基础都好用', tag: 'RED Note ↗',
      url: 'https://xhslink.com/o/7T4vIIL88uF' },
    { img: 'assets/lina-live.jpeg', title: 'Behind the stage · 演出花絮', tag: 'Live' },
    { img: 'assets/lina-portrait.jpeg', title: 'My originals · 唱自己的歌', tag: 'Originals' },
  ];
  const HEART = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.7-10-9.3C.3 8.4 1.8 4.9 5 4.2c2-.4 3.9.5 5 2 1.1-1.5 3-2.4 5-2 3.2.7 4.7 4.2 3 7.5C19.5 16.3 12 21 12 21z"/></svg>';

  NOTES.forEach(n => {
    const card = document.createElement('div');
    card.className = 'note';
    card.setAttribute('role', 'link');
    card.tabIndex = 0;
    card.innerHTML = `
      <div class="note__cover ${n.img ? '' : 'note__cover--text'}">
        ${n.img ? `<img src="${n.img}" alt="${n.tag}" loading="lazy"/>` : `<span>${n.text}</span>`}
        <span class="note__tag">${n.tag}</span>
      </div>
      <div class="note__body">
        <p class="note__title">${n.title}</p>
        <button class="note__like" aria-label="Like this note">${HEART}</button>
      </div>`;
    card.addEventListener('click', () => window.open(n.url || SOCIALS.xhs.url, '_blank', 'noopener'));
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter') window.open(n.url || SOCIALS.xhs.url, '_blank', 'noopener');
    });
    const like = card.querySelector('.note__like');
    like.addEventListener('click', e => {
      e.stopPropagation();
      like.classList.toggle('is-liked');
      if (!like.classList.contains('is-liked')) return;
      // a little heart floats up from the tap point
      const fly = document.createElement('span');
      fly.className = 'heart-fly';
      fly.innerHTML = HEART;
      fly.style.left = `${e.clientX - 10}px`;
      fly.style.top = `${e.clientY - 10}px`;
      document.body.appendChild(fly);
      setTimeout(() => fly.remove(), 1050);
    });
    wrap.appendChild(card);
  });

  // QR lightbox — tap to enlarge, tap anywhere / Esc to close
  const qrBox = $('qrBox'), qrBtn = $('xhsQrBtn');
  if (qrBox && qrBtn) {
    qrBtn.addEventListener('click', () => {
      qrBox.classList.add('is-on');
      qrBox.setAttribute('aria-hidden', 'false');
    });
    qrBox.addEventListener('click', () => {
      qrBox.classList.remove('is-on');
      qrBox.setAttribute('aria-hidden', 'true');
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        qrBox.classList.remove('is-on');
        qrBox.setAttribute('aria-hidden', 'true');
      }
    });
  }

  // follower count rolls up when the card scrolls into view
  const countEl = $('xhsCount');
  if (countEl) {
    let counted = false;
    const cio = new IntersectionObserver(entries => {
      if (counted || !entries.some(en => en.isIntersecting)) return;
      counted = true;
      cio.disconnect();
      const t0 = performance.now(), DUR = 1400;
      const tick = now => {
        const p = Math.min(1, (now - t0) / DUR);
        const eased = 1 - Math.pow(1 - p, 3);
        const v = Math.round(eased * 10000);
        countEl.textContent = v >= 10000 ? '10K+' : v.toLocaleString();
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    cio.observe(countEl.closest('.social'));
  }
})();

/* ---------------- Init ---------------- */
renderTracks();
