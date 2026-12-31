const $ = (id) => document.getElementById(id);
const WHY = { user: 'Paused', covered: 'Paused during your game', locked: 'Paused', rest: 'Resting', saver: 'Paused to save power' };
let state = null, painted = '';
async function call(...a) { const r = await app.call(...a); if (r && r.state) render(r.state); }
function render(s) {
  state = s;
  const key = JSON.stringify(s.theme); if (key !== painted) { painted = key; for (const [k, c] of Object.entries(Theme.colors(s.theme))) document.documentElement.style.setProperty('--' + k, c); }
  const music = s.musicOn, d = music ? s.musicNow : s, v = music ? s.musicNow.video : s.videos.find((x) => x.id === s.current) || s.wall;
  $('name').textContent = v ? (d.now && d.now.title) || v.title || 'Playing' : 'Nothing playing yet';
  $('sub').textContent = !v ? '' : !music && !s.on ? 'Wallpaper is off' : s.quietNow && s.sound ? 'Quiet hours' : d.status.kind === 'paused' ? WHY[d.status.why] : d.status.text ? "Couldn't play" : music ? 'Playing as music' : d.status.kind === 'loading' ? 'Loading...' : 'On your desktop';
  const id = v && !v.file && ((d.now && d.now.id) || (v.list ? v.cover : v.id)), src = id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : v && v.thumb > 0 ? `${s.media}/t/${v.id}?${v.thumb}` : '';
  $('pic').hidden = !src; if (src && $('pic').getAttribute('src') !== src) $('pic').src = src;
  const live = s.on || music;
  $('pause').textContent = !live ? 'Turn on' : s.userPaused ? 'Resume' : 'Pause'; $('pause').disabled = !v; $('next').disabled = !d.canNext; $('prev').disabled = !d.canPrev;
  $('heart').disabled = !v || !live; $('heart').setAttribute('aria-pressed', d.fav);
  $('sound').checked = s.sound; if (document.activeElement !== $('volume')) $('volume').value = s.volume;
}
$('pause').onclick = () => call(state.on || state.musicOn ? 'pause' : 'on');
$('prev').onclick = () => call(state.musicOn ? 'musicPrev' : 'prev');
$('next').onclick = () => call(state.musicOn ? 'musicNext' : 'next');
$('song').onclick = () => call('random'); $('scene').onclick = () => call('randomScene');
$('heart').onclick = () => call('fav', state.musicOn ? 'music' : 'main');
$('sound').onchange = () => call('set', 'sound', $('sound').checked);
$('volume').oninput = () => call('set', 'volume', Number($('volume').value));
$('open').onclick = () => call('openMain');
$('pic').onerror = () => { $('pic').hidden = true; };
addEventListener('keydown', (e) => { if (e.key === 'Escape') call('hideMini'); });
app.onState(render); call('state');
