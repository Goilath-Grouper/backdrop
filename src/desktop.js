'use strict';
const native = require('./desktop.node'); // built from native/desktop.c
const hwnd = (win) => Number(win.getNativeWindowHandle().readBigInt64LE(0));
const box = (r) => [r.x, r.y, r.width, r.height].map(Math.round);
module.exports = {
  /** rect = physical screen pixels. Returns the desktop layer's handle. */
  attach(win, rect) {
    const parent = native.attach(hwnd(win), ...box(rect));
    if (!parent) throw new Error("Couldn't find the Windows desktop layer.");
    return parent;
  },
  health: (win) => Number(native.health(hwnd(win))),
  covers: (rect) => native.covers(...box(rect)),
  place: (win, parent, rect) => native.place(hwnd(win), parent, ...box(rect)),
  alive: native.alive, cover: native.cover, apps: native.apps, restorePicture: native.restore,
};
