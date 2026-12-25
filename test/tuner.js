// A pretend HDHomeRun for tests: real MPEG-2 and AC-3, sent at the speed of a broadcast.
const http = require('http'), { spawn, execFileSync } = require('child_process'), fs = require('fs');
const make = (o, args) => { if (!fs.existsSync(o)) execFileSync('ffmpeg', ['-y', '-v', 'error', ...args, o]); };
exports.start = async () => {
  fs.mkdirSync('/tmp/v', { recursive: true });
  make('/tmp/v/hd.ts', ['-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:r=60000/1001:d=12', '-f', 'lavfi', '-i', 'sine=f=440:d=12', '-vf', 'interlace,format=yuv420p', '-c:v', 'mpeg2video', '-flags', '+ildct+ilme', '-b:v', '14M', '-maxrate', '18M', '-bufsize', '9M', '-g', '15', '-c:a', 'ac3', '-ac', '6', '-b:a', '384k', '-f', 'mpegts']);
  make('/tmp/v/sd.ts', ['-f', 'lavfi', '-i', 'testsrc2=s=704x480:r=30000/1001:d=12', '-f', 'lavfi', '-i', 'sine=f=300:d=12', '-vf', 'setsar=40/33,format=yuv420p', '-c:v', 'mpeg2video', '-aspect', '16:9', '-b:v', '3M', '-c:a', 'ac3', '-ac', '2', '-f', 'mpegts']);
  const box = { opened: [], live: 0, names: [['7.1', 'WXYZ-HD'], ['20.1', 'WMYD'], ['2.1', 'WJBK'], ['9.9', 'WEAK'], ['5.5', 'BUSY']], scanning: 0 };
  const s = box.server = http.createServer((q, r) => {
    const base = 'http://' + q.headers.host, m = /^\/auto\/v([\d.]+)$/.exec(q.url), json = (o) => r.end(JSON.stringify(o));
    if (q.url === '/discover.json') return json({ DeviceID: '10ABCDEF', FriendlyName: 'HDHomeRun FLEX DUO', TunerCount: 2, BaseURL: base });
    if (q.url === '/lineup.json') return json([...box.names.map(([n, g]) => ({ GuideNumber: n, GuideName: g, VideoCodec: 'MPEG2', AudioCodec: 'AC3', HD: 1, URL: `${base}/auto/v${n}` })), { GuideNumber: '107.1', GuideName: 'NEXTGEN', ATSC3: 1, URL: `${base}/auto/v107.1` }]);
    if (q.url.startsWith('/lineup.post') && q.method === 'POST') { box.scanning = 3; return r.end(); }
    if (q.url === '/lineup_status.json') { if (box.scanning && !--box.scanning) box.names.push(['56.1', 'WTVS']); return json(box.scanning ? { ScanInProgress: 1, Progress: 60, Found: 4 } : { ScanInProgress: 0, ScanPossible: 1 }); }
    if (!m) { r.writeHead(404); return r.end(); } box.opened.push(m[1]);
    if (m[1] === '9.9') { r.writeHead(503, { 'X-HDHomeRun-Error': '807 No Video Data' }); return r.end(); } if (m[1] === '5.5') { r.writeHead(503, { 'X-HDHomeRun-Error': '805 All Tuners In Use' }); return r.end(); }
    box.live++; const f = spawn('ffmpeg', ['-v', 'quiet', '-re', '-stream_loop', '-1', '-i', m[1] === '20.1' ? '/tmp/v/sd.ts' : '/tmp/v/hd.ts', '-c', 'copy', '-map', '0', '-f', 'mpegts', 'pipe:1']);
    r.writeHead(200, { 'content-type': 'video/mpeg' }); f.stdout.pipe(r); f.stdin.on('error', () => {}); r.on('close', () => { box.live--; f.kill('SIGKILL'); });
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); box.host = '127.0.0.1:' + s.address().port; return box;
};
