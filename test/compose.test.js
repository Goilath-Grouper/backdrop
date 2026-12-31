'use strict';
const test = require('node:test'), assert = require('node:assert');
const C = require('../src/compose');
test('every style makes a sound file of the right length', () => {
  for (const style of Object.keys(C.STYLES)) {
    const t = C.compose({ style, seconds: 12, seed: 1 });
    assert.equal(t.wav.length, 44 + 12 * 32000 * 4); assert.equal(t.wav.toString('ascii', 0, 4), 'RIFF');
    let loud = 0; for (let i = 44; i < t.wav.length; i += 2) loud = Math.max(loud, Math.abs(t.wav.readInt16LE(i)));
    assert.ok(loud > 10000 && loud < 32767, style + ' ' + loud);
  }
});
test('settings are kept sensible', () => {
  const s = C.settings({ style: 'nope', bpm: 9999, seconds: -4, key: 'H', minor: 'yes' });
  assert.equal(s.style, 'lofi'); assert.equal(s.bpm, 160); assert.equal(s.seconds, 10); assert.equal(s.key, null); assert.equal(s.minor, true);
  assert.equal(C.settings({ bpm: null }).bpm, 76);
});
test('reads a description', () => {
  assert.deepEqual(C.guess('happy 8-bit game music'), { style: 'chiptune', minor: false });
  assert.equal(C.guess('slow rainy night').bpm, 66);
});
test('a new track each time, the same one for the same seed', async () => {
  const a = await C.make({ seconds: 10, seed: 5 }), b = C.compose({ seconds: 10, seed: 5 }), c = C.compose({ seconds: 10, seed: 6 });
  assert.ok(a.wav.equals(b.wav)); assert.ok(!a.wav.equals(c.wav));
});
