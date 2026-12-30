// Trames manga : rendu non destructif en points noirs purs, avec cache par calque.

import { S } from './state.js';

export const TONE_DEFAULT = Object.freeze({ on: true, lpi: 60, angle: 45 });
const DPI = 300;

/* Seuils : TABLE[spot] = fraction de la cellule noircie avant ce pixel (0..254). */
const BINS = 1024, TABLE = new Uint8Array(BINS);
const binOf = v => Math.min(BINS - 1, ((v + 2) / 4 * BINS) | 0);
{
  const hist = new Uint32Array(BINS), N = 256;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    hist[binOf(Math.cos(2 * Math.PI * (i + 0.5) / N) + Math.cos(2 * Math.PI * (j + 0.5) / N))]++;
  }
  let above = 0;
  for (let b = BINS - 1; b >= 0; b--) {
    TABLE[b] = Math.min(254, Math.round((above + hist[b] / 2) / (N * N) * 255));
    above += hist[b];
  }
}

const maps = new Map();
function thresholds(lpi, angle) {
  const key = [S.W, S.H, lpi, angle].join();
  let m = maps.get(key);
  if (m) return m;
  const k = 2 * Math.PI * lpi / DPI, a = angle * Math.PI / 180, c = Math.cos(a) * k, s = Math.sin(a) * k;
  m = new Uint8Array(S.W * S.H);
  for (let y = 0, o = 0; y < S.H; y++) {
    for (let x = 0; x < S.W; x++, o++) {
      const u = (x + 0.5) * c + (y + 0.5) * s, v = (y + 0.5) * c - (x + 0.5) * s;
      m[o] = TABLE[binOf(Math.cos(u) + Math.cos(v))];
    }
  }
  if (maps.size >= 3) maps.delete(maps.keys().next().value);
  maps.set(key, m);
  return m;
}

const cache = new WeakMap();
const union = (a, b) => a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : b.slice();

/* Signale que des pixels (ou le masque) d'un calque ont changé dans ce rectangle. */
export function toneDirty(l, x0, y0, x1, y1) {
  if (l) l.rev = (l.rev || 0) + 1; // lu par la sauvegarde automatique
  const e = l && cache.get(l);
  if (e && x1 > x0 && y1 > y0) e.dirty = union(e.dirty, [x0, y0, x1, y1]);
}

/* src / maskC : canvas à tramer ; live : trait en cours (seule sa zone récente est recalculée). */
export function toneCanvas(l, src, maskC, live) {
  const { lpi, angle } = l.tone;
  const key = [S.W, S.H, lpi, angle, l.op].join();
  const mask = l.mask && l.mask.vis ? l.mask.c : null;
  let e = cache.get(l);
  if (!e) {
    e = { c: document.createElement('canvas'), key: '', mask: null, dirty: null };
    cache.set(l, e);
  }
  if (e.c.width !== S.W || e.c.height !== S.H) { e.c.width = S.W; e.c.height = S.H; e.key = ''; }
  if (live && live.toneRect) { e.dirty = union(e.dirty, live.toneRect); live.toneRect = null; }
  if (e.key !== key || e.mask !== mask) { e.key = key; e.mask = mask; e.dirty = [0, 0, S.W, S.H]; }
  if (!e.dirty) return e.c;

  const x0 = Math.max(0, Math.floor(e.dirty[0])), y0 = Math.max(0, Math.floor(e.dirty[1]));
  const w = Math.min(S.W, Math.ceil(e.dirty[2])) - x0, h = Math.min(S.H, Math.ceil(e.dirty[3])) - y0;
  e.dirty = null;
  if (w <= 0 || h <= 0) return e.c;

  const d = src.getContext('2d').getImageData(x0, y0, w, h).data;
  const md = maskC ? maskC.getContext('2d').getImageData(x0, y0, w, h).data : null;
  const ctx = e.c.getContext('2d'), out = ctx.createImageData(w, h), od = out.data;
  const T = thresholds(lpi, angle), op = l.op;
  for (let j = 0, i = 0; j < h; j++) {
    let t = (y0 + j) * S.W + x0;
    for (let x = 0; x < w; x++, i += 4, t++) {
      let a = d[i + 3];
      if (!a) continue;
      if (md) a = a * md[i + 3] / 255;
      const dark = (255 - (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2])) * a / 255 * op;
      if (dark > T[t]) od[i + 3] = 255;
    }
  }
  ctx.putImageData(out, x0, y0);
  return e.c;
}
