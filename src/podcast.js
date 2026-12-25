'use strict';
// Podcasts: Apple's free directory finds shows, and each show's own feed lists its episodes.
const crypto = require('crypto');
const hash = (s, n) => crypto.createHash('sha1').update(s).digest('hex').slice(0, n);
const web = (u) => { try { const x = new URL(String(u).trim()); return /^https?:$/.test(x.protocol) && x.href.length <= 2000 ? x.href : null; } catch { return null; } };
const text = (n) => (x) => typeof x === 'string' && x.length <= n;
const isShow = (s) => !!s && /^[af][\da-f]{1,20}$/.test(s.id) && text(200)(s.name) && s.name.length > 0 && text(200)(s.author) && (s.art === '' || web(s.art) === s.art) && (s.feed === '' ? /^a\d+$/.test(s.id) : web(s.feed) === s.feed);
const isEpisode = (e) => !!e && /^[\da-f]{16}$/.test(e.key) && text(300)(e.title) && text(200)(e.show) && web(e.url) === e.url && (e.art === '' || web(e.art) === e.art) && Number.isFinite(e.length) && e.length >= 0 && e.length < 1e6;
const only = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
const show = (s) => only(s, ['id', 'name', 'author', 'art', 'feed']), episode = (e) => only(e, ['key', 'title', 'show', 'url', 'art', 'length']);

const searchUrl = (q) => 'https://itunes.apple.com/search?' + new URLSearchParams({ media: 'podcast', limit: '30', term: q });
const TOP = 'https://itunes.apple.com/us/rss/toppodcasts/limit=24/json', lookupUrl = (id) => 'https://itunes.apple.com/lookup?id=' + id.slice(1);
const big = (u) => String(u || '').replace(/\/\d+x\d+bb(-\d+)?\.(png|jpg)$/, '/300x300bb.jpg');
const found = (j) => (Array.isArray(j && j.results) ? j.results : []).map((r) => ({ id: 'a' + r.collectionId, name: String(r.collectionName || '').slice(0, 200), author: String(r.artistName || '').slice(0, 200), art: web(big(r.artworkUrl100)) || '', feed: web(r.feedUrl) || '' })).filter((s) => s.feed && isShow(s));
const top = (j) => [].concat((j && j.feed && j.feed.entry) || []).map((e) => ({ id: 'a' + (((e.id || {}).attributes || {})['im:id'] || ''), name: String((e['im:name'] || {}).label || '').slice(0, 200), author: String((e['im:artist'] || {}).label || '').slice(0, 200), art: web(big((([].concat(e['im:image'] || [])).pop() || {}).label)) || '', feed: '' })).filter(isShow);

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '\u2019', lsquo: '\u2018', ldquo: '\u201c', rdquo: '\u201d', ndash: '\u2013', mdash: '\u2014', hellip: '\u2026' };
const once = (s) => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, k) => { if (k[0] !== '#') return Object.hasOwn(NAMED, k) ? NAMED[k] : all; const n = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : Number(k.slice(1)); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; });
const plain = (s) => { const c = /<!\[CDATA\[([\s\S]*?)\]\]>/.exec(s || ''); return once(once(c ? c[1] : s || '')).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim(); };
const tag = (xml, name) => { const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(xml); return m ? plain(m[1]) : ''; };
const attr = (xml, name, key) => { const m = new RegExp(`<${name}\\s[^>]*?\\b${key}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(xml); return m ? once(m[2] || m[3] || '') : ''; };
const seconds = (t) => (/^\d+(:\d{1,2}){0,2}$/.test(t) ? t.split(':').reduce((a, n) => a * 60 + Number(n), 0) : 0);
/** A feed's text -> { name, author, art, episodes } or null when it isn't a podcast feed. */
function parse(xml, feed) {
  const at = xml.search(/<item[\s>]/i), head = at < 0 ? xml : xml.slice(0, at); if (!/<(rss|channel)[\s>]/i.test(head)) return null;
  const art = web(attr(head, 'itunes:image', 'href')) || web(tag((/<image>[\s\S]*?<\/image>/i.exec(head) || [''])[0], 'url')) || '', name = tag(head.replace(/<image>[\s\S]*?<\/image>/i, ''), 'title').slice(0, 200) || 'Podcast', episodes = [], seen = new Set();
  for (let i = at; i >= 0 && episodes.length < 500;) {
    const end = xml.indexOf('</item>', i); if (end < 0) break;
    const x = xml.slice(i, end), url = web(attr(x, 'enclosure', 'url')), type = attr(x, 'enclosure', 'type'); i = xml.indexOf('<item', end);
    if (!url || /^(video|image|application\/pdf)/i.test(type)) continue;
    const key = hash(feed + '|' + (tag(x, 'guid') || url), 16); if (seen.has(key)) continue; seen.add(key);
    const when = Date.parse(tag(x, 'pubDate'));
    episodes.push({ key, title: tag(x, 'title').slice(0, 300) || 'Episode', show: name, url, art: web(attr(x, 'itunes:image', 'href')) || art, length: Math.min(999999, seconds(tag(x, 'itunes:duration'))), when: Number.isFinite(when) ? when : 0 });
  }
  return { name, author: tag(head, 'itunes:author').slice(0, 200), art, episodes: episodes.sort((a, b) => b.when - a.when) };
}
const feedId = (feed) => 'f' + hash(feed, 14);
module.exports = { web, isShow, isEpisode, show, episode, searchUrl, TOP, lookupUrl, found, top, parse, feedId };
