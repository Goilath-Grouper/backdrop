'use strict';
const test = require('node:test'), assert = require('node:assert');
const V = require('../src/versions');
const r = (id, title, by, secs = 200) => ({ id: id.padEnd(11, 'x'), title, by, secs });
const now = { id: 'still'.padEnd(11, 'x'), title: 'Big Song', by: 'Some Band - Topic', secs: 200 };

test('spots audio-only uploads', () => {
  assert.ok(V.audioOnly('Big Song', 'Some Band - Topic'));
  assert.ok(V.audioOnly('Some Band - Big Song (Official Audio)', 'Some Band'));
  assert.ok(!V.audioOnly('Some Band - Big Song (Official Video)', 'Some Band'));
});
test('picks the official video over a lyric video', () => {
  const list = [r('lyr', 'Some Band - Big Song (Lyrics)', 'LyricHub'), r('vid', 'Some Band - Big Song (Official Music Video)', 'SomeBandVEVO')];
  assert.equal(V.best(now, list), list[1].id);
  assert.equal(V.best(now, list, [list[1].id]), list[0].id);
});
test('leaves out covers, live takes, other songs and other artists', () => {
  assert.equal(V.best(now, [r('a', 'Big Song (cover) official video - Some Band', 'Kid'), r('b', 'Some Band - Big Song (Live) Official Video', 'Some Band'),
    r('c', 'Some Band - Other Song (Official Video)', 'Some Band'), r('d', 'Big Song (Official Video)', 'Another Act'), r('e', 'Some Band - Big Song (Official Video)', 'Some Band', 900), r('f', 'Big Song', 'Some Band - Topic')]), null);
});
test('reads a results page', () => {
  const html = `<script>var ytInitialData = ${JSON.stringify({ a: [{ videoRenderer: { videoId: 'abcdefghijk', title: { runs: [{ text: 'T' }] }, ownerText: { runs: [{ text: 'B' }] }, lengthText: { simpleText: '3:20' } } }] })};</script>`;
  assert.deepEqual(V.results(html), [{ id: 'abcdefghijk', title: 'T', by: 'B', secs: 200 }]);
  assert.deepEqual(V.results('<html>nothing</html>'), []);
});
