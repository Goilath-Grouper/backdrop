const test = require('node:test'), assert = require('node:assert'), TV = require('../src/tv'), { clean } = require('../src/clean');
test('channels have unique names and safe addresses', () => {
  const all = [...TV.NEWS, ...TV.SITES, ...Object.keys(TV.CITIES).flatMap(TV.local)]; assert.equal(new Set(all.map((c) => c[0])).size, all.length);
  for (const c of all) assert.match(c[2], /^https:\/\//);
  for (const k of Object.keys(TV.CITIES)) assert.ok(TV.local(k).length, k);
  assert.deepEqual(TV.local('detroit').map((c) => c[2]), ['https://www.cbsnews.com/detroit/live/', 'https://www.fox2detroit.com/live?id=WJBK', 'https://www.wxyz.com/live', 'https://www.wxyz.com/live2']); assert.deepEqual(TV.local('constructor'), []);
});
test('links', () => {
  assert.equal(TV.address('www.wxyz.com/live'), 'https://www.wxyz.com/live');
  for (const x of ['', 'file:///c:/x', 'javascript:alert(1)', 'hello', 'https://a:b@x.com', 'data:text/html,x']) assert.equal(TV.address(x), null, x);
  assert.deepEqual(TV.kind('https://www.youtube.com/@NBCNews'), { live: 'https://www.youtube.com/@NBCNews/live' }); assert.deepEqual(TV.kind('https://youtube.com/channel/UCabc-1/streams'), { live: 'https://www.youtube.com/channel/UCabc-1/live' });
  assert.deepEqual(TV.kind('https://youtu.be/WcRSYQe81xw'), { video: 'WcRSYQe81xw' }); assert.deepEqual(TV.kind('https://www.youtube.com/live/WcRSYQe81xw?x=1'), { video: 'WcRSYQe81xw' }); assert.deepEqual(TV.kind('https://zeam.com/'), { page: 'https://zeam.com/' });
});
test('which stream is on air', () => {
  const link = '<link rel="canonical" href="https://www.youtube.com/watch?v=WcRSYQe81xw">';
  assert.equal(TV.liveId(link + '{"isLiveNow":true}'), 'WcRSYQe81xw'); assert.equal(TV.liveId(link + '{"isLiveNow":false}'), null); assert.equal(TV.liveId('<link rel="canonical" href="https://www.youtube.com/channel/UCx">"isLive":true'), null);
});
test('saved channels and window places are checked', () => {
  const d = { videos: [], groups: [], screens: {}, sched: {}, keys: {}, clock: {}, holiday: { picks: {} }, tvMine: [], popAt: {}, tvCity: '' };
  const s = clean({ tvCity: 'detroit', tvMine: [{ id: 'm1', name: 'WXYZ', url: 'https://www.wxyz.com/live', x: 1 }, { id: 'm1', name: 'Again', url: 'https://a.com/' }, { id: 'm2', name: 'Bad', url: 'file:///x' }, null], popAt: { tv: { x: 1, y: 2, width: 500, height: 300 }, music: { x: 'a' } } }, d);
  assert.deepEqual(s.tvMine, [{ id: 'm1', name: 'WXYZ', url: 'https://www.wxyz.com/live' }]); assert.equal(s.tvCity, 'detroit'); assert.deepEqual(s.popAt, { tv: { x: 1, y: 2, width: 500, height: 300 } });
  assert.equal(clean({ tvCity: 'atlantis' }, d).tvCity, '');
});
