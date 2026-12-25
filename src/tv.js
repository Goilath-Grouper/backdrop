'use strict';
// Live TV: the networks' own free streams. Nothing here is copied or re-sent, each channel opens from the station that runs it.
const CBS = (city) => `https://www.cbsnews.com/${city}/live/`, FOX = (id) => `https://www.fox2detroit.com/live?id=${id}`; // every FOX station plays on this one page
const NEWS = [
  ['abc', 'ABC News Live', 'https://www.youtube.com/@ABCNews/live'], ['cbs', 'CBS News 24/7', 'https://www.cbsnews.com/live/'], ['nbc', 'NBC News NOW', 'https://www.youtube.com/@NBCNews/live'],
  ['livenow', 'LiveNOW from FOX', FOX('LNFX')], ['foxweather', 'FOX Weather', FOX('FOXWEATHER')], ['foxsoul', 'FOX Soul', FOX('FOXSOUL')],
  ['sky', 'Sky News', 'https://www.youtube.com/@SkyNews/live'], ['france24', 'France 24 English', 'https://www.youtube.com/@France24_en/live'], ['aje', 'Al Jazeera English', 'https://www.youtube.com/@aljazeeraenglish/live'],
];
const SITES = [
  ['zeam', 'Zeam', 'https://zeam.com/', 'Hundreds of local stations. Finds yours by itself.'],
  ['buzzfeedtv', 'BuzzFeed TV', 'https://buzzfeedtv.com/channels', 'Shows, movies and local news. Used to be Local Now.'],
  ['newson', 'NewsON', 'https://www.newson.us/', 'Live newscasts from 285 stations.'],
  ['pluto', 'Pluto TV', 'https://pluto.tv/us/live-tv', 'Opens in your browser, because it needs copy protection Backdrop doesn\'t have.', true],
];
// city: [name, CBS page, FOX station]
const CITIES = {
  atlanta: ['Atlanta', '', 'WAGA'], austin: ['Austin', '', 'KTBC'], baltimore: ['Baltimore', 'baltimore'], boston: ['Boston', 'boston'], chicago: ['Chicago', 'chicago', 'WFLD'], dallas: ['Dallas', 'texas', 'KDFW'],
  denver: ['Denver', 'colorado'], detroit: ['Detroit', 'detroit', 'WJBK'], houston: ['Houston', '', 'KRIV'], losangeles: ['Los Angeles', 'losangeles', 'KTTV'], miami: ['Miami', 'miami'], milwaukee: ['Milwaukee', '', 'WITI'],
  minneapolis: ['Minneapolis', 'minnesota', 'KMSP'], newyork: ['New York', 'newyork', 'WNYW'], orlando: ['Orlando', '', 'WOFL'], philadelphia: ['Philadelphia', 'philadelphia', 'WTXF'], phoenix: ['Phoenix', '', 'KSAZ'],
  pittsburgh: ['Pittsburgh', 'pittsburgh'], sacramento: ['Sacramento', 'sacramento'], sanfrancisco: ['San Francisco', 'sanfrancisco', 'KTVU'], seattle: ['Seattle', '', 'KCPQ'], tampa: ['Tampa', '', 'WTVT'], washington: ['Washington, DC', '', 'WTTG'],
};
// Stations with a live page of their own, beyond CBS and FOX
const MORE = {
  detroit: [['wxyz', 'Channel 7 Detroit (WXYZ)', 'https://www.wxyz.com/live'], ['tv20', 'TV20 Detroit (The Spot)', 'https://www.wxyz.com/live2', 'Newscasts and live events. Its shows and Pistons games only air on antenna, cable, DIRECTV and Fubo.']],
};
const local = (city) => { const c = Object.hasOwn(CITIES, city) ? CITIES[city] : null; return !c ? [] : [...(c[1] ? [[`cbs-${c[1]}`, `CBS News ${c[0]}`, CBS(c[1])]] : []), ...(c[2] ? [[`fox-${c[2]}`, `FOX ${c[0]}`, FOX(c[2])]] : []), ...(MORE[city] || [])]; };
/** Every channel the tab shows, as {id, name, url}. */
function find(id, city, mine) {
  const c = [...NEWS, ...SITES, ...local(city)].find((x) => x[0] === id);
  return c ? { id, name: c[1], url: c[2], outside: c[4] === true } : (mine || []).find((x) => x.id === id) || null;
}
/** A link someone typed -> a tidy web address, or null. */
function address(text) {
  const raw = String(text || '').trim(); if (!raw || raw.length > 800) return null;
  let u; try { u = new URL(/^[a-z][\w+.-]*:\/\//i.test(raw) ? raw : 'https://' + raw); } catch { return null; }
  return /^https?:$/.test(u.protocol) && !u.username && !u.password && /\./.test(u.hostname) ? u.href : null;
}
/** What a link is: a YouTube channel (whatever it's showing now), one YouTube video, or a web page. */
function kind(url) {
  let u; try { u = new URL(url); } catch { return { page: url }; }
  if (!/^((www|m)\.)?youtube\.com$/.test(u.hostname) && u.hostname !== 'youtu.be') return { page: url };
  const p = u.pathname.split('/').filter(Boolean), id = u.hostname === 'youtu.be' ? p[0] : p[0] === 'live' ? p[1] : p[0] === 'watch' ? u.searchParams.get('v') : null;
  if (/^[\w-]{11}$/.test(id || '')) return { video: id };
  const at = /^@[\w.-]+$/.test(p[0] || '') ? p[0] : ['channel', 'c', 'user'].includes(p[0]) && /^[\w.-]+$/.test(p[1] || '') ? `${p[0]}/${p[1]}` : null;
  return at ? { live: `https://www.youtube.com/${at}/live` } : { page: url };
}
/** The video a channel's /live page points at, if it's on air. */
const liveId = (html) => { const m = /<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/.exec(html); return m && /"isLive(Now)?":true/.test(html) ? m[1] : null; };
const isMine = (c) => !!c && /^m\w{1,20}$/.test(c.id) && typeof c.name === 'string' && c.name.length > 0 && c.name.length <= 40 && address(c.url) === c.url;
module.exports = { NEWS, SITES, CITIES, local, find, address, kind, liveId, isMine };
