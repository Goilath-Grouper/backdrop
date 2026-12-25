'use strict';
// Finds timed lyrics for a song on LRCLIB (free, no account) and works out which result really is that song.
const API = 'https://lrclib.net/api/search?';
const PLACES = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'];
const DEFAULT = { on: false, place: 'bc', lines: 'few', size: 'm', clear: 50, tint: 'dark' };

/** Lower case, no accents or punctuation, so names can be compared. */
const plain = (s) => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, ' and ').replace(/['\u2019`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const NOISE = /\b(official|video|audio|lyrics?|visuali[sz]er|hd|hq|4k|1080p|720p|remaster(ed)?|mv|m\/v|explicit|clean|clip|upgrade|full song|color coded|with words|karaoke)\b/i;
const feat = (s) => s.replace(/\s+[([]?\b(feat|ft|featuring)\b\.?.*$/i, '');
/** Drops what uploaders add to a title: "(Official Video)", "[4K]", "ft. ...". */
function tidy(title) {
  let t = String(title || '').replace(/[([{\u3010]([^)\]}\u3011]*)[)\]}\u3011]/g, (all, x) => (NOISE.test(x) || /^\s*(feat|ft|featuring)\b/i.test(x) ? ' ' : all));
  t = t.split(/\s+[|\u2016]{1,2}\s+/)[0].replace(/\s+(official\s+)?(music\s+|lyrics?\s+)?(video|audio|visuali[sz]er|lyrics)(\s+(hd|hq|4k))?\s*$/i, '');
  return feat(t).replace(/\s+/g, ' ').trim();
}
/** Best guess at artist and song from a video's title and its channel. */
function guess(title, channel) {
  const t = tidy(title), who = String(channel || '').replace(/\s+-\s+Topic$/i, '').replace(/\s*VEVO$/i, '').replace(/\s+(official|music)$/i, '').trim();
  const m = /^(.+?)\s+[-\u2013\u2014]\s+(.+)$/.exec(t) || /^([^:]+):\s+(.+)$/.exec(t);
  return m ? { artist: m[1].trim(), track: m[2].replace(/^["\u201c](.*)["\u201d]$/, '$1').trim(), who, sure: true } : { artist: who, track: t.replace(/^["\u201c](.*)["\u201d]$/, '$1'), who, sure: / - Topic$|VEVO$/i.test(channel || '') };
}
const queries = (g) => (!g.track ? [] : [...(g.artist ? [new URLSearchParams({ track_name: g.track, artist_name: g.artist })] : []), new URLSearchParams({ q: `${g.artist} ${g.track}`.trim() })].map((q) => API + q));

/** "[01:02.50]text" lines, in order. One line may carry several times. */
function parse(lrc) {
  const out = []; const off = /\[offset:\s*([+-]?\d+)\s*\]/i.exec(lrc || ''), shift = off ? Number(off[1]) / 1000 : 0;
  for (const row of String(lrc || '').slice(0, 200000).split(/\r?\n/)) {
    const times = [...row.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)]; if (!times.length) continue;
    const text = row.replace(/\[[^\]]*\]/g, '').replace(/<\d+:\d+(\.\d+)?>/g, '').replace(/\s+/g, ' ').trim().slice(0, 300);
    for (const m of times) out.push({ t: Math.max(0, Number(m[1]) * 60 + Number(m[2].replace(':', '.')) - shift), text });
  }
  return out.sort((a, b) => a.t - b.t).slice(0, 2000);
}

const within = (hay, x) => !!x && (` ${hay} `.includes(` ${x} `) || (/[^\u0000-\u024f]/.test(x) && hay.includes(x)));
/** Is this result the song in the title? A wrong song's words are worse than none, so names have to match. */
function fits(r, g, title) {
  const track = plain(feat(String(r.trackName || '')).replace(/[([][^)\]]*[)\]]/g, ' ').split(/\s+-\s+/)[0]), sides = [plain(g.track), plain(g.artist)];
  const same = sides.find((s) => s && (s === track || (within(s, track) && track.length >= s.length * 0.6)));
  if (!track || !same) return false;
  const hay = plain(`${title} ${g.who}`), tight = plain(g.who).replace(/ /g, '');
  const rest = hay.replace(track, ' ').replace(/\s+/g, ' ').trim(); // so a song named after its artist still needs the artist
  return String(r.artistName || '').split(/,|&|;|\/|\bfeat\b\.?|\bft\b\.?|\band\b|\bx\b/i).concat(r.artistName).map(plain).some((a) => within(rest, a) || (a.length > 3 && tight.includes(a.replace(/ /g, ''))));
}
/** Picks the result whose length is closest, since that one's timing fits this version. */
function choose(results, g, title, duration) {
  const good = (Array.isArray(results) ? results : []).filter((r) => r && typeof r === 'object' && fits(r, g, title));
  const off = (r) => (duration && Number.isFinite(r.duration) ? Math.abs(r.duration - duration) : 0);
  const timed = good.filter((r) => typeof r.syncedLyrics === 'string' && r.syncedLyrics).sort((a, b) => off(a) - off(b));
  for (const r of timed) { const lines = parse(r.syncedLyrics); if (lines.some((l) => l.text)) return { kind: 'found', name: `${r.trackName} by ${r.artistName}`.slice(0, 200), lines, loose: off(r) > 4 }; }
  if (good.some((r) => r.instrumental)) return { kind: 'instrumental' };
  return { kind: good.length ? 'untimed' : 'none' };
}
module.exports = { PLACES, DEFAULT, guess, queries, parse, choose, tidy };
