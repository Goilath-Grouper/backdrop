const test = require('node:test'), assert = require('node:assert'), P = require('../src/podcast');
const RSS = `<?xml version="1.0"?><rss><channel><title><![CDATA[Cars & Coffee]]></title><itunes:author>Sam &amp; Jo</itunes:author><image><url>http://x.com/old.jpg</url><title>Logo</title></image><itunes:image href="https://x.com/a.jpg?a=1&amp;b=2"/>
<item><title>Old one</title><guid isPermaLink="false">1</guid><enclosure length="9" type="audio/mpeg" url="https://x.com/1.mp3?x=1&amp;y=2"/><pubDate>Mon, 01 Jan 2024 10:00:00 GMT</pubDate><itunes:duration>1:02:03</itunes:duration></item>
<item><title>It&amp;#8217;s <b>new</b></title><guid>2</guid><enclosure url='https://x.com/2.mp3' type='audio/mpeg'/><pubDate>Tue, 01 Jan 2026 10:00:00 GMT</pubDate><itunes:duration>90</itunes:duration></item>
<item><title>Video</title><guid>3</guid><enclosure url="https://x.com/3.mp4" type="video/mp4"/></item><item><title>No file</title></item><item><title>Bad</title><enclosure url="file:///c:/x" type="audio/mpeg"/></item></channel></rss>`;
test('reads a feed', () => {
  const f = P.parse(RSS, 'https://x.com/feed'); assert.equal(f.name, 'Cars & Coffee'); assert.equal(f.author, 'Sam & Jo'); assert.equal(f.art, 'https://x.com/a.jpg?a=1&b=2');
  assert.deepEqual(f.episodes.map((e) => [e.title, e.url, e.length]), [['It\u2019s new', 'https://x.com/2.mp3', 90], ['Old one', 'https://x.com/1.mp3?x=1&y=2', 3723]]);
  for (const e of f.episodes) assert.ok(P.isEpisode(e)); assert.equal(P.parse('<html><title>Hi</title></html>', 'x'), null); assert.deepEqual(P.parse('<rss><channel><title>A</title></channel></rss>', 'x').episodes, []);
});
test('reads the directory', () => {
  const r = P.found({ results: [{ collectionId: 5, collectionName: 'A', artistName: 'B', artworkUrl100: 'https://is1-ssl.mzstatic.com/x.jpg/100x100bb.jpg', feedUrl: 'https://x.com/f' }, { collectionId: 6, collectionName: 'No feed' }] });
  assert.deepEqual(r, [{ id: 'a5', name: 'A', author: 'B', art: 'https://is1-ssl.mzstatic.com/x.jpg/300x300bb.jpg', feed: 'https://x.com/f' }]);
  const e = { 'im:name': { label: 'The Daily' }, 'im:image': [{ label: 'https://a.com/m.jpg/55x55bb.png' }, { label: 'https://a.com/m.jpg/170x170bb.png' }], 'im:artist': { label: 'NYT' }, id: { attributes: { 'im:id': '1200361736' } } };
  for (const entry of [e, [e]]) assert.deepEqual(P.top({ feed: { entry } }), [{ id: 'a1200361736', name: 'The Daily', author: 'NYT', art: 'https://a.com/m.jpg/300x300bb.jpg', feed: '' }]);
  assert.deepEqual(P.found(null), []); assert.deepEqual(P.top({}), []);
});
