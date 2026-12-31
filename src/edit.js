'use strict';
// The music editor's tools. Sound is a list of channels (Float32Array); every tool returns a new list.
(function (root) {
  const copy = (ch) => ch.map((c) => c.slice());
  const span = (ch, a, b) => { const n = ch[0].length; a = Math.max(0, Math.min(n, Math.round(a))); b = Math.max(0, Math.min(n, Math.round(b))); return a < b ? [a, b] : [0, n]; }; // nothing marked = everything
  const each = (ch, a, b, fn) => { const out = copy(ch), [s, e] = span(ch, a, b); for (const c of out) for (let i = s; i < e; i++) c[i] = fn(c[i], i - s, e - s); return out; };
  const clip = (v) => Math.max(-1, Math.min(1, v));
  const Edit = {
    keep: (ch, a, b) => { const [s, e] = span(ch, a, b); return ch.map((c) => c.slice(s, e)); },
    cut: (ch, a, b) => { const [s, e] = span(ch, a, b); if (e - s >= ch[0].length) return copy(ch); return ch.map((c) => { const o = new Float32Array(c.length - (e - s)); o.set(c.subarray(0, s)); o.set(c.subarray(e), s); return o; }); },
    silence: (ch, a, b) => each(ch, a, b, () => 0),
    fadeIn: (ch, a, b) => each(ch, a, b, (v, i, n) => v * (i / n)),
    fadeOut: (ch, a, b) => each(ch, a, b, (v, i, n) => v * ((n - 1 - i) / n)),
    louder: (ch, a, b) => each(ch, a, b, (v) => clip(v * 1.26)),
    quieter: (ch, a, b) => each(ch, a, b, (v) => v / 1.26),
    /** Raises the marked part until its loudest moment is just under full. */
    normalize: (ch, a, b) => { const [s, e] = span(ch, a, b); let peak = 0; for (const c of ch) for (let i = s; i < e; i++) peak = Math.max(peak, Math.abs(c[i])); return peak < 0.001 ? copy(ch) : each(ch, a, b, (v) => v * (0.97 / peak)); },
    reverse: (ch, a, b) => { const out = copy(ch), [s, e] = span(ch, a, b); for (const c of out) c.subarray(s, e).reverse(); return out; },
    echo: (ch, a, b, rate) => { const out = copy(ch), [s, e] = span(ch, a, b), gap = Math.round(rate * 0.28); for (const c of out) for (let i = s + gap; i < e; i++) c[i] = clip(c[i] + c[i - gap] * 0.4); return out; },
    /** Faster also means higher, like a record player. */
    speed: (ch, factor) => ch.map((c) => { const o = new Float32Array(Math.max(1, Math.floor(c.length / factor))); for (let i = 0; i < o.length; i++) { const p = i * factor, j = Math.floor(p), f = p - j; o[i] = c[j] * (1 - f) + (c[j + 1] ?? c[j]) * f; } return o; }),
    /** Lays a voice over the sound from `at`, turning the music down while it talks. */
    over: (ch, voice, voiceRate, rate, at) => {
      const n = Math.floor(voice.length * rate / voiceRate), s = Math.max(0, Math.min(ch[0].length, Math.round(at))), len = Math.max(ch[0].length, s + n), ramp = Math.round(rate * 0.25);
      return ch.map((c) => { const o = new Float32Array(len); o.set(c);
        for (let i = Math.max(0, s - ramp); i < Math.min(len, s + n + ramp); i++) o[i] *= 1 - 0.55 * Math.min(1, (i - s + ramp) / ramp, (s + n + ramp - i) / ramp);
        for (let i = 0; i < n; i++) { const p = i * voiceRate / rate, j = Math.floor(p), f = p - j; o[s + i] = clip(o[s + i] + ((voice[j] || 0) * (1 - f) + (voice[j + 1] || 0) * f) * 0.9); }
        return o; });
    },
    /** Channels -> a 16-bit WAV file, as bytes. */
    wav: (ch, rate) => {
      const n = ch[0].length, k = ch.length, out = new Uint8Array(44 + n * k * 2), v = new DataView(out.buffer), text = (at, s) => { for (let i = 0; i < s.length; i++) out[at + i] = s.charCodeAt(i); };
      text(0, 'RIFF'); v.setUint32(4, out.length - 8, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, k, true);
      v.setUint32(24, rate, true); v.setUint32(28, rate * k * 2, true); v.setUint16(32, k * 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * k * 2, true);
      for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) v.setInt16(44 + (i * k + c) * 2, Math.round(clip(ch[c][i]) * 32767), true);
      return out;
    },
    /** A 16-bit WAV file -> { rate, ch }. */
    readWav: (b) => {
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength), tag = (at) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);
      if (b.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('not a wav');
      let k = 0, rate = 0, at = 12;
      while (at + 8 <= b.length) {
        const id = tag(at), size = v.getUint32(at + 4, true);
        if (id === 'fmt ') { k = v.getUint16(at + 10, true); rate = v.getUint32(at + 12, true); if (v.getUint16(at + 22, true) !== 16) throw new Error('not 16-bit'); }
        if (id === 'data' && k) { const n = Math.floor(Math.min(size, b.length - at - 8) / (2 * k)), ch = Array.from({ length: k }, () => new Float32Array(n));
          for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) ch[c][i] = v.getInt16(at + 8 + (i * k + c) * 2, true) / 32768;
          return { rate, ch }; }
        at += 8 + size + (size % 2);
      }
      throw new Error('no sound in it');
    },
  };
  if (typeof module === 'object' && module.exports) module.exports = Edit; else root.Edit = Edit;
})(this);
