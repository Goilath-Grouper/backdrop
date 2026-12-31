'use strict';
// The music editor tab. The tools themselves are in edit.js.
(() => {
  const RATE = 44100, MOST = 15 * 60 * RATE, box = $('wave'), pen = box.getContext('2d');
  let ch = null, undo = [], mark = [0, 0], audio = null, source = null, playing = null, busy = false, voicesAsked = false;
  const say = (t) => { $('edmsg').textContent = t; };
  const context = () => audio || (audio = new AudioContext({ sampleRate: RATE }));
  const marked = () => mark[1] - mark[0] > RATE / 50;
  const time = (n) => `${Math.floor(n / RATE / 60)}:${(n / RATE % 60).toFixed(1).padStart(4, '0')}`;
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  let peaks = null;
  function measure() {
    peaks = new Float32Array(box.width); const step = ch[0].length / box.width;
    for (let x = 0; x < box.width; x++) { let p = 0; for (let i = Math.floor(x * step), e = Math.min(ch[0].length, Math.ceil((x + 1) * step)), skip = Math.max(1, Math.floor(step / 200)); i < e; i += skip) p = Math.max(p, Math.abs(ch[0][i])); peaks[x] = p; }
  }
  function draw() {
    if (!ch) return;
    const w = box.width, h = box.height, x = (n) => n / ch[0].length * w;
    pen.clearRect(0, 0, w, h);
    if (marked()) { pen.globalAlpha = 0.3; pen.fillStyle = css('--go'); pen.fillRect(x(mark[0]), 0, x(mark[1]) - x(mark[0]), h); pen.globalAlpha = 1; }
    pen.fillStyle = css('--go'); for (let i = 0; i < w; i++) { const p = Math.max(1, peaks[i] * h); pen.fillRect(i, (h - p) / 2, 1, p); }
    if (playing) { const at = playing.from + (context().currentTime - playing.at) * RATE; pen.fillStyle = css('--text'); pen.fillRect(x(at), 0, 3, h); requestAnimationFrame(draw); }
    $('edinfo').textContent = `${time(ch[0].length)} long` + (marked() ? `. Marked ${time(mark[0])} to ${time(mark[1])}` : '');
    $('edundo').disabled = !undo.length;
  }
  function stop() { if (!source) return; const s = source; source = playing = null; s.onended = null; s.stop(); $('edplay').textContent = 'Play'; call('editPlaying', false); draw(); }
  function play() {
    if (source) return stop();
    if (!ch) return;
    const c = context(), b = c.createBuffer(ch.length, ch[0].length, RATE); ch.forEach((d, i) => b.copyToChannel(d, i));
    source = c.createBufferSource(); source.buffer = b; source.connect(c.destination); c.resume();
    const from = marked() ? mark[0] : 0, to = marked() ? mark[1] : ch[0].length;
    source.onended = stop; source.start(0, from / RATE, (to - from) / RATE); playing = { from, at: c.currentTime }; $('edplay').textContent = 'Stop'; call('editPlaying', true); draw();
  }
  /** Every change can be undone. Old copies are dropped once they add up to about 300 MB. */
  function change(next) {
    if (!next || next[0].length > MOST) return say('That would make the song longer than 15 minutes.');
    if (next[0].length < RATE / 10) return say('That would leave almost nothing.');
    stop(); undo.push(ch); let held = 0; for (let i = undo.length - 1; i >= 0; i--) { held += undo[i].length * undo[i][0].length * 4; if (held > 3e8 && i < undo.length - 1) { undo.splice(0, i + 1); break; } }
    const resized = next[0].length !== ch[0].length; ch = next; if (resized) mark = [0, 0]; measure(); say(''); draw();
  }
  const decode = async (bytes) => { const b = await context().decodeAudioData(bytes.slice().buffer); return Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i).slice()); };
  async function open(id) {
    if (busy) return; busy = true; say('Opening...');
    try {
      const r = await call('editOpen', id);
      if (!r.bytes) return say(r.error || '');
      let next; try { next = await decode(r.bytes); } catch { return say("That file couldn't be read as sound."); }
      if (next[0].length > MOST) return say('Songs up to 15 minutes can be edited.');
      stop(); ch = next; undo = []; mark = [0, 0]; $('edname').value = r.name + ' edit'; $('edbody').hidden = false; measure(); say(''); draw();
    } finally { busy = false; $('edsongs').value = ''; }
  }
  async function voices() {
    if (voicesAsked) return; voicesAsked = true;
    const { voices: list = [] } = await call('voices');
    for (const id of ['genvoice', 'edvoice']) $(id).replaceChildren(...[['', 'Windows default'], ...list.map((v) => [v, v.replace(/^Microsoft /, '').replace(/ Desktop$/, '')])].map(([v, t]) => new Option(t, v)));
  }
  function songs() {
    const mine = (state ? state.videos : []).filter((v) => v.audio);
    $('edsongs').replaceChildren(new Option(mine.length ? 'Choose a song' : 'No songs yet', ''), ...mine.map((v) => new Option(v.title, v.id)));
  }
  const show = () => { songs(); voices(); draw(); };
  $('tab-editp').addEventListener('click', show); $('tab-soundp').addEventListener('click', voices);
  $('edsongs').onfocus = () => { if ($('edsongs').options.length < 2) songs(); };
  $('edopen').onclick = () => open(); $('edsongs').onchange = () => { if ($('edsongs').value) open($('edsongs').value); };
  $('genedit').onclick = () => { showTab('editp'); show(); open($('genedit').dataset.id); };
  const at = (e) => { const r = box.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * ch[0].length); };
  box.onpointerdown = (e) => { if (!ch) return; stop(); box.setPointerCapture(e.pointerId); const a = at(e); mark = [a, a]; box.onpointermove = (m) => { const b = at(m); mark = [Math.min(a, b), Math.max(a, b)]; draw(); }; draw(); };
  box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; draw(); };
  $('edplay').onclick = play;
  $('edundo').onclick = () => { if (!undo.length) return; stop(); ch = undo.pop(); mark = [0, 0]; measure(); say(''); draw(); };
  $('edall').onclick = () => { stop(); mark = [0, 0]; draw(); };
  for (const b of document.querySelectorAll('#editp [data-op]')) b.onclick = () => {
    const op = b.dataset.op; if ((op === 'keep' || op === 'cut') && !marked()) return say('Drag across the wave to mark a part first.');
    change(Edit[op](ch, marked() ? mark[0] : 0, marked() ? mark[1] : ch[0].length, RATE));
  };
  $('edfast').onclick = () => change(Edit.speed(ch, 1.1)); $('edslow').onclick = () => change(Edit.speed(ch, 1 / 1.1));
  $('edsay').onclick = async () => {
    $('edsay').disabled = true; say('Making the voice...'); const was = ch, start = mark[0];
    try {
      const r = await call('editVoice', $('edwords').value, $('edvoice').value);
      if (!r.bytes) return say(r.error);
      let v; try { v = await decode(r.bytes); } catch { return say("Windows couldn't make that voice."); }
      if (ch !== was) return say('The song changed while the voice was being made. Try again.');
      change(Edit.over(ch, v[0], RATE, RATE, start));
    } finally { $('edsay').disabled = false; }
  };
  const save = async (andPlay) => {
    if (!ch) return; stop(); $('edsave').disabled = $('edsaveplay').disabled = true; say('Saving...');
    try { const r = await call('editSave', $('edname').value, Edit.wav(ch, RATE), andPlay); say(r.error || `Saved "${r.saved}" in your Music folder, under Backdrop.`); songs(); } finally { $('edsave').disabled = $('edsaveplay').disabled = false; }
  };
  $('edsave').onclick = () => save(false); $('edsaveplay').onclick = () => save(true);
  $('genwrite').onclick = async () => {
    $('genwrite').disabled = true; $('genmsg').textContent = 'Asking LM Studio...';
    try { const r = await call('writeWords', $('gentext').value); if (r.words) $('genwords').value = r.words; $('genmsg').textContent = r.error || ''; } finally { $('genwrite').disabled = false; }
  };
  app.onClosing(stop);
})();
