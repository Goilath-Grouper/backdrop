'use strict';
const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const LIMIT = 12; // dB

/** Runs inside YouTube's player frame. Returns 'ok', 'wait' (no video yet) or 'failed'. */
async function inPlayer(cfg) {
  const video = document.querySelector('video');
  if (!video) return 'wait';
  let e = window.__backdropEq;
  if (!e || e.video !== video) {
    if (!cfg.on && !cfg.viz) return 'ok'; // never touched, nothing to undo
    const ctx = (e && e.ctx) || new AudioContext({ latencyHint: 'playback' });
    // A context that isn't running would silence the video, so make sure of it before connecting.
    await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 1500))]);
    if (ctx.state !== 'running') return 'failed';
    if (window.__backdropEq && window.__backdropEq.video === video) e = window.__backdropEq;
    else {
      let source;
      try { source = ctx.createMediaElementSource(video); } catch { return 'failed'; }
      const pre = ctx.createGain();
      const filters = cfg.bands.map((b, i) => {
        const f = ctx.createBiquadFilter();
        f.type = i === 0 ? 'lowshelf' : i === cfg.bands.length - 1 ? 'highshelf' : 'peaking';
        f.frequency.value = b.hz; f.Q.value = 1.41; f.gain.value = 0;
        return f;
      });
      const limiter = ctx.createDynamicsCompressor(); // catches peaks so boosts don't crackle
      limiter.threshold.value = -2; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.12;
      [pre, ...filters, limiter].reduce((a, b) => (a.connect(b), b));
      const out = ctx.createGain(); limiter.connect(out); out.connect(ctx.destination);
      const an = ctx.createAnalyser(); an.fftSize = 4096; an.smoothingTimeConstant = 0.7; an.minDecibels = -85; an.maxDecibels = -18; out.connect(an); // for the visualizer
      e = window.__backdropEq = { video, ctx, source, pre, filters, out, an, on: null };
    }
  }
  if (e.ctx.state !== 'running') e.ctx.resume();
  if (e.on !== cfg.on) { e.source.disconnect(); e.source.connect(cfg.on ? e.pre : e.out); e.on = cfg.on; }
  const t = e.ctx.currentTime;
  cfg.bands.forEach((b, i) => e.filters[i].gain.setTargetAtTime(b.db, t, 0.03));
  // Make some room for the biggest boost
  e.pre.gain.setTargetAtTime(Math.pow(10, -Math.max(0, ...cfg.bands.map((b) => b.db)) * 0.6 / 20), t, 0.03);
  return 'ok';
}

/** Runs in the same frame: how loud each of 48 slices from low to high is, 0 to 255. */
function readLevels() {
  const e = window.__backdropEq; if (!e || !e.an) return null;
  const d = new Uint8Array(e.an.frequencyBinCount); e.an.getByteFrequencyData(d);
  const per = e.ctx.sampleRate / 2 / d.length, n = 48, out = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor(40 * Math.pow(350, i / n) / per), b = Math.max(a + 1, Math.floor(40 * Math.pow(350, (i + 1) / n) / per));
    let m = 0; for (let k = a; k < b && k < d.length; k++) m = Math.max(m, d[k]);
    out.push(m);
  }
  return out;
}
const levels = `(${readLevels})()`;
const script = (eq, viz) => `(${inPlayer})(${JSON.stringify({ on: eq.on, viz: !!viz, bands: BANDS.map((hz, i) => ({ hz, db: eq.bands[i] })) })})`;
const valid = (x) => !!x && typeof x.on === 'boolean' && typeof x.preset === 'string' && x.preset.length < 20 && Array.isArray(x.bands) &&
  x.bands.length === BANDS.length && x.bands.every((n) => Number.isFinite(n) && Math.abs(n) <= LIMIT);
module.exports = { BANDS, LIMIT, script, levels, valid };
