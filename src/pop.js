const $ = (id) => document.getElementById(id), tv = location.hash === '#tv', call = (...a) => app.call(...a);
for (const k of tv ? ['mute'] : ['prev', 'pause', 'next', 'volume']) $(k).hidden = false;
app.onState((s) => {
  for (const [k, c] of Object.entries(Theme.colors(s.theme))) document.documentElement.style.setProperty('--' + k, c);
  const m = s.musicNow, v = m.video;
  $('name').textContent = tv ? (s.tvNow ? s.tvNow.name : '') : (m.now && m.now.title) || (v && v.title) || 'Music'; $('name').title = $('name').textContent;
  $('top').checked = s.popTop; $('wait').textContent = tv && s.tvNow ? s.tvNow.error || (s.tvNow.loading ? 'Opening the channel...' : '') : '';
  $('mute').textContent = s.tvNow && s.tvNow.muted ? 'Unmute' : 'Mute';
  $('pause').textContent = s.userPaused ? 'Resume' : 'Pause'; $('next').disabled = !m.canNext; $('prev').disabled = !m.canPrev;
  if (document.activeElement !== $('volume')) $('volume').value = s.volume;
});
$('pause').onclick = () => call('pause'); $('prev').onclick = () => call('musicPrev'); $('next').onclick = () => call('musicNext'); $('mute').onclick = () => call('tvMute');
$('volume').oninput = () => call('set', 'volume', +$('volume').value); $('volume').onchange = () => $('volume').blur();
$('top').onchange = () => call('set', 'popTop', $('top').checked); $('back').onclick = () => call('popIn', tv ? 'tv' : 'music');
call('state');
