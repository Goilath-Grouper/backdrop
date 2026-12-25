'use strict';
const ID = /^[A-Za-z0-9_-]{11}$/;
// Public playlists, albums (OL) and YouTube Music's own playlists (RDCLAK). Personal mixes are left out.
const LIST = /^(PL|OL|FL|UU|RDCLAK)[\w-]+$/;
const HOSTS = /(^|\.)(youtube\.com|youtube-nocookie\.com)$/i;

/** "90", "90s", "1m30s", "1:30", "1:02:03" -> seconds, or null */
function parseTime(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().toLowerCase();
  if (!s) return null;
  if (/^\d+(\.\d+)?s?$/.test(s)) return parseFloat(s);
  if (/^\d+(:\d{1,2}){1,2}$/.test(s)) return s.split(':').reduce((a, n) => a * 60 + Number(n), 0);
  const m = s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : null;
}

/** Any normal YouTube link (or bare video ID) -> {id, start, list?} or {error}. With `list`, id is the video to begin at, or null. */
function parseLink(text) {
  const raw = String(text || '').trim();
  if (!raw) return { error: 'Paste a YouTube link first.' };
  if (ID.test(raw)) return { id: raw, start: 0 };
  let u;
  try { u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); }
  catch { return { error: "That doesn't look like a link. Copy it from YouTube's address bar or Share button." }; }
  const host = u.hostname.toLowerCase();
  const parts = u.pathname.split('/').filter(Boolean);
  let id = null;
  if (host === 'youtu.be' || host === 'www.youtu.be') id = parts[0];
  else if (HOSTS.test(host)) {
    if (['shorts', 'embed', 'live', 'v'].includes(parts[0])) id = parts[1];
    else id = u.searchParams.get('v');
  } else return { error: 'Only YouTube links work here.' };
  const browse = /^VL(.+)$/.exec((parts[0] === 'browse' && parts[1]) || ''); // YouTube Music's other playlist address
  const list = browse ? browse[1] : u.searchParams.get('list');
  // Mixes (RD...), Watch Later and Liked videos belong to a signed-in account and can't be opened from outside.
  if (list && LIST.test(list)) return { id: ID.test(id || '') ? id : null, start: 0, list };
  if (list && !id) return { error: "YouTube mixes, Watch Later and Liked videos can't be used. Use a public or unlisted playlist." };
  if (!id || !ID.test(id)) return { error: "That YouTube link doesn't point to a video." };
  return { id, start: parseTime(u.searchParams.get('t') || u.searchParams.get('start')) || 0 };
}
module.exports = { parseLink, parseTime };
