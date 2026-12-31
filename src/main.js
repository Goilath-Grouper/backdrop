'use strict';
const { app, BrowserWindow, WebContentsView, session, Tray, Menu, ipcMain, screen, net, powerMonitor, nativeImage, shell, clipboard, dialog, globalShortcut } = require('electron');
const fs = require('fs'), path = require('path');
const { parseLink, parseTime } = require('./links');
const EQ = require('./eq');
const { Deck } = require('./deck');
const media = require('./media');
const os = require('os');
const { clean, RULES, PICK, isLook, isPlace, isRule, isKey, isQuiet, isLyrics, isShift } = require('./clean');
const Lyrics = require('./lyrics'), TV = require('./tv'), Pod = require('./podcast'), Antenna = require('./antenna');
const Versions = require('./versions'), AI = require('./ai'), Compose = require('./compose'), Edit = require('./edit'), Speak = require('./speak');
const { Radio, GENRES, SCENES, HOLIDAYS, holidayOn } = require('./radio');
const Theme = require('./theme');
const { spawn } = require('child_process');
const { Updater } = require('./updater');

const WIN = process.platform === 'win32';
const desktop = WIN ? require('./desktop') : null;
const ICON = path.join(__dirname, 'icon.png');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Windows would otherwise decide the wallpaper is hidden and stop drawing it.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,SpareRendererForSitePerProcess');
if (process.env.BACKDROP_DATA) app.setPath('userData', process.env.BACKDROP_DATA);

const DEFAULTS = { videos: [], current: null, on: false, sound: false, volume: 50, eq: { on: false, preset: 'flat', bands: EQ.BANDS.map(() => 0) }, cycle: false, shuffle: false, every: 0, aboveBar: true, fit: 'fill', display: 'all', pauseWhen: 'fullscreen', startup: false,
  screens: {}, // display id -> video id, when every screen has its own wallpaper
  music: null, musicOn: false, corner: 'br', musicInGames: true, viz: false,
  groups: [], group: null, // group = the one being shown and cycled through
  sched: { on: false, day: '07:00', night: '19:00', dayPick: '', nightPick: '', applied: '' },
  autoUpdate: true, seenVersion: '',
  fade: true, hideOwn: true, radio: 'any', randomAs: 'wallpaper', scene: 'any', skipStill: true, videoFirst: true, rest: true, park: true, sharp: 'hd', songName: true, stills: [], vizStyle: 'bars', vizPlace: 'bottom', sort: 'new', onBattery: 'light', whenBusy: 'light',
  theme: { name: 'red', base: '#7d0f19', accent: '#f4c550' },
  clock: { on: false, corner: 'tr', h24: false, date: true, weather: false, unit: 'f', place: null },
  lyrics: { ...Lyrics.DEFAULT }, shifts: {}, // shifts: seconds the words were moved, for each song
  quiet: { on: false, from: '22:00', to: '07:00', level: 0 },
  holiday: { on: false, picks: Object.fromEntries(HOLIDAYS.map((h) => [h[0], h[4]])), applied: '', before: null },
  pods: [], podAt: {}, podLast: null, podSpeed: 1, // followed shows, how far you got in each episode (-1 = finished), and the last one played
  aiOn: false, aiHost: '', // LM Studio help with searching
  antenna: '', antFull: false, // the TV tuner's address, and whether to keep the full 1080 picture
  tvCity: '', tvMine: [], popTop: true, musicPop: false, popAt: {}, // popAt: where each pop-out window was
  rules: [], before: null, // wallpapers for certain apps, and what was showing before one of them took over
  keysOn: true, keys: { pause: 'Control+Alt+P', next: 'Control+Alt+N', prev: 'Control+Alt+B', random: 'Control+Alt+R', mute: 'Control+Alt+M', louder: 'Control+Alt+PageUp', quieter: 'Control+Alt+PageDown' },
};
let store = { ...DEFAULTS }, ui = null, mini = null, tray = null, port = 0, quitting = false;
let papers = []; // {win, displayId, parent, deck}
let musicPaper = null, musicError = '', target = 'main'; // target = which screen you're choosing for
let deadKeys = [];
let userPaused = false, covered = false, locked = false;
let ses = null, signedIn = false, signin = null; // YouTube's own cookies; signin: null | 'open' | 'refused'
let eqFailed = false;
let saver = 'play', onBatteryNow = false; // what the performance saver is doing: 'play' | 'light' | 'pause'
let sleepAt = 0, sleepDim = 1, weather = null, ruleNow = '', openNow = [];
let clip = '', clipSeen = ''; // a YouTube link you just copied elsewhere
let browse = null, pick = null; // the YouTube Music search screen, and what is open in it

const file = () => path.join(app.getPath('userData'), 'backdrop.json');
function load() {
  let raw; try { raw = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { return; } // first run
  store = clean(raw, DEFAULTS);
}
function save() {
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file() + '.tmp', JSON.stringify(store, null, 2));
  fs.renameSync(file() + '.tmp', file());
}

const byId = (id) => store.videos.find((v) => v.id === id) || null;

/* ---- decks: what plays where ---- */
/** The wallpapers that cycling goes through: the chosen group, or everything that isn't music. */
let radios = {}; // the random pickers, one for each deck and kind ('radio' = songs, 'scene' = wallpapers)
const radioFor = (name, kind = 'radio') => radios[name + kind] || (radios[name + kind] = new Radio(kind, store[kind]));
const isRandom = (id) => id === 'radio' || id === 'scene';
const pool = () => store.videos.filter((v) => !v.music && !v.audio && (!store.group || (v.groups || []).includes(store.group)));
const makeDeck = (name, selected, select) => new Deck(name, {
  store: () => store, save, selected, select, radio: (kind) => radioFor(name, kind),
  favorites: (v) => store.videos.filter((x) => x.fav && !x.file && !x.list && (x.music || x.kind === 'song') === (v.id === 'radio')).map((x) => x.id),
  pool: () => {
    if (name !== 'music') return store.cycle ? pool() : [];
    const v = byId(store.music); return v && v.audio ? store.videos.filter((x) => x.audio) : []; // your own songs play one after another
  },
  changed: (_d, quiet) => (quiet ? push() : configure()),
  playing: (d) => { if (d === audible()) { applyEq(); showName(d); } if (!preferVideo(d)) watchStill(d); lyricsNow(); push(); },
  gaveUp: (d, text) => {
    if (d.name === 'music') { stopMusic(); musicError = text; }
    else if (d.name === 'main') { store.on = false; save(); closePapers(); }
    else { delete store.screens[d.name]; save(); assignDecks(); mainDeck.notice = "That screen's wallpaper couldn't play, so it shows the main one. " + text; configure(); }
    push();
  },
});
const mainDeck = makeDeck('main', () => store.current, (id) => { store.current = id; });
const musicDeck = makeDeck('music', () => store.music, (id) => { store.music = id; });
const screenDecks = {};
function deckFor(displayId) {
  const k = String(displayId);
  if (store.display !== 'each' || displayId === screen.getPrimaryDisplay().id || !byId(store.screens[k])) return mainDeck;
  return screenDecks[k] || (screenDecks[k] = makeDeck(k, () => store.screens[k], (id) => { store.screens[k] = id; }));
}
const viewDeck = () => (target === 'main' ? mainDeck : deckFor(Number(target)));
const audible = () => (store.musicOn ? musicDeck : mainDeck);
const isPaused = (d) => userPaused || locked || (saver === 'pause' && d !== musicDeck) || (covered && !(d === musicDeck && store.musicInGames));
const heard = (d) => d === audible() && store.sound && !browse && !talking();
/** Nobody can see or hear this one, so it can wait. */
const resting = (d) => store.pauseWhen !== 'never' && !heard(d) && papers.some((p) => p.deck === d) && papers.every((p) => p.deck !== d || p.asleep);
const windowOf = (d) => (d === musicDeck ? musicPaper : papers.find((p) => p.deck === d)); // the first screen of a deck decides when it moves on

const copied = async () => { try { return String(await clipboard.readText()).trim(); } catch { return ''; } };
/** The web link of whatever is on the desktop now. */
function linkOf(d) {
  const v = d.video; if (!v || v.file) return '';
  const id = d.now ? d.now.id : v.list ? null : v.id;
  if (!id) return 'https://www.youtube.com/playlist?list=' + v.list;
  return 'https://www.youtube.com/watch?v=' + id + (v.list ? '&list=' + v.list : '');
}
function describe(d, on) {
  const v = d.video;
  let s = d.status;
  if (on && s.kind === 'playing' && (isPaused(d) || (parked && d !== musicDeck))) s = { kind: 'paused', why: !isPaused(d) ? 'rest' : userPaused ? 'user' : locked ? 'locked' : covered && !(d === musicDeck && store.musicInGames) ? 'covered' : 'saver' };
  if (d.notice) s = { ...s, text: d.notice };
  const saved = v && (v.radio ? d.now && byId(d.now.id) : v);
  return { current: v && v.id, fav: !!(saved && saved.fav), status: s, canNext: on && d.canAdvance(), canPrev: on && d.canPrevious(), link: linkOf(d),
    now: v && v.list && !v.radio && d.now ? { ...d.now, n: v.items.indexOf(d.now.id) + 1, of: v.items.length } : d.now };
}
const displayList = () => { const p = screen.getPrimaryDisplay().id; return screen.getAllDisplays().sort((a, b) => (b.id === p) - (a.id === p)); };
function snapshot() {
  const displays = displayList();
  if (target !== 'main' && (store.display !== 'each' || !displays.some((d) => String(d.id) === target))) target = 'main';
  return { ...store, ...describe(viewDeck(), store.on), target, media: `http://localhost:${port}/${media.key}`,
    version: app.getVersion(), installed: INSTALLED, update: updater ? updater.state : { kind: 'idle' }, wall: ((v) => v && v.radio ? { id: v.id, title: v.title, list: v.list, radio: true } : null)(viewDeck().video), musicNow: { ...describe(musicDeck, store.musicOn), error: musicError, video: ((v) => v && { id: v.id, title: v.title, list: v.list, cover: v.cover, file: v.file, audio: v.audio, radio: v.radio, thumb: v.thumb })(musicDeck.video) },
    genres: Object.entries(GENRES).map(([k, [n]]) => [k, n]), scenes: Object.entries(SCENES).map(([k, [n]]) => [k, n]), holidays: HOLIDAYS.map(([k, n]) => [k, n]), holidayNow: holidayOn(new Date()), lyricsNow: lyricsState(), podOn, softer: softer(), tvNow: tv && { id: tv.id, name: tv.name, where: tv.win ? 'window' : 'tab', muted: tv.muted, loading: tv.loading, error: tv.error },
    tv: { news: TV.NEWS.map((c) => [c[0], c[1]]), sites: TV.SITES.map((c) => [c[0], c[1], c[3]]), cities: Object.entries(TV.CITIES).map(([k, c]) => [k, c[0]]), antenna: { ...ant, channels: ant.channels.map((c) => ['ant-' + c.num, `${c.num} ${c.name}`.trim()]) }, local: TV.local(store.tvCity).map((c) => [c[0], c[1], c[3]]) }, quietNow, saver, onBatteryNow, sleep: sleepAt ? Math.max(1, Math.ceil((sleepAt - Date.now()) / 60000)) : 0, weather, ruleNow, openNow, themes: Theme.THEMES, deadKeys,
    browsing: !!browse, pick, signedIn, signin, eqFailed, url: browse ? browse.webContents.getURL() : '', clip,
    videos: store.videos.map(({ items, ...x }) => ({ ...x, count: items ? items.length : 0 })), userPaused,
    displays: displays.map((d, i) => ({ id: d.id, main: i === 0, name: `Screen ${i + 1} (${Math.round(d.size.width * d.scaleFactor)} x ${Math.round(d.size.height * d.scaleFactor)})` })) };
}
/** Windows you can't see don't need news; they catch up when they're shown. A playing podcast lives in the main window, so that one does. */
const watching = (w) => !!w && !w.isDestroyed() && ((w.isVisible() && !w.isMinimized()) || (w === ui && podOn));
const catchUp = (w) => { for (const on of ['show', 'restore']) w.on(on, () => { if (!w.isDestroyed()) w.webContents.send('state', snapshot()); }); };
/** A closed window is kept for a minute in case you want it back, then its memory is given up. */
function letGo(w, busy) {
  let t = null; w.on('show', () => clearTimeout(t));
  w.on('hide', () => { clearTimeout(t); t = setTimeout(() => { if (!quitting && !w.isDestroyed() && !w.isVisible() && !busy()) w.destroy(); }, Number(process.env.BACKDROP_LETGO) || 60000); });
}
let trayShows = '';
function push() {
  const all = [ui, mini, ...pops()], s = all.some(watching) ? snapshot() : null;
  for (const w of all) if (watching(w)) w.webContents.send('state', s);
  if (!tray) return;
  const items = [
    { label: 'Open Backdrop', click: showUi },
    { label: userPaused ? 'Resume' : 'Pause', enabled: store.on || store.musicOn, click: actions.pause },
    { label: 'Previous', enabled: backable().canPrevious(), click: () => backable().previous() },
    { label: 'Next', enabled: skippable().canAdvance(), click: () => skippable().advance() },
    { label: 'Sound', type: 'checkbox', checked: store.sound, click: () => actions.set('sound', !store.sound) },
    { label: 'Lyrics', type: 'checkbox', checked: store.lyrics.on, click: () => actions.lyrics({ on: !store.lyrics.on }) },
    { label: 'Random song', click: () => actions.random() },
    { label: 'Random wallpaper', click: () => actions.randomScene() },
    { label: 'Stop music', enabled: store.musicOn, click: () => { stopMusic(); push(); } },
    { label: podOn ? 'Pause podcast' : 'Play podcast', visible: !!store.podLast, click: () => { if (!ui || ui.isDestroyed()) showUi(); else podTell('toggle'); } },
    { label: 'Turn wallpaper off', enabled: store.on, click: turnOff },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ];
  const now = JSON.stringify(items); if (now === trayShows) return; // nothing in it changed
  trayShows = now; tray.setContextMenu(Menu.buildFromTemplate(items));
}

/** What "Next" skips when you aren't looking at the app: the music if there is some, otherwise the wallpaper. */
const skippable = () => (store.musicOn && musicDeck.canAdvance() ? musicDeck : mainDeck);

const backable = () => (store.musicOn && musicDeck.canPrevious() ? musicDeck : mainDeck);

/* ---- wallpaper windows ---- */
/** How much of a screen's edges the taskbar covers, as shares of its size. */
function inset(displayId) {
  const d = screen.getAllDisplays().find((x) => x.id === displayId);
  if (!store.aboveBar || !d) return { l: 0, t: 0, r: 0, b: 0 };
  const b = d.bounds, w = d.workArea, share = (n, of) => Math.min(0.3, Math.max(0, n / of));
  return { l: share(w.x - b.x, b.width), t: share(w.y - b.y, b.height), r: share(b.x + b.width - w.x - w.width, b.width), b: share(b.y + b.height - w.y - w.height, b.height) };
}

let podUsed = false; // a podcast is loaded in the main window
let podOn = false; // a podcast is playing
let composing = false; // the music generator is working
let editPlaying = false; // the music editor is playing
const talking = () => podOn || editPlaying || !!(tv && !tv.muted); // the TV or a podcast has the sound
const softer = () => sleepDim * (quietNow ? store.quiet.level / 100 : 1);
function configure() {
  const main = audible(), volume = (d) => (d === main && store.sound && !browse && !talking() ? Math.round(store.volume * softer()) : 0);
  const accent = Theme.colors(store.theme).go;
  const tell = (p, more) => {
    const c = p.win.isDestroyed() ? null : p.deck.config('/' + media.key); if (!c) return;
    const leads = windowOf(p.deck) === p;
    p.win.webContents.send('config', { ...c, loop: c.loop || !leads, volume: leads ? volume(p.deck) : 0, paused: isPaused(p.deck) || resting(p.deck), beat: leads && p.deck === main && !!(words && words.lines), ...more });
  };
  papers.forEach((p) => tell(p, { inset: inset(p.displayId), fit: store.fit, look: (p.deck.video || {}).look, light: saver === 'light', cap: { best: 0, hd: 1080, low: 720 }[store.sharp], fade: store.fade, accent, viz: { style: store.vizStyle, place: store.vizPlace }, clock: clockFor(p), lyrics: lyricsStyle(p) }));
  if (musicPaper) {
    tell(musicPaper, { mini: !musicPaper.pop, fit: 'fit', accent });
    // Your own songs have no picture, so their player can stay out of sight. YouTube's has to be visible.
    const hide = !musicPaper.pop && store.hideOwn && !!(musicDeck.video && musicDeck.video.audio);
    if (!musicPaper.pop && !musicPaper.win.isDestroyed() && musicPaper.hidden !== hide) { musicPaper.hidden = hide; if (hide) musicPaper.win.hide(); else musicPaper.win.showInactive(); }
  }
  lyricsNow();
  push();
}

const cornerPlayer = () => !!musicPaper && !musicPaper.hidden && !musicPaper.pop; // the music player is taking up a corner of the desktop
const clockFor = (p) => store.clock.on && { corner: store.clock.corner, h24: store.clock.h24, date: store.clock.date, weather: store.clock.weather ? weather : null,
  lift: cornerPlayer() && store.corner === store.clock.corner && p.displayId === screen.getPrimaryDisplay().id }; // make room for the music player
/** The page frame that makes the sound: YouTube's player, or our own page for a video file. */
function soundFrame(d = audible()) {
  const p = windowOf(d); if (!p || p.win.isDestroyed()) return null;
  const main = p.win.webContents.mainFrame;
  if (d.video && d.video.file) return main;
  return main.framesInSubtree.find((f) => /^https:\/\/www\.youtube(-nocookie)?\.com\/embed\//.test(f.url)) || null;
}
/** Sends the equalizer settings into the YouTube player of the screen that plays sound. */
let eqTimer = null;
async function applyEq(tries = 0) {
  clearTimeout(eqTimer);
  const again = () => { if ((store.eq.on || store.viz) && tries < 20) eqTimer = setTimeout(() => applyEq(tries + 1), 500); }; // player still loading
  const from = windowOf(audible()); if (!from) return;
  const frame = soundFrame();
  if (!frame) return again();
  let r = 'failed';
  try { r = await frame.executeJavaScript(EQ.script(store.eq, store.viz)); } catch { /* the frame went away or refused */ }
  if (windowOf(audible()) !== from) return;
  if (r === 'wait') return again();
  const bad = (store.eq.on || store.viz) && r === 'failed';
  if (bad !== eqFailed) { eqFailed = bad; push(); }
}

const physical = (d) => (WIN ? screen.dipToScreenRect(null, d.bounds) : d.bounds);

/** Reads how loud each slice of the sound is and passes it to the wallpaper, which draws the bars. */
async function vizLoop() {
  let showing = false;
  const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  for (;;) {
    const d = audible(), go = store.viz && store.sound && !browse && !talking() && papers.some((p) => !p.asleep) && !covered && saver === 'play' && d.status.kind === 'playing' && !isPaused(d);
    let l = null;
    if (go) { const f = soundFrame(); try { l = f && await Promise.race([f.executeJavaScript(EQ.levels), sleep(500)]); } catch { /* the player is changing */ } }
    if (l || showing) papers.forEach((p) => { if (!p.win.isDestroyed()) p.win.webContents.send('levels', l || null); });
    showing = !!l;
    await sleep(go ? 40 : 400);
  }
}

/* ---- lyrics, from LRCLIB ---- */
let words = null; // the song being shown: { key, id, title, kind, name, lines }
let looked = new Map(); // what LRCLIB said about each song, so repeats don't ask again
let lyricsWait = 0; // after a refusal or no connection, don't ask again before this
const lyricsState = () => (words ? { id: words.id, title: words.title, kind: words.kind, name: words.name || '', loose: !!words.loose, shift: store.shifts[words.id] || 0 } : null);
const toPapers = (name, data) => papers.forEach((p) => { if (!p.win.isDestroyed()) p.win.webContents.send(name, data); });
/** Where and how the words show on one screen, leaving room for whatever else sits on that edge. */
function lyricsStyle(p) {
  const l = store.lyrics; if (!l.on) return null;
  const [v] = l.place, edge = v === 't' ? 'top' : 'bottom', c = clockFor(p), player = cornerPlayer() && store.corner === l.place && p.displayId === screen.getPrimaryDisplay().id;
  const lift = v === 'm' ? 0 : (player ? 212 : 0) + (c && c.corner === l.place ? 190 : 0);
  return { place: l.place, lines: l.lines, size: l.size, clear: l.clear, tint: l.tint, base: Theme.colors(store.theme).deep, lift, over: v !== 'm' && store.viz && (store.vizStyle === 'bars' || store.vizStyle === 'wave') && store.vizPlace === edge };
}
const sendWords = () => toPapers('lyrics', words && words.lines ? { lines: words.lines, shift: store.shifts[words.id] || 0 } : null);
/** Looks up the song that's playing now, if it's a new one. */
function lyricsNow() {
  const d = audible(), h = d.heard, v = d.video;
  const go = store.lyrics.on && v && v.id !== 'scene' && v.kind !== 'scene' && d.now && h && h.seq === d.seq && h.title;
  // An advert has its own length, so the length is part of what makes a song "the same"
  const key = go ? `${d.seq} ${Math.round(h.duration || 0)} ${h.title}` : '';
  if ((words ? words.key : '') === key) return;
  if (!key) { words = null; sendWords(); push(); return; }
  words = { key, id: d.now.id, title: h.title, kind: 'looking' }; sendWords(); push();
  findWords(words, h);
}
async function findWords(w, h) {
  const g = Lyrics.guess(h.title, h.author), known = `${g.artist}|${g.track}`; let got = looked.get(known);
  if (!got) {
    got = [];
    try {
      if (Date.now() < lyricsWait) throw new Error('waiting');
      for (const url of Lyrics.queries(g)) {
        const r = await net.fetch(url, { headers: { 'User-Agent': `Backdrop/${app.getVersion()} (https://github.com/Goilath-Grouper/backdrop)` }, signal: AbortSignal.timeout(20000) });
        if (r.status === 429) lyricsWait = Date.now() + Math.min(600, Math.max(30, Number(r.headers.get('retry-after')) || 60)) * 1000;
        if (!r.ok) throw new Error(String(r.status));
        got = got.concat(await r.json());
        if (words !== w) return; // the song changed meanwhile
        if (Lyrics.choose(got, g, h.title, h.duration).kind === 'found') break;
      }
      looked.set(known, got); if (looked.size > 40) looked.delete(looked.keys().next().value);
    } catch {
      if (words !== w) return;
      w.kind = 'offline'; push();
      setTimeout(() => { if (words === w && store.lyrics.on) findWords(w, h); }, Math.max(60000, lyricsWait - Date.now()));
      return;
    }
  }
  Object.assign(w, Lyrics.choose(got, g, h.title, h.duration));
  sendWords(); configure();
}

/* ---- the song's name, and skipping videos that are only a picture ---- */
let namedSeq = 0;
function showName(d) {
  const v = d.video;
  if (!store.songName || d.seq === namedSeq || !d.now || !d.now.title || !(d === musicDeck || v.id === 'radio' || v.list || v.kind === 'song')) return;
  namedSeq = d.seq;
  const taken = [store.clock.on && store.clock.corner, cornerPlayer() && store.corner];
  const free = ['bl', 'br', 'tl', 'tr'].filter((c) => !taken.includes(c)), l = store.lyrics;
  const corner = free.find((c) => !l.on || c[0] !== l.place[0]) || free.find((c) => c !== l.place) || free[0]; // away from the lyrics if there's room
  papers.forEach((p) => { if (!p.win.isDestroyed()) p.win.webContents.send('song', { title: d.now.title, corner, lift: store.viz && store.vizStyle !== 'circle' && store.vizPlace === (corner[0] === 'b' ? 'bottom' : 'top') }); });
}
// A tiny gray copy of the current picture, taken inside the player's page
const PEEK = `(() => { try { const v = document.querySelector('video'); if (!v || !v.videoWidth || v.paused) return null;
  const c = window.__backdropPeek || (window.__backdropPeek = Object.assign(document.createElement('canvas'), { width: 32, height: 18 })), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(v, 0, 0, 32, 18); const d = g.getImageData(0, 0, 32, 18).data, o = []; for (let i = 0; i < d.length; i += 4) o.push(Math.round(0.3 * d[i] + 0.6 * d[i + 1] + 0.1 * d[i + 2])); return o; } catch { return null; } })()`;
let stillRow = 0;
/* ---- looking for a version that moves ---- */
const found = new Map(); // still video -> its moving version, or '' if there's none
const wantsVideo = (d) => store.videoFirst && d !== musicDeck && !!d.now && !d.now.swapped && !!d.video && !d.video.file && d.video.id !== 'scene';
async function movingVersion(now) {
  if (!found.has(now.id)) {
    const url = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(Versions.query(now.title, now.by));
    const res = await ses.fetch(url, { headers: { 'Accept-Language': 'en-US,en' }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    found.set(now.id, Versions.best(now, Versions.results(await res.text()), store.stills) || '');
    if (found.size > 500) found.delete(found.keys().next().value);
  }
  return found.get(now.id) || null;
}
/** Switches to the moving version if there is one. Says whether it did. */
async function useVideo(d) {
  const seq = d.seq; let id = null; try { id = await movingVersion({ ...d.now }); } catch { /* offline: keep what's playing */ }
  if (!id || d.seq !== seq || !wantsVideo(d) || isPaused(d)) return false;
  d.swap(id); return true;
}
/** Uploads YouTube labels as audio are swapped right away, without waiting to look at the picture. */
function preferVideo(d) {
  if (!wantsVideo(d) || !Versions.audioOnly(d.now.title, d.now.by) || found.get(d.now.id) === '') return false;
  const seq = d.seq;
  useVideo(d).then((done) => { if (!done && d.seq === seq) watchStill(d); });
  return true;
}
/** If the picture hasn't changed at all after 10 seconds it's an album cover: find a video of the song, or for random songs move on. */
async function watchStill(d) {
  const random = () => store.skipStill && !!d.video && d.video.id === 'radio';
  if (d === musicDeck || !(random() || wantsVideo(d)) || d.watched === d.seq) return;
  const seq = d.watched = d.seq; let first = null;
  for (let i = 0; i < 4; i++) {
    await new Promise((ok) => setTimeout(ok, i ? 2000 : 4000));
    if (d.seq !== seq || !(random() || wantsVideo(d)) || isPaused(d)) return;
    if (!windowOf(d) || windowOf(d).asleep) { d.watched = 0; return; } // no picture to look at
    const f = soundFrame(d); let now = null; try { now = f && await f.executeJavaScript(PEEK); } catch { /* the player is changing */ }
    if (!now) return; // can't tell, so let it play
    if (first) {
      const off = now.map((x, k) => Math.abs(x - first[k]));
      if (Math.max(...off) > 12 || off.reduce((a, b) => a + b, 0) / off.length > 1.2) { stillRow = 0; return; } // it moves
    } else first = now;
  }
  if (d.seq !== seq || (wantsVideo(d) && await useVideo(d))) return;
  if (d.seq !== seq || !random() || ++stillRow > 8) return;
  store.stills = [d.now.id, ...store.stills].slice(0, 800); save(); d.forget(); d.advance();
}

function closePapers() {
  const old = papers; papers = [];
  old.forEach((p) => { if (!p.win.isDestroyed()) p.win.destroy(); });
  if (WIN && old.length) desktop.restorePicture();
}

/** A window on the desktop, behind the icons. rect is in Windows' scaled units. */
function desktopWindow(rect, title, crashed) {
  const win = new BrowserWindow({
    ...rect, show: false, frame: false, skipTaskbar: true, focusable: false, resizable: false,
    hasShadow: false, thickFrame: false, roundedCorners: false, backgroundColor: '#000000', title, enableLargerThanScreen: true,
    webPreferences: { preload: path.join(__dirname, 'wallpaper-preload.js'), backgroundThrottling: false, sandbox: true, session: ses },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('render-process-gone', (_e, d) => { note(`${title} stopped (${d.reason}).`); setTimeout(crashed, 1500); });
  return win;
}
function settle(p, rect) { // may throw if Windows has no desktop layer
  const real = WIN ? screen.dipToScreenRect(null, rect) : rect;
  if (WIN) p.parent = desktop.attach(p.win, real);
  if (!p.hidden && !p.asleep) p.win.showInactive();
  if (WIN) desktop.place(p.win, p.parent, real);
}
const NO_LAYER = ' Try restarting your PC, then turn the wallpaper on again.';

function assignDecks() {
  papers.forEach((p) => { p.deck = deckFor(p.displayId); });
  new Set(papers.map((p) => p.deck)).forEach((d) => { if (!d.now && !d.resolving && d.video) d.begin(d.video); });
}
function openPapers() {
  parked = null; idleSince = 0;
  closePapers();
  if (!store.on || !mainDeck.video) return push();
  let list = displayList();
  if (store.display !== 'all' && store.display !== 'each') {
    const one = list.filter((d) => String(d.id) === String(store.display));
    list = one.length ? one : list.slice(0, 1);
  }
  new Set(list.map((d) => deckFor(d.id))).forEach((d) => d.reload());
  for (const d of list) {
    const paper = { win: desktopWindow(d.bounds, 'Backdrop wallpaper', () => { if (papers.includes(paper)) openPapers(); }), displayId: d.id, parent: 0, deck: deckFor(d.id) };
    papers.push(paper);
    try { settle(paper, d.bounds); }
    catch (e) { closePapers(); store.on = false; mainDeck.reset(); mainDeck.status = { kind: 'error', text: e.message + NO_LAYER }; return push(); }
    paper.win.loadURL(`http://localhost:${port}/`);
  }
  if (musicPaper && !musicPaper.pop && !musicPaper.win.isDestroyed()) { try { settle(musicPaper, musicRect()); } catch { /* tick puts it back */ } } // keep it above the new wallpaper
  push();
}
function turnOff() { parked = null; store.on = false; userPaused = false; save(); closePapers(); [mainDeck, ...Object.values(screenDecks)].forEach((d) => { d.reset(); d.notice = ''; }); push(); }

/* ---- music: a small player in a corner of the desktop, while the wallpaper stays silent ---- */
function musicRect() {
  const a = screen.getPrimaryDisplay().workArea, w = 356, h = 200, m = 24;
  return { x: store.corner[1] === 'r' ? a.x + a.width - w - m : a.x + m, y: store.corner[0] === 'b' ? a.y + a.height - h - m : a.y + m, width: w, height: h };
}
function closeMusic() { const p = musicPaper; musicPaper = null; if (p && !p.win.isDestroyed()) p.win.destroy(); }
function openMusic() {
  closeMusic();
  if (!store.musicOn || !musicDeck.video) { store.musicOn = false; return push(); }
  musicDeck.reload();
  if (store.musicPop) {
    const w = popWindow('music', 'Backdrop music', stopMusic), view = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'wallpaper-preload.js'), backgroundThrottling: false, sandbox: true, session: ses } }), wc = view.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' })); wc.on('will-navigate', (e) => e.preventDefault());
    wc.on('render-process-gone', () => setTimeout(() => { if (musicPaper && musicPaper.shell === w) openMusic(); }, 1500));
    // Looks like an ordinary player window to the rest of the app
    musicPaper = { pop: true, shell: w, displayId: 0, parent: 0, deck: musicDeck, win: { webContents: wc, isDestroyed: () => w.isDestroyed() || wc.isDestroyed(), destroy: () => dropPop(w, view) } };
    fillPop(w, view); wc.loadURL(`http://localhost:${port}/`);
    return configure();
  }
  const r = musicRect(), p = { win: null, displayId: 0, parent: 0, deck: musicDeck };
  p.win = desktopWindow(r, 'Backdrop music', () => { if (musicPaper === p) openMusic(); });
  musicPaper = p;
  try { settle(p, r); } catch (e) { stopMusic(); musicError = e.message + NO_LAYER; return push(); }
  p.win.loadURL(`http://localhost:${port}/`);
  configure();
}
/** You started a song, so it gets the sound. */
function takeSound() { podTell('pause'); if (tv && !tv.muted) { tv.muted = true; tv.view.webContents.setAudioMuted(true); } }
/** Puts a sound file in your list of own songs. */
function addSong(f) {
  const id = media.idFor(f);
  if (!byId(id)) store.videos.unshift({ id, file: f, audio: true, music: true, title: path.parse(f).name, start: 0, end: 0, groups: [] });
  save(); return id;
}
function playMusic(v) {
  takeSound();
  musicError = ''; userPaused = false; musicDeck.fails = 0; musicDeck.begin(v);
  store.sound = true; store.musicOn = true; save();
  if (musicPaper) configure(); else openMusic();
}
function stopMusic() { store.musicOn = false; save(); closeMusic(); musicDeck.reset(); configure(); applyEq(); }

/* ---- pop-out windows: a slim bar with buttons, and the player under it ---- */
const STRIP = 46;
const pops = () => [tv && tv.win, musicPaper && musicPaper.shell].filter((w) => w && !w.isDestroyed());
function popWindow(kind, title, closed) {
  const at = store.popAt[kind], seen = at && screen.getAllDisplays().some(({ workArea: a }) => at.x + at.width > a.x + 80 && at.x < a.x + a.width - 80 && at.y >= a.y - 10 && at.y < a.y + a.height - 80);
  const a = screen.getPrimaryDisplay().workArea, w = 560, h = 398;
  const win = new BrowserWindow({ ...(seen ? at : { x: a.x + a.width - w - 24, y: kind === 'tv' ? a.y + 24 : a.y + a.height - h - 24, width: w, height: h }), minWidth: 430, minHeight: 240, title, icon: ICON, alwaysOnTop: store.popTop, autoHideMenuBar: true, fullscreenable: true,
    backgroundColor: Theme.colors(store.theme).bg, webPreferences: { preload: path.join(__dirname, 'ui-preload.js'), sandbox: true } });
  win.removeMenu(); win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('page-title-updated', (e) => e.preventDefault());
  let t; const keep = () => { clearTimeout(t); t = setTimeout(() => { if (!win.isDestroyed() && !win.isFullScreen() && !win.isMaximized() && !win.isMinimized()) { store.popAt = { ...store.popAt, [kind]: win.getBounds() }; save(); } }, 500); };
  win.on('move', keep); win.on('resize', keep);
  win.on('close', () => { if (!quitting && !win.dropped) closed(); }); // closed with its X
  win.loadFile(path.join(__dirname, 'pop.html'), { hash: kind });
  return win;
}
function fillPop(win, view) {
  const size = () => { if (win.isDestroyed() || !win.contentView.children.includes(view)) return; const [w, h] = win.getContentSize(), top = win.whole ? 0 : STRIP; view.setBounds({ x: 0, y: top, width: w, height: Math.max(0, h - top) }); };
  win.contentView.addChildView(view); view.setVisible(true); win.fit = size; win.on('resize', size); size();
}
function dropPop(win, view) {
  win.dropped = true;
  if (!win.isDestroyed()) { if (win.contentView.children.includes(view)) win.contentView.removeChildView(view); setImmediate(() => { if (!win.isDestroyed()) win.destroy(); }); }
  if (view && !view.webContents.isDestroyed()) view.webContents.close();
}
/** Where the player is in the song, so moving it doesn't start the song over. */
async function songTime(d) {
  const p = windowOf(d), seq = d.seq; if (!p || p.win.isDestroyed() || d.resolving) return 0;
  let t = 0; try { t = await Promise.race([p.win.webContents.executeJavaScript('(() => { const p = active(); return p ? p.getCurrentTime() : 0; })()'), new Promise((ok) => setTimeout(ok, 800, 0))]); } catch { /* the page is changing */ }
  return d.seq === seq && Number.isFinite(t) && t > 2 ? t : 0;
}
let popping = false;
async function popMusic(out) {
  if (popping) return; popping = true;
  try {
    const t = await songTime(audible());
    if (store.musicOn) { if (store.musicPop === out) return; store.musicPop = out; save(); openMusic(); }
    else { // the song is playing as the wallpaper: the wallpaper stays and the pop-out takes over the sound
      const v = mainDeck.video, n = mainDeck.now; if (!out || !store.on || !v || !n || v.id === 'scene' || v.kind === 'scene') return;
      takeSound(); musicError = ''; musicDeck.fails = 0;
      if (v.radio) { radioFor('music').tune(store.radio); store.music = 'radio'; musicDeck.resolving = null; musicDeck.queue = [n.id]; musicDeck.show(0); }
      else if (v.list) { store.music = v.id; musicDeck.resolving = null; musicDeck.fill(v, n.id); }
      else musicDeck.begin(v);
      store.musicPop = true; store.sound = true; store.musicOn = true; save(); openMusic();
    }
    musicDeck.from = t; configure();
  } finally { popping = false; }
}

/* ---- podcasts: found and read here, played by the app's window ---- */
const podTell = (what) => { if (ui && !ui.isDestroyed()) ui.webContents.send('pod', what); };
async function getText(url, most = 30e6) {
  const r = await net.fetch(url, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(String(r.status));
  const parts = []; let n = 0; for await (const c of r.body) { n += c.length; if (n > most) break; parts.push(Buffer.from(c)); } // a cut-off feed still has its newest episodes
  return new TextDecoder(/charset=["']?iso-8859-1/i.test(r.headers.get('content-type') || '') ? 'latin1' : 'utf-8').decode(Buffer.concat(parts));
}
const NO_PODS = "Couldn't reach the podcast directory. Check your internet connection.";

/* ---- live TV ---- */
/* An HDHomeRun tuner box on the home network brings in real antenna channels */
let ant = { kind: 'idle', name: '', channels: [], percent: 0, found: 0, error: '' }, antWhy = '';
const FFMPEG = app.isPackaged ? path.join(process.resourcesPath, 'ffmpeg.exe') : process.env.BACKDROP_FFMPEG || 'ffmpeg';
async function antFind(typed) {
  if (ant.kind === 'looking' || ant.kind === 'scanning') return;
  ant = { ...ant, kind: 'looking', error: '' }; push();
  try {
    const t = typed ? await Antenna.meet(typed) : await Antenna.find(store.antenna);
    if (!t) { ant = { ...ant, kind: 'none', channels: [], error: typed ? "There's no HDHomeRun at that address." : "No tuner found. Check that it's plugged into your router and its light is on." }; return push(); }
    if (store.antenna !== t.host) { store.antenna = t.host; save(); }
    ant = { ...ant, kind: 'found', name: t.name, channels: await Antenna.lineup(t.host) }; push();
    if ((await Antenna.progress(t.host)).busy) antScan(true);
  } catch { ant = { ...ant, kind: ant.kind === 'found' ? 'found' : 'none', error: ant.kind === 'found' ? '' : "The tuner didn't answer. Try again in a minute." }; push(); }
}
async function antScan(already) {
  const host = store.antenna; if (!host || ant.kind === 'scanning') return;
  ant = { ...ant, kind: 'scanning', percent: 0, found: 0, error: '' }; push();
  try {
    if (!already) await Antenna.scan(host);
    for (let quiet = 0, i = 0; quiet < 2 && i < 900; i++) { // it takes a few minutes
      await new Promise((ok) => setTimeout(ok, 1500)); const p = await Antenna.progress(host);
      quiet = p.busy ? 0 : quiet + 1; if (p.busy) { ant = { ...ant, percent: p.percent, found: p.found }; push(); }
    }
    const list = await Antenna.lineup(host); ant = { ...ant, kind: 'found', channels: list, error: list.length ? '' : 'The scan found no channels. Check the antenna cable, or try the antenna near a window.' };
  } catch { ant = { ...ant, kind: 'found', error: "The scan didn't finish. The tuner may be in use, so stop watching and try again." }; }
  push();
}
/** Pages under this PC's private address for the antenna: the player, the video itself, and what went wrong. */
function antServe(what, r) {
  const send = (type, text) => { r.writeHead(200, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store' }); r.end(text); return true; };
  if (what === 'watch') return send('text/html', ANT_PAGE); if (what === 'why') return send('text/plain', antWhy);
  const c = what.startsWith('a/') && ant.channels.find((x) => x.num === what.slice(2)); if (!c) return false;
  Antenna.watch(c.url, r, { ffmpeg: FFMPEG, full: store.antFull, say: (t) => { antWhy = t; } }); return true;
}
const ANT_PAGE = fs.readFileSync(path.join(__dirname, 'antenna.html'), 'utf8');
const antChannel = (id) => { const c = ant.channels.find((x) => 'ant-' + x.num === id); return c ? { id, name: `${c.num} ${c.name}`.trim(), url: `http://localhost:${port}/${media.key}/ant/watch?${c.num}` } : null; };

let tv = null, tvSes = null, tvSlot = null; // tv: { id, name, url, view, win (when popped out), muted, loading, error }
function openTvSession() {
  tvSes = session.fromPartition('persist:tv');
  tvSes.setPermissionRequestHandler((_w, p, cb) => cb(p === 'fullscreen'));
  tvSes.setUserAgent(tvSes.getUserAgent().replace(/ (backdrop|Electron)\/\S+/gi, ''));
}
const web = (u) => /^https?:\/\//i.test(u);
function openTv(c) {
  if (tv) { tv.id = c.id; tv.name = c.name; tv.url = c.url; }
  else {
    const view = new WebContentsView({ webPreferences: { session: tvSes, sandbox: true, backgroundThrottling: false } }), wc = view.webContents, t = tv = { ...c, view, win: null, muted: false };
    view.setBackgroundColor('#000000'); view.setVisible(false); textMenu(wc);
    // Links meant for a new window open in place, unless they lead to another site, which is nearly always an advert
    wc.setWindowOpenHandler(({ url }) => { try { const tail = (h) => h.split('.').slice(-2).join('.'); if (web(url) && tail(new URL(url).hostname) === tail(new URL(wc.getURL()).hostname)) wc.loadURL(url).catch(() => {}); } catch { /* not a web address */ } return { action: 'deny' }; });
    wc.on('will-navigate', (e, u) => { if (!web(u)) e.preventDefault(); });
    wc.on('did-start-navigation', (d) => { if (tv === t && d.isMainFrame && !d.isSameDocument) { t.error = ''; } });
    wc.on('did-stop-loading', () => { if (tv === t && !t.finding && t.loading) { t.loading = false; placeTv(); push(); } });
    wc.on('dom-ready', () => { if (tv === t && !t.finding && !t.error) { t.loading = false; placeTv(); push(); } });
    wc.on('did-fail-load', (_e, code, _d, _u, main) => { if (tv === t && main && code !== -3) { t.loading = false; t.error = "That channel didn't open. Check your internet connection, or try it in your browser."; placeTv(); push(); } });
    wc.on('did-navigate-in-page', (_e, u) => { if (tv === t && u.startsWith(`http://localhost:${port}/tv`) && u.endsWith('#ended')) setTimeout(() => { if (tv === t) tune(); }, 3000); }); // the stream was replaced by a new one
    wc.on('render-process-gone', () => setTimeout(() => { if (tv === t) tune(); }, 1500));
    const whole = (on) => { const w = t.win || ui; if (tv !== t || !w || w.isDestroyed()) return; w.whole = on; if (w.isFullScreen() !== on) w.setFullScreen(on); if (t.win) w.fit(); else placeTv(); };
    wc.on('enter-html-full-screen', () => whole(true)); wc.on('leave-html-full-screen', () => whole(false));
    ui.contentView.addChildView(view);
  }
  if (!tv.muted) podTell('pause');
  tune(); configure();
}
/** Opens the channel's address. A YouTube channel is asked which stream is on air right now. */
async function tune() {
  const t = tv, k = TV.kind(t.url), asked = t.asked = {}; t.loading = true; t.error = ''; t.finding = true; placeTv(); push();
  let url = k.page || k.live, id = k.video || null;
  if (k.live) {
    try { const r = await net.fetch(k.live, { signal: AbortSignal.timeout(12000) }); id = TV.liveId(await r.text()); } catch { /* the page itself will show what's wrong */ }
    if (tv !== t || t.asked !== asked) return;
  }
  if (id) url = `http://localhost:${port}/tv?v=${id}`;
  t.finding = false; t.view.webContents.setAudioMuted(t.muted);
  t.view.webContents.loadURL(url).catch(() => {});
}
/** Puts the picture where the window left room for it. Hidden while another tab is open; the sound goes on. */
function placeTv() {
  if (!tv) return;
  const ready = !tv.loading && !tv.error;
  if (tv.win) { tv.view.setVisible(ready); return; }
  if (!ui || ui.isDestroyed()) return;
  const [w, h] = ui.getContentSize();
  if (ui.whole) tv.view.setBounds({ x: 0, y: 0, width: w, height: h }); else if (tvSlot) tv.view.setBounds(tvSlot);
  tv.view.setVisible(ready && (!!ui.whole || !!tvSlot) && !browse);
}
function popTv(out) {
  if (!tv || !!tv.win === out) return;
  const wc = tv.view.webContents;
  const move = () => {
    if (!tv || tv.view.webContents !== wc) return;
    if (out) { ui.contentView.removeChildView(tv.view); tv.win = popWindow('tv', `TV: ${tv.name}`, closeTv); fillPop(tv.win, tv.view); }
    else { const w = tv.win; w.dropped = true; w.contentView.removeChildView(tv.view); tv.win = null; showUi(); ui.contentView.addChildView(tv.view); setImmediate(() => { if (!w.isDestroyed()) w.destroy(); }); }
    placeTv(); push();
  };
  move();
}
function closeTv() {
  if (!tv) return;
  const { view, win } = tv; tv = null;
  if (win) dropPop(win, view); else { if (ui && !ui.isDestroyed()) { ui.contentView.removeChildView(view); if (ui.whole) { ui.whole = false; ui.setFullScreen(false); } } view.webContents.close(); }
  configure();
}

ipcMain.on('wallpaper', (e, type, data) => {
  const p = [...papers, musicPaper].find((x) => x && !x.win.isDestroyed() && x.win.webContents === e.sender);
  if (!p) return;
  if (type === 'hello') { configure(); return sendWords(); }
  if (type === 'time') { if (words && words.lines && p.deck === audible() && data.seq === p.deck.seq) toPapers('beat', { t: Number(data.t) || 0, going: !!data.going }); return; }
  if (type === 'playing' && data && data.seq === p.deck.seq && windowOf(p.deck) === p) {
    const v = p.deck.video || {}; p.deck.heard = { seq: data.seq, title: String(data.title || (v.list || v.radio ? '' : v.title) || '').slice(0, 300), author: String(data.author || '').slice(0, 200), duration: Number(data.duration) || 0 };
  }
  if (windowOf(p.deck) === p) p.deck.hear(type, data || {}); // other screens just follow the first one
});

/* ---- day and night ---- */
const minutes = (t) => { const m = /^(\d\d):(\d\d)$/.exec(t); return m ? m[1] * 60 + +m[2] : 0; };
function partOfDay(at = new Date()) {
  const n = at.getHours() * 60 + at.getMinutes(), d = minutes(store.sched.day), k = minutes(store.sched.night);
  return (d < k ? n >= d && n < k : n >= d || n < k) ? 'day' : 'night';
}
/** Switches once when day or night begins. Anything you pick by hand after that stays until the next switch. */
function schedule(force) {
  const s = store.sched; if (!s.on || ruleNow || store.holiday.applied) return;
  const part = partOfDay(); if (part === s.applied && !force) return;
  s.applied = part; save();
  if (!store.on && !force) return;
  usePick(s[part + 'Pick']);
}
/** Shows a wallpaper ('v:id'), starts a group ('g:id') or random wallpapers of a theme ('s:theme'). */
function usePick(pick) {
  const [kind, id] = String(pick).split(/:(.*)/);
  if (kind === 's' && RULES.scene(id)) { store.scene = id; radioFor('main', 'scene').tune(id); target = 'main'; playWallpaper('scene'); return true; }
  if (kind === 'v' && byId(id)) { target = 'main'; playWallpaper(id); return true; }
  if (kind === 'g' && store.groups.some((g) => g.id === id)) {
    store.group = id; store.cycle = true; save();
    const all = pool(); if (!all.length) return false;
    target = 'main'; playWallpaper(all[store.shuffle ? Math.floor(Math.random() * all.length) : 0].id); return true;
  }
  return false;
}

/* ---- wallpapers for certain apps ---- */
let ruleSkipped = ''; // you picked something else while this app was open, so leave it alone until it closes
function appRules() {
  if (!store.rules.length && !ruleNow && !store.before) return;
  const open = openApps().map((x) => x.toLowerCase());
  if (ruleSkipped && !open.includes(ruleSkipped)) ruleSkipped = '';
  const hit = store.on && store.rules.find((r) => r.pick && open.includes(r.exe.toLowerCase()) && r.exe.toLowerCase() !== ruleSkipped);
  const name = hit ? hit.exe : '';
  if (name === ruleNow) { if (!name && store.before) goBack(); return; }
  if (hit) {
    if (!store.before) store.before = here();
    ruleNow = name; usePick(hit.pick); push();
  } else { ruleNow = ''; goBack(); }
}
const here = () => ({ current: store.current, group: store.group, cycle: store.cycle, scene: store.scene, radio: store.radio });
function returnTo(b) {
  store.group = store.groups.some((g) => g.id === b.group) ? b.group : null; store.cycle = b.cycle; store.scene = b.scene || 'any'; store.radio = b.radio || 'any'; save();
  if (!store.on || !(isRandom(b.current) || byId(b.current))) return;
  if (isRandom(b.current)) radioFor('main', b.current).tune(store[b.current]);
  target = 'main'; playWallpaper(b.current);
}
function goBack() { const b = store.before; store.before = null; ruleNow = ''; if (b) returnTo(b); push(); }

/* ---- holidays ---- */
/** Switches once when a holiday starts and goes back when it ends. Your own pick in between stays. */
function holidays(force) {
  const h = store.holiday, now = h.on ? holidayOn(new Date()) : '';
  if (ruleNow || h.applied === now) return;
  if (now && h.picks[now]) {
    if (!store.on && !force) return;
    if (!h.before) h.before = here();
    h.applied = now; save(); usePick(h.picks[now]); push();
  } else if (h.applied) { const b = h.before; h.applied = ''; h.before = null; save(); if (b) returnTo(b); push(); }
}

/* ---- quiet hours ---- */
let quietNow = false;
function quietHours() {
  const q = store.quiet, d = new Date(), n = d.getHours() * 60 + d.getMinutes(), a = minutes(q.from), b = minutes(q.to);
  const now = q.on && (a < b ? n >= a && n < b : n >= a || n < b);
  if (now !== quietNow) { quietNow = now; configure(); }
}
const openApps = () => { try { return WIN ? desktop.apps() : globalThis.testApps || []; } catch { return []; } };

/* ---- performance saver ---- */
let cpuLast = null, cpuHot = 0, cpuCool = 0, busy = false;
function watchLoad() {
  const t = os.cpus().reduce((a, c) => { const x = Object.values(c.times).reduce((p, q) => p + q, 0); return [a[0] + c.times.idle, a[1] + x]; }, [0, 0]);
  if (cpuLast && t[1] > cpuLast[1]) {
    const load = 1 - (t[0] - cpuLast[0]) / (t[1] - cpuLast[1]);
    // Slow to react and slower to let go, so it doesn't flicker on and off
    cpuHot = load > 0.85 ? cpuHot + 1 : 0; cpuCool = load < 0.6 ? cpuCool + 1 : 0;
    if (!busy && cpuHot >= 10) busy = true; if (busy && cpuCool >= 20) busy = false;
  }
  cpuLast = t;
  try { onBatteryNow = powerMonitor.isOnBatteryPower(); } catch { /* no battery information */ }
  const want = [onBatteryNow ? store.onBattery : 'play', busy ? store.whenBusy : 'play'], next = want.includes('pause') ? 'pause' : want.includes('light') ? 'light' : 'play';
  if (next !== saver) { saver = next; configure(); }
}

/* ---- sleep timer ---- */
function setSleep(min) { sleepAt = min ? Date.now() + min * 60000 : 0; if (sleepDim !== 1) { sleepDim = 1; configure(); } push(); }
function watchSleep() {
  if (!sleepAt) return;
  const left = sleepAt - Date.now();
  if (left <= 0) {
    sleepAt = 0; closeTv(); podTell('pause'); if (store.musicOn) stopMusic(); store.sound = false; save();
    sleepDim = 1; return configure();
  }
  const dim = Math.min(1, left / 20000); // the last 20 seconds fade out
  if (dim < 1) { sleepDim = dim; configure(); }
}

/* ---- weather for the desktop clock, from Open-Meteo ---- */
const SKY = [[0, 'Clear'], [2, 'Partly cloudy'], [3, 'Cloudy'], [48, 'Fog'], [57, 'Drizzle'], [67, 'Rain'], [77, 'Snow'], [82, 'Showers'], [86, 'Snow showers'], [99, 'Thunderstorms']];
let weatherFor = '', weatherNext = 0;
async function getWeather() {
  const c = store.clock, key = c.on && c.weather && c.place ? `${c.place.lat},${c.place.lon},${c.unit}` : '';
  if (key !== weatherFor) { weatherFor = key; weatherNext = 0; if (weather) { weather = null; configure(); } }
  if (!key || Date.now() < weatherNext) return;
  weatherNext = Date.now() + 5 * 60000; // after a failure, try again in 5 minutes
  try {
    const r = await net.fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.place.lat}&longitude=${c.place.lon}&current=temperature_2m,weather_code&temperature_unit=${c.unit === 'f' ? 'fahrenheit' : 'celsius'}`, { signal: AbortSignal.timeout(15000) });
    const now = (await r.json()).current; if (key !== weatherFor || !Number.isFinite(now.temperature_2m)) return;
    weather = { t: Math.round(now.temperature_2m), sky: (SKY.find(([n]) => now.weather_code <= n) || [0, ''])[1] }; weatherNext = Date.now() + 30 * 60000; configure();
  } catch { /* keep showing the last one */ }
}

/* ---- keyboard shortcuts that work everywhere ---- */
const KEY_ACTIONS = {
  pause: () => actions.pause(), next: () => { if (skippable().canAdvance()) skippable().advance(); }, prev: () => { if (backable().canPrevious()) backable().previous(); }, mute: () => actions.set('sound', !store.sound), random: () => actions.random(),
  louder: () => actions.set('volume', Math.min(100, store.volume + 5)), quieter: () => actions.set('volume', Math.max(5, store.volume - 5)),
};
function bindKeys() {
  globalShortcut.unregisterAll(); deadKeys = [];
  if (!store.keysOn) return;
  for (const [name, run] of Object.entries(KEY_ACTIONS)) {
    const k = store.keys[name]; if (!k) continue;
    let ok = false; try { ok = globalShortcut.register(k, run); } catch { /* not a usable key */ }
    if (!ok) deadKeys.push(name);
  }
}

/** Keeps a short record of wallpaper trouble, to find the cause if it keeps happening. */
function note(text) {
  const file = path.join(app.getPath('userData'), 'wallpaper-log.txt');
  try { if (fs.existsSync(file) && fs.statSync(file).size > 100e3) fs.rmSync(file); fs.appendFileSync(file, `${new Date().toLocaleString()}  ${text}\n`); } catch { /* only a record */ }
}
/** Windows can cover or drop the wallpaper while it keeps playing. Put it back without restarting the video. */
let healedAt = 0;
function heal() {
  const list = [...papers, ...(musicPaper && !musicPaper.pop ? [musicPaper] : [])].filter((p) => !p.hidden && !p.asleep && !p.win.isDestroyed());
  if (Date.now() - healedAt < 5000) return;
  const why = list.map((p) => desktop.health(p.win)).find(Boolean); if (!why) return;
  healedAt = Date.now();
  note(`Put the wallpaper back (reason ${why}).`);
  for (const p of list) { try { settle(p, p === musicPaper ? musicRect() : screen.getAllDisplays().find((d) => d.id === p.displayId).bounds); } catch (e) { note(e.message); } } // music last, so it stays on top
}
/* ---- parking: paused for two minutes, the player itself is closed, which frees most of the app's memory ---- */
const PARK = Number(process.env.BACKDROP_PARK) || 120000;
let parked = null, idleSince = 0, parking = false; // parked = the screens the wallpaper was on
function screenCovered(id) {
  const d = screen.getAllDisplays().find((x) => x.id === id);
  try { return !!d && (WIN ? desktop.covers(physical(d)) : !!(globalThis.testCovers && globalThis.testCovers())); } catch { return false; }
}
function parkOrReturn() {
  if (parking) return;
  if (parked) {
    const idle = store.park && (isPaused(mainDeck) || (store.rest && store.pauseWhen !== 'never' && !heard(mainDeck) && parked.every(screenCovered)));
    if (!idle) openPapers(); // picks up where it stopped
    return;
  }
  const idle = store.park && store.on && papers.length > 0 && papers.every((p) => !p.win.isDestroyed() && p.deck.status.kind === 'playing' && (isPaused(p.deck) || resting(p.deck)));
  if (!idle) { idleSince = 0; return; }
  idleSince = idleSince || Date.now();
  if (Date.now() - idleSince < PARK) return;
  parking = true;
  const decks = [...new Set(papers.map((p) => p.deck))], was = papers;
  Promise.all(decks.map(songTime)).then((at) => {
    parking = false;
    if (papers !== was || !idleSince) return; // something changed meanwhile
    decks.forEach((d, i) => { d.from = at[i]; });
    parked = papers.map((p) => p.displayId); closePapers(); push();
  });
}

/* ---- resting: no drawing while a window covers the whole screen ---- */
const REST = 4000; // covered this long first, so quick switches change nothing
function restOrWake() {
  let changed = false;
  for (const p of papers) {
    if (p.win.isDestroyed()) continue;
    const d = screen.getAllDisplays().find((x) => x.id === p.displayId); let c = false;
    try { c = store.rest && !!d && (WIN ? desktop.covers(physical(d)) : !!(globalThis.testCovers && globalThis.testCovers())); } catch { /* keep showing it */ }
    if (!c) p.since = 0; else p.since = p.since || Date.now();
    const sleep = c && Date.now() - p.since >= REST; if (sleep === !!p.asleep) continue;
    p.asleep = sleep; changed = true;
    // Like a browser tab in the background: the sound plays on, the picture isn't decoded or drawn
    p.win.webContents.setBackgroundThrottling(sleep);
    if (sleep) p.win.hide(); else p.win.showInactive();
  }
  if (changed) { configure(); papers.filter((p) => !p.asleep && p.deck.now && p.deck.status.kind === 'playing').forEach((p) => watchStill(p.deck)); }
  setTimeout(restOrWake, papers.some((p) => p.asleep) ? 150 : 1000); // quick to come back
}
let ticks = 0;
function tick() {
  holidays(); schedule(); quietHours(); watchLoad(); watchSleep(); getWeather(); if (++ticks % 3 === 0) appRules();
  // Explorer restarted (or Windows rebuilt the desktop): put things back.
  const gone = (p) => p.win.isDestroyed() || (WIN && !p.pop && !desktop.alive(p.parent));
  if (store.on && papers.some(gone)) return openPapers();
  if (store.musicOn && musicPaper && gone(musicPaper)) return openMusic();
  if (!papers.length && !musicPaper && !parked) return;
  if (store.every) new Set(papers.map((p) => p.deck)).forEach((d) => {
    if (d.status.kind === 'playing' && !isPaused(d) && !resting(d) && !(d.video && d.video.id === 'radio') && d.canAdvance() && ++d.played >= store.every * 60) d.advance();
  });
  if (WIN) heal();
  const c = store.pauseWhen === 'never' ? null : WIN ? desktop.cover() : globalThis.testCover || null;
  const hide = c === 'fullscreen' || (c === 'maximized' && store.pauseWhen === 'maximized');
  if (hide !== covered) { covered = hide; configure(); }
  parkOrReturn();
}

/* ---- searching YouTube Music ---- */
// This shows the real YouTube Music site under our own bar and watches which song or playlist is open.
const BAR = 162;
const SITES = { music: 'https://music.youtube.com/search?q=', youtube: 'https://www.youtube.com/results?search_query=' };
const LOGIN = 'https://accounts.google.com/ServiceLogin?ltmpl=music&service=youtube&passive=true&continue=' + encodeURIComponent('https://www.youtube.com/signin?action_handle_signin=true&app=desktop&next=' + encodeURIComponent('https://music.youtube.com/library'));
const isLogin = (h) => /^accounts\.google\.(com|(com?\.)?[a-z]{2})$/.test(h);
const siteOk = (url) => { try { const u = new URL(url); return u.protocol === 'https:' && (/(^|\.)(youtube|google)\.com$/.test(u.hostname) || isLogin(u.hostname)); } catch { return false; } };

/** The wallpaper and the search screen share one YouTube session, so signing in covers both. */
async function openSession() {
  ses = session.fromPartition('persist:browse');
  ses.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  const honest = ses.getUserAgent();
  // Google decides which apps may sign in. Tell its sign-in pages exactly what this is.
  ses.webRequest.onBeforeSendHeaders({ urls: ['https://accounts.google.com/*'] }, (d, cb) => cb({ requestHeaders: { ...d.requestHeaders, 'User-Agent': honest } }));
  ses.setUserAgent(ses.getUserAgent().replace(/ (backdrop|Electron)\/\S+/gi, '')); // plain Chrome name, or the site calls it unsupported
  let t; ses.cookies.on('changed', () => { clearTimeout(t); t = setTimeout(checkSignedIn, 400); });
  await checkSignedIn(true);
  openTvSession();
}
async function checkSignedIn(first) {
  const c = await ses.cookies.get({ url: 'https://www.youtube.com', name: 'LOGIN_INFO' });
  if (signedIn === c.length > 0) return;
  signedIn = c.length > 0;
  if (first === true) return;
  if (papers.length) openPapers();
  if (musicPaper) openMusic(); // the player only notices the account when it loads
  push();
}

function sizeBrowse() {
  if (!browse || !ui || ui.isDestroyed()) return;
  const [w, h] = ui.getContentSize();
  browse.setBounds({ x: 0, y: BAR, width: w, height: Math.max(0, h - BAR) });
}
function notePick() {
  if (!browse) return;
  const wc = browse.webContents, l = parseLink(wc.getURL());
  let u; try { u = new URL(wc.getURL()); } catch { return; }
  signin = isLogin(u.hostname) ? (/\/rejected/.test(u.pathname) ? 'refused' : 'open') : null;
  const title = wc.getTitle().replace(/^\(\d+\)\s*/, '').replace(/\s*[-|]\s*YouTube( Music)?$/, '').replace(/^YouTube( Music)?$/, '');
  pick = l.error ? null : { url: wc.getURL(), title, video: !!l.id, list: !!l.list };
  push();
}
function openBrowse(url) {
  if (!browse) {
    browse = new WebContentsView({ webPreferences: { session: ses, sandbox: true } });
    browse.setBackgroundColor('#030303');
    const wc = browse.webContents;
    textMenu(wc);
    wc.setWindowOpenHandler(({ url: u }) => { if (siteOk(u)) wc.loadURL(u).catch(() => {}); return { action: 'deny' }; });
    wc.on('will-navigate', (e, u) => { if (!siteOk(u)) e.preventDefault(); });
    for (const ev of ['did-navigate', 'did-navigate-in-page', 'page-title-updated']) wc.on(ev, () => setImmediate(notePick));
    ui.contentView.addChildView(browse);
    sizeBrowse(); placeTv();
    configure(); // hushes the wallpaper so you can listen to what you're choosing
  }
  pick = null; signin = null;
  browse.webContents.loadURL(url).catch(() => {}); // a page error shows in the view itself
}
function closeBrowse() {
  if (!browse) return;
  const b = browse; browse = null; pick = null; signin = null;
  if (ui && !ui.isDestroyed()) ui.contentView.removeChildView(b);
  b.webContents.close(); placeTv();
  configure();
}

function playWallpaper(id) {
  const v = isRandom(id) ? radioFor('main', id) : byId(id); if (!v) return; if (v.audio) return playMusic(v);
  v.music = false; mainDeck.notice = '';
  if (target !== 'main') store.screens[target] = v.id;
  const d = viewDeck();
  store.on = true; userPaused = false; d.fails = 0; d.begin(v);
  if (d !== mainDeck && !mainDeck.video) store.current = v.id;
  if (papers.length) { assignDecks(); configure(); } else openPapers();
}
const thumbs = () => path.join(app.getPath('userData'), 'thumbs');
const paint = () => { for (const w of [ui, mini, ...pops()]) if (w && !w.isDestroyed()) w.setBackgroundColor(Theme.colors(store.theme).bg); };
const loginItem = () => { if (WIN && app.isPackaged) app.setLoginItemSettings({ openAtLogin: store.startup, path: process.execPath, args: ['--hidden'] }); };

/* ---- updates ---- */
const INSTALLED = WIN && fs.existsSync(path.join(path.dirname(process.execPath), 'Uninstall.exe')); // not a loose copy
let updater = null, updating = false;
function startUpdater() {
  updater = new Updater({
    version: app.getVersion(), dir: path.join(app.getPath('userData'), 'updates'),
    fetch: (...a) => net.fetch(...a), busy: () => covered, changed: () => push(),
    run: (file, args) => { const c = spawn(file, args, { detached: true, stdio: 'ignore', windowsHide: true }); c.on('error', () => {}); c.unref(); },
  });
}
const mayUpdate = (byHand) => INSTALLED && updater && (updater.state.kind === 'ready' || (byHand && updater.state.kind === 'stuck'));
async function updateNow(reopen, byHand) {
  if (updating || !mayUpdate(byHand)) return false;
  updating = true;
  if (!(await updater.install(reopen))) { updating = false; return false; }
  app.quit(); return true;
}

/* ---- things the window can ask for ---- */
const actions = {
  state: () => {},
  async add(text, only, known, as) {
    const l = parseLink(text);
    if (l.error) return l;
    if (only === 'video' && l.id) delete l.list;
    const key = l.list || l.id, page = l.list ? 'playlist?list=' + l.list : 'watch?v=' + l.id;
    let v = store.videos.find((x) => x.id === key);
    if (!v) {
      let title = known || '', cover = l.id;
      try {
        const r = await net.fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/' + page)}`, { signal: AbortSignal.timeout(6000) });
        if (r.status === 404 || r.status === 400) return { error: "YouTube can't find that. Check the link." };
        if (!signedIn && (r.status === 401 || r.status === 403)) return { error: 'That is private, or its owner blocks playing it outside YouTube.' };
        if (r.ok) { const j = await r.json(); title = j.title || title; cover = cover || (/\/vi\/([\w-]{11})\//.exec(j.thumbnail_url) || [])[1]; }
      } catch { /* offline: add it anyway, the title fills in later */ }
      v = { id: key, list: l.list || null, first: l.id, cover: cover || null, title, start: l.start, end: 0, vertical: /\/shorts\//i.test(text), music: as === 'music', groups: store.group && as !== 'music' ? [store.group] : [] };
      if (!store.videos.some((x) => x.id === v.id)) store.videos.unshift(v);
    } else if (l.list) v.first = l.id; else if (l.start) v.start = l.start;
    return as === 'music' ? playMusic(v) : actions.play(key);
  },
  play(id) {
    if (ruleNow && target === 'main') { ruleSkipped = ruleNow.toLowerCase(); ruleNow = ''; store.before = null; } // your own choice wins
    store.holiday.before = null;
    playWallpaper(id);
  },
  playMusic(id) { const v = id === 'radio' ? radioFor('music') : byId(id); if (v) playMusic(v); },
  random(genre) {
    if (genre !== undefined && (genre === 'any' || Object.hasOwn(GENRES, genre))) store.radio = genre;
    const where = store.randomAs === 'music' ? 'music' : 'main';
    radioFor(where).tune(store.radio);
    if (where === 'music') return playMusic(radioFor('music'));
    // The song's video becomes the wallpaper, and the sound comes from it
    takeSound(); if (store.musicOn) stopMusic();
    musicError = ''; store.sound = true; target = 'main'; actions.play('radio');
  },
  randomScene(theme) {
    if (theme !== undefined && RULES.scene(theme)) store.scene = theme;
    radioFor('main', 'scene').tune(store.scene); target = 'main'; actions.play('scene');
  },
  /** Marks a favorite: 'main' or 'music' for what's playing there, or a saved id. A random pick gets saved first. */
  fav(which) {
    const d = which === 'music' ? musicDeck : which === 'main' ? viewDeck() : null;
    if (d && d.video && d.video.radio && d.now && !byId(d.now.id)) actions.keepSong(which === 'music');
    const v = d ? d.video && (d.video.radio ? d.now && byId(d.now.id) : d.video) : byId(which); if (!v) return;
    if (v.fav) delete v.fav; else v.fav = true;
    save(); configure();
  },
  quiet(change) {
    const q = { ...store.quiet, ...Object.fromEntries(Object.entries(change || {}).filter(([k]) => ['on', 'from', 'to', 'level'].includes(k))) };
    if (q.from === q.to) return { error: 'Start and end need to be different times.' };
    if (!isQuiet(q)) return;
    store.quiet = q; save(); quietHours(); configure();
  },
  holiday(change) {
    const h = store.holiday;
    if (typeof (change || {}).on === 'boolean') h.on = change.on;
    if (change.id && Object.hasOwn(h.picks, change.id) && PICK(change.pick)) { h.picks[change.id] = change.pick; if (h.applied === change.id) { if (change.pick) h.applied = ''; else { const b = h.before; h.applied = ''; h.before = null; if (b) returnTo(b); } } }
    save(); holidays(true);
  },
  /* Podcasts */
  async podSearch(q) {
    q = String(q || '').trim().slice(0, 800); if (!q) return { error: 'Type the name of a podcast.' };
    if (/^https?:\/\//i.test(q)) { const feed = Pod.web(q); return feed ? actions.podShow({ id: Pod.feedId(feed), name: 'Podcast', author: '', art: '', feed }) : { error: "That doesn't look like a web address." }; }
    try { const shows = Pod.found(JSON.parse(await getText(Pod.searchUrl(q)))); return shows.length ? { shows } : { error: `No podcasts found for "${q.slice(0, 60)}".` }; } catch { return { error: NO_PODS }; }
  },
  async podTop() { try { return { shows: Pod.top(JSON.parse(await getText(Pod.TOP))) }; } catch { return { error: NO_PODS }; } },
  async podShow(s) {
    if (!Pod.isShow(s)) return { error: "That podcast can't be opened." }; s = Pod.show(s);
    try {
      if (!s.feed) { const hit = Pod.found(JSON.parse(await getText(Pod.lookupUrl(s.id))))[0]; if (!hit) return { error: "That show only plays in Apple's own app." }; s.feed = hit.feed; }
      const f = Pod.parse(await getText(s.feed), s.feed); if (!f) return { error: "That address isn't a podcast feed." };
      s = { ...s, name: s.name === 'Podcast' ? f.name : s.name, author: s.author || f.author, art: s.art || f.art };
      return { show: s, episodes: f.episodes };
    } catch { return { error: "Couldn't load that podcast. Try again in a minute." }; }
  },
  podFollow(s, on) { if (!Pod.isShow(s)) return; store.pods = store.pods.filter((x) => x.id !== s.id); if (on && store.pods.length < 300) store.pods.unshift(Pod.show(s)); save(); },
  podStart(e) { if (!Pod.isEpisode(e)) return; store.podLast = Pod.episode(e); save(); },
  podMark(key, t) { if (!/^[\da-f]{16}$/.test(key) || !Number.isFinite(t) || t < -1 || t > 1e6) return; delete store.podAt[key]; store.podAt[key] = Math.round(t); const k = Object.keys(store.podAt); if (k.length > 2000) delete store.podAt[k[0]]; save(); },
  podPlaying(on) { if (podOn === !!on) return; podOn = !!on; podUsed = true; if (podOn && tv && !tv.muted) { tv.muted = true; tv.view.webContents.setAudioMuted(true); } configure(); },
  /* TV */
  tv(id) {
    const c = antChannel(id) || TV.find(id, store.tvCity, store.tvMine); if (!c) return;
    if (c.outside) { shell.openExternal(c.url); return; }
    openTv({ id: c.id, name: c.name, url: c.url }); if (tv.win) tv.win.setTitle(`TV: ${c.name}`);
  },
  antFind(typed) { if (!typed) return void antFind(); const h = Antenna.tidyHost(typed); if (!h) return { error: 'Type the address like 192.168.1.50.' }; antFind(h); },
  antOpen() { if (store.antenna && ant.kind === 'idle') antFind(); },
  antScan() { if (tv && tv.id.startsWith('ant-')) closeTv(); antScan(); },
  tvStop: closeTv,
  tvAgain() { if (tv) tune(); },
  tvMute() { if (!tv) return; tv.muted = !tv.muted; if (!tv.muted) podTell('pause'); tv.view.webContents.setAudioMuted(tv.muted); configure(); },
  tvOutside() { if (!tv || tv.id.startsWith('ant-')) return; const u = tv.url; closeTv(); shell.openExternal(u); },
  tvSlot(r) { tvSlot = r && ['x', 'y', 'width', 'height'].every((k) => Number.isInteger(r[k]) && r[k] >= 0 && r[k] < 20000) ? { x: r.x, y: r.y, width: r.width, height: r.height } : null; placeTv(); },
  tvAdd(name, link) {
    const url = TV.address(link); name = String(name || '').trim().slice(0, 40);
    if (!url) return { error: 'Paste the web address of the station\'s live page.' };
    if (!name) name = new URL(url).hostname.replace(/^www\./, '').slice(0, 40);
    if (store.tvMine.length >= 60) return { error: 'That list is full. Remove a channel first.' };
    if (store.tvMine.some((c) => c.url === url)) return { error: 'That one is already in your list.' };
    store.tvMine.push({ id: 'm' + Date.now().toString(36), name, url }); save();
  },
  tvRemove(id) { store.tvMine = store.tvMine.filter((c) => c.id !== id); save(); if (tv && tv.id === id) closeTv(); },
  popOut(what) { if (what === 'tv') return popTv(true); if (what === 'music') return popMusic(true); },
  popIn(what) { if (what === 'tv') return popTv(false); if (what === 'music') return popMusic(false); },
  hideMini() { if (mini && !mini.isDestroyed()) mini.hide(); },
  openMain() { actions.hideMini(); showUi(); },
  /** Keeps the random song that's playing now. */
  keepSong(asMusic) {
    const d = asMusic ? musicDeck : mainDeck, n = d.now; if (!n || !d.video || !d.video.radio) return;
    if (!byId(n.id)) store.videos.unshift({ id: n.id, list: null, title: n.title || '', start: 0, end: 0, vertical: false, music: !!asMusic, kind: d.video.id === 'radio' ? 'song' : 'scene', groups: !asMusic && store.group ? [store.group] : [] });
    save(); configure();
  },
  async addMusic() {
    const r = await dialog.showOpenDialog(ui, { title: 'Add music files', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Music', extensions: media.AUDIO }] });
    if (r.canceled || !r.filePaths.length) return;
    let first = null;
    for (const f of [...r.filePaths].reverse()) {
      if (!media.AUDIO.includes(path.extname(f).slice(1).toLowerCase())) continue;
      const id = media.idFor(f); first = id;
      if (!byId(id)) store.videos.unshift({ id, file: f, audio: true, music: true, title: path.parse(f).name, start: 0, end: 0, groups: [] });
    }
    save();
    return first ? playMusic(byId(first)) : { error: "Backdrop can't play that kind of file." };
  },
  /** Composes a new instrumental, saves it with your music and plays it. */
  async makeMusic(text, style, seconds, singer, words, voice) {
    if (composing) return { error: 'Still making the last one.' };
    composing = true;
    try {
      const said = String(text || '').trim().slice(0, 500);
      let ask = Compose.guess(said), note = '';
      if (said && store.aiOn) { try { ask = await AI.musicSettings(store.aiHost, said); } catch (e) { note = AI.why(e) + ' Chose from your words instead.'; } }
      if (Object.hasOwn(Compose.STYLES, style)) ask.style = style;
      const t = await Compose.make({ ...ask, seconds, singer });
      const spoken = String(words || '').trim();
      if (spoken) {
        try {
          const talk = Edit.readWav(await Speak.say(spoken, voice)), music = Edit.readWav(t.wav);
          t.wav = Buffer.from(Edit.wav(Edit.over(music.ch, talk.ch[0], talk.rate, music.rate, music.rate * Math.min(6, music.ch[0].length / music.rate / 6)), music.rate));
          t.title += ' and voice';
        } catch { note = (note + " Couldn't make the spoken voice, so this one is music only.").trim(); }
      }
      const dir = path.join(app.getPath('music'), 'Backdrop'); fs.mkdirSync(dir, { recursive: true });
      let f, i = 1; do { f = path.join(dir, `${t.title}${i > 1 ? ' ' + i : ''}.wav`); i++; } while (fs.existsSync(f));
      await fs.promises.writeFile(f, t.wav);
      const id = addSong(f);
      playMusic(byId(id));
      return { id, title: path.parse(f).name, note };
    } catch (e) { return { error: "Couldn't make the track. Check that your disk isn't full." }; } finally { composing = false; }
  },
  async voices() { return { voices: await Speak.voices() }; },
  async writeWords(about) {
    if (!store.aiOn) return { error: 'Turn on LM Studio help in Settings first, or type the words yourself.' };
    try { return { words: await AI.lyrics(store.aiHost, String(about || '').trim() || 'anything calm and hopeful') }; } catch (e) { return { error: AI.why(e) }; }
  },
  /** The editor opens a saved song, or a file you choose. */
  async editOpen(id) {
    let f = null;
    if (id) { const v = byId(id); if (v && v.audio) f = v.file; }
    else {
      const r = await dialog.showOpenDialog(ui, { title: 'Open a song to edit', properties: ['openFile'], filters: [{ name: 'Music', extensions: media.AUDIO }] });
      if (r.canceled || !r.filePaths.length) return; f = r.filePaths[0];
    }
    if (!f || !media.AUDIO.includes(path.extname(f).slice(1).toLowerCase())) return { error: "Backdrop can't edit that kind of file." };
    try {
      if ((await fs.promises.stat(f)).size > 120e6) return { error: 'That file is too big to edit here.' };
      return { name: path.parse(f).name, bytes: await fs.promises.readFile(f) };
    } catch { return { error: "That file couldn't be opened. It may have been moved." }; }
  },
  /** Always saves a new file, so the original stays as it was. */
  async editSave(name, bytes, play) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 45 || bytes.length > 200e6) return { error: "There's nothing to save." };
    const clean = String(name || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 80) || 'My edit';
    try {
      const dir = path.join(app.getPath('music'), 'Backdrop'); fs.mkdirSync(dir, { recursive: true });
      let f, i = 1; do { f = path.join(dir, `${/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(clean) ? clean + ' song' : clean}${i > 1 ? ' ' + i : ''}.wav`); i++; } while (fs.existsSync(f));
      await fs.promises.writeFile(f, bytes);
      const id = addSong(f); if (play) playMusic(byId(id)); else save();
      return { saved: path.parse(f).name };
    } catch { return { error: "Couldn't save it. Check that your disk isn't full." }; }
  },
  /** Spoken words for the editor to lay over a song. */
  async editVoice(words, voice) {
    const said = String(words || '').trim(); if (!said) return { error: 'Type the words to speak.' };
    try { return { bytes: await Speak.say(said, voice) }; } catch { return { error: "Windows couldn't make that voice." }; }
  },
  editPlaying(on) { if (editPlaying === !!on) return; editPlaying = !!on; configure(); },
  look(id, l) { const v = byId(id); if (!v || v.audio || (l && !isLook(l))) return; if (l) v.look = { bright: l.bright, blur: l.blur, color: l.color }; else delete v.look; save(); configure(); },
  clock(change) {
    const c = { ...store.clock };
    for (const k of ['on', 'h24', 'date', 'weather']) if (typeof (change || {})[k] === 'boolean') c[k] = change[k];
    if (RULES.corner(change.corner)) c.corner = change.corner; if (['f', 'c'].includes(change.unit)) c.unit = change.unit;
    if (isPlace(change.place)) c.place = { name: change.place.name, lat: change.place.lat, lon: change.place.lon };
    store.clock = c; save(); configure(); getWeather();
  },
  lyrics(change) {
    const l = { ...store.lyrics, ...Object.fromEntries(Object.entries(change || {}).filter(([k]) => Object.hasOwn(Lyrics.DEFAULT, k))) }; if (!isLyrics(l)) return;
    store.lyrics = l; save(); configure(); if (l.on) toPapers('sample');
  },
  lyricsShift(id, s) {
    if (!words || words.id !== id || !isShift(s)) return;
    delete store.shifts[id]; if (s) store.shifts[id] = s; // newest last, so the oldest go first when the list is full
    save(); sendWords(); push();
  },
  async findPlace(q) {
    q = String(q || '').trim().slice(0, 80); if (!q) return { error: 'Type a city name.' };
    try {
      const r = await net.fetch(`https://geocoding-api.open-meteo.com/v1/search?count=6&name=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(12000) });
      const places = ((await r.json()).results || []).map((x) => ({ name: [x.name, x.admin1, x.country_code].filter(Boolean).join(', ').slice(0, 80), lat: x.latitude, lon: x.longitude })).filter(isPlace);
      return places.length ? { places } : { error: "Couldn't find that city. Try just its name, without the state." };
    } catch { return { error: "Couldn't look that up. Check your internet connection." }; }
  },
  sleep(min) { if ([0, 15, 30, 45, 60, 90, 120].includes(min)) setSleep(min); },
  apps() { openNow = [...new Set(openApps())].filter((x) => !/^(backdrop|explorer|textinputhost|applicationframehost|systemsettings|shellexperiencehost|searchhost)\.exe$/i.test(x)).sort((a, b) => a.localeCompare(b)); },
  rule(exe, pick) {
    if (pick === null) store.rules = store.rules.filter((x) => x.exe !== exe);
    else if (isRule({ exe, pick })) { const old = store.rules.find((x) => x.exe.toLowerCase() === exe.toLowerCase()); if (old) old.pick = pick; else if (store.rules.length < 40) store.rules.push({ exe, pick }); }
    if (ruleNow === exe && (pick === null || store.rules.some((x) => x.exe === exe))) ruleNow = ''; // look again
    save(); appRules();
  },
  async backup() {
    const r = await dialog.showSaveDialog(ui, { title: 'Save a backup', defaultPath: path.join(app.getPath('documents'), 'Backdrop backup.json'), filters: [{ name: 'Backdrop backup', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return;
    const { seenVersion, before, ...data } = store;
    data.holiday = { ...data.holiday, applied: '', before: null };
    try { fs.writeFileSync(r.filePath, JSON.stringify({ app: 'Backdrop', format: 1, saved: new Date().toISOString(), data }, null, 2)); } catch { return { error: "Couldn't save there. Try another folder." }; }
    return { done: 'Backup saved.' };
  },
  async restore() {
    const r = await dialog.showOpenDialog(ui, { title: 'Restore a backup', properties: ['openFile'], filters: [{ name: 'Backdrop backup', extensions: ['json'] }] });
    if (r.canceled || !r.filePaths.length) return;
    let raw; try { if (fs.statSync(r.filePaths[0]).size > 2e7) throw 0; raw = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); } catch { return { error: "That file can't be read." }; }
    if (!raw || raw.app !== 'Backdrop' || !raw.data) return { error: "That isn't a Backdrop backup." };
    const next = clean(raw.data, DEFAULTS);
    const go = await dialog.showMessageBox(ui, { type: 'question', buttons: ['Replace', 'Cancel'], defaultId: 1, cancelId: 1, message: `Replace everything in Backdrop with this backup?`, detail: `It has ${next.videos.length} saved wallpapers and songs. What you have now will be replaced.` });
    if (go.response !== 0) return;
    turnOff(); stopMusic(); closeTv(); next.videos.forEach((v) => { if (v.file && !fs.existsSync(path.join(thumbs(), v.id + '.jpg'))) delete v.thumb; });
    store = { ...next, startup: store.startup, seenVersion: store.seenVersion }; save();
    radios = {}; ruleNow = ''; bindKeys(); paint(); if (store.on) openPapers(); push();
    const gone = next.videos.filter((v) => v.file && !fs.existsSync(v.file)).length;
    return { done: 'Backup restored.' + (gone ? ` ${gone} of your own files aren't on this PC at the same place, so they won't play.` : '') };
  },
  stopMusic() { stopMusic(); },
  musicPrev() { if (store.musicOn) musicDeck.previous(); },
  prev() { if (store.on) viewDeck().previous(); },
  musicNext() { if (store.musicOn && musicDeck.canAdvance()) musicDeck.advance(); },
  target(t) { target = String(t); },
  async addFiles() {
    const r = await dialog.showOpenDialog(ui, { title: 'Add video files', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Videos', extensions: media.EXTENSIONS }] });
    if (r.canceled || !r.filePaths.length) return;
    let first = null;
    for (const f of r.filePaths) {
      if (!media.EXTENSIONS.includes(path.extname(f).slice(1).toLowerCase())) continue;
      const id = media.idFor(f);
      if (!byId(id)) store.videos.unshift({ id, file: f, title: path.parse(f).name, start: 0, end: 0, groups: store.group ? [store.group] : [] });
      first = first || id;
    }
    save();
    return first ? actions.play(first) : { error: "Backdrop can't play that kind of file." };
  },
  /** The window draws a small picture of each video file and sends it here to keep. */
  saveThumb(id, jpeg, ar, duration) {
    const v = byId(id); if (!v || !v.file) return;
    v.thumb = -1; // tried, no picture
    if (ar > 0.1 && ar < 10) v.ar = ar;
    if (duration > 0 && Number.isFinite(duration)) v.duration = duration;
    if (typeof jpeg === 'string' && jpeg.startsWith('data:image/jpeg;base64,') && jpeg.length < 4e5) {
      fs.mkdirSync(thumbs(), { recursive: true }); fs.writeFileSync(path.join(thumbs(), id + '.jpg'), Buffer.from(jpeg.slice(23), 'base64')); v.thumb = Date.now();
    }
    save(); configure();
  },
  newGroup(name, withId) {
    name = String(name || '').trim().slice(0, 24); if (!name) return { error: 'Give the group a name.' };
    let g = store.groups.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!g) { g = { id: 'g' + Date.now().toString(36), name }; store.groups.push(g); }
    if (withId) { const v = byId(withId); if (v) v.groups = [...new Set([...(v.groups || []), g.id])]; } else store.group = g.id;
    save(); configure();
  },
  setGroup(id) { store.group = store.groups.some((g) => g.id === id) ? id : null; save(); configure(); },
  deleteGroup(id) {
    store.groups = store.groups.filter((g) => g.id !== id); if (store.group === id) store.group = null;
    store.videos.forEach((v) => { if (v.groups) v.groups = v.groups.filter((x) => x !== id); });
    for (const k of ['dayPick', 'nightPick']) if (store.sched[k] === 'g:' + id) store.sched[k] = '';
    store.rules = store.rules.filter((x) => x.pick !== 'g:' + id);
    save(); configure();
  },
  toggleGroup(id, gid) {
    const v = byId(id); if (!v || !store.groups.some((g) => g.id === gid)) return;
    v.groups = (v.groups || []).includes(gid) ? v.groups.filter((x) => x !== gid) : [...(v.groups || []), gid];
    save(); configure();
  },
  cardMenu(id) {
    const v = byId(id); if (!v) return;
    const run = (f) => () => { f(); push(); }, each = store.display === 'each' ? displayList() : [];
    const pick = (k) => run(() => actions.sched({ [k]: 'v:' + id }));
    Menu.buildFromTemplate([
      ...(v.audio ? [] : each.length > 1 ? each.map((d, i) => ({ label: `Set as wallpaper on screen ${i + 1}`, click: run(() => { target = i ? String(d.id) : 'main'; actions.play(id); }) })) : [{ label: 'Set as wallpaper', click: run(() => actions.play(id)) }]),
      { label: 'Play as music', click: run(() => playMusic(v)) },
      { label: 'Favorite', type: 'checkbox', checked: !!v.fav, click: run(() => actions.fav(id)) },
      { type: 'separator' },
      { label: 'Groups', submenu: [
        ...store.groups.map((g) => ({ label: g.name.replace(/&/g, '&&'), type: 'checkbox', checked: (v.groups || []).includes(g.id), click: run(() => actions.toggleGroup(id, g.id)) })),
        ...(store.groups.length ? [{ type: 'separator' }] : []),
        { label: 'New group...', click: () => ui.webContents.send('ask-group', id) },
      ] },
      ...(v.audio ? [] : [{ label: 'Use for day', click: pick('dayPick') }, { label: 'Use for night', click: pick('nightPick') }, { type: 'separator' }]),
      { label: 'Remove', click: run(() => actions.remove(id)) },
    ]).popup({ window: ui });
  },
  sched(change) {
    const s = { ...store.sched }, before = JSON.stringify(s);
    for (const [k, v] of Object.entries(change || {})) {
      if (k === 'on' && typeof v === 'boolean') s.on = v;
      if ((k === 'day' || k === 'night') && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)) s[k] = v;
      if ((k === 'dayPick' || k === 'nightPick') && typeof v === 'string' && v.length < 80) s[k] = v;
    }
    if (s.day === s.night) return { error: 'Day and night need different start times.' };
    if (JSON.stringify(s) === before) return;
    const was = store.sched; store.sched = s; save();
    const part = partOfDay();
    if (s.on && s[part + 'Pick'] && (!was.on || s.applied !== part || was[part + 'Pick'] !== s[part + 'Pick'])) schedule(true); // show the choice that counts right now
  },
  setKey(name, k) {
    if (!Object.hasOwn(KEY_ACTIONS, name) || typeof k !== 'string' || k.length > 40 || !isKey(k)) return;
    const taken = Object.keys(store.keys).find((x) => x !== name && k && store.keys[x] === k);
    if (taken) { bindKeys(); return { error: 'That shortcut is already used for something else here.' }; }
    store.keys = { ...store.keys, [name]: k }; save(); bindKeys();
    if (deadKeys.includes(name)) return { error: 'Another program already uses that shortcut. Try a different one.' };
  },
  catchKeys(on) { if (on) globalShortcut.unregisterAll(); else bindKeys(); }, // so a new shortcut reaches the window while you press it
  browse(query, site) { const q = String(query || '').trim(); if (!q) return { error: 'Type something to search for.' }; openBrowse((SITES[site] || SITES.music) + encodeURIComponent(q)); },
  /** A search from the top box. With LM Studio on, your description is turned into search words first. */
  async smartBrowse(text, site) {
    const q = String(text || '').trim(); if (!q) return { error: 'Type something to search for.' };
    let words = q, note = '';
    if (store.aiOn) {
      try { words = await AI.searchWords(store.aiHost, q, site); note = 'LM Studio searched for:'; } catch (e) { note = AI.why(e) + ' Searched your words instead:'; }
    }
    actions.browse(words, site);
    return { words, note };
  },
  async aiCheck(address) {
    const host = address === undefined ? store.aiHost : AI.tidyHost(address);
    if (host === null) return { error: 'Use this PC or an address on your home network, such as 192.168.1.20:1234.' };
    store.aiHost = host; save();
    try { return { model: await AI.model(host) }; } catch (e) { return { error: AI.why(e) }; }
  },
  async copy(what) { const t = what === 'page' ? browse && browse.webContents.getURL() : linkOf(viewDeck()); if (t) await clipboard.writeText(clipSeen = t); },
  async paste() { const t = (await copied()).split(/\r?\n/)[0].slice(0, 500); return { text: t }; },
  async copyText(t) { if (typeof t === 'string') await clipboard.writeText(clipSeen = t.slice(0, 500)); },
  openLink() { const t = linkOf(viewDeck()); if (t) shell.openExternal(t); },
  async openMusic() { clipSeen = await copied(); shell.openExternal('https://music.youtube.com/library'); },
  signIn() { openBrowse(LOGIN); },
  library() { openBrowse('https://music.youtube.com/library'); },
  async signOut() { closeBrowse(); await ses.clearStorageData(); await checkSignedIn(); },
  back() { if (browse && browse.webContents.navigationHistory.canGoBack()) browse.webContents.navigationHistory.goBack(); },
  closeBrowse,
  async usePick(only, as) {
    if (!pick) return;
    const r = await actions.add(pick.url, only, only === 'video' || !pick.video ? pick.title : '', as);
    if (r && r.error) return r;
    closeBrowse();
  },
  next() { const d = viewDeck(); if (store.on && d.canAdvance()) d.advance(); },
  remove(id) {
    const v = byId(id); if (!v) return;
    if (store.music === id) { stopMusic(); store.music = null; }
    for (const [k, x] of Object.entries(store.screens)) if (x === id) { delete store.screens[k]; if (screenDecks[k]) screenDecks[k].reset(); }
    for (const k of ['dayPick', 'nightPick']) if (store.sched[k] === 'v:' + id) store.sched[k] = '';
    store.rules = store.rules.filter((x) => x.pick !== 'v:' + id); if (store.before && store.before.current === id) store.before = null;
    store.videos = store.videos.filter((x) => x !== v);
    if (v.file) fs.rm(path.join(thumbs(), id + '.jpg'), { force: true }, () => {}); // only our small picture, never the video itself
    save();
    if (store.current === id) { store.current = null; turnOff(); } else { assignDecks(); configure(); }
  },
  checkUpdate() { updater.check(true); },
  async updateNow() { if (!(await updateNow('window', true))) return { error: "The update couldn't start. Try again in a minute." }; },
  off: turnOff,
  on() { if (mainDeck.video) { store.on = true; userPaused = false; mainDeck.notice = ''; save(); openPapers(); } },
  pause() { userPaused = !userPaused; configure(); },
  trim(id, start, end) {
    const v = store.videos.find((x) => x.id === id); if (!v) return;
    const s = String(start).trim() ? parseTime(start) : 0, e = String(end).trim() ? parseTime(end) : 0;
    if (s === null || e === null) return { error: 'Write times like 1:30 or 90.' };
    if (e && e <= s + 1) return { error: 'The end has to be later than the start.' };
    if (v.duration && s >= v.duration) return { error: 'The start is past the end of the video.' };
    v.start = s; v.end = e; save(); configure();
  },
  set(key, value) {
    const ok = Object.hasOwn(RULES, key) ? RULES[key] : null;
    if (!ok || !ok(value)) return;
    store[key] = value; save();
    if (key === 'shuffle') [mainDeck, musicDeck, ...Object.values(screenDecks)].forEach((d) => d.reshuffle());
    if (key === 'every') [mainDeck, ...Object.values(screenDecks)].forEach((d) => { d.played = 0; });
    if (key === 'keysOn') { bindKeys(); return; }
    if (key === 'viz') applyEq();
    if (key === 'autoUpdate' && value) updater.check();
    if (key === 'antFull' && tv && tv.id.startsWith('ant-')) tune();
    if (key === 'popTop') pops().forEach((w) => w.setAlwaysOnTop(value));
    if (key === 'corner' && musicPaper && !musicPaper.pop) { try { settle(musicPaper, musicRect()); if (!WIN) musicPaper.win.setBounds(musicRect()); } catch { /* tick puts it back */ } }
    if (key === 'eq') { applyEq(); return; }
    if (key === 'startup') loginItem();
    if (key === 'theme') paint();
    if (key === 'onBattery' || key === 'whenBusy') watchLoad();
    if (key === 'display') openPapers(); else configure();
    if (key === 'pauseWhen') tick();
  },
};
const MINI = new Set(['state', 'pause', 'next', 'prev', 'musicNext', 'musicPrev', 'random', 'randomScene', 'fav', 'on', 'hideMini', 'openMain']); // all the small panel may do
const POP = new Set(['state', 'pause', 'musicNext', 'musicPrev', 'tvMute', 'popIn']);
ipcMain.handle('ui', async (e, name, ...args) => {
  const from = (w) => w && !w.isDestroyed() && e.sender === w.webContents;
  if (!Object.hasOwn(actions, name) || !(from(ui) || (pops().some(from) && (POP.has(name) || (name === 'set' && ['popTop', 'volume'].includes(args[0])))) || (from(mini) && (MINI.has(name) || (name === 'set' && ['sound', 'volume'].includes(args[0])))))) return;
  const r = await actions[name](...args);
  push();
  return { ...(r || {}), state: snapshot() };
});

/* ---- the small panel by the clock ---- */
let miniShut = 0;
function toggleMini() {
  if (mini && !mini.isDestroyed() && mini.isVisible()) return mini.hide();
  if (Date.now() - miniShut < 250) return; // this click is the one that just closed it
  if (!mini || mini.isDestroyed()) {
    mini = new BrowserWindow({ width: 340, height: 236, show: false, frame: false, resizable: false, skipTaskbar: true, alwaysOnTop: true, title: 'Backdrop controls', backgroundColor: Theme.colors(store.theme).bg,
      webPreferences: { preload: path.join(__dirname, 'ui-preload.js'), sandbox: true } });
    mini.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mini.on('blur', () => { miniShut = Date.now(); mini.hide(); });
    mini.on('close', (e) => { if (!quitting) { e.preventDefault(); mini.hide(); } });
    catchUp(mini); letGo(mini, () => false);
    mini.loadFile(path.join(__dirname, 'mini.html'));
  }
  const t = tray.getBounds(), [w, h] = mini.getSize(), a = (t.width ? screen.getDisplayNearestPoint({ x: t.x, y: t.y }) : screen.getPrimaryDisplay()).workArea;
  const x = t.width ? Math.round(t.x + t.width / 2 - w / 2) : a.x + a.width, y = t.width && t.y < a.y + a.height / 2 ? a.y + 8 : a.y + a.height - h - 8;
  mini.setPosition(Math.max(a.x + 8, Math.min(x, a.x + a.width - w - 8)), y);
  mini.show(); mini.focus();
}
/** Right-click menu for text: Cut, Copy, Paste. */
function textMenu(wc) {
  wc.on('context-menu', (_e, p) => {
    const items = [];
    if (p.isEditable) items.push({ role: 'cut', enabled: p.editFlags.canCut });
    if (p.isEditable || p.selectionText) items.push({ role: 'copy', enabled: p.editFlags.canCopy });
    if (p.isEditable) items.push({ role: 'paste', enabled: p.editFlags.canPaste });
    if (p.linkURL && !parseLink(p.linkURL).error) items.push({ label: 'Copy link', click: () => clipboard.writeText(clipSeen = p.linkURL) });
    if (p.isEditable || p.selectionText) items.push({ type: 'separator' }, { role: 'selectAll' });
    if (items.length) Menu.buildFromTemplate(items).popup({ window: ui });
  });
}
function showUi() {
  if (ui && !ui.isDestroyed()) { if (ui.isMinimized()) ui.restore(); ui.show(); return ui.focus(); }
  ui = new BrowserWindow({
    width: 1040, height: 800, minWidth: 620, minHeight: 520, title: 'Backdrop', icon: ICON, backgroundColor: Theme.colors(store.theme).bg, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'ui-preload.js'), sandbox: true },
  });
  ui.removeMenu();
  textMenu(ui.webContents);
  ui.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  ui.on('close', (e) => { if (!quitting) { e.preventDefault(); ui.webContents.send('closing'); actions.editPlaying(false); closeBrowse(); if (tv && !tv.win) closeTv(); ui.hide(); } });
  ui.on('resize', () => { sizeBrowse(); if (ui.whole) placeTv(); });
  ui.on('focus', async () => { // coming back from your browser with a copied YouTube link: put it in the box
    const t = await copied();
    if (t === clipSeen || t.length > 500) return;
    clipSeen = t;
    if (!parseLink(t).error && /youtu/.test(t)) { clip = t; push(); clip = ''; }
  });
  catchUp(ui); letGo(ui, () => podUsed || !!browse || !!(tv && !tv.win));
  ui.loadFile(path.join(__dirname, 'ui.html'));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv) => (argv.includes('--quit') ? app.quit() : showUi()));
  app.on('window-all-closed', () => {});
  app.on('before-quit', (e) => {
    // Closing Backdrop yourself is a good moment to put a waiting update in. (Windows shutting down doesn't come through here.)
    if (!updating && store.autoUpdate && mayUpdate()) { e.preventDefault(); updating = true; updater.install(null).finally(() => app.quit()); return; }
    quitting = true; Antenna.stopAll(); closeMusic(); closePapers(); });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.whenReady().then(async () => {
    app.setAppUserModelId('app.backdrop.wallpaper');
    if (process.argv.includes('--quit')) return app.quit(); // nothing was running
    load(); startUpdater();
    const asked = path.join(path.dirname(process.execPath), 'start-with-windows'); // ticked in the installer
    if (INSTALLED && fs.existsSync(asked)) { store.startup = true; save(); fs.rmSync(asked, { force: true }); }
    await updater.restore();
    // A download that finished earlier goes in now, before anything is on screen.
    if (store.autoUpdate && await updateNow(process.argv.includes('--hidden') ? 'hidden' : 'window')) return;
    if (store.seenVersion !== app.getVersion()) { store.seenVersion = app.getVersion(); save(); }
    port = await media.serve({ page: fs.readFileSync(path.join(__dirname, 'wallpaper.html')), tv: fs.readFileSync(path.join(__dirname, 'tv.html')), antenna: antServe, find: (id) => (byId(id) || {}).file, thumbs: thumbs() });
    await openSession();
    tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 32, height: 32 }));
    tray.setToolTip('Backdrop'); tray.on('click', toggleMini); if (!app.isPackaged) globalThis.testTray = tray; tray.on('double-click', () => actions.openMain());
    if (!process.argv.includes('--hidden')) showUi();
    if (store.startup) loginItem(); // the app may have moved since it was turned on
    bindKeys();
    openPapers();
    if (store.musicOn) openMusic();
    vizLoop();
    const look = () => { if (store.autoUpdate) updater.check(); };
    setTimeout(look, 15000); setInterval(look, 4 * 3600e3);
    let t; const redo = () => { clearTimeout(t); t = setTimeout(() => { openPapers(); if (musicPaper) openMusic(); }, 1200); };
    screen.on('display-added', redo); screen.on('display-removed', redo); 
    // A moved or resized taskbar only needs a new layout, not a restart of the video.
    screen.on('display-metrics-changed', (_e, _d, what) => (what.every((x) => x === 'workArea') ? configure() : redo()));
    powerMonitor.on('lock-screen', () => { locked = true; configure(); });
    powerMonitor.on('unlock-screen', () => { locked = false; configure(); });
    setInterval(tick, 1000); restOrWake();
  });
}
