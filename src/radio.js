'use strict';
// Random picks: chooses a playlist for the theme, then a video in it. The playlists live on YouTube, so they keep getting new videos.
const GENRES = {
  hits: ['Current hits', ['PL4fGSI1pDJn61unMfmrUSz68RT8IFFnks', 'PL4fGSI1pDJn6O1LS0XSdF3RyO0Rq_LDeI', 'PLs6fsvv-vtjTfk2U9TrXYp-vZAhHu1jUV', 'PLxA687tYuMWjrFhZTNBtk13YUL2TkwUnU']],
  rock: ['Classic rock', ['PLnPDJT0PNi8rvBn3-JHE2OxkUM1ugJo5G']],
  metal: ['Metal', ['PLhQCJTkrHOwSX8LUnIMgaTq3chP1tiTut', 'PLmXxqSJJq-yUwqtbp8MHBoTDoDULMoViq', 'PLEfQxZuG5xuyph17c6x71lJwt84inmj-Z']],
  hiphop: ['Hip-hop', ['PL147KeAbZcBNVt1EPjwjVEdivocWEox2u', 'PLSWCsoPtgnnbiu7esnhiBhBErrT8ZnzRm', 'PLbmMSYVNyNwAOpG4iubZyvFuUBicPoLr6', 'PLH2O4hYQv4GW0YeEkkYxlLHHlPY3BqsVH']],
  country: ['Country', ['PL6Go6XFhidEDLAJebx5ommjzInyss-GxJ', 'PLf4pgbVMGVM5FWntJQL64m9QQUYoVngJL', 'PLZ6afNou8CGvt2mmqrelvRoY5M3kgN-XL']],
  dance: ['Dance and EDM', ['PLw-VjHDlEOgs658kAHR_LAaILBXb-s6Q5', 'PLvFYFNbi-IBFlfkudHP01yYR5xieDAE-L', 'PLgzTt0k8mXzHksBAyoa15hjvGBfwaZ2fY']],
  soul: ['Soul and R&B', ['PLFgm_LJYNEttRTuvpr2qnZ3n697sWcHli', 'PLWmVYvEAB2e4']],
};
const SCENES = {
  cars: ['Cars', ['PLSBx4JCMOmydUqMdT53GUDZX-73_n_TRg', 'PLeDEe_Jzmb55jc1ONMbR60HsxWvVtCpzC', 'PLsy57CGksl0FdcRRGZ7HzpWu549O03Y0m', 'PLgqcofVzLrU_5yHhJZBjHtKKUktsuOosI']],
  drives: ['Night drives', ['PLSWCli2c01_BeLnyDjcAq0iyDLAj8KYw1', 'PLXEvKT9Phhe0']],
  rain: ['Rain', ['PLGJ3puZMFDe5eJ5iRv4jKedHgmZ246A0H', 'PLKKSrjgio0nHp91EJxuhaTOR3IR2GgJFr']],
  space: ['Space', ['PLqdmqGZsQCDWH5W_zZfEh-0vT_Nd-6GcB', 'PLotFbe2VupLZdZiXrh_kgZpiHRldCSsTw', 'PLToFmxqKgecVDYAPtxQrfjlG0ddSk1w36', 'PLcjwogLVwNtGxHKw2v8m8VIsJBg5nh5me']],
  cities: ['Cities at night', ['PLdVxnHDDc-sI', 'PLFMu-E1dd7ao', 'PL0eFt2-5YwuqO3PfjeLfQ3WCP81YnYnkR']],
  nature: ['Nature', ['PLbWPytS1GWJJFOIlRrqNDdekyUvc72JZz', 'PLlgKGpEsUUBj5e9C97JU8FqWoFPYWh9X5', 'PLBTZPjL0Vx-3xoIO7tLweNyOZ8zwD4N_u']],
  christmas: ['Christmas', ['PLydckRHrXdBuXiiUeMvvBdwCU5sRiDCk0', 'PLXYQD9PLz8NlbQhHAqYciJEu8ZmB0c6e3', 'PLEFWqHOpUjgFJD_S3DdUbtzWNu9LdP5G-'], true],
  halloween: ['Halloween', ['PLvTaXqHhgyZ72GcJe45Sh8c9d38nHCIe6', 'PLsdzq3PnsMEIjhqFXsexf18CkMKW_mntX', 'PLizFSdWICwGUvK0w_pb9wX7sycMyxZTd7'], true],
  fireworks: ['Fireworks', ['PLn-8Hk3LGH4rD8w8OQT5a609giA3cgG5y', 'PLh-tPLJ7RNDdZ_teLaMJlKfozmHV9eRJS'], true],
}; // true = a holiday theme, left out of "every theme"
const KINDS = { radio: { table: GENRES, name: 'Random songs', all: 'every genre' }, scene: { table: SCENES, name: 'Random wallpapers', all: 'every theme' } };

/** Holidays as [id, name, from month-day, to month-day, usual theme] */
const HOLIDAYS = [
  ['newyear', "New Year's", 1231, 101, 's:fireworks'], ['july4', 'Fourth of July', 701, 705, 's:fireworks'],
  ['halloween', 'Halloween', 1015, 1031, 's:halloween'], ['christmas', 'Christmas', 1201, 1226, 's:christmas'],
];
function holidayOn(date) {
  const n = (date.getMonth() + 1) * 100 + date.getDate();
  const h = HOLIDAYS.find(([, , a, b]) => (a <= b ? n >= a && n <= b : n >= a || n <= b));
  return h ? h[0] : '';
}
const any = (a) => a[Math.floor(Math.random() * a.length)];

/** Behaves like a saved playlist, but every step is a fresh random pick. */
class Radio {
  constructor(kind, theme) { this.id = kind; this.radio = true; this.kind = KINDS[kind]; this.known = {}; this.bad = new Set(); this.recent = []; this.tune(theme); }
  tune(theme) { this.theme = Object.hasOwn(this.kind.table, theme) ? theme : 'any'; this.next(); }
  get title() { return `${this.kind.name}: ${this.theme === 'any' ? this.kind.all : this.kind.table[this.theme][0]}`; }
  get items() { return this.known[this.list] || null; }
  next() {
    const t = this.kind.table, all = this.theme === 'any' ? Object.keys(t).filter((k) => !t[k][2]) : [this.theme];
    const from = (g) => t[g][1].filter((l) => !this.bad.has(l));
    let left = all.filter((g) => from(g).length);
    if (!left.length) { this.bad.clear(); left = all; }
    this.list = any(from(any(left)));
  }
  learn(ids) { this.known[this.list] = ids; }
  drop() { this.bad.add(this.list); }
  /** favorites come up about every fourth time; stills are videos that turned out to be just a picture. */
  pick(favorites = [], stills = []) {
    const lately = (a, n) => a.filter((x) => !this.recent.slice(0, n).includes(x));
    const loved = lately(favorites, 12), good = this.items.filter((x) => !stills.includes(x)), from = good.length ? good : this.items, fresh = lately(from, 60);
    const id = loved.length && Math.random() < 0.25 ? any(loved) : any(fresh.length ? fresh : from);
    this.recent = [id, ...this.recent].slice(0, 60); return id;
  }
}
module.exports = { Radio, GENRES, SCENES, KINDS, HOLIDAYS, holidayOn };
