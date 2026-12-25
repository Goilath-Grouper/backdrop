'use strict';
// Real antenna channels, from an HDHomeRun tuner box on the home network. The box sends MPEG-2 video, which the
// app's player can't show, so a bundled copy of ffmpeg turns it into H.264 while you watch.
const dgram = require('dgram'), http = require('http'), os = require('os'), zlib = require('zlib'), { spawn } = require('child_process');
const HOST = /^(?:(?:10|127)(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|169\.254(?:\.\d{1,3}){2}|hdhomerun(?:-[\da-f]{8})?\.local)(?::\d{1,5})?$/i; // home networks only
const isHost = (h) => typeof h === 'string' && HOST.test(h);
/** What someone typed ("http://192.168.1.50/") -> "192.168.1.50", or null. */
const tidyHost = (t) => { const h = String(t || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, ''); return isHost(h) ? h : null; };

function get(url, ms = 4000, method = 'GET') {
  return new Promise((ok, bad) => {
    const q = http.request(url, { method, timeout: ms, headers: method === 'POST' ? { 'content-length': 0 } : {} }, (r) => {
      let s = ''; r.setEncoding('utf8'); r.on('data', (d) => { s += d; if (s.length > 4e6) q.destroy(new Error('too long')); });
      r.on('end', () => (r.statusCode === 200 ? ok(s) : bad(new Error(String(r.statusCode))))); r.on('error', bad);
    });
    q.on('timeout', () => q.destroy(new Error('timeout'))); q.on('error', bad); q.end();
  });
}
/** The question every tuner answers: "any tuners here?" */
function question() {
  const b = Buffer.from([0, 2, 0, 12, 1, 4, 0, 0, 0, 1, 2, 4, 255, 255, 255, 255]), crc = Buffer.alloc(4);
  crc.writeUInt32LE(zlib.crc32(b)); return Buffer.concat([b, crc]);
}
function broadcasts() {
  const all = new Set(['255.255.255.255']);
  for (const list of Object.values(os.networkInterfaces())) for (const a of list) if (a.family === 'IPv4' && !a.internal) { const m = a.netmask.split('.').map(Number); all.add(a.address.split('.').map((x, i) => (Number(x) | (~m[i] & 255))).join('.')); }
  return [...all];
}
function shout(ms = 1500) {
  return new Promise((ok) => {
    const found = new Set(), s = dgram.createSocket('udp4'); let over = false; const done = () => { if (over) return; over = true; try { s.close(); } catch { /* already closed */ } ok([...found]); };
    s.on('error', done); s.on('message', (m, from) => { if (m.length > 4 && m.readUInt16BE(0) === 3 && isHost(from.address)) found.add(from.address); });
    s.bind(0, () => { try { s.setBroadcast(true); } catch { /* sent directly instead */ } const ask = () => broadcasts().forEach((a) => { if (!over) s.send(question(), 65001, a, () => {}); }); ask(); setTimeout(ask, 500); });
    setTimeout(done, ms);
  });
}
/** Is there a tuner at this address? -> { host, name, tuners } or null */
async function meet(host) {
  try {
    const d = JSON.parse(await get(`http://${host}/discover.json`)); if (!/^[\da-f]{8}$/i.test(d.DeviceID)) return null;
    const base = tidyHost(d.BaseURL); // hdhomerun.local -> its real address
    return { host: /\.local/i.test(host) && base ? base : host, name: String(d.FriendlyName || 'HDHomeRun').slice(0, 60), tuners: Number(d.TunerCount) || 0 };
  } catch { return null; }
}
async function find(saved) {
  if (saved) { const t = await meet(saved); if (t) return t; }
  for (const h of await shout()) { const t = await meet(h); if (t) return t; }
  return meet('hdhomerun.local');
}
/** The tuner's channel list -> [{ num, name, url }]. NextGen (ATSC 3.0) and locked copies are left out; the regular ones stay. */
function channels(json, host) {
  const at = host.replace(/:\d+$/, ''), seen = new Set(), out = [];
  for (const c of Array.isArray(json) ? json : []) {
    let u; try { u = new URL(c.URL); } catch { continue; }
    const num = String(c.GuideNumber || ''); if (c.DRM || c.ATSC3 || u.protocol !== 'http:' || u.hostname !== at || !/^\d{1,4}(\.\d{1,4})?$/.test(num) || seen.has(num)) continue;
    seen.add(num); out.push({ num, name: String(c.GuideName || '').trim().slice(0, 40), url: u.href });
  }
  const key = (n) => n.split('.').map(Number); return out.sort((a, b) => { const [x, y = 0] = key(a.num), [p, q = 0] = key(b.num); return x - p || y - q; });
}
const lineup = async (host) => channels(JSON.parse(await get(`http://${host}/lineup.json`, 8000)), host);
const scan = (host, go = true) => get(`http://${host}/lineup.post?scan=${go ? 'start&source=Antenna' : 'abort'}`, 8000, 'POST');
const progress = async (host) => { const j = JSON.parse(await get(`http://${host}/lineup_status.json`, 8000)); return { busy: !!j.ScanInProgress, percent: Math.max(0, Math.min(100, Number(j.Progress) || 0)), found: Number(j.Found) || 0 }; };

const WHY = { 801: "The tuner doesn't know this channel. Scan for channels again.", 803: 'The tuner is busy scanning for channels.', 804: 'The tuner is in use.', 805: 'Every tuner in the box is in use. Stop watching or recording somewhere else first.', 806: "The tuner couldn't tune this channel.", 807: 'No signal on this channel. Try moving the antenna.', 811: 'This channel is copy protected.' };
/** Makes interlaced pictures smooth, and keeps the size within what's asked. */
const picture = (full) => { const h = full ? 1080 : 720, k = `min(1\\,${h}/ih)`; return `bwdif=mode=send_field:deint=interlaced,scale=w='trunc(iw*if(gt(sar\\,0)\\,sar\\,1)*${k}/2)*2':h='trunc(ih*${k}/2)*2',setsar=1`; };
const recipe = (full) => ['-hide_banner', '-loglevel', 'error', '-fflags', '+genpts+discardcorrupt', '-analyzeduration', '3000000', '-probesize', '10000000', '-f', 'mpegts', '-i', 'pipe:0', '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn',
  '-vf', picture(full), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-maxrate', full ? '14M' : '8M', '-bufsize', full ? '14M' : '8M', '-pix_fmt', 'yuv420p', '-g', '60', '-af', 'aresample=async=1000', '-c:a', 'aac', '-ac', '2', '-ar', '48000', '-b:a', '160k',
  '-max_muxing_queue_size', '2048', '-f', 'mp4', '-movflags', '+frag_keyframe+empty_moov+default_base_moof', '-frag_duration', '500000', 'pipe:1'];

const running = new Set();
/** Sends one channel to the player as it arrives. say(text) reports what went wrong. */
function watch(url, res, { ffmpeg, full, say }) {
  let ff = null, over = false, started = false;
  const stop = (why) => {
    if (over) return; over = true; running.delete(stop); if (why) say(why);
    q.destroy(); if (ff) { ff.stdin.destroy(); ff.kill(); } if (!started) { try { res.writeHead(503); } catch { /* gone */ } } res.end();
  };
  const q = http.get(url, { timeout: 15000 }, (r) => {
    if (r.statusCode !== 200) { r.resume(); return stop(WHY[parseInt(r.headers['x-hdhomerun-error'], 10)] || (r.statusCode === 503 ? 'The tuner is busy or has no signal on this channel.' : "The tuner couldn't open this channel.")); }
    ff = spawn(ffmpeg, recipe(full), { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let last = ''; ff.stderr.on('data', (d) => { last = (last + d).slice(-400); });
    ff.on('error', () => stop("Backdrop's video converter didn't start. Your antivirus may have blocked ffmpeg.exe. Reinstalling Backdrop puts it back."));
    ff.stdin.on('error', () => {}); r.on('error', () => stop('The tuner stopped answering.')); r.pipe(ff.stdin);
    ff.stdout.on('data', (d) => { if (!started) { started = true; say(''); res.writeHead(200, { 'content-type': 'video/mp4', 'cache-control': 'no-store' }); } if (!res.write(d)) { ff.stdout.pause(); res.once('drain', () => ff.stdout.resume()); } });
    ff.on('close', () => stop(started ? 'The signal dropped out.' : 'No picture on this channel right now. The signal may be too weak.'));
  });
  q.on('timeout', () => stop('No signal from the tuner on this channel.')); q.on('error', () => stop("Can't reach the tuner. Check that it's plugged in."));
  res.on('close', () => stop()); running.add(stop);
}
const stopAll = () => [...running].forEach((f) => f());
module.exports = { isHost, tidyHost, question, find, meet, channels, lineup, scan, progress, recipe, watch, stopAll, running };
