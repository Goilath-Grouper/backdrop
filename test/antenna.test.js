const test = require('node:test'), assert = require('node:assert'), A = require('../src/antenna'), http = require('http');
test('asks for tuners the way they expect', () => assert.equal(A.question().toString('hex'), '0002000c01040000000102' + '04ffffffff4e507f35'));
test('only home network addresses', () => {
  for (const h of ['192.168.1.50', '10.0.0.7', '172.20.1.1:5004', '169.254.3.4', 'hdhomerun.local', 'HDHomeRun-1234ABCD.local']) assert.ok(A.isHost(h), h);
  for (const h of ['8.8.8.8', '172.32.0.1', 'evil.com', '192.168.1.50/x', '192.168.1.50@evil.com', '', null]) assert.ok(!A.isHost(h), h);
  assert.equal(A.tidyHost(' http://192.168.1.50/lineup.html '), '192.168.1.50'); assert.equal(A.tidyHost('google.com'), null);
});
test('reads the channel list', () => {
  const u = (n) => `http://192.168.1.50:5004/auto/v${n}`;
  assert.deepEqual(A.channels([{ GuideNumber: '20.1', GuideName: 'WMYD', URL: u('20.1') }, { GuideNumber: '7.1', GuideName: 'WXYZ', URL: u('7.1') }, { GuideNumber: '20.10', GuideName: 'x', URL: u('20.10') }, { GuideNumber: '20.2', GuideName: 'y', URL: u('20.2') }, { GuideNumber: '107.1', ATSC3: 1, URL: u('107.1') }, { GuideNumber: '8.1', DRM: 1, URL: u('8.1') }, { GuideNumber: '9.1', URL: 'http://evil.com/' }, { GuideNumber: 'a', URL: u('1') }, null].filter(Boolean), '192.168.1.50').map((c) => c.num), ['7.1', '20.1', '20.2', '20.10']);
  assert.deepEqual(A.channels({}, 'x'), []);
});
test('meets a tuner and says why a channel fails', async () => {
  const s = http.createServer((q, r) => { if (q.url === '/discover.json') return r.end(JSON.stringify({ DeviceID: '1234ABCD', FriendlyName: 'Box', TunerCount: 2 })); r.writeHead(503, { 'X-HDHomeRun-Error': '805 All Tuners In Use' }); r.end(); }); await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); const h = '127.0.0.1:' + s.address().port;
  assert.deepEqual(await A.meet(h), { host: h, name: 'Box', tuners: 2 }); assert.equal(await A.meet('127.0.0.1:1'), null);
  let said = '', code = 0; const res = { writeHead: (c) => { code = c; }, end() {}, on() {} }; A.watch(`http://${h}/auto/v7.1`, res, { ffmpeg: 'none', full: false, say: (t) => { said = t; } }); for (let i = 0; i < 50 && !said; i++) await new Promise((ok) => setTimeout(ok, 20));
  assert.match(said, /Every tuner/); assert.equal(code, 503); assert.equal(A.running.size, 0); s.close();
});
