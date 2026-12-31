'use strict';
// Makes instrumental music from scratch: chords, bass, a tune and drums, written out as a WAV file.
// Nothing is downloaded or copied, so every track is new.
const RATE = 32000;
const STYLES = {
  lofi: { name: 'Lo-fi beats', bpm: 76, minor: true, drums: 'lazy', tone: 'keys', progs: [[0, 3, 4, 3], [0, 5, 3, 4], [3, 4, 2, 0]] },
  ambient: { name: 'Calm ambient', bpm: 60, minor: false, drums: null, tone: 'pad', progs: [[0, 3, 0, 4], [0, 4, 5, 3], [3, 0, 4, 0]] },
  synthwave: { name: 'Synthwave', bpm: 104, minor: true, drums: 'four', tone: 'saw', progs: [[0, 5, 2, 6], [0, 6, 5, 6], [0, 3, 5, 4]] },
  chiptune: { name: '8-bit game', bpm: 132, minor: false, drums: 'four', tone: 'square', progs: [[0, 4, 5, 3], [0, 3, 4, 4], [5, 3, 0, 4]] },
  pop: { name: 'Pop', bpm: 112, minor: false, drums: 'back', tone: 'keys', progs: [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4]] },
  house: { name: 'House', bpm: 124, minor: true, drums: 'house', tone: 'saw', bass: 'off', progs: [[0, 5, 2, 6], [0, 3, 0, 4]] },
  trap: { name: 'Trap', bpm: 140, minor: true, drums: 'trap', tone: 'pad', bass: 'deep', progs: [[0, 5, 4, 4], [0, 0, 5, 6]] },
  rock: { name: 'Rock', bpm: 118, minor: false, drums: 'back', tone: 'drive', bass: 'eights', progs: [[0, 3, 4, 3], [0, 6, 3, 0]] },
  funk: { name: 'Funk', bpm: 100, minor: true, drums: 'funk', tone: 'square', bass: 'funk', progs: [[0, 3, 0, 3], [0, 6, 5, 3]] },
  jazz: { name: 'Jazz cafe', bpm: 92, minor: false, drums: 'ride', tone: 'keys', bass: 'walk', swing: 0.16, seventh: true, progs: [[1, 4, 0, 5], [2, 5, 1, 4]] },
  reggae: { name: 'Reggae', bpm: 80, minor: false, drums: 'drop', tone: 'keys', chords: 'skank', progs: [[0, 3, 0, 4], [0, 4, 3, 4]] },
  country: { name: 'Country', bpm: 104, minor: false, drums: 'brush', tone: 'keys', bass: 'alternate', chords: 'skank', progs: [[0, 0, 3, 4], [0, 3, 4, 0]] },
  cinematic: { name: 'Cinematic', bpm: 72, minor: true, drums: 'epic', tone: 'saw', bass: 'deep', progs: [[0, 5, 2, 6], [0, 3, 5, 4]] },
  piano: { name: 'Solo piano', bpm: 84, minor: false, drums: null, tone: 'keys', chords: 'broken', progs: [[0, 4, 5, 3], [0, 5, 3, 4]] },
};
const VOICES = ['none', 'high', 'low', 'choir'];
// Where a voice rings for each vowel (in Hz)
const VOWELS = { ah: [730, 1090, 2440], oh: [500, 850, 2400], oo: [320, 800, 2250], eh: [530, 1840, 2480] };
const KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function random(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Whatever was asked for -> settings that are safe to play. */
function settings(x = {}) {
  const style = Object.hasOwn(STYLES, x.style) ? x.style : 'lofi', s = STYLES[style];
  const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : d);
  return { style, bpm: num(x.bpm, 50, 160, s.bpm), minor: typeof x.minor === 'boolean' ? x.minor : s.minor, key: KEYS.includes(x.key) ? x.key : null, seconds: num(x.seconds, 10, 300, 120), singer: VOICES.includes(x.singer) ? x.singer : 'none', seed: num(x.seed, 0, 2 ** 31, Math.floor(Math.random() * 2 ** 31)) };
}
/** Picks settings from the words of a description, for when there's no AI model to ask. */
function guess(text) {
  const t = String(text || '').toLowerCase(), has = (re) => re.test(t), o = {};
  if (has(/8.?bit|chiptune|game|arcade|retro game/)) o.style = 'chiptune';
  else if (has(/house|club|edm|dance|techno/)) o.style = 'house';
  else if (has(/\btrap\b|hip.?hop|\brap\b|drill/)) o.style = 'trap';
  else if (has(/\brock\b|guitar|punk|metal/)) o.style = 'rock';
  else if (has(/funk|groov|disco/)) o.style = 'funk';
  else if (has(/jazz|cafe|swing/)) o.style = 'jazz';
  else if (has(/reggae|island|beach|ska/)) o.style = 'reggae';
  else if (has(/country|western|folk|farm/)) o.style = 'country';
  else if (has(/cinematic|epic|movie|orchestr|battle|trailer/)) o.style = 'cinematic';
  else if (has(/piano|classical|solo/)) o.style = 'piano';
  else if (has(/\bpop\b|radio/)) o.style = 'pop';
  else if (has(/synth|80s|night drive|driving|neon|outrun|energ|workout/)) o.style = 'synthwave';
  else if (has(/ambient|sleep|meditat|calm|peace|space|relax/)) o.style = 'ambient';
  else if (has(/lo.?fi|study|chill|rain|coffee|beat/)) o.style = 'lofi';
  if (has(/sad|dark|moody|melanchol|rain/)) o.minor = true; else if (has(/happy|bright|cheer|sunny|upbeat/)) o.minor = false;
  const b = /(\d{2,3})\s*bpm/.exec(t); if (b) o.bpm = Number(b[1]); else if (has(/\bfast\b|upbeat/)) o.bpm = 125; else if (has(/\bslow/)) o.bpm = 66;
  return o;
}

function compose(ask) {
  const o = settings(ask), style = STYLES[o.style], rnd = random(o.seed), pick = (a) => a[Math.floor(rnd() * a.length)];
  const root = o.key ? KEYS.indexOf(o.key) : Math.floor(rnd() * 12);
  const scale = o.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const note = (degree, octave) => 440 * 2 ** ((root + scale[((degree % 7) + 7) % 7] + 12 * (octave + Math.floor(degree / 7)) - 9) / 12);
  const beat = 60 / o.bpm, bar = beat * 4, n = o.seconds * RATE;
  const L = new Float32Array(n), R = new Float32Array(n);
  const put = (at, i, v, pan) => { const k = at + i; if (k < n) { L[k] += v * (1 - pan); R[k] += v * (1 + pan); } };
  const wave = { pad: (p) => Math.sin(p) + 0.25 * Math.sin(2 * p), keys: (p) => Math.sin(p) + 0.4 * Math.sin(2 * p) + 0.12 * Math.sin(3 * p), saw: (p) => { const f = (p / (2 * Math.PI)) % 1; return (2 * f - 1) * 0.55; }, square: (p) => (Math.sin(p) >= 0 ? 0.45 : -0.45), drive: (p) => Math.tanh(3 * (Math.sin(p) + 0.5 * Math.sin(1.5 * p) + 0.3 * Math.sin(2 * p))) * 0.45 };
  /** A sung note: a buzzing voice box, shaped by the mouth into a vowel. */
  function sing(t, len, freq, vol, vowel, pan) {
    const at = Math.round(t * RATE), total = Math.round(len * RATE);
    const rings = VOWELS[vowel].map((f, j) => { const r = Math.exp(-Math.PI * (70 + j * 40) / RATE); return { a: 2 * r * Math.cos(2 * Math.PI * f / RATE), b: -r * r, g: (1 - r) * [1, 0.6, 0.25][j], y1: 0, y2: 0 }; });
    let phase = rnd();
    for (let i = 0; i < total; i++) {
      phase = (phase + freq * (1 + 0.012 * Math.min(1, i / (RATE * 0.3)) * Math.sin(2 * Math.PI * 5.4 * i / RATE)) / RATE) % 1; // vibrato grows in
      const src = 1 - 2 * phase + (rnd() - 0.5) * 0.08, env = Math.min(1, i / (0.07 * RATE), (total - i) / (0.12 * RATE));
      let v = 0; for (const f of rings) { const y = f.g * src + f.a * f.y1 + f.b * f.y2; f.y2 = f.y1; f.y1 = y; v += y * 6; }
      put(at, i, v * env * vol, pan);
    }
  }
  function tone(t, len, freq, vol, kind, pan = 0, attack = 0.01, decay = 1.5) {
    const at = Math.round(t * RATE), total = Math.round(len * RATE), f = wave[kind], step = 2 * Math.PI * freq / RATE, rel = Math.min(total / 3, 0.25 * RATE);
    let soft = 0; const mellow = kind === 'saw' ? 0.35 : 1; // takes the edge off the sharp wave
    for (let i = 0; i < total; i++) {
      const env = Math.min(1, i / (attack * RATE)) * Math.min(1, (total - i) / rel) * Math.exp(-i / (decay * RATE));
      soft += mellow * (f(step * i) - soft); put(at, i, soft * env * vol, pan);
    }
  }
  const kick = (t) => { const at = Math.round(t * RATE); let p = 0; for (let i = 0; i < RATE * 0.28; i++) { p += 2 * Math.PI * (45 + 90 * Math.exp(-i / 900)) / RATE; put(at, i, Math.sin(p) * Math.exp(-i / 2600) * 0.5, 0); } };
  const noise = (t, len, vol, bright, pan) => { const at = Math.round(t * RATE); let last = 0; for (let i = 0; i < len * RATE * 4; i++) { const w = rnd() * 2 - 1, v = bright ? (w - last) * 0.5 : w; last = w; put(at, i, v * Math.exp(-i / (len * RATE)) * vol, pan); } };

  // Two chord runs and two tunes, arranged A A B A so it has a shape
  const progs = [pick(style.progs), pick(style.progs)];
  const motif = () => Array.from({ length: 8 }, (_, i) => (rnd() < (o.style === 'ambient' ? 0.7 : i % 2 ? 0.45 : 0.2) ? null : pick([0, 2, 4, 4, 2, 1, 5, 7])));
  const motifs = [[motif(), motif()], [motif(), motif()]];
  const bars = Math.ceil(o.seconds / bar), quiet = o.style === 'ambient', swing = style.swing ?? (style.drums === 'lazy' ? 0.08 : 0);
  const half = (t, i) => t + i * beat / 2 + (i % 2 ? beat * swing : 0);
  const vowels = [pick(['ah', 'oh']), pick(['oo', 'eh']), 'ah', 'oh'];
  for (let b = 0; b < bars; b++) {
    const t = b * bar, part = Math.floor(b / 4) % 4 === 2 ? 1 : 0, chord = progs[part][b % 4], full = bars < 12 || (b >= 4 && b < bars - 4);
    const notes = [0, 2, 4, ...(o.style === 'lofi' || style.seventh ? [6] : [])], wavy = style.tone === 'square' ? 'keys' : style.tone;
    if (style.chords === 'skank') for (const i of [1, 3, 5, 7]) notes.forEach((d, j) => tone(half(t, i), beat * 0.3, note(chord + d, 0), 0.075, 'keys', (j - 1) * 0.3, 0.005, 0.25));
    else if (style.chords === 'broken') for (let i = 0; i < 8; i++) tone(half(t, i), beat * 1.8, note(chord + [0, 4, 7, 9, 11, 9, 7, 4][i], -1), 0.11, 'keys', (i % 3 - 1) * 0.3, 0.005, 1.1);
    else notes.forEach((d, j) => tone(t, bar * (quiet ? 1.4 : 1), note(chord + d, 0), quiet ? 0.09 : 0.055, wavy, (j - 1) * 0.3, quiet || o.style === 'cinematic' ? 1.2 : 0.04, quiet || o.style === 'cinematic' ? 6 : 2.2));
    const bass = (i, len, d, vol, kind = 'keys', decay = 0.9) => tone(half(t, i), len, note(d, -2), vol, kind, 0, 0.008, decay);
    if (o.style === 'synthwave') for (let i = 0; i < 8; i++) tone(t + i * beat / 2, beat / 2, note(chord, -2 + (i % 2)), 0.16, 'saw', 0, 0.005, 0.4);
    else if (style.bass === 'off') for (const i of [1, 3, 5, 7]) bass(i, beat * 0.45, chord, 0.22, 'saw', 0.3);
    else if (style.bass === 'eights') for (let i = 0; i < 8; i++) bass(i, beat * 0.45, chord, 0.15, 'saw', 0.3);
    else if (style.bass === 'funk') for (const i of [0, 3, 4, 6, 7]) bass(i, beat * 0.35, chord + (i === 3 || i === 7 ? 7 : 0), 0.2, 'square', 0.25);
    else if (style.bass === 'walk') [0, 2, 4, 5].forEach((d, i) => bass(i * 2, beat * 0.9, chord + d, 0.2));
    else if (style.bass === 'alternate') [0, 4, 0, 4].forEach((d, i) => bass(i * 2, beat * 0.7, chord + d, 0.2));
    else if (style.bass === 'deep') bass(0, bar, chord, 0.26, 'keys', 3);
    else for (const i of quiet ? [0] : [0, 2]) tone(t + i * beat, quiet ? bar : beat * 1.6, note(chord, -2), quiet ? 0.12 : 0.2, 'keys', 0, quiet ? 0.6 : 0.02, quiet ? 5 : 0.9);
    const tune = motifs[part][b % 2];
    if (o.singer !== 'none' && (full || quiet)) {
      // The singer takes the tune in longer notes
      for (let i = 0; i < 8; i += 2) { const d = tune[i] ?? tune[i + 1]; if (d === null || d === undefined) continue; const v = vowels[(i / 2 + b) % 4];
        if (o.singer === 'choir') [[0, -0.5, 0], [2, 0.5, 0], [0, 0, -1]].forEach(([up, pan, oct]) => sing(half(t, i), beat * 1.05, note(chord + d + up, oct), 0.05, v, pan));
        else sing(half(t, i), beat * 1.05, note(chord + d, o.singer === 'low' ? -1 : 0) * (o.singer === 'high' ? 2 : 1), 0.11, v, 0); }
    } else if (full || quiet) tune.forEach((d, i) => { if (d !== null) tone(half(t, i), beat * (quiet ? 3 : 0.9), note(chord + d, 1), style.tone === 'square' ? 0.09 : quiet ? 0.06 : 0.085, style.tone === 'saw' ? 'square' : style.tone, i % 2 ? 0.2 : -0.2, quiet ? 0.5 : 0.01, quiet ? 2.5 : 0.7); });
    if (style.drums && full) for (let i = 0; i < 8; i++) {
      const at = half(t, i), kit = style.drums;
      const kicks = { four: [0, 2, 4, 6], house: [0, 2, 4, 6], lazy: [0, 5], back: [0, 4, 5], trap: [0, 3, 7], funk: [0, 3, 5], ride: [0], drop: [4], brush: [0, 4], epic: [0, 1, 4] }[kit];
      const snares = { house: [2, 6], trap: [4], drop: [4], ride: [], epic: [6], funk: [2, 6, 7] }[kit] || [2, 6];
      if (kicks.includes(i)) kick(at);
      if (snares.includes(i)) noise(at, kit === 'epic' ? 0.18 : 0.05, kit === 'brush' ? 0.09 : 0.17, false, 0);
      if (kit === 'trap') for (let j = 0; j < 2; j++) noise(at + j * beat / 4, 0.008, 0.08, true, 0.35);
      else if (kit === 'house') { if (i % 2) noise(at, 0.035, 0.11, true, 0.35); }
      else if (kit === 'ride') { if (i % 2 === 0 || i === 3 || i === 7) noise(at, 0.05, 0.05, true, 0.35); }
      else if (kit !== 'epic') noise(at, 0.012, i % 2 ? 0.1 : 0.06, true, 0.35);
    }
  }
  // A soft echo, then fit the level and fade both ends
  const gap = Math.round(beat * 0.75 * RATE);
  for (let i = gap; i < n; i++) { L[i] += R[i - gap] * 0.22; R[i] += L[i - gap] * 0.18; }
  if (o.style === 'lofi') { let a = 0, c = 0; for (let i = 0; i < n; i++) { a += 0.45 * (L[i] - a); c += 0.45 * (R[i] - c); const hiss = rnd() < 0.0004 ? (rnd() - 0.5) * 0.2 : (rnd() - 0.5) * 0.006; L[i] = a + hiss; R[i] = c + hiss; } }
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const gain = 0.85 / (peak || 1), fadeIn = RATE / 2, fadeOut = Math.min(n / 3, RATE * 4), wav = Buffer.alloc(44 + n * 4);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 4, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { const f = gain * Math.min(1, i / fadeIn, (n - i) / fadeOut) * 32767; wav.writeInt16LE(Math.round(L[i] * f), 44 + i * 4); wav.writeInt16LE(Math.round(R[i] * f), 46 + i * 4); }
  return { wav, ...o, key: KEYS[root], title: `${style.name}${o.singer === 'none' ? '' : ' with singing'} in ${KEYS[root]} ${o.minor ? 'minor' : 'major'}, ${o.bpm} BPM` };
}

/** Composes on a side thread, so the app stays responsive. */
function make(ask) {
  const { Worker } = require('worker_threads');
  return new Promise((ok, no) => { const w = new Worker(__filename, { workerData: { compose: ask } }); w.once('message', (m) => ok({ ...m, wav: Buffer.from(m.wav) })); w.once('error', no); w.once('exit', (c) => no(new Error('stopped ' + c))); });
}
const { isMainThread, parentPort, workerData } = require('worker_threads');
if (!isMainThread && workerData && workerData.compose) parentPort.postMessage(compose(workerData.compose));

module.exports = { STYLES, KEYS, VOICES, settings, guess, compose, make };
