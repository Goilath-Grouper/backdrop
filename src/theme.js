'use strict';
// Works out all of the app's colors from two: a background and an outline color. Used by the app and its window.
(function () {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (c) => '#' + c.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * k)); };
  const light = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const THEMES = {
    red: ['Red and gold', '#7d0f19', '#f4c550'], black: ['Black and gold', '#17150f', '#e8b93f'], blue: ['Blue and silver', '#12305c', '#d3dce8'],
    green: ['Green and gold', '#0f4a2e', '#f0c65a'], purple: ['Purple and pink', '#3c1a5e', '#ff9ad5'], orange: ['Charcoal and orange', '#26282c', '#ff9d42'],
  };
  /** Any two colors work: the background is darkened and the outline lightened until everything can be read. */
  function colors(theme) {
    const t = THEMES[theme.name] || [null, theme.base, theme.accent];
    let bg = t[1], go = t[2];
    if (theme.name === 'red') return { bg, panel: '#690c15', deep: '#3a060b', btn: '#570a12', hover: '#8f1a25', line: '#d8a740', text: '#fff4df', dim: '#f3cfb4', go, bright: '#ffd873' };
    let text, dim;
    for (let i = 0; i < 40; i++) {
      text = mix('#ffffff', go, 0.08); dim = mix(text, bg, 0.2);
      if (contrast(dim, mix(bg, '#ffffff', 0.1)) < 5.2) bg = mix(bg, '#000000', 0.08);
      else if (contrast(go, bg) < 5.2) go = mix(go, '#ffffff', 0.1);
      else break;
    }
    return { bg, panel: mix(bg, '#000000', 0.2), deep: mix(bg, '#000000', 0.58), btn: mix(bg, '#000000', 0.32), hover: mix(bg, '#ffffff', 0.1), line: mix(go, '#000000', 0.12), text, dim, go, bright: mix(go, '#ffffff', 0.25) };
  }
  const valid = (x) => !!x && (x.name === 'custom' || Object.hasOwn(THEMES, x.name)) && [x.base, x.accent].every((c) => /^#[0-9a-f]{6}$/i.test(c));
  const api = { THEMES, colors, contrast, valid };
  if (typeof module === 'object' && module.exports) module.exports = api; else window.Theme = api;
})();
