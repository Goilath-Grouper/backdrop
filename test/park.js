// Parking: a wallpaper paused for a while is closed to free memory, and comes back where it stopped. Usage: electron test/park.js <video file>
const { app, BrowserWindow, dialog } = require('electron'), fs = require('fs'), os = require('os'), path = require('path');
process.env.BACKDROP_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'park-')); process.env.BACKDROP_PARK = '3000';
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0, cover = false;
const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++; };
globalThis.testCovers = () => cover;
process.on('unhandledRejection', (e) => { console.log('FAIL', e.stack); app.exit(2); }); process.on('uncaughtException', (e) => { console.log('FAIL', e.stack); app.exit(2); });
const find = (re) => BrowserWindow.getAllWindows().find((w) => re.test(w.webContents.getURL())), ui = () => find(/ui\.html/), wall = () => find(/localhost/);
const U = (c) => ui().webContents.executeJavaScript(c), set = (k, v) => U(`app.call('set',${JSON.stringify(k)},${JSON.stringify(v)})`), st = async () => (await U(`app.call('state')`)).state;
const film = () => wall().webContents.executeJavaScript(`({t:film.currentTime,paused:film.paused})`);
const mem = () => app.getAppMetrics().reduce((a, x) => a + (x.memory.privateBytes || x.memory.workingSetSize), 0) / 1024;
app.whenReady().then(async () => {
  await wait(3500); dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [process.argv.at(-1)] });
  await U(`app.call('addFiles')`); await wait(9000); const before = mem(), t0 = (await film()).t; ok(t0 > 5, 'playing', t0);
  globalThis.testCover = 'fullscreen'; await wait(2500); ok(wall() && (await film()).paused, 'paused by a full-screen app, still loaded');
  await wait(3500); let s = await st(); ok(!wall(), 'then closed'); ok(s.on && s.status.kind === 'paused' && s.status.why === 'covered', 'still counts as on and paused', s.status);
  { const now = mem(); console.log('MEM', Math.round(before), Math.round(now)); ok(now < before - 60, 'memory given back', [before, now]); }
  globalThis.testCover = null; await wait(3500); let f = wall() && await film(); ok(f && !f.paused && f.t >= t0 && f.t < t0 + 8, 'comes back where it stopped', [t0, f]);
  await U(`app.call('pause')`); await wait(5000); ok(!wall(), 'your own pause parks it too'); await U(`app.call('pause')`); await wait(3000); ok(wall() && !(await film()).paused, 'and unpausing brings it back');
  cover = true; await wait(10000); s = await st(); ok(!wall() && s.status.why === 'rest', 'a covered, silent wallpaper is parked', s.status); cover = false; await wait(3000); ok(!!wall(), 'back when the desktop shows');
  await set('sound', true); cover = true; await wait(10000); ok(wall() && !(await film()).paused, 'one you can hear is never parked'); cover = false; await wait(1500);
  await set('park', false); globalThis.testCover = 'fullscreen'; await wait(6000); ok(!!wall(), 'switched off, it stays loaded'); await set('park', true); await wait(5000); ok(!wall(), 'switched on, it parks');
  await U(`app.call('off')`); globalThis.testCover = null; await wait(2500); ok(!wall() && !(await st()).on, 'turning the wallpaper off keeps it off');
  console.log(bad ? bad + ' FAILED' : 'ALL PASS'); app.exit(bad ? 1 : 0);
});
require('../src/main.js');
