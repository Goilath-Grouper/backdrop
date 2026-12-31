'use strict';
// Checks saved data piece by piece, so a damaged settings file or a backup from elsewhere can't break the app.
const path = require('path');
const { parseTime } = require('./links');
const { GENRES, SCENES, HOLIDAYS } = require('./radio');
const Lyrics = require('./lyrics'), TV = require('./tv'), Pod = require('./podcast'), Antenna = require('./antenna'), AI = require('./ai');
const EQ = require('./eq'), media = require('./media'), Theme = require('./theme');
const bool = (x) => typeof x === 'boolean', num = (a, b) => (x) => Number.isFinite(x) && x >= a && x <= b, one = (...o) => (x) => o.includes(x);
const text = (n) => (x) => typeof x === 'string' && x.length <= n, clock = (x) => /^([01]\d|2[0-3]):[0-5]\d$/.test(x);
const CORNERS = one('br', 'bl', 'tr', 'tl');

/** The rule for each single setting. The app's window is held to the same rules. */
const RULES = {
  volume: num(0, 100), sound: bool, eq: EQ.valid, cycle: bool, aboveBar: bool, shuffle: bool, viz: bool, musicInGames: bool, keysOn: bool, autoUpdate: bool, startup: bool,
  corner: CORNERS, every: one(0, 5, 15, 30, 60), fit: one('fill', 'fit'), display: text(40), pauseWhen: one('fullscreen', 'maximized', 'never'),
  radio: one('any', ...Object.keys(GENRES)), randomAs: one('wallpaper', 'music'), scene: one('any', ...Object.keys(SCENES)), skipStill: bool, videoFirst: bool, rest: bool, park: bool, sharp: one('best', 'hd', 'low'), songName: bool,
  vizStyle: one('bars', 'wave', 'circle', 'glow'), vizPlace: one('bottom', 'middle', 'top'), sort: one('new', 'name', 'fav'), fade: bool, hideOwn: bool, onBattery: one('play', 'light', 'pause'), whenBusy: one('play', 'light', 'pause'), theme: Theme.valid,
  aiOn: bool, aiHost: (h) => h === '' || AI.isHost(h), popTop: bool, antFull: bool, antenna: (h) => h === '' || Antenna.isHost(h), musicPop: bool, podSpeed: one(0.75, 1, 1.25, 1.5, 1.75, 2), tvCity: one('', ...Object.keys(TV.CITIES)),
};
const isBox = (b) => !!b && ['x', 'y', 'width', 'height'].every((k) => Number.isInteger(b[k]) && Math.abs(b[k]) < 50000) && b.width >= 300 && b.height >= 180;
const PICK = (x) => x === '' || /^[vg]:[\w-]{1,80}$/.test(x) || (typeof x === 'string' && x.startsWith('s:') && RULES.scene(x.slice(2)));
const isQuiet = (q) => !!q && bool(q.on) && clock(q.from) && clock(q.to) && q.from !== q.to && one(0, 10, 25, 50)(q.level);
const isLook = (l) => !!l && num(30, 130)(l.bright) && num(0, 24)(l.blur) && num(0, 200)(l.color);
const isLyrics = (l) => !!l && bool(l.on) && Lyrics.PLACES.includes(l.place) && one('one', 'few')(l.lines) && one('s', 'm', 'l')(l.size) && num(0, 100)(l.clear) && one('dark', 'theme')(l.tint);
const isShift = num(-30, 30);
const isPlace = (p) => !!p && text(80)(p.name) && num(-90, 90)(p.lat) && num(-180, 180)(p.lon);
const isRule = (r) => !!r && typeof r.exe === 'string' && /^[^\\/:*?"<>|]{1,80}\.exe$/i.test(r.exe) && PICK(r.pick);
const isKey = (k) => k === '' || (typeof k === 'string' && k.length <= 40 && /^[\w+,./;=-]+$/.test(k));

function cleanVideo(v) {
  if (!v || typeof v !== 'object') return null;
  const o = { id: v.id, title: text(300)(v.title) ? v.title : '', start: num(0, 1e6)(v.start) ? v.start : 0, end: num(0, 1e6)(v.end) ? v.end : 0, music: v.music === true, vertical: v.vertical === true };
  if (typeof v.file === 'string') {
    const ext = path.extname(v.file).slice(1).toLowerCase(), audio = media.AUDIO.includes(ext);
    if (v.file.length > 1000 || !(audio || media.EXTENSIONS.includes(ext))) return null;
    o.file = v.file; o.id = media.idFor(v.file); if (audio) { o.audio = true; o.music = true; }
    if (num(0.1, 10)(v.ar)) o.ar = v.ar; if (Number.isFinite(v.thumb)) o.thumb = v.thumb;
  } else if (/^(PL|OL|FL|UU|RDCLAK)[\w-]{1,80}$/.test(v.list) && v.id === v.list) {
    o.list = v.list; o.first = null; o.cover = /^[\w-]{11}$/.test(v.cover) ? v.cover : null;
    if (Array.isArray(v.items)) o.items = v.items.filter((x) => /^[\w-]{11}$/.test(x)).slice(0, 5000);
  } else if (/^[\w-]{11}$/.test(v.id)) o.list = null;
  else return null;
  if (num(0, 1e7)(v.duration)) o.duration = v.duration;
  if (v.fav === true) o.fav = true; if (one('song', 'scene')(v.kind)) o.kind = v.kind;
  if (isLook(v.look)) o.look = { bright: v.look.bright, blur: v.look.blur, color: v.look.color };
  o.groups = Array.isArray(v.groups) ? v.groups.filter((g) => /^g\w{1,20}$/.test(g)) : [];
  return o;
}
function clean(raw, defaults) {
  const s = structuredClone(defaults); if (!raw || typeof raw !== 'object') return s;
  for (const [k, ok] of Object.entries(RULES)) if (raw[k] !== undefined && ok(raw[k])) s[k] = raw[k];
  const seen = new Set();
  s.videos = (Array.isArray(raw.videos) ? raw.videos : []).map(cleanVideo).filter((v) => v && !seen.has(v.id) && seen.add(v.id));
  s.groups = (Array.isArray(raw.groups) ? raw.groups : []).filter((g) => g && /^g\w{1,20}$/.test(g.id) && text(24)(g.name)).map((g) => ({ id: g.id, name: g.name }));
  s.group = s.groups.some((g) => g.id === raw.group) ? raw.group : null;
  const known = (id) => id === 'radio' || id === 'scene' || seen.has(id); // random songs, random wallpapers
  s.current = known(raw.current) ? raw.current : null; s.on = raw.on === true && !!s.current;
  s.music = known(raw.music) ? raw.music : null; s.musicOn = raw.musicOn === true && !!s.music;
  for (const [k, id] of Object.entries(raw.screens || {})) if (/^\d{1,20}$/.test(k) && seen.has(id)) s.screens[k] = id;
  const c = raw.sched || {}; for (const k of ['day', 'night']) if (clock(c[k])) s.sched[k] = c[k];
  for (const k of ['dayPick', 'nightPick']) if (typeof c[k] === 'string' && PICK(c[k])) s.sched[k] = c[k];
  s.sched.on = c.on === true; s.sched.applied = one('day', 'night')(c.applied) ? c.applied : '';
  for (const k of Object.keys(s.keys)) if (raw.keys && isKey(raw.keys[k])) s.keys[k] = raw.keys[k];
  const w = raw.clock || {}; for (const k of ['on', 'h24', 'date', 'weather']) if (bool(w[k])) s.clock[k] = w[k];
  if (CORNERS(w.corner)) s.clock.corner = w.corner; if (one('f', 'c')(w.unit)) s.clock.unit = w.unit;
  if (isPlace(w.place)) s.clock.place = { name: w.place.name, lat: w.place.lat, lon: w.place.lon };
  s.rules = (Array.isArray(raw.rules) ? raw.rules : []).filter(isRule).slice(0, 40).map((r) => ({ exe: r.exe, pick: r.pick }));
  s.stills = (Array.isArray(raw.stills) ? raw.stills : []).filter((x) => /^[\w-]{11}$/.test(x)).slice(0, 800);
  if (isQuiet(raw.quiet)) s.quiet = { on: raw.quiet.on, from: raw.quiet.from, to: raw.quiet.to, level: raw.quiet.level };
  const place = (b) => (b && known(b.current) ? { current: b.current, group: s.groups.some((g) => g.id === b.group) ? b.group : null, cycle: b.cycle === true, scene: RULES.scene(b.scene) ? b.scene : 'any', radio: RULES.radio(b.radio) ? b.radio : 'any' } : null);
  s.before = place(raw.before);
  const h = raw.holiday || {}; s.holiday.on = h.on === true; s.holiday.before = place(h.before);
  for (const [id] of HOLIDAYS) { if (h.picks && typeof h.picks[id] === 'string' && PICK(h.picks[id])) s.holiday.picks[id] = h.picks[id]; if (h.applied === id) s.holiday.applied = id; }
  if (isLyrics(raw.lyrics)) { const l = raw.lyrics; s.lyrics = { on: l.on, place: l.place, lines: l.lines, size: l.size, clear: l.clear, tint: l.tint }; }
  s.shifts = Object.fromEntries(Object.entries(raw.shifts && typeof raw.shifts === 'object' ? raw.shifts : {}).filter(([k, v]) => /^[\w-]{1,80}$/.test(k) && k !== '__proto__' && isShift(v) && v).slice(-500));
  { const ids = new Set(); s.tvMine = (Array.isArray(raw.tvMine) ? raw.tvMine : []).filter((c) => TV.isMine(c) && !ids.has(c.id) && ids.add(c.id)).slice(0, 60).map((c) => ({ id: c.id, name: c.name, url: c.url })); }
  for (const k of ['tv', 'music']) if (raw.popAt && isBox(raw.popAt[k])) { const { x, y, width, height } = raw.popAt[k]; s.popAt[k] = { x, y, width, height }; }
  { const ids = new Set(); s.pods = (Array.isArray(raw.pods) ? raw.pods : []).filter((p) => Pod.isShow(p) && !ids.has(p.id) && ids.add(p.id)).slice(0, 300).map(Pod.show); }
  s.podAt = Object.fromEntries(Object.entries(raw.podAt && typeof raw.podAt === 'object' ? raw.podAt : {}).filter(([k, v]) => /^[\da-f]{16}$/.test(k) && num(-1, 1e6)(v)).slice(-2000)); // -1 = finished
  if (Pod.isEpisode(raw.podLast)) s.podLast = Pod.episode(raw.podLast);
  if (text(20)(raw.seenVersion)) s.seenVersion = raw.seenVersion;
  return s;
}
module.exports = { clean, RULES, PICK, isLook, isPlace, isRule, isKey, isQuiet, isLyrics, isShift, CORNERS, clock, parseTime };
