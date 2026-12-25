'use strict';
// Finds new versions in the project's GitHub releases, downloads them, checks them, and hands over to the installer.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const REPO = 'Goilath-Grouper/backdrop';
const HOME = `https://github.com/${REPO}/releases/latest/download/`;
const MAX = 400e6;

const parts = (v) => (/^\d+\.\d+\.\d+$/.test(v) ? v.split('.').map(Number) : null);
function newer(a, b) {
  const x = parts(a), y = parts(b); if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
/** The note published next to each installer. Anything odd about it means no update. */
function readNote(j) {
  const ok = j && parts(j.version) && /^[0-9a-f]{128}$/.test(j.sha512) && Number.isInteger(j.size) && j.size > 1e6 && j.size < MAX;
  return ok ? { version: j.version, sha512: j.sha512, size: j.size, notes: String(j.notes || '').slice(0, 1500) } : null;
}
function hashOf(file) {
  return new Promise((ok, bad) => { const h = crypto.createHash('sha512'); fs.createReadStream(file).on('error', bad).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex'))); });
}

class Updater {
  /** o: { version, dir, fetch(url, opts), run(file, args), changed(), busy() } */
  constructor(o) { Object.assign(this, o); this.state = { kind: 'idle' }; this.pending = null; this.working = false; }
  get noteFile() { return path.join(this.dir, 'update.json'); }
  get exe() { return path.join(this.dir, 'Backdrop-Setup.exe'); }
  set(kind, more) { this.state = { kind, ...more }; this.changed(); }
  forget() { this.pending = null; fs.rmSync(this.dir, { recursive: true, force: true }); }
  remember() { fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(this.noteFile, JSON.stringify(this.pending)); }

  /** At start: is there a finished download from last time? */
  async restore() {
    let saved = null; try { saved = JSON.parse(fs.readFileSync(this.noteFile, 'utf8')); } catch { return; }
    const note = readNote(saved);
    if (!note || !newer(note.version, this.version)) return this.forget(); // already installed, or not usable
    if (!(await this.good(note))) return this.forget();
    this.pending = { ...note, tries: saved.tries || 0 };
    this.set(this.pending.tries >= 2 ? 'stuck' : 'ready', { version: note.version, notes: note.notes });
  }
  async good(note) { try { return fs.statSync(this.exe).size === note.size && (await hashOf(this.exe)) === note.sha512; } catch { return false; } }

  async check(byHand) {
    if (this.working || (!byHand && this.busy())) return;
    this.working = true;
    try {
      if (!this.pending) this.set('checking');
      const r = await this.fetch(HOME + 'latest.json', { cache: 'no-store', signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const note = readNote(JSON.parse(await r.text())); if (!note) throw new Error('unreadable note');
      if (!newer(note.version, this.version)) { if (this.pending) this.forget(); return this.set('latest', { at: Date.now() }); }
      if (this.pending && this.pending.version === note.version && this.pending.sha512 === note.sha512) return this.set(this.pending.tries >= 2 ? 'stuck' : 'ready', { version: note.version, notes: note.notes });
      this.forget();
      await this.download(note);
      this.pending = { ...note, tries: 0 }; this.remember();
      this.set('ready', { version: note.version, notes: note.notes });
    } catch (e) {
      if (this.pending) this.set('ready', { version: this.pending.version, notes: this.pending.notes }); else this.set('failed', { why: e.message });
    } finally { this.working = false; }
  }
  async download(note) {
    this.set('downloading', { version: note.version, percent: 0 });
    fs.mkdirSync(this.dir, { recursive: true });
    const part = this.exe + '.part', out = fs.openSync(part, 'w'), stop = new AbortController();
    let got = 0, shown = 0, last = Date.now(); const watch = setInterval(() => { if (Date.now() - last > 60000) stop.abort(); }, 5000);
    try {
      const r = await this.fetch(HOME + 'Backdrop-Setup.exe', { cache: 'no-store', signal: stop.signal });
      if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
      for await (const chunk of r.body) {
        got += chunk.length; last = Date.now(); if (got > note.size) throw new Error('wrong size');
        fs.writeSync(out, chunk);
        const p = Math.floor((got / note.size) * 100); if (p >= shown + 2) { shown = p; this.set('downloading', { version: note.version, percent: p }); }
      }
    } finally { clearInterval(watch); fs.closeSync(out); }
    fs.renameSync(part, this.exe);
    if (!(await this.good(note))) { this.forget(); throw new Error('the download was damaged'); }
  }

  /** Starts the installer. It waits for Backdrop to close, swaps the files, and reopens it when asked to. */
  async install(reopen) { // reopen: null | 'window' | 'hidden'
    const p = this.pending; if (!p || !(await this.good(p))) { if (p) { this.forget(); this.set('idle'); } return false; }
    p.tries++; this.remember();
    try { this.run(this.exe, ['/S', '/UPDATE', ...(reopen ? [reopen === 'hidden' ? '/HIDDEN' : '/REOPEN'] : [])]); return true; } catch { return false; }
  }
}
module.exports = { Updater, newer, readNote, HOME, REPO };
