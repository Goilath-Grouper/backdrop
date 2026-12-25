'use strict';
// A tiny web server for this PC only. It serves the wallpaper page (YouTube's player refuses pages opened
// from a file) and your own video files. File addresses hold a random key that changes every run.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const TYPES = { '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.ogv': 'video/ogg', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.opus': 'audio/ogg' };
const EXTENSIONS = ['mp4', 'm4v', 'webm', 'mov', 'mkv', 'ogv'];
const AUDIO = ['mp3', 'm4a', 'aac', 'flac', 'wav', 'ogg', 'opus'];
const key = crypto.randomBytes(18).toString('hex');

function sendFile(q, r, file, type) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { r.writeHead(404); return r.end(); }
    const head = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'no-store', 'access-control-allow-origin': '*' };
    let from = 0, to = st.size - 1, code = 200;
    const m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || '');
    if (m && (m[1] || m[2])) {
      from = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2]));
      if (m[1] && m[2]) to = Math.min(to, Number(m[2]));
      if (from > to) { r.writeHead(416, { 'content-range': `bytes */${st.size}` }); return r.end(); }
      code = 206; head['content-range'] = `bytes ${from}-${to}/${st.size}`;
    }
    head['content-length'] = Math.max(0, to - from + 1);
    r.writeHead(code, head);
    if (q.method === 'HEAD' || !st.size) return r.end();
    const s = fs.createReadStream(file, { start: from, end: to });
    s.on('error', () => r.destroy()); r.on('close', () => s.destroy());
    s.pipe(r);
  });
}

/** find(id) -> path of a saved video file; thumbs = folder with its small pictures. Resolves to the port. */
function serve({ page, tv, antenna, find, thumbs }) {
  return new Promise((ok, bad) => {
    const s = http.createServer((q, r) => {
      const no = () => { r.writeHead(404); r.end(); };
      if (!/^(localhost|127\.0\.0\.1):\d+$/.test(q.headers.host || '')) return no();
      if (q.url === '/') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return r.end(page); }
      if (/^\/tv\?v=[\w-]{11}$/.test(q.url)) { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return r.end(tv); }
      if (q.url.startsWith(`/${key}/ant/`)) return antenna(q.url.slice(key.length + 6).split('?')[0], r) || no();
      const m = /^\/([0-9a-f]+)\/([ft])\/(file-[0-9a-f]{16})$/.exec(q.url.split('?')[0]);
      if (!m || m[1] !== key) return no();
      if (m[2] === 't') return sendFile(q, r, path.join(thumbs, m[3] + '.jpg'), 'image/jpeg');
      const file = find(m[3]); if (!file) return no();
      sendFile(q, r, file, TYPES[path.extname(file).toLowerCase()] || 'video/mp4');
    });
    s.on('error', bad);
    s.listen(0, '127.0.0.1', () => ok(s.address().port));
  });
}
const idFor = (file) => 'file-' + crypto.createHash('sha1').update(process.platform === 'win32' ? file.toLowerCase() : file).digest('hex').slice(0, 16);
module.exports = { serve, key, idFor, EXTENSIONS, AUDIO };
