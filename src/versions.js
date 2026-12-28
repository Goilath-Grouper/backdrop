'use strict';
// Finds a moving version of a song that only has a still picture: the official video first, then a lyric video or visualizer.

/** YouTube's own labels for uploads that are just the sound and a cover. */
const audioOnly = (title, by) => / - Topic$/i.test(by || '') || /[([]\s*(official\s+)?(hq\s+)?audio\s*[)\]]|\bofficial audio\b/i.test(title || '');

/** The videos listed on a YouTube search results page. */
function results(html) {
  const m = /ytInitialData\s*=\s*(\{.*?\});\s*<\/script>/s.exec(html); if (!m) return [];
  let data; try { data = JSON.parse(m[1]); } catch { return []; }
  const out = [], text = (t) => (t && (t.simpleText || (t.runs || []).map((r) => r.text).join(''))) || '';
  (function walk(x) {
    if (!x || typeof x !== 'object' || out.length >= 20) return;
    const v = x.videoRenderer;
    if (v && /^[\w-]{11}$/.test(v.videoId)) out.push({ id: v.videoId, title: text(v.title), by: text(v.ownerText), secs: text(v.lengthText).split(':').reduce((a, n) => a * 60 + Number(n), 0) || 0 });
    else Object.values(x).forEach(walk);
  })(data);
  return out;
}

const plain = (s) => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’]/g, '');
const words = (s) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** The song's own name and its artist, without the labels around them. */
function song(title, by) {
  let artist = String(by || '').replace(/ - Topic$/i, '').replace(/VEVO$|\s+official$/i, '').trim();
  let name = String(title || '').replace(/[([][^)\]]*[)\]]/g, ' ').replace(/\bofficial\b.*$/i, ' ').trim();
  const split = name.split(/\s[-–—|]\s/);
  if (split.length > 1) { artist = split[0]; name = split.slice(1).join(' '); } // "Artist - Song"
  return { name, artist };
}
const query = (title, by) => { const s = song(title, by); return `${s.artist} ${s.name} official video`.trim(); };

const OTHER = /\b(cover|reaction|karaoke|instrumental|tutorial|lesson|remix|live|sped up|slowed|nightcore|hour|loop|teaser|trailer|behind the scenes|8d)\b/g;
/** The best moving version among search results, or null if none is clearly the same song. */
function best(now, list, bad = []) {
  const s = song(now.title, now.by), name = words(s.name), artist = words(s.artist).join('');
  if (!name.length || !artist) return null;
  const had = new Set(plain(now.title).match(OTHER) || []);
  let top = null, high = 0;
  for (const r of list) {
    if (r.id === now.id || bad.includes(r.id) || audioOnly(r.title, r.by)) continue;
    const t = plain(r.title), have = new Set(words(r.title));
    if (!name.every((w) => have.has(w))) continue;
    const theirs = words(r.by).join('').includes(artist);
    if (!theirs && !words(r.title).join('').includes(artist)) continue;
    if ((t.match(OTHER) || []).some((w) => !had.has(w))) continue;
    if (now.secs && r.secs && Math.abs(r.secs - now.secs) > 100) continue;
    const kind = /official (music |hd |4k )?video/.test(t) ? 6 : /music video/.test(t) ? 4 : /lyric|visuali[sz]er/.test(t) ? 2 : 0;
    const score = kind + (theirs ? 1 : 0);
    if (score > high) { top = r.id; high = score; }
  }
  return top;
}
module.exports = { audioOnly, results, song, query, best };
