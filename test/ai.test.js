'use strict';
const test = require('node:test'), assert = require('node:assert'), http = require('http');
const AI = require('../src/ai');
function fake(handler) {
  return new Promise((ok) => { const s = http.createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { const [code, out] = handler(q.url, b && JSON.parse(b)); r.writeHead(code, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(out)); }); }); s.listen(0, '127.0.0.1', () => ok([s, '127.0.0.1:' + s.address().port])); });
}
const answer = (text) => [200, { choices: [{ message: { content: text } }] }];

test('only home addresses are asked', () => {
  assert.equal(AI.tidyHost('http://192.168.1.20:1234/v1'), '192.168.1.20:1234');
  assert.equal(AI.tidyHost('localhost'), 'localhost:1234');
  assert.equal(AI.tidyHost(''), '');
  for (const bad of ['example.com', '8.8.8.8', 'localhost.evil.com', '127.0.0.1@evil.com', '192.168.1.2.evil.com']) assert.equal(AI.tidyHost(bad), null, bad);
});
test('tidies what a model says', () => {
  assert.equal(AI.tidy('<think>hmm\nok</think>\n"rainy night lofi"'), 'rainy night lofi');
  assert.equal(AI.tidy('Search query: 80s synthwave mix.\nEnjoy!'), '80s synthwave mix');
  assert.equal(AI.tidy('<think>never finished'), '');
  assert.equal(AI.tidy('x'.repeat(200)), '');
});
test('uses the loaded model', async () => {
  let used;
  const [s, host] = await fake((url, body) => (url === '/api/v0/models' ? [200, { data: [{ id: 'big', type: 'llm' }, { id: 'e', type: 'embeddings', state: 'loaded' }, { id: 'ready', type: 'llm', state: 'loaded' }] }] : (used = body, answer('calm rain music'))));
  assert.equal(await AI.searchWords(host, 'something calm', 'music'), 'calm rain music');
  assert.equal(used.model, 'ready'); assert.equal(used.messages[1].content, 'something calm'); s.close();
});
test('reads music settings', async () => {
  const [s, host] = await fake((url) => (url === '/api/v0/models' ? [200, { data: [{ id: 'm' }] }] : answer('<think>{"no":1}</think>Sure: ```{"style":"ambient","bpm":60,"minor":true,"key":"D"}```')));
  assert.deepEqual(await AI.musicSettings(host, 'calm'), { style: 'ambient', bpm: 60, minor: true, key: 'D' }); s.close();
});
test('older LM Studio, and plain explanations when it fails', async () => {
  const [s, host] = await fake((url) => (url === '/v1/models' ? [200, { data: [{ id: 'text-embedding-x' }, { id: 'm' }] }] : url === '/v1/chat/completions' ? answer('') : [404, {}]));
  assert.equal(await AI.model(host), 'm');
  await assert.rejects(AI.searchWords(host, 'x', 'music'), (e) => /usable/.test(AI.why(e)));
  s.close();
  await assert.rejects(AI.searchWords(host, 'x', 'music'), (e) => /start its server/.test(AI.why(e)));
});
