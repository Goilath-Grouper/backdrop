// LM Studio search help and the music generator inside the real app, with a stand-in LM Studio.
const { app, BrowserWindow } = require('electron'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const data = process.env.BACKDROP_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-')); app.setPath('music', path.join(data, 'music'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0;
const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++; };
process.on('unhandledRejection', (e) => { console.log('FAIL', e.stack); app.exit(2); });
const find = (re) => BrowserWindow.getAllWindows().find((w) => re.test(w.webContents.getURL()));
const U = (c) => find(/ui\.html/).webContents.executeJavaScript(c), txt = (id) => U(`document.getElementById('${id}').textContent`);
const lm = http.createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { r.end(JSON.stringify(q.url === '/api/v0/models' ? { data: [{ id: 'test-model', state: 'loaded' }] } : { choices: [{ message: { content: /JSON/.test(b) ? '{"style":"synthwave","bpm":100,"minor":true,"key":"A"}' : 'rainy night lofi' } }] })); }); });
app.whenReady().then(async () => {
  await new Promise((r) => lm.listen(0, '127.0.0.1', r)); const host = '127.0.0.1:' + lm.address().port; await wait(3500);
  await U(`document.getElementById('aihost').value='${host}';document.getElementById('aitest').click()`); await wait(1000);
  ok((await txt('aimsg')) === 'Connected. Model: test-model', 'test connection', await txt('aimsg'));
  await U(`document.getElementById('aiOn').click()`); await wait(500);
  await U(`document.getElementById('link').value='something for a rainy night';document.getElementById('go').click()`); await wait(1500);
  ok((await U(`document.getElementById('q').value`)) === 'rainy night lofi' && /LM Studio searched/.test(await txt('qlabel')), 'search uses the model', await txt('qlabel'));
  await U(`document.getElementById('done').click()`); await wait(500);
  await U(`document.querySelector('[aria-controls=soundp]').click();document.getElementById('gentext').value='night drive';document.getElementById('genlen').value='60';document.getElementById('genmake').click()`); await wait(9000);
  ok(/Synthwave in A minor, 100 BPM/.test(await txt('genmsg')), 'makes a track from the model\'s choice', await txt('genmsg'));
  ok(fs.readdirSync(path.join(data, 'music', 'Backdrop')).length === 1, 'saved to the Music folder');
  const film = find(/localhost/) && await find(/localhost/).webContents.executeJavaScript('({t:film.currentTime,paused:film.paused})'); ok(film && !film.paused && film.t > 1, 'and plays it', film);
  if (process.env.SHOT) { await U(`document.getElementById('genform').scrollIntoView({block:'center'})`); await wait(500); fs.writeFileSync(process.env.SHOT, (await find(/ui\.html/).webContents.capturePage()).toPNG()); }
  lm.close(); await U(`document.getElementById('link').value='jazz';document.getElementById('go').click()`); await wait(2000);
  ok((await U(`document.getElementById('q').value`)) === 'jazz' && /start its server/.test(await txt('qlabel')), 'LM Studio off: searches your words and says why', await txt('qlabel'));
  console.log(bad ? bad + ' FAILED' : 'ALL PASS'); app.exit(bad ? 1 : 0);
});
require('../src/main.js');
