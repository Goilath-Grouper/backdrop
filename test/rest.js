// Resting: covered wallpapers stop drawing, keep the sound, and come back. Usage: electron test/rest.js <video file>
const { app, BrowserWindow, dialog } = require('electron'), fs = require('fs'), os = require('os'), path = require('path');
process.env.BACKDROP_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'rest-')); process.env.BACKDROP_LETGO = '1500';
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0, cover = false;
const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++; };
globalThis.testCovers = () => cover;
process.on('unhandledRejection', (e) => { console.log('FAIL', e.stack); app.exit(2); }); process.on('uncaughtException', (e) => { console.log('FAIL', e.stack); app.exit(2); });
const find = (re) => BrowserWindow.getAllWindows().find((w) => re.test(w.webContents.getURL())), ui = () => find(/ui\.html/), wall = () => find(/localhost/);
const U = (c) => ui().webContents.executeJavaScript(c), set = (k, v) => U(`app.call('set',${JSON.stringify(k)},${JSON.stringify(v)})`);
const film = () => wall().webContents.executeJavaScript(`({vis:document.visibilityState,t:film.currentTime,paused:film.paused})`);
app.whenReady().then(async () => {
  await wait(3500); dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [process.argv.at(-1)] });
  await U(`app.call('addFiles')`); await set('sound', true); await wait(3000);
  cover = true; await wait(2000); ok(wall().isVisible(), 'a quick cover changes nothing');
  await wait(4500); let a = await film(); await wait(1000); let b = await film();
  ok(!wall().isVisible() && b.vis === 'hidden', 'covered wallpaper rests', b); ok(!b.paused && b.t !== a.t, 'its sound goes on', [a, b]);
  await set('sound', false); await wait(1000); ok((await film()).paused, 'unseen and unheard, it waits');
  cover = false; await wait(700); b = await film(); ok(wall().isVisible() && b.vis === 'visible' && !b.paused, 'comes back quickly', b);
  cover = true; await wait(6000); ok(!wall().isVisible(), 'rests again'); await set('rest', false); await wait(700); ok(wall().isVisible(), 'turning it off wakes it');
  await set('pauseWhen', 'never'); await set('volume', 35); ui().close(); await wait(500); ok(ui() && !ui().isVisible(), 'closed window is kept a moment'); await wait(2500);
  ok(!ui(), 'then let go'); ok(wall().isVisible() && !(await film()).paused, 'wallpaper carries on without it');
  app.emit('second-instance', {}, []); await wait(2500); ok(ui() && ui().isVisible() && (await U(`document.getElementById('volume').value`)) === '35', 'opens again with your settings');
  ui().hide(); globalThis.testTray.emit('double-click'); await wait(2500); ok(ui() && ui().isVisible(), 'reopening in time cancels letting go');
  console.log(bad ? bad + ' FAILED' : 'ALL PASS'); app.exit(bad ? 1 : 0);
});
require('../src/main.js');
