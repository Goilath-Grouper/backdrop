const $ = (id) => document.getElementById(id);
const thumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const clock = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const TEXT = { loading: 'Loading...', playing: 'Playing on your desktop', idle: 'Off' };
const WHY = { user: 'Paused', covered: 'Paused while another app fills the screen', locked: 'Paused while the PC is locked', rest: 'Resting while a window covers the screen', saver: 'Paused to save power' };
const pict = (v) => (v.radio ? '' : v.file ? (v.thumb > 0 ? `${state.media}/t/${v.id}?${v.thumb}` : '') : v.list ? v.cover && thumb(v.cover) : thumb(v.id));
const nameOf = (v) => v.title || (v.audio ? 'Song' : v.file ? 'Video file' : v.list ? 'YouTube playlist' : 'YouTube video');
let shown = 'walls'; // 'music' in the group row is a filter of this window only
let onlyMusic = false, groupFor = null;
let state = null, gridKey = '';

async function call(...a) { const r = await app.call(...a); if (r && r.state) render(r.state); return r || {}; }
const setVal = (el, v) => { if (document.activeElement !== el) el.value = v; };

function render(s) {
  state = s;
  if (s.browsing !== !$('bar2').hidden) { // the same search box moves between the main screen and the search bar
    $('bar2').hidden = !s.browsing; $('add').hidden = s.browsing; $('nav').hidden = s.browsing; showTab();
    if (s.browsing) $('slot').append($('find')); else $('add').after($('find'));
    $('find').hidden = !s.browsing;
  }
  const p = s.pick;
  $('picked').textContent = s.signin === 'refused' ? "Google blocked signing in here. Close search and use \"Open in my browser\" instead."
    : s.signin ? "You're on Google's own sign-in page (accounts.google.com). Backdrop can't see what you type."
    : p ? p.title || (p.list ? 'Playlist' : 'Video') : 'Open a song, video or playlist below to use it.';
  $('picked').title = $('picked').textContent;
  $('url').value = s.url; $('url').title = s.url;
  $('linkrow').hidden = !s.link; $('nowlink').value = s.link; $('nowlink').title = s.link;
  if (s.clip) { $('link').value = s.clip; $('msg').textContent = ''; boxMode(); $('go').focus(); }
  $('who').textContent = s.signedIn ? 'Signed in. Your own playlists work here too.' : 'For your own playlists: sign in here, or open YouTube Music in your browser and copy the playlist link.';
  $('signin').hidden = $('music').hidden = s.signedIn; $('library').hidden = $('signout').hidden = !s.signedIn;
  $('useSong').hidden = !p || !p.video; $('useList').hidden = !p || !p.list; $('useMusic').hidden = !p;
  $('useSong').className = p && p.list ? '' : 'main';
  const v = s.videos.find((x) => x.id === s.current) || s.wall; // wall = random songs
  $('title').textContent = v ? (v.radio && s.now && s.now.title) || nameOf(v) : 'No wallpaper yet';
  const st = s.status;
  $('status').textContent = v ? st.text || (st.kind === 'paused' ? WHY[st.why] : TEXT[st.kind]) : 'Paste a YouTube link above, or try a random wallpaper below.';
  $('status').className = st.kind === 'error' ? 'bad' : '';
  const pic = v && (v.list && s.now && s.now.id ? thumb(s.now.id) : pict(v));
  $('shot').hidden = !pic; if (pic && $('shot').dataset.id !== pic) { $('shot').dataset.id = pic; $('shot').src = pic; }
  $('track').hidden = !(v && v.list && s.now); if (s.now && s.now.of) $('track').textContent = `${s.now.n} of ${s.now.of}${s.now.title ? ': ' + s.now.title : ''}`;
  if (v && v.radio) $('track').textContent = nameOf(v);
  const kept = !!(s.now && s.videos.some((x) => x.id === s.now.id));
  $('keep').hidden = !(v && v.radio && s.on && s.now); $('keep').disabled = kept; $('keep').textContent = kept ? 'Kept' : v && v.id === 'scene' ? 'Keep this one' : 'Keep this song';
  $('fav').hidden = !v || (!!v.radio && !(s.on && s.now)); $('fav').setAttribute('aria-pressed', s.fav);
  $('next').hidden = !s.canNext; $('prev').hidden = !s.canPrev;
  $('ctl').hidden = !v;
  $('pause').hidden = !s.on; $('pause').textContent = s.userPaused ? 'Resume' : 'Pause';
  $('off').textContent = s.on ? 'Turn off' : 'Turn on'; $('pause').hidden = !s.on;
  $('trim').hidden = !v || !!v.list;
  setVal($('start'), v && v.start ? clock(v.start) : ''); setVal($('end'), v && v.end ? clock(v.end) : '');
  $('end').placeholder = v && v.duration ? clock(v.duration) : 'End';
  setVal($('volume'), s.volume); $('vol').textContent = s.quietNow ? 'Quiet' : s.volume + '%'; $('vol').title = s.quietNow ? 'Quiet hours are on (Sound tab)' : ''; $('volwrap').classList.toggle('off', !s.sound); $('every').value = s.every;
  if (!$('bands').contains(document.activeElement) || !document.activeElement.matches(':active')) drawEq(s.eq);
  $('eqmsg').textContent = s.eqFailed ? "The equalizer couldn't connect to this video, so it's playing with normal sound." : s.eq.on && !s.sound ? 'Turn on Play sound to hear this.' : '';
  drawMusic(s); drawSettings(s); drawLook(s); drawTv(s); drawPod(s);
  $('popwall').hidden = !(s.on && v && s.now && v.id !== 'scene' && v.kind !== 'scene') || s.musicOn;
  $('fit').value = s.fit; $('pauseWhen').value = s.pauseWhen; for (const k of ['startup', 'sound', 'cycle', 'shuffle', 'aboveBar', 'fade', 'hideOwn', 'viz', 'musicInGames', 'keysOn', 'autoUpdate', 'skipStill', 'rest', 'park', 'videoFirst', 'songName']) $(k).checked = s[k];
  const opts = [['all', 'Every screen'], ...(s.displays.length > 1 ? [['each', 'A different video on each']] : []), ...s.displays.map((d) => [String(d.id), d.name])];
  $('display').replaceChildren(...opts.map(([a, b]) => new Option(b, a)));
  $('display').value = opts.some((o) => o[0] === s.display) ? s.display : 'all';

  $('targets').hidden = s.display !== 'each' || s.displays.length < 2;
  chips($('targets'), s.displays.map((d, i) => ({ text: `Screen ${i + 1}`, on: d.main ? s.target === 'main' : s.target === String(d.id), run: () => call('target', d.main ? 'main' : d.id) })));

  const group = s.groups.find((g) => g.id === s.group), music = s.videos.filter((x) => x.music);
  if (!music.length) onlyMusic = false;
  $('cyclename').textContent = group ? `Cycle through "${group.name}"` : 'Cycle through all my wallpapers';
  chips($('groups'), [
    { text: 'All', on: !group && !onlyMusic, run: () => { onlyMusic = false; call('setGroup', null); } },
    ...s.groups.map((g) => ({ text: g.name, on: g.id === s.group && !onlyMusic, run: () => { onlyMusic = false; call('setGroup', g.id); } })),
    ...(music.length ? [{ text: 'Music', on: onlyMusic, run: () => { onlyMusic = true; render(state); } }] : []),
    { text: '+ New group', run: () => askGroup(null) },
    ...(group && !onlyMusic ? [{ text: `Delete "${group.name}"`, quiet: true, run: () => call('deleteGroup', group.id) }] : []),
  ]);
  const inGroup = onlyMusic ? music : s.videos.filter((x) => !x.music && (!group || (x.groups || []).includes(group.id)));
  const look4 = $('libq').value.trim().toLowerCase(), list = inGroup.filter((x) => !look4 || nameOf(x).toLowerCase().includes(look4));
  if (s.sort === 'name') list.sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true, sensitivity: 'base' }));
  if (s.sort === 'fav') list.sort((a, b) => !!b.fav - !!a.fav);
  $('libtools').hidden = inGroup.length < 6 && !look4 && s.sort === 'new'; $('sort').value = s.sort;
  const live = onlyMusic ? s.musicOn && s.music : s.on && s.current;
  const key = JSON.stringify([list.map((x) => [x.id, x.title, x.count, x.thumb, x.cover, x.fav]), live, onlyMusic]);
  if (key !== gridKey) {
    gridKey = key;
    $('grid').replaceChildren(...list.map((x) => {
      const li = document.createElement('li'), b = document.createElement('button'), i = new Image(), t = document.createElement('span'), d = document.createElement('button'), src = pict(x);
      if (x.id === live) { li.className = 'on'; b.setAttribute('aria-current', 'true'); }
      if (src) i.src = src; else i.className = 'none';
      b.className = 'card'; i.alt = ''; t.textContent = nameOf(x); b.append(i, t); b.onclick = () => call(onlyMusic ? 'playMusic' : 'play', x.id);
      d.className = 'more'; d.textContent = 'Options'; d.setAttribute('aria-label', 'Options for ' + t.textContent); d.onclick = () => call('cardMenu', x.id);
      li.oncontextmenu = (e) => { e.preventDefault(); call('cardMenu', x.id); };
      const h = document.createElement('button'); h.className = 'heart small'; h.textContent = '\u2665'; h.setAttribute('aria-pressed', !!x.fav); h.setAttribute('aria-label', 'Favorite: ' + t.textContent); h.onclick = () => call('fav', x.id);
      li.append(b, d, h);
      if (x.list || x.file) { const g = document.createElement('span'); g.className = 'tag'; g.textContent = x.audio ? 'Song' : x.file ? 'File' : x.count ? `Playlist, ${x.count}` : 'Playlist'; li.append(g); }
      return li;
    }));
  }
  $('none').hidden = list.length > 0;
  $('none').textContent = look4 ? `Nothing here matches "${$('libq').value.trim()}".` : group ? `Nothing in "${group.name}" yet. Click Options on any wallpaper to add it, or add a new one while this group is open.` : 'Videos, playlists and files you add are kept here, so you can switch or cycle between them.';
  makeThumbs();
}

function chips(box, items) {
  const key = JSON.stringify(items); if (box.dataset.key === key) { items.forEach((x, i) => { box.children[i].onclick = x.run; }); return; }
  box.dataset.key = key;
  box.replaceChildren(...items.map((x) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = x.text; b.className = x.quiet ? 'quiet' : ''; if (x.on !== undefined) b.setAttribute('aria-pressed', x.on); b.onclick = x.run; return b; }));
}
function showTab(name) {
  shown = name || shown;
  for (const k of ['walls', 'tvp', 'podp', 'soundp', 'editp', 'lookp', 'setp']) { $(k).hidden = k !== shown || !!(state && state.browsing); $('tab-' + k).setAttribute('aria-selected', k === shown); }
  if (state) { $('add').hidden = state.browsing || (shown === 'tvp' && !!state.tvNow && state.tvNow.where === 'tab'); tellSlot(); }
}

/* Podcasts */
const pod = $('podsound'); let ep = null, podWant = 0, podShows = [], podHot = null, podOpen = null, podShown = 0, podSaved = 0, podAsk = 0;
const picture = (img, src) => { if (img.dataset.src === src) return; img.dataset.src = src; img.style.visibility = src ? '' : 'hidden'; if (src) img.src = src; else img.removeAttribute('src'); };
const podDay = (t) => (t ? new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '');
function showCards(box, list) {
  const key = JSON.stringify(list.map((s) => s.id)); if (box.dataset.key === key) return; box.dataset.key = key;
  box.replaceChildren(...list.map((s) => { const b = document.createElement('button'), i = new Image(), n = document.createElement('span'), a = document.createElement('small'); b.type = 'button'; b.className = 'show'; i.alt = ''; i.loading = 'lazy'; const bare = document.createElement('div'); bare.className = 'blank'; i.onerror = () => i.replaceWith(bare); if (s.art) i.src = s.art; n.textContent = s.name; a.textContent = s.author; b.append(s.art ? i : bare, n, a); b.onclick = () => openShow(s); return b; }));
}
function drawPod(s) {
  if (!ep && s.podLast) ep = s.podLast;
  $('podnow').hidden = !ep; $('tab-podp').textContent = s.podOn ? 'Podcasts (on)' : 'Podcasts';
  pod.volume = Math.max(0, Math.min(1, s.volume / 100 * s.softer)); $('podspeed').value = s.podSpeed; if (pod.playbackRate !== s.podSpeed) pod.defaultPlaybackRate = pod.playbackRate = s.podSpeed;
  showCards($('podlist'), s.pods); $('podnone').hidden = s.pods.length > 0; showCards($('podres'), podShows); if (podHot) showCards($('podhot'), podHot);
  $('podshow').hidden = !podOpen; $('podfound').hidden = !!podOpen || !podShows.length; $('podmine').hidden = !!podOpen; $('podpop').hidden = !!podOpen || !podHot || !podHot.length;
  if (podOpen) {
    const f = s.pods.some((x) => x.id === podOpen.show.id); $('podfollow').textContent = f ? 'Following' : 'Follow'; $('podfollow').setAttribute('aria-pressed', f); $('podfollow').className = f ? 'heart' : 'main';
    $('podname').textContent = podOpen.show.name; $('podby').textContent = podOpen.show.author; picture($('podhart'), podOpen.show.art);
    const list = podOpen.episodes.slice(0, podShown), key = JSON.stringify([podOpen.show.id, list.length, ep && ep.key, s.podOn, list.map((e) => s.podAt[e.key] || 0)]);
    $('podmore').hidden = podOpen.episodes.length <= podShown;
    if ($('podeps').dataset.key !== key) { $('podeps').dataset.key = key; $('podeps').replaceChildren(...list.map((e) => {
      const li = document.createElement('li'), b = document.createElement('button'), d = document.createElement('div'), t = document.createElement('span'), m = document.createElement('small'), at = s.podAt[e.key], now = ep && ep.key === e.key;
      b.type = 'button'; b.textContent = now && s.podOn ? 'Pause' : at > 0 ? 'Resume' : 'Play'; b.setAttribute('aria-label', `${b.textContent}: ${e.title}`); b.onclick = () => (now && s.podOn ? pod.pause() : playEpisode(e));
      t.textContent = e.title; m.textContent = [podDay(e.when), e.length ? (e.length < 3600 ? `${Math.max(1, Math.round(e.length / 60))} min` : `${Math.floor(e.length / 3600)} h ${Math.round(e.length % 3600 / 60)} min`) : '', at === -1 ? 'Finished' : at > 0 ? `${clock(at)} in` : ''].filter(Boolean).join(', ');
      if (now) li.className = 'on'; d.append(t, m); li.append(b, d); return li;
    })); }
  }
  podLine();
}
function podLine() {
  if (!ep) return;
  $('podtitle').textContent = ep.title; $('podfrom').textContent = ep.show; picture($('podart'), ep.art);
  const len = Number.isFinite(pod.duration) && pod.src ? pod.duration : ep.length, at = pod.src ? podWant || pod.currentTime : Math.max(0, state.podAt[ep.key] || 0);
  $('podplay').textContent = pod.paused ? 'Play' : 'Pause'; $('podd').textContent = len ? clock(len) : ''; $('podseek').disabled = !len;
  if (!$('podseek').matches(':active')) { $('podseek').max = Math.max(1, Math.round(len)); $('podseek').value = Math.round(at); } $('podt').textContent = clock(+$('podseek').value);
}
/** Starts an episode where you left it. */
function playEpisode(e) {
  if (!ep || ep.key !== e.key || !pod.src) {
    podKeep(); ep = e; pod.src = e.url; const at = state.podAt[e.key] || 0; podWant = at > 0 ? at : 0;
    call('podStart', e); if (navigator.mediaSession) navigator.mediaSession.metadata = new MediaMetadata({ title: e.title, artist: e.show, artwork: e.art ? [{ src: e.art }] : [] });
  }
  $('poderr').textContent = ''; pod.defaultPlaybackRate = pod.playbackRate = state.podSpeed; pod.play().catch(() => {}); // a real problem arrives as an error below
}
const podToggle = () => { if (!ep) return; if (pod.paused) playEpisode(ep); else pod.pause(); };
function podKeep(end) { if (!ep || !pod.src || (podWant && !end)) return; const t = end ? -1 : pod.currentTime; if (end || t > 5) { podSaved = Date.now(); app.call('podMark', ep.key, t); } }
pod.onloadedmetadata = () => { if (podWant) { pod.currentTime = Math.min(podWant, Math.max(0, (pod.duration || 1e9) - 5)); podWant = 0; } pod.playbackRate = state.podSpeed; podLine(); };
pod.ontimeupdate = () => { podLine(); if (Date.now() - podSaved > 10000) podKeep(); };
pod.onplay = () => call('podPlaying', true); pod.onpause = () => { if (!pod.ended) podKeep(); call('podPlaying', false); }; pod.onended = async () => { await podKeep(true); pod.removeAttribute('src'); pod.load(); await call('podPlaying', false); };
pod.onerror = () => { if (!pod.getAttribute('src')) return; $('poderr').textContent = "This episode won't play. Check your internet connection and try again."; podWant = podWant || pod.currentTime; pod.removeAttribute('src'); call('podPlaying', false); };
const podJump = (s) => { if (pod.src) pod.currentTime = Math.max(0, Math.min((pod.duration || 1e9) - 1, pod.currentTime + s)); };
$('podplay').onclick = podToggle; $('podback').onclick = () => podJump(-15); $('podfwd').onclick = () => podJump(30);
$('podseek').oninput = () => { $('podt').textContent = clock(+$('podseek').value); }; $('podseek').onchange = () => { const t = +$('podseek').value; if (pod.src) { if (podWant) podWant = t; else pod.currentTime = t; podKeep(); } else call('podMark', ep.key, t); };
$('podspeed').onchange = () => call('set', 'podSpeed', +$('podspeed').value);
app.onPod((what) => { if (what === 'toggle') podToggle(); else pod.pause(); });
if (navigator.mediaSession) for (const [k, f] of [['seekbackward', () => podJump(-15)], ['seekforward', () => podJump(30)]]) navigator.mediaSession.setActionHandler(k, f);
/** Runs one lookup at a time; a newer one wins. */
async function podLook(say, ...a) { const me = ++podAsk; $('podmsg').textContent = say; const r = await call(...a); if (me !== podAsk) return null; $('podmsg').textContent = r.error || ''; return r.error ? null : r; }
const seeShow = (r) => { podOpen = { show: r.show, episodes: r.episodes }; podShown = 40; render(state); $('podp').scrollTop = 0; };
async function openShow(s) { const r = await podLook(`Opening ${s.name}...`, 'podShow', s); if (r) seeShow(r); }
$('podform').onsubmit = async (e) => { e.preventDefault(); const r = await podLook('Looking...', 'podSearch', $('podq').value); if (!r) return; if (r.show) return seeShow(r); podOpen = null; podShows = r.shows; render(state); };
$('podclose').onclick = () => { podOpen = null; podAsk++; $('podmsg').textContent = ''; render(state); }; $('podclear').onclick = () => { podShows = []; $('podq').value = ''; render(state); };
$('podfollow').onclick = () => call('podFollow', podOpen.show, !state.pods.some((x) => x.id === podOpen.show.id)); $('podmore').onclick = () => { podShown += 40; render(state); };
$('tab-podp').addEventListener('click', async () => { if (podHot) return; podHot = []; const r = await call('podTop'); podHot = r.shows || null; render(state); });

/* TV: the picture is drawn over the empty space (tvslot) this page leaves for it */
let slotSaid = '';
function tellSlot() {
  const b = $('tvslot').offsetParent ? $('tvslot').getBoundingClientRect() : null, r = b && { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }, k = JSON.stringify(r);
  if (k !== slotSaid) { slotSaid = k; app.call('tvSlot', r); }
}
new ResizeObserver(tellSlot).observe($('tvslot')); addEventListener('resize', tellSlot);
function tiles(box, list, now, removable) {
  const key = JSON.stringify([list, now]); if (box.dataset.key === key) return; box.dataset.key = key;
  box.replaceChildren(...list.map(([id, name, about]) => {
    const d = document.createElement('div'), b = document.createElement('button'); b.type = 'button'; b.className = 'tile'; b.append(name);
    if (about) { const i = document.createElement('small'); i.textContent = about; b.append(i); }
    b.setAttribute('aria-pressed', id === now); b.onclick = () => call('tv', id); d.append(b);
    if (removable) { const x = document.createElement('button'); x.type = 'button'; x.textContent = 'Remove'; x.setAttribute('aria-label', 'Remove ' + name); x.onclick = () => call('tvRemove', id); d.append(x); }
    return d;
  }));
}
function drawTv(s) {
  const t = s.tvNow, here = !!t && t.where === 'tab', now = t && t.id;
  for (const x of $('tvp').querySelectorAll('section')) x.hidden = here;
  $('tvp').classList.toggle('live', here); $('tvbar').hidden = $('tvslot').hidden = !here; $('tvaway').hidden = !t || here;
  $('tab-tvp').textContent = t ? 'TV (on)' : 'TV';
  if (t) { $('tvname').textContent = t.name; $('tvawayname').textContent = `${t.name} is playing in its own window.`; $('tvmute').textContent = t.muted ? 'Unmute' : 'Mute'; $('tvstate').textContent = t.error || (t.loading ? `Opening ${t.name}...` : ''); }
  if (!$('tvcity').length) $('tvcity').append(new Option('Choose your city', ''), ...s.tv.cities.map(([k, n]) => new Option(n, k)));
  $('tvcity').value = s.tvCity;
  const a = s.tv.antenna, busy = a.kind === 'looking' || a.kind === 'scanning', got = a.kind === 'found' || a.kind === 'scanning';
  tiles($('antlist'), a.channels, now); $('antfind').disabled = $('antscan').disabled = busy; $('antscan').hidden = !got; $('antfind').textContent = got ? 'Refresh' : 'Find my tuner'; $('antform').hidden = a.kind !== 'none'; $('antFull').checked = s.antFull; $('antfullw').hidden = !a.channels.length;
  $('antstate').textContent = { idle: '', looking: 'Looking for your tuner...', none: a.error, scanning: `Scanning for channels: ${a.percent}%, ${a.found} found. This takes a few minutes.`, found: a.error || (a.channels.length ? `${a.name}: ${a.channels.length} channels` : `${a.name} is connected. Scan for channels to fill the list.`) }[a.kind];
  $('tvout').hidden = !!t && t.id.startsWith('ant-');
  tiles($('tvlocal'), s.tv.local, now); tiles($('tvnews'), s.tv.news, now); tiles($('tvsites'), s.tv.sites, now); tiles($('tvmine'), s.tvMine.map((c) => [c.id, c.name]), now, true);
  showTab();
}
$('antfind').onclick = () => { $('anterr').textContent = ''; call('antFind'); }; $('antscan').onclick = () => call('antScan'); $('antFull').onchange = () => call('set', 'antFull', $('antFull').checked);
$('antform').onsubmit = async (e) => { e.preventDefault(); const r = await call('antFind', $('anthost').value || ' '); $('anterr').textContent = r.error || ''; };
$('tab-tvp').addEventListener('click', () => call('antOpen'));
$('tvcity').onchange = () => call('set', 'tvCity', $('tvcity').value);
$('tvback').onclick = $('tvstop').onclick = () => call('tvStop'); $('tvmute').onclick = () => call('tvMute'); $('tvagain').onclick = () => call('tvAgain'); $('tvout').onclick = () => call('tvOutside');
$('tvpop').onclick = () => call('popOut', 'tv'); $('tvin').onclick = () => call('popIn', 'tv');
$('mpop').onclick = () => call(state.musicPop ? 'popIn' : 'popOut', 'music'); $('popwall').onclick = () => call('popOut', 'music');
$('tvform').onsubmit = async (e) => { e.preventDefault(); const r = await call('tvAdd', $('tvnewname').value, $('tvlink').value); $('tvmsg').textContent = r.error || ''; if (!r.error) $('tvnewname').value = $('tvlink').value = ''; };

function drawMusic(s) {
  const m = s.musicNow, v = m.video;
  const pic = v && ((v.list || v.radio) && m.now ? thumb(m.now.id) : pict(v));
  $('mshot').hidden = !pic; if (pic && $('mshot').dataset.src !== pic) { $('mshot').dataset.src = pic; $('mshot').style.visibility = ''; $('mshot').src = pic; }
  $('mtitle').textContent = v ? (v.radio && m.now && m.now.title) || nameOf(v) : 'No music chosen';
  $('mkeep').hidden = !(v && v.radio && s.musicOn && m.now); $('mkeep').disabled = !!(m.now && s.videos.some((x) => x.id === m.now.id)); $('mkeep').textContent = $('mkeep').disabled ? 'Kept' : 'Keep this song';
  if (!$('genre').length) $('genre').append(new Option('Every genre', 'any'), ...s.genres.map(([k, n]) => new Option(n, k)));
  $('genre').value = s.radio; $('randomAs').value = s.randomAs; $('sleep').value = s.sleep ? $('sleep').value : '0'; $('sleepleft').textContent = s.sleep ? `${s.sleep} min left` : '';
  $('mtrack').textContent = v && v.radio ? nameOf(v) : v && v.list && m.now && m.now.of ? `${m.now.n} of ${m.now.of}${m.now.title ? ': ' + m.now.title : ''}` : '';
  $('mstatus').textContent = m.error || (s.musicOn ? m.status.text || (m.status.kind === 'paused' ? WHY[m.status.why] : m.status.kind === 'playing' ? (!s.sound ? 'Playing, but sound is off' : s.podOn ? 'Quiet while the podcast plays' : s.tvNow && !s.tvNow.muted ? 'Quiet while the TV has sound' : 'Playing') : 'Loading...') : v ? 'Stopped' : 'Paste a link or search above, then click Play as music.');
  $('mstatus').className = m.error ? 'err' : '';
  $('mpop').hidden = !s.musicOn; $('mpop').textContent = s.musicPop ? 'Put back on the desktop' : 'Pop out'; $('corner').disabled = s.musicOn && s.musicPop;
  $('mnext').hidden = !m.canNext; $('mprev').hidden = !m.canPrev; $('mstop').hidden = !s.musicOn; $('mstart').hidden = s.musicOn || !v;
  $('corner').value = s.corner;
  $('vizStyle').value = s.vizStyle; $('vizPlace').value = s.vizPlace; $('vizwhere').hidden = ['circle', 'glow'].includes(s.vizStyle);
  if (!$('scene').length) $('scene').append(new Option('Every theme', 'any'), ...s.scenes.map(([k, n]) => new Option(n, k)));
  $('scene').value = s.scene;
  const q = s.quiet; $('quieton').checked = q.on; setVal($('quietfrom'), q.from); setVal($('quietto'), q.to); $('quietlevel').value = q.level;
  $('vizmsg').textContent = s.viz && !s.sound ? 'Turn on Play sound to see them move.' : '';
}

const KEYS = [['pause', 'Pause or resume'], ['next', 'Next song or video'], ['prev', 'Previous song or video'], ['random', 'Random song'], ['mute', 'Sound on or off'], ['louder', 'Volume up'], ['quieter', 'Volume down']];
const keyText = (k) => (k ? k.replace('Control', 'Ctrl').replace('Super', 'Win').split('+').join(' + ') : 'None');
let catching = null;
for (const [k, label] of KEYS) {
  const l = document.createElement('span'), b = document.createElement('button');
  l.textContent = label; b.type = 'button'; b.id = 'key-' + k; b.setAttribute('aria-label', 'Change shortcut: ' + label);
  b.onclick = async () => { catching = k; $('keymsg').textContent = ''; await app.call('catchKeys', true); b.textContent = 'Press keys...'; };
  b.onblur = () => { if (catching === k) endCatch(); };
  $('keys').append(l, b);
}
async function endCatch() { catching = null; await call('catchKeys', false); }
/** A pressed key as the name the app framework uses, or null for keys that can't be a shortcut. */
function keyName(e) {
  const c = e.code;
  let k = /^Key([A-Z])$/.test(c) ? c.slice(3) : /^Digit\d$/.test(c) ? c.slice(5) : /^F\d{1,2}$/.test(c) ? c : /^Numpad\d$/.test(c) ? 'num' + c.slice(6)
    : { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Space: 'Space', PageUp: 'PageUp', PageDown: 'PageDown', Home: 'Home', End: 'End', Insert: 'Insert', Delete: 'Delete', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Minus: '-', Equal: '=' }[c];
  if (!k) return null;
  const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
  if (!/^F\d/.test(k) && !e.ctrlKey && !e.altKey) return null; // a bare letter would stop you typing it anywhere
  return [...mods, k].join('+');
}
addEventListener('keydown', async (e) => {
  if (!catching) return;
  e.preventDefault(); e.stopPropagation();
  if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(e.key)) return;
  const name = catching;
  if (e.key === 'Escape') return endCatch();
  const k = e.key === 'Backspace' ? '' : keyName(e);
  if (k === null) { $('keymsg').textContent = 'Hold Ctrl or Alt with another key, or use an F key.'; return; }
  catching = null;
  const r = await call('setKey', name, k); $('keymsg').textContent = r.error || '';
}, true);

const nameOfPick = (s, p) => { const [k, id] = p.split(/:(.*)/); if (k === 's') return 'Random: ' + (id === 'any' ? 'every theme' : (s.scenes.find((y) => y[0] === id) || [])[1]); const x = (k === 'g' ? s.groups : s.videos).find((y) => y.id === id); return x ? (k === 'g' ? `Group "${x.name}"` : nameOf(x)) : 'Nothing chosen'; };
let paintedFor = '';
function paint(theme) {
  const key = JSON.stringify(theme); if (key === paintedFor) return; paintedFor = key;
  for (const [k, c] of Object.entries(Theme.colors(theme))) document.documentElement.style.setProperty('--' + k, c);
}
function drawLook(s) {
  paint(s.theme);
  if (!$('themes').children.length) for (const [k, [n, a, b]] of [...Object.entries(s.themes), ['custom', ['My own colors', '#7d0f19', '#f4c550']]]) {
    const btn = document.createElement('button'), c = document.createElement('i'); btn.type = 'button'; btn.dataset.name = k;
    c.style.background = a; c.style.borderColor = b; btn.append(c, n); btn.onclick = () => call('set', 'theme', { ...state.theme, name: k }); $('themes').append(btn);
  }
  for (const b of $('themes').children) b.setAttribute('aria-pressed', b.dataset.name === s.theme.name);
  $('custom').hidden = s.theme.name !== 'custom'; setVal($('cbase'), s.theme.base); setVal($('caccent'), s.theme.accent);
  {
  const l = s.lyrics, n = s.lyricsNow, held = (k) => $(k).matches(':active');
  $('lyron').checked = l.on; for (const b of $('lyrplace').children) b.setAttribute('aria-pressed', b.dataset.k === l.place);
  $('lyrtint').value = l.tint; $('lyrsize').value = l.size; $('lyrlines').value = l.lines; if (!held('lyrclear')) $('lyrclear').value = l.clear;
  $('lyrclearo').textContent = +$('lyrclear').value >= 100 ? 'No background' : +$('lyrclear').value ? $('lyrclear').value + '%' : 'Solid';
  $('lyropts').hidden = !l.on; $('lyrtint').disabled = l.clear >= 100; $('lyrtime').hidden = !l.on || !n || n.kind !== 'found';
  if (n && !held('lyrshift')) $('lyrshift').value = n.shift; { const x = +$('lyrshift').value; $('lyrshifto').textContent = x ? `${Math.abs(x)} s ${x > 0 ? 'later' : 'earlier'}` : 'Normal'; }
  $('lyrstate').textContent = !l.on ? '' : !n ? 'Lyrics will show when a song plays.' : { looking: `Looking for lyrics to ${n.title}...`, found: `Showing ${n.name}.` + (n.loose ? " This version has a different length, so the timing may be off." : ''),
    untimed: `${n.title} only has lyrics without timing, so they can't follow the song.`, instrumental: `${n.title} is listed as having no words.`, none: `No lyrics found for ${n.title}.`, offline: "Can't reach LRCLIB right now. Trying again in a minute." }[n.kind];
  }
  const c = s.clock; $('clockon').checked = c.on; $('clockcorner').value = c.corner; $('clockdate').checked = c.date; $('clock24').checked = c.h24; $('clockweather').checked = c.weather; $('unit').value = c.unit;
  $('placebox').hidden = !c.weather; $('placenow').textContent = c.place ? c.place.name + (s.weather ? `: ${s.weather.t}\u00b0 ${s.weather.sky}` : c.on ? ': getting the weather...' : '') : 'No city chosen yet.';
  const v = s.videos.find((x) => x.id === s.current), l = (v && v.look) || { bright: 100, blur: 0, color: 100 };
  $('look').hidden = !v; $('tune').hidden = !v; if (!$('look').contains(document.activeElement) || !document.activeElement.matches(':active')) { $('lb').value = l.bright; $('lf').value = l.blur; $('lc').value = l.color; }
  $('lbo').textContent = $('lb').value + '%'; $('lfo').textContent = +$('lf').value ? $('lf').value : 'Off'; $('lco').textContent = $('lc').value + '%';
  $('onBattery').value = s.onBattery; $('whenBusy').value = s.whenBusy; $('aiOn').checked = s.aiOn; if (document.activeElement !== $('aihost')) $('aihost').value = s.aiHost; $('sharp').value = s.sharp;
  $('saverstate').textContent = { play: 'Running normally.', light: 'Using a lighter picture right now.', pause: 'Wallpaper paused to save power.' }[s.saver] + (s.onBatteryNow ? ' You\'re on battery.' : '');
  const key = JSON.stringify([s.rules, s.ruleNow, s.videos.map((x) => x.title), s.groups]);
  if ($('rules').dataset.key !== key) {
    $('rules').dataset.key = key;
    $('rules').replaceChildren(...s.rules.map((x) => { const d = document.createElement('div'), t = document.createElement('span'), b = document.createElement('button'); t.textContent = `${x.exe.replace(/\.exe$/i, '')}: ${nameOfPick(s, x.pick)}${s.ruleNow === x.exe ? ' (showing now)' : ''}`; b.textContent = 'Remove'; b.setAttribute('aria-label', 'Remove ' + x.exe); b.onclick = () => call('rule', x.exe, null); d.append(t, b); return d; }));
  }
  const apps = JSON.stringify(s.openNow); if ($('ruleapp').dataset.key !== apps) { $('ruleapp').dataset.key = apps; $('ruleapp').replaceChildren(new Option(s.openNow.length ? 'Choose...' : 'Open the app first', ''), ...s.openNow.map((x) => new Option(x.replace(/\.exe$/i, ''), x))); }
}

function drawSettings(s) {
  for (const [k] of KEYS) if (catching !== k) { $('key-' + k).textContent = keyText(s.keys[k]); $('key-' + k).classList.toggle('dead', s.deadKeys.includes(k)); }
  $('keys').classList.toggle('off', !s.keysOn);
  const u = s.update, later = s.autoUpdate ? ' It goes in when you close Backdrop, or click Update now.' : ' Click Update now to put it in.';
  $('upstate').textContent = `You have version ${s.version}. ` + ({
    checking: 'Checking for updates...', latest: 'That is the newest version.', downloading: `Downloading version ${u.version}: ${u.percent}%`,
    ready: s.installed ? `Version ${u.version} is ready.${later}` : `Version ${u.version} is out, but this copy can't update itself. Use the installer.`,
    stuck: `Version ${u.version} couldn't install itself. Click Update now to try again.`, failed: "Couldn't check for updates. Backdrop will try again later.",
  }[u.kind] || '');
  $('upnotes').textContent = u.notes ? "What's new: " + u.notes : '';
  $('upnow').hidden = !s.installed || !['ready', 'stuck'].includes(u.kind); $('upcheck').disabled = ['checking', 'downloading'].includes(u.kind);
  $('tab-setp').textContent = ['ready', 'stuck'].includes(u.kind) ? 'Settings (update ready)' : 'Settings';
  if (s.deadKeys.length && !$('keymsg').textContent) $('keymsg').textContent = 'Another program already uses the marked shortcuts. Click one to pick different keys.';
  if (!s.deadKeys.length && /marked/.test($('keymsg').textContent)) $('keymsg').textContent = '';
  $('schedon').checked = s.sched.on; setVal($('day'), s.sched.day); setVal($('night'), s.sched.night);
  const walls = s.videos.filter((x) => !x.music && !x.audio), key = JSON.stringify([walls.map((x) => [x.id, x.title]), s.groups]);
  if (!$('holidays').children.length) for (const [id, n] of s.holidays) { const l = document.createElement('label'), x = document.createElement('select'); x.id = 'hol-' + id; x.onchange = () => call('holiday', { id, pick: x.value }); l.append(n, x); $('holidays').append(l); }
  $('holion').checked = s.holiday.on;
  for (const [id, n] of s.holidays) $('hol-' + id).parentElement.firstChild.textContent = n + (s.holiday.applied === id ? ' (showing now)' : '');
  for (const k of ['dayPick', 'nightPick', 'rulepick', ...s.holidays.map((h) => 'hol-' + h[0])]) {
    const was = $(k).value;
    if ($(k).dataset.key !== key) {
      $(k).dataset.key = key;
      const part = (label, o) => { const g = document.createElement('optgroup'); g.label = label; g.append(...o); return g; };
      $(k).replaceChildren(new Option(k === 'rulepick' ? 'Choose...' : 'No change', ''), part('Random', [['any', 'every theme'], ...s.scenes].map(([x, n]) => new Option('Random: ' + n, 's:' + x))), ...(s.groups.length ? [part('Groups', s.groups.map((g) => new Option(g.name, 'g:' + g.id)))] : []), ...(walls.length ? [part('Wallpapers', walls.map((x) => new Option(nameOf(x), 'v:' + x.id)))] : []));
    }
    $(k).value = k === 'rulepick' ? was : k.startsWith('hol-') ? s.holiday.picks[k.slice(4)] : s.sched[k];
  }
}

function askGroup(id) { groupFor = id; showTab('walls'); $('groupform').hidden = false; $('groupname').value = ''; $('groupname').focus(); }
app.onAskGroup(askGroup);
$('groupform').onsubmit = async (e) => { e.preventDefault(); const r = await call('newGroup', $('groupname').value, groupFor); if (r.error) return $('groupname').focus(); $('groupform').hidden = true; };
$('groupcancel').onclick = () => { $('groupform').hidden = true; };

// Draws a small picture of each video file, one at a time
let drawing = false;
const tried = new Set();
async function makeThumbs() {
  if (drawing) return;
  const v = state.videos.find((x) => x.file && !x.thumb && !tried.has(x.id)); if (!v) return;
  drawing = true; tried.add(v.id);
  const f = document.createElement('video'); f.crossOrigin = 'anonymous'; f.muted = true; f.preload = 'auto';
  const on = (ev, ms) => new Promise((ok, bad) => { f.addEventListener(ev, ok, { once: true }); f.addEventListener('error', bad, { once: true }); setTimeout(bad, ms); });
  let jpeg = null;
  try {
    const ready = on('loadeddata', 15000); f.src = `${state.media}/f/${v.id}`; await ready;
    if (f.videoWidth) {
      const at = on('seeked', 8000); f.currentTime = Math.min(3, (f.duration || 0) / 3); await at;
      const c = document.createElement('canvas'), big = 480 / Math.max(f.videoWidth, f.videoHeight); c.width = Math.round(f.videoWidth * big); c.height = Math.round(f.videoHeight * big);
      c.getContext('2d').drawImage(f, 0, 0, c.width, c.height); jpeg = c.toDataURL('image/jpeg', 0.8);
    }
  } catch { /* no picture for this one */ }
  const ar = f.videoWidth ? f.videoWidth / f.videoHeight : 0, len = f.duration || 0;
  f.removeAttribute('src'); f.load(); drawing = false;
  await call('saveThumb', v.id, jpeg, ar, len);
}

const HZ = ['31', '62', '125', '250', '500', '1K', '2K', '4K', '8K', '16K'];
const PRESETS = {
  flat: ['Flat', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]], bass: ['Bass boost', [7, 6, 5, 3, 1, 0, 0, 0, 0, 0]], deep: ['Heavy bass', [11, 10, 7, 3, 0, -1, -1, 0, 1, 1]],
  treble: ['Treble boost', [0, 0, 0, 0, 0, 1, 2, 4, 6, 7]], vocal: ['Clear vocals', [-3, -2, -1, 1, 3, 4, 4, 3, 1, 0]], rock: ['Rock', [5, 4, 3, 1, -1, -1, 1, 3, 4, 5]],
  hiphop: ['Hip-hop', [6, 6, 4, 2, -1, -1, 1, 1, 2, 3]], electronic: ['Electronic', [6, 5, 2, 0, -2, 1, 1, 2, 4, 5]], soft: ['Soft and calm', [2, 2, 1, 1, 0, 0, -2, -3, -5, -6]],
};
$('preset').append(...Object.entries(PRESETS).map(([k, [n]]) => new Option(n, k)), new Option('Custom', 'custom'));
const db = (n) => (n > 0 ? '+' : '') + n;
const sliders = HZ.map((hz) => {
  const l = document.createElement('label'), o = document.createElement('output'), i = document.createElement('input'), n = document.createElement('span');
  Object.assign(i, { type: 'range', min: -12, max: 12, step: 1 }); i.setAttribute('aria-label', hz.replace('K', ' thousand') + ' hertz'); n.textContent = hz;
  i.oninput = () => setEq({ on: true, preset: 'custom', bands: sliders.map((s) => Number(s.i.value)) });
  l.ondblclick = () => { i.value = 0; i.oninput(); };
  l.append(o, i, n); $('bands').append(l); return { i, o };
});
function drawEq(eq) {
  $('eqon').checked = eq.on; $('preset').value = eq.preset; $('eq').classList.toggle('off', !eq.on);
  sliders.forEach((s, k) => { s.i.value = eq.bands[k]; s.o.textContent = db(eq.bands[k]); });
  $('eqstate').textContent = eq.on ? $('preset').selectedOptions[0].textContent : 'Off';
}
const setEq = (eq) => { state.eq = eq; drawEq(eq); return call('set', 'eq', eq); };
$('eqon').onchange = () => setEq({ ...state.eq, on: $('eqon').checked });
$('preset').onchange = () => { const p = $('preset').value; setEq({ on: true, preset: p, bands: PRESETS[p] ? PRESETS[p][1] : state.eq.bands }); };
$('eqreset').onclick = () => setEq({ on: state.eq.on, preset: 'flat', bands: PRESETS.flat[1] });

/** The top box takes a link or search words. Its button says which one it's about to do. */
const isLink = (t) => /^https?:\/\//i.test(t) || /^([\w-]+\.)+[a-z]{2,}\/\S+$/i.test(t);
function boxMode() { const l = isLink($('link').value.trim()); $('go').textContent = l ? 'Set as wallpaper' : 'Search'; $('goMusic').hidden = !l; }
$('add').onsubmit = async (e) => {
  e.preventDefault(); $('msg').textContent = ''; const text = $('link').value.trim(); $('go').disabled = true;
  try {
    if (!text) { $('msg').textContent = 'Paste a link or type something to search for.'; return $('link').focus(); }
    if (!isLink(text)) { $('q').value = text; $('site').value = $('site2').value; $('link').value = ''; if (state.aiOn) $('go').textContent = 'Asking LM Studio...';
      const r = await call('smartBrowse', text, $('site').value); if (r.words) { $('q').value = r.words; $('qlabel').textContent = r.note || 'Search'; } return; }
    const r = await call('add', text); if (r.error) $('msg').textContent = r.error; else $('link').value = '';
  } finally { $('go').disabled = false; boxMode(); }
};
$('link').oninput = () => { $('msg').textContent = ''; boxMode(); };
$('more').onclick = () => { const open = $('extra1').hidden; $('extra1').hidden = !open; $('more').setAttribute('aria-expanded', open); $('more').textContent = open ? 'Less' : 'More'; };
$('libq').oninput = () => render(state);
$('fav').onclick = () => call('fav', 'main');
$('randomScene').onclick = () => call('randomScene', $('scene').value); $('scene').onchange = () => call('set', 'scene', $('scene').value);
const quiet = async (c) => { const r = await call('quiet', c); $('quietmsg').textContent = r.error || ''; };
$('quieton').onchange = () => quiet({ on: $('quieton').checked }); $('quietfrom').onchange = () => quiet({ from: $('quietfrom').value }); $('quietto').onchange = () => quiet({ to: $('quietto').value }); $('quietlevel').onchange = () => quiet({ level: Number($('quietlevel').value) });
$('holion').onchange = () => call('holiday', { on: $('holion').checked });
$('pause').onclick = () => call('pause');
$('off').onclick = () => call(state.on ? 'off' : 'on');
const trim = async () => { if (!state.current) return; const r = await call('trim', state.current, $('start').value, $('end').value); $('trimmsg').textContent = r.error || ''; };
$('start').onchange = trim; $('end').onchange = trim;
$('volume').oninput = () => call('set', 'volume', Number($('volume').value));
for (const k of ['fit', 'display', 'pauseWhen', 'corner', 'onBattery', 'whenBusy', 'sharp', 'randomAs', 'vizStyle', 'vizPlace', 'sort']) $(k).onchange = () => call('set', k, $(k).value);
for (const k of ['startup', 'sound', 'cycle', 'shuffle', 'aboveBar', 'fade', 'hideOwn', 'viz', 'musicInGames', 'keysOn', 'autoUpdate', 'skipStill', 'rest', 'park', 'videoFirst', 'songName']) $(k).onchange = () => call('set', k, $(k).checked);
$('every').onchange = () => call('set', 'every', Number($('every').value));
$('next').onclick = () => call('next'); $('prev').onclick = () => call('prev');
$('aiOn').onchange = () => call('set', 'aiOn', $('aiOn').checked);
$('aiform').onsubmit = async (e) => {
  e.preventDefault(); $('aimsg').textContent = 'Checking...'; $('aitest').disabled = true;
  try { const r = await call('aiCheck', $('aihost').value); $('aimsg').textContent = r.error || `Connected. Model: ${r.model}`; } finally { $('aitest').disabled = false; }
};
$('genform').onsubmit = async (e) => {
  e.preventDefault(); $('genmake').disabled = true; $('genmsg').textContent = 'Making your track...';
  try { const r = await call('makeMusic', $('gentext').value, $('genstyle').value, Number($('genlen').value), $('gensing').value, $('genwords').value, $('genvoice').value); if (r.id) { $('genedit').hidden = false; $('genedit').dataset.id = r.id; } $('genmsg').textContent = r.error || `Playing "${r.title}". ${r.note}`; } finally { $('genmake').disabled = false; }
};
$('find').onsubmit = async (e) => { e.preventDefault(); $('qlabel').textContent = 'Search'; const r = await call('browse', $('q').value, $('site').value); if (r.error) $('q').focus(); };
for (const [k, n] of [['signin', 'signIn'], ['music', 'openMusic'], ['openNow', 'openLink'], ['library', 'library'], ['signout', 'signOut']]) $(k).onclick = () => call(n);
for (const [k, w] of [['copyUrl', 'page'], ['copyNow', 'now']]) $(k).onclick = async () => { await call('copy', w); $(k).textContent = 'Copied'; setTimeout(() => { $(k).textContent = 'Copy'; }, 1500); };
const said = (b, t) => { const o = b.dataset.t || (b.dataset.t = b.textContent); b.textContent = t; clearTimeout(b.timer); b.timer = setTimeout(() => { b.textContent = o; }, 1500); };
for (const [k, box] of [['pasteLink', 'link'], ['pasteQ', 'q']]) $(k).onclick = async () => {
  const { text } = await call('paste');
  if (!text) return said($(k), 'Empty');
  $(box).value = text; $('msg').textContent = ''; boxMode(); $(box).focus();
};
$('copyLink').onclick = async () => { const t = $('link').value.trim(); if (t) await call('copyText', t); said($('copyLink'), t ? 'Copied' : 'Empty'); };
$('done').onclick = () => call('closeBrowse');
$('back').onclick = () => call('back');
const use = async (only, as) => {
  const all = ['useSong', 'useList', 'useMusic'].map($); all.forEach((b) => { b.disabled = true; });
  try { const r = await call('usePick', only, as); if (r.error) $('picked').textContent = r.error; else if (as) showTab('soundp'); } finally { all.forEach((b) => { b.disabled = false; }); }
};
$('useMusic').onclick = () => use(state.pick && state.pick.list ? undefined : 'video', 'music');
$('goMusic').onclick = async () => {
  $('msg').textContent = ''; $('goMusic').disabled = true;
  try { const r = await call('add', $('link').value, undefined, undefined, 'music'); if (r.error) $('msg').textContent = r.error; else { $('link').value = ''; boxMode(); showTab('soundp'); } } finally { $('goMusic').disabled = false; }
};
const random = async (g) => { await call('random', g); showTab(state.randomAs === 'music' ? 'soundp' : 'walls'); };
$('random').onclick = () => random(); $('random2').onclick = () => random($('genre').value); $('genre').onchange = () => call('set', 'radio', $('genre').value);
$('keep').onclick = () => call('keepSong');
$('mkeep').onclick = () => call('keepSong', true); $('sleep').onchange = () => call('sleep', Number($('sleep').value));
$('addMusic').onclick = async () => { const r = await call('addMusic'); if (r.error) $('mstatus').textContent = r.error; };
const look = () => call('look', state.current, { bright: +$('lb').value, blur: +$('lf').value, color: +$('lc').value });
for (const k of ['lb', 'lf', 'lc']) $(k).oninput = look;
$('lookreset').onclick = () => call('look', state.current, null);
for (const [k, c] of [['cbase', 'base'], ['caccent', 'accent']]) $(k).oninput = () => call('set', 'theme', { ...state.theme, name: 'custom', [c]: $(k).value });
for (const [k, c] of [['clockon', 'on'], ['clockdate', 'date'], ['clock24', 'h24'], ['clockweather', 'weather']]) $(k).onchange = () => call('clock', { [c]: $(k).checked });
for (const [k, t] of [['tl', 'Top left'], ['tc', 'Top center'], ['tr', 'Top right'], ['ml', 'Middle left'], ['mc', 'Center'], ['mr', 'Middle right'], ['bl', 'Bottom left'], ['bc', 'Bottom center'], ['br', 'Bottom right']]) {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.title = t; b.setAttribute('aria-label', t); b.append(document.createElement('i')); b.onclick = () => call('lyrics', { place: k }); $('lyrplace').append(b);
}
$('lyron').onchange = () => call('lyrics', { on: $('lyron').checked }); $('lyrclear').oninput = () => call('lyrics', { clear: +$('lyrclear').value });
for (const [k, c] of [['lyrtint', 'tint'], ['lyrsize', 'size'], ['lyrlines', 'lines']]) $(k).onchange = () => call('lyrics', { [c]: $(k).value });
$('lyrshift').oninput = () => state.lyricsNow && call('lyricsShift', state.lyricsNow.id, +$('lyrshift').value); $('lyrreset').onclick = () => { $('lyrshift').value = 0; $('lyrshift').oninput(); };
$('clockcorner').onchange = () => call('clock', { corner: $('clockcorner').value }); $('unit').onchange = () => call('clock', { unit: $('unit').value });
$('placeform').onsubmit = async (e) => {
  e.preventDefault(); $('placemsg').textContent = ''; $('places').replaceChildren();
  const r = await call('findPlace', $('placeq').value); if (r.error) { $('placemsg').textContent = r.error; return; }
  $('places').replaceChildren(...r.places.map((p) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = p.name; b.onclick = () => { $('places').replaceChildren(); $('placeq').value = ''; call('clock', { place: p }); }; return b; }));
};
$('rulescan').onclick = () => call('apps');
$('ruleadd').onclick = async () => { if (!$('ruleapp').value) return $('ruleapp').focus(); if (!$('rulepick').value) return $('rulepick').focus(); await call('rule', $('ruleapp').value, $('rulepick').value); $('ruleapp').value = ''; $('rulepick').value = ''; };
for (const k of ['backup', 'restore']) $(k).onclick = async () => { $('backmsg').textContent = $('backerr').textContent = ''; const r = await call(k); if (k === 'restore' && r.done) tried.clear(); $('backmsg').textContent = r.done || ''; $('backerr').textContent = r.error || ''; };
$('mnext').onclick = () => call('musicNext'); $('mprev').onclick = () => call('musicPrev'); $('mstop').onclick = () => call('stopMusic'); $('mstart').onclick = () => call('playMusic', state.music);
$('upcheck').onclick = () => { $('upmsg').textContent = ''; call('checkUpdate'); };
$('upnow').onclick = async () => { const r = await call('updateNow'); $('upmsg').textContent = r.error || ''; };
$('addFiles').onclick = async () => { const r = await call('addFiles'); $('msg').textContent = r.error || ''; };
const sched = async (o) => { const r = await call('sched', o); $('schedmsg').textContent = r.error || ''; };
$('schedon').onchange = () => sched({ on: $('schedon').checked });
for (const k of ['day', 'night', 'dayPick', 'nightPick']) $(k).onchange = () => sched({ [k]: $(k).value });
for (const k of ['walls', 'tvp', 'podp', 'soundp', 'editp', 'lookp', 'setp']) $('tab-' + k).onclick = () => { showTab(k); if (k === 'setp') call('apps'); };
$('nav').querySelector('[role=tablist]').onkeydown = (e) => {
  const all = ['walls', 'tvp', 'podp', 'soundp', 'editp', 'lookp', 'setp'], d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
  showTab(all[(all.indexOf(shown) + d + all.length) % all.length]); $('tab-' + shown).focus();
};
$('useSong').onclick = () => use('video');
$('useList').onclick = () => use();
app.onState(render); call('state');
// A thumbnail that can't load leaves a plain dark tile, not a broken-picture icon.
addEventListener('error', (e) => { 
  if (!(e.target instanceof HTMLImageElement)) return;
  if (e.target.id === 'shot' || e.target.id === 'mshot') { e.target.style.visibility = 'hidden'; return; }
  const d = document.createElement('div'); d.className = 'blank'; e.target.replaceWith(d);
 }, true);
$('shot').onload = () => { $('shot').style.visibility = ''; };
