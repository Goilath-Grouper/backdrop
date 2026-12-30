'use strict';
const test = require('node:test'), assert = require('node:assert');
const { Deck } = require('../src/deck');
function make(videos) {
  let sel = videos[0].id;
  const store = { videos, shuffle: false, stills: [] };
  const d = new Deck('main', { store: () => store, selected: () => sel, select: (x) => { sel = x; }, save() {}, pool: () => videos, changed() {}, playing() {}, gaveUp() {} });
  d.play = () => d.hear('playing', { seq: d.seq, title: 't' });
  return d;
}
const id = (c) => c.repeat(11);

test('goes back through a playlist and across wallpapers', () => {
  const list = { id: 'L', list: 'PL', items: [id('a'), id('b')] }, one = { id: id('z') };
  const d = make([list, one]);
  d.fill(list, id('a')); d.play();
  assert.equal(d.canPrevious(), false);
  d.advance(); d.play(); d.advance(); d.begin(one); d.play();
  assert.equal(d.video.id, one.id);
  d.previous(); assert.equal(d.now.id, id('b')); d.play();
  d.previous(); assert.equal(d.now.id, id('a')); d.play();
  assert.equal(d.canPrevious(), false);
});
test('pressing twice before anything loads still moves back', () => {
  const list = { id: 'L', list: 'PL', items: [id('a'), id('b'), id('c')] };
  const d = make([list]); d.fill(list, id('a')); d.play(); d.advance(); d.play(); d.advance(); d.play();
  d.previous(); d.previous(); assert.equal(d.now.id, id('a'));
});
test('returns to the video version, not the still it replaced', () => {
  const list = { id: 'L', list: 'PL', items: [id('a'), id('b')] };
  const d = make([list]); d.fill(list, id('a')); d.play(); d.swap(id('v')); d.play(); d.advance(); d.play();
  d.previous(); assert.equal(d.now.id, id('v')); assert.equal(d.now.swapped, true);
});
