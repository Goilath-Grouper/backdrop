'use strict';
// Random songs: picks a playlist for the genre, then a song in it. The playlists live on YouTube, so they keep getting new songs.
const GENRES = {
  hits: ['Current hits', ['PL4fGSI1pDJn61unMfmrUSz68RT8IFFnks', 'PL4fGSI1pDJn6O1LS0XSdF3RyO0Rq_LDeI', 'PLs6fsvv-vtjTfk2U9TrXYp-vZAhHu1jUV', 'PLxA687tYuMWjrFhZTNBtk13YUL2TkwUnU']],
  rock: ['Classic rock', ['PLnPDJT0PNi8rvBn3-JHE2OxkUM1ugJo5G']],
  metal: ['Metal', ['PLhQCJTkrHOwSX8LUnIMgaTq3chP1tiTut', 'PLmXxqSJJq-yUwqtbp8MHBoTDoDULMoViq', 'PLEfQxZuG5xuyph17c6x71lJwt84inmj-Z']],
  hiphop: ['Hip-hop', ['PL147KeAbZcBNVt1EPjwjVEdivocWEox2u', 'PLSWCsoPtgnnbiu7esnhiBhBErrT8ZnzRm', 'PLbmMSYVNyNwAOpG4iubZyvFuUBicPoLr6', 'PLH2O4hYQv4GW0YeEkkYxlLHHlPY3BqsVH']],
  country: ['Country', ['PL6Go6XFhidEDLAJebx5ommjzInyss-GxJ', 'PLf4pgbVMGVM5FWntJQL64m9QQUYoVngJL', 'PLZ6afNou8CGvt2mmqrelvRoY5M3kgN-XL']],
  dance: ['Dance and EDM', ['PLw-VjHDlEOgs658kAHR_LAaILBXb-s6Q5', 'PLvFYFNbi-IBFlfkudHP01yYR5xieDAE-L', 'PLgzTt0k8mXzHksBAyoa15hjvGBfwaZ2fY']],
  soul: ['Soul and R&B', ['PLFgm_LJYNEttRTuvpr2qnZ3n697sWcHli', 'PLWmVYvEAB2e4']],
};
const any = (a) => a[Math.floor(Math.random() * a.length)];

/** Behaves like a saved playlist, but every step is a fresh random pick. */
class Radio {
  constructor(genre) { this.id = 'radio'; this.radio = true; this.music = true; this.known = {}; this.bad = new Set(); this.recent = []; this.tune(genre); }
  tune(genre) { this.genre = Object.hasOwn(GENRES, genre) ? genre : 'any'; this.next(); }
  get title() { return 'Random songs: ' + (this.genre === 'any' ? 'every genre' : GENRES[this.genre][0]); }
  get items() { return this.known[this.list] || null; }
  next() {
    const from = (g) => GENRES[g][1].filter((l) => !this.bad.has(l));
    let genres = (this.genre === 'any' ? Object.keys(GENRES) : [this.genre]).filter((g) => from(g).length);
    if (!genres.length) { this.bad.clear(); genres = this.genre === 'any' ? Object.keys(GENRES) : [this.genre]; }
    this.list = any(from(any(genres)));
  }
  learn(ids) { this.known[this.list] = ids; }
  drop() { this.bad.add(this.list); }
  pick() {
    const fresh = this.items.filter((x) => !this.recent.includes(x)), id = any(fresh.length ? fresh : this.items);
    this.recent = [id, ...this.recent].slice(0, 60); return id;
  }
}
module.exports = { Radio, GENRES };
