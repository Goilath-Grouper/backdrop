'use strict';
const test = require('node:test'), assert = require('node:assert');
const E = require('../src/edit'), C = require('../src/compose');
const tone = () => [Float32Array.from({ length: 1000 }, () => 0.5), Float32Array.from({ length: 1000 }, () => -0.5)];
test('tools change only what is marked, and leave the original alone', () => {
  const a = tone();
  assert.equal(E.keep(a, 100, 300)[0].length, 200); assert.equal(E.cut(a, 100, 300)[0].length, 800); assert.equal(E.cut(a, 0, 1000)[0].length, 1000);
  const s = E.silence(a, 0, 500); assert.equal(s[0][499], 0); assert.equal(s[0][500], 0.5); assert.equal(a[0][0], 0.5);
  assert.equal(E.fadeIn(a, 0, 0)[0][0], 0); assert.ok(Math.abs(E.normalize(a, 0, 0)[1][5] + 0.97) < 1e-6);
  assert.equal(E.speed(a, 2)[0].length, 500); assert.ok(E.louder(a, 0, 0)[0][0] > 0.6);
});
test('a voice goes over the music and can run past the end', () => {
  const out = E.over(tone(), new Float32Array(600).fill(0.2), 1000, 1000, 700);
  assert.equal(out[0].length, 1300); assert.ok(out[0][900] < 0.5); assert.ok(out[0][1200] > 0.1);
});
test('WAV files survive a round trip', () => {
  const r = E.readWav(E.wav(tone(), 44100)); assert.equal(r.rate, 44100); assert.equal(r.ch.length, 2); assert.ok(Math.abs(r.ch[1][9] + 0.5) < 0.001);
  assert.throws(() => E.readWav(new Uint8Array(80)));
});
test('singing adds a voice, and every style and singer stays in range', () => {
  const plain = C.compose({ style: 'pop', seconds: 12, seed: 2 });
  for (const singer of ['high', 'low', 'choir']) {
    const t = C.compose({ style: 'pop', seconds: 12, seed: 2, singer });
    assert.ok(!t.wav.equals(plain.wav)); assert.ok(/with singing/.test(t.title));
    const { ch } = E.readWav(t.wav); let p = 0; for (const v of ch[0]) p = Math.max(p, Math.abs(v)); assert.ok(p > 0.3 && p <= 0.86, singer + ' ' + p);
  }
  assert.equal(C.settings({ singer: 'robot' }).singer, 'none');
  assert.equal(C.guess('epic battle').style, 'cinematic'); assert.equal(C.guess('lo-fi to study').style, 'lofi');
});
