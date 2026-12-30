'use strict';
// A deck is one thing playing: the main wallpaper, one extra screen's wallpaper, or the music player.
let lastSeq = 0; // every video ever started gets its own number, so late news about an old one can be ignored

function shuffled(a, first) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  if (first && a.includes(first)) a = [first, ...a.filter((x) => x !== first)];
  return a;
}

const ERRORS = {
  2: "YouTube didn't recognise this video.",
  5: "YouTube's player couldn't play this video.",
  100: 'This video was removed or is private.',
  101: "The video's owner doesn't allow it to play outside YouTube. Try another upload of it.",
  153: 'YouTube refused to load its player. Turn the wallpaper off and on again.',
  file: "This file can't be played. It may have been moved or deleted, or be in a format Backdrop can't read. MP4 and WebM work best.",
};
ERRORS[150] = ERRORS[101];

class Deck {
  /** ctx: { store(), save(), selected(), select(id), pool(), changed(deck), gaveUp(deck, text), playing(deck) } */
  constructor(name, ctx) { this.name = name; this.ctx = ctx; this.trail = []; this.reset(); } // trail = what has played, for Previous
  reset() { this.queue = []; this.pos = 0; this.seq = 0; this.resolving = null; this.now = null; this.fails = 0; this.played = 0; this.from = 0; this.status = { kind: 'idle' }; }
  get store() { return this.ctx.store(); }
  get video() { const id = this.ctx.selected(); if (id === 'radio' || id === 'scene') return this.ctx.radio(id); return this.store.videos.find((v) => v.id === id) || null; }
  others() { const v = this.video; return this.ctx.pool().filter((x) => x !== v); }
  canAdvance() { const v = this.video; return !!v && (!!v.radio || (!!v.list && this.queue.length > 1) || this.others().length > 0); }

  show(i) { this.pos = i; this.seq = ++lastSeq; this.played = 0; this.from = 0; this.now = { id: this.queue[i], title: '' }; this.status = { kind: 'loading' }; }
  fill(v, first) {
    this.queue = this.store.shuffle ? shuffled(v.items, first) : [...v.items];
    this.show(Math.max(0, this.queue.indexOf(first)));
  }
  /** Playlists are looked up fresh each time, so new videos show up. */
  begin(v) {
    this.ctx.select(v.id); this.ctx.save(); this.resolving = null; this.now = null;
    if (v.radio && v.items) { this.queue = [v.pick(this.ctx.favorites(v), this.store.stills)]; this.show(0); }
    else if (v.list) { this.resolving = v.list; this.queue = []; this.seq = ++lastSeq; this.status = { kind: 'loading' }; }
    else { this.queue = [v.id]; this.show(0); }
  }
  /** The player window is new: load the same video again in it. */
  reload() { if (this.now) { this.seq = ++lastSeq; this.status = { kind: 'loading' }; } else if (!this.resolving && this.video) this.begin(this.video); }
  /** Plays another upload of the same song in this one's place. Nothing saved is changed. */
  swap(id) { const orig = this.queue[this.pos]; this.forget(); this.queue[this.pos] = id; this.show(this.pos); this.now.swapped = true; this.now.orig = orig; this.ctx.changed(this); }
  /** Keeps the current song out of Previous: it's being replaced or skipped. */
  forget() { const t = this.trail[this.trail.length - 1]; if (t && this.now && t.id === this.now.id) this.trail.pop(); }
  remember() {
    const v = this.ctx.selected(), t = this.trail[this.trail.length - 1];
    if (t && t.v === v && t.id === this.now.id) return;
    this.trail.push({ v, id: this.now.id, orig: this.now.orig }); if (this.trail.length > 100) this.trail.shift();
  }
  saved(id) { return id === 'radio' || id === 'scene' || this.store.videos.some((x) => x.id === id); }
  /** How far back the trail goes, not counting what's on now or wallpapers since removed. */
  earlier() {
    const t = this.trail.filter((x) => this.saved(x.v)), last = t[t.length - 1];
    if (last && this.now && last.v === this.ctx.selected() && last.id === this.now.id) t.pop();
    return t;
  }
  canPrevious() { return !!this.video && this.earlier().length > 0; }
  previous() {
    const t = this.earlier(), to = t[t.length - 1]; if (!this.video || !to) return;
    this.trail = t; this.ctx.select(to.v); this.ctx.save(); this.resolving = null; this.fails = 0;
    const v = this.video, id = to.orig || to.id;
    if (v.list && !v.radio && v.items && v.items.includes(id)) { if (this.queue.includes(id)) this.show(this.queue.indexOf(id)); else this.fill(v, id); }
    else { this.queue = [id]; this.show(0); }
    if (to.orig) { this.queue[this.pos] = to.id; this.now = { id: to.id, title: '', swapped: true, orig: to.orig }; }
    this.ctx.changed(this);
  }

  advance() {
    const v = this.video; if (!v || this.resolving) return;
    if (v.radio) { v.next(); this.begin(v); return this.ctx.changed(this); }
    const rest = this.others();
    if (this.pos + 1 < this.queue.length) this.show(this.pos + 1);
    else if (rest.length) {
      const pool = this.ctx.pool(), i = pool.indexOf(v);
      const lot = rest.concat(rest.filter((x) => x.fav), rest.filter((x) => x.fav)); // favorites get three tickets
      this.begin(this.store.shuffle ? lot[Math.floor(Math.random() * lot.length)] : pool[(i + 1) % pool.length]);
    } else if (v.list) this.fill(v, null);
    else this.show(0);
    this.ctx.changed(this);
  }
  /** A video wouldn't play: skip it if there is something else, otherwise say why. */
  failed(text) {
    if (this.canAdvance() && ++this.fails < 10) { this.resolving = null; return this.advance(); }
    this.reset(); this.status = { kind: 'error', text };
    this.ctx.gaveUp(this, text);
  }
  reshuffle() {
    const v = this.video; if (!v || !v.list || v.radio || !this.now || this.resolving) return;
    this.queue = this.store.shuffle ? shuffled(v.items, this.now.id) : [...v.items];
    this.pos = Math.max(0, this.queue.indexOf(this.now.id));
  }
  config(media) {
    const v = this.video; if (!v) return null;
    return {
      seq: this.seq, id: this.now && this.now.id, resolve: this.resolving, src: v.file ? `${media}/f/${v.id}` : null, ar: v.ar || 0, vertical: !!v.vertical,
      label: v.audio ? v.title : '', from: this.from, // from = where a moved player picks up again
      start: v.list || (this.now && this.now.swapped) ? 0 : v.start || 0, end: v.list || (this.now && this.now.swapped) ? 0 : v.end || 0,
      loop: !this.canAdvance() || (this.name !== 'music' && v.id !== 'radio' && this.store.every > 0),
    };
  }
  /** News from the player window. */
  hear(type, data = {}) {
    if (data.seq !== undefined && data.seq !== this.seq) return;
    if (data.list && data.list !== this.resolving) return;
    const v = this.video; if (!v) return;
    if (type === 'list' && v.radio) {
      this.resolving = null; v.learn(data.ids.filter((x) => /^[\w-]{11}$/.test(x)));
      this.begin(v); return this.ctx.changed(this);
    }
    if (type === 'list') {
      this.resolving = null; v.items = data.ids.filter((x) => /^[\w-]{11}$/.test(x)); this.ctx.save();
      this.fill(v, v.first); v.first = null; return this.ctx.changed(this);
    }
    if (type === 'nolist') {
      if (v.radio) v.drop();
      else       if (v.items && v.items.length) { this.resolving = null; this.fill(v, null); return this.ctx.changed(this); }
      return this.failed("YouTube wouldn't open that playlist. It has to be public or unlisted, unless you're signed in to the account that owns it.");
    }
    if (type === 'ended') return this.advance();
    if (type === 'offline') { this.status = { kind: 'error', text: "Can't reach YouTube. Retrying until you're back online." }; return this.ctx.changed(this, true); }
    if (type === 'error') return this.failed(ERRORS[data.code] || `YouTube reported error ${data.code}.`);
    if (type === 'playing' && this.now) {
      this.status = { kind: 'playing' }; this.remember(); this.fails = 0; this.from = 0; this.now.title = data.title || v.title || ''; this.now.by = data.author || ''; this.now.secs = data.duration || 0;
      if (!v.list && !this.now.swapped) {
        const was = v.title + '|' + v.duration;
        if (data.title && !v.title) v.title = data.title;
        if (data.duration) v.duration = data.duration;
        if (was !== v.title + '|' + v.duration) this.ctx.save();
      }
      this.ctx.playing(this);
    }
  }
}
module.exports = { Deck, shuffled };
