// Outils de dessin, sélection, remplissage, pipette, transformation et courbes.

import {
  S, $, clamp, el, ib, say, hexToRgb, rgbToHex, rgbLum01, hexLum01,
  getEditTarget, activeTargetCanvas, EMPTY_RECT, screenToDoc, saveToolOpts,
  snapshotState
} from './state.js';
import { pushEntry, pushState, pushPixelRect } from './history.js';
import { toneDirty } from './tone.js';
import {
  draw, hasSel, ensureSelWork, maskStrokeApply, renderNodeList, trCorners
} from './render.js';
import { solve } from './perspective.js';

/* ---------- pinceaux ---------- */
const GR = 256;
const grain = new Float32Array(GR * GR);
for (let i = 0; i < grain.length; i++) grain[i] = Math.random();

/* Fiches des pinceaux : un nouveau pinceau = une nouvelle fiche.
   press : pression brute -> 0..1 ; radius : demi-largeur ; alpha : multiplicateur d'opacité. */
const soft1 = () => 1, soft13 = pr => Math.pow(clamp(pr, 0, 1), 1.3), half = size => size / 2;
const BRUSHES = {
  encre: {
    press: pr => clamp(pr / 0.8, 0, 1),
    radius: (size, press) => { const m = S.toolOpts.encre.min / 100; return size / 2 * (m + (1 - m) * press); },
    alpha: soft1, soft: soft1, grain: 0, spacing: r => Math.max(0.35, r * 0.16)
  },
  fin: { press: soft13, radius: half, alpha: p => p, soft: soft1, grain: 0.45 },
  gras: { press: soft13, radius: (size, p, tilt) => size / 2 * (1 + tilt * 1.8), alpha: p => p, soft: r => Math.max(1, r * 0.6), grain: 0.85 },
  gomme: {
    press: pr => clamp(pr / 0.65, 0, 1),
    radius: (size, press) => {
      if (S.toolOpts.gomme.mode !== 'size') return size / 2;
      const m = S.toolOpts.gomme.min / 100;
      return size / 2 * (m + (1 - m) * press);
    },
    alpha: p => S.toolOpts.gomme.mode === 'size' ? 1 : p,
    soft: soft1, grain: 0,
    // En mode taille, l'espacement suit la largeur réelle pour garder un trait continu.
    spacing: (r, size) => S.toolOpts.gomme.mode === 'size' ? Math.max(0.5, r * 0.16) : Math.max(0.5, size * 0.07)
  }
};

export function dab(x, y, pr, tilt) {
  const cur = S.cur;
  const b = S.brush[cur.t];
  const def = BRUSHES[cur.t], press = def.press(pr);
  let r = def.radius(b.size, press, tilt), k = b.op / 100 * 255 * def.alpha(press);
  const hard = S.toolOpts[cur.t]?.aa === false;
  // Rayon min 0.72 px sans anticrénelage : évite les trous sur les traits fins diagonaux.
  if (hard) r = Math.max(r, 0.72);
  else if (r < 0.6) { k *= r / 0.6; r = 0.6; }
  const x0 = Math.max(0, Math.floor(x - r - 1)), x1 = Math.min(S.W - 1, Math.ceil(x + r + 1));
  const y0 = Math.max(0, Math.floor(y - r - 1)), y1 = Math.min(S.H - 1, Math.ceil(y + r + 1));
  if (x1 < x0 || y1 < y0) return;
  const soft = def.soft(r), gAmt = def.grain;
  const amask = S.amask;
  for (let j = y0; j <= y1; j++) {
    for (let i = x0; i <= x1; i++) {
      const dist = Math.hypot(i + 0.5 - x, j + 0.5 - y);
      let cv;
      if (hard) {
        // Bord dur calé sur le vrai rayon r (identique à soft=1 avec gras).
        if (dist > r) continue;
        cv = 1;
      } else {
        cv = (r + 0.5 - dist) / soft;
        if (cv <= 0) continue;
        if (cv > 1) cv = 1;
      }
      let a = cv * k;
      if (gAmt) a *= 1 - gAmt * grain[(j & 255) * GR + (i & 255)] * (1.2 - press * 0.5);
      const o = (j * S.W + i) * 4;
      if (a > amask[o + 3]) {
        amask[o] = cur.rgb[0];
        amask[o + 1] = cur.rgb[1];
        amask[o + 2] = cur.rgb[2];
        amask[o + 3] = a;
      }
    }
  }
  const q = cur.box;
  q[0] = Math.min(q[0], x0); q[1] = Math.min(q[1], y0);
  q[2] = Math.max(q[2], x1 + 1); q[3] = Math.max(q[3], y1 + 1);
  const f = cur.fresh;
  f[0] = Math.min(f[0], x0); f[1] = Math.min(f[1], y0);
  f[2] = Math.max(f[2], x1 + 1); f[3] = Math.max(f[3], y1 + 1);
}

export function paintTo(p) {
  const cur = S.cur;
  const a = cur.last;
  if (!a) { dab(p.x, p.y, p.pr, p.tilt); cur.last = p; return; }
  const d = Math.hypot(p.x - a.x, p.y - a.y);
  const def = BRUSHES[cur.t], size = S.brush[cur.t].size;
  // Encre et gomme (mode taille) : l'espacement suit la largeur réelle pour éviter les pointillés.
  const sp = def.spacing
    ? def.spacing(def.radius(size, def.press(Math.min(a.pr, p.pr)), p.tilt), size)
    : Math.max(0.5, size * 0.07);
  const n = Math.floor(d / sp);
  if (!n) return;
  for (let i = 1; i <= n; i++) {
    const t = i * sp / d;
    dab(a.x + (p.x - a.x) * t, a.y + (p.y - a.y) * t, a.pr + (p.pr - a.pr) * t, p.tilt);
  }
  const t = n * sp / d;
  cur.last = { x: a.x + (p.x - a.x) * t, y: a.y + (p.y - a.y) * t, pr: a.pr + (p.pr - a.pr) * t, tilt: p.tilt };
}

export function flushStroke() {
  const f = S.cur.fresh;
  if (f[2] > f[0]) S.sx.putImageData(S.sdata, 0, 0, f[0], f[1], f[2] - f[0], f[3] - f[1]);
  if (f[2] > f[0]) {
    const r = S.cur.toneRect;
    S.cur.toneRect = r ? [Math.min(r[0], f[0]), Math.min(r[1], f[1]), Math.max(r[2], f[2]), Math.max(r[3], f[3])] : f.slice();
  }
  if (f[2] > f[0]) {
    const r = S.cur.compRect;
    S.cur.compRect = r ? [Math.min(r[0], f[0]), Math.min(r[1], f[1]), Math.max(r[2], f[2]), Math.max(r[3], f[3])] : f.slice();
  }
  S.cur.fresh = EMPTY_RECT();
}

export function projectStroke(p) {
  if (!S.cur.line) return p;
  const s = S.cur.start, { ux, uy } = S.cur.line;
  const t = (p.x - s.x) * ux + (p.y - s.y) * uy;
  return { x: s.x + ux * t, y: s.y + uy * t, pr: p.pr, tilt: p.tilt };
}

/* ---------- liquify (déformation) ---------- */
function liqStart(p) {
  const tgt = getEditTarget();
  if (!tgt) return;
  if (!tgt.isMask && tgt.l.lockA) { say('Alpha verrouillé : déverrouille le calque pour déformer.'); return; }
  const c = tgt.c.getContext('2d'), before = c.getImageData(0, 0, S.W, S.H), img = c.getImageData(0, 0, S.W, S.H);
  S.liq = {
    tgt, c, before, img,
    mode: S.toolOpts.liquify.mode || 'push',
    src: new Uint32Array(before.data.buffer), dst: new Uint32Array(img.data.buffer),
    ox: new Float32Array(S.W * S.H), oy: new Float32Array(S.W * S.H),
    sel: hasSel() ? S.smx.getImageData(0, 0, S.W, S.H).data : null,
    last: p, box: EMPTY_RECT()
  };
  if (S.liq.mode !== 'push') {
    const b = S.brush.liquify, r = Math.max(2, b.size / 2);
    liqDab(S.liq, p.x, p.y, 0, 0, r, b.op / 100);
    const [x0, y0, x1, y1] = S.liq.box;
    if (x1 > x0) c.putImageData(img, 0, 0, x0, y0, x1 - x0, y1 - y0);
    draw();
  }
}

function liqSample(f, x, y) {
  x = clamp(x, 0, S.W - 1); y = clamp(y, 0, S.H - 1);
  const xa = x | 0, ya = y | 0, xb = Math.min(xa + 1, S.W - 1), yb = Math.min(ya + 1, S.H - 1), tx = x - xa, ty = y - ya;
  const a = f[ya * S.W + xa] * (1 - tx) + f[ya * S.W + xb] * tx;
  const b = f[yb * S.W + xa] * (1 - tx) + f[yb * S.W + xb] * tx;
  return a * (1 - ty) + b * ty;
}

function liqDab(q, cx, cy, dx, dy, r, force) {
  const x0 = Math.max(0, Math.floor(cx - r)), y0 = Math.max(0, Math.floor(cy - r));
  const x1 = Math.min(S.W, Math.ceil(cx + r)), y1 = Math.min(S.H, Math.ceil(cy + r));
  const w = x1 - x0, h = y1 - y0;
  if (w <= 0 || h <= 0) return;
  const nx = new Float32Array(w * h), ny = new Float32Array(w * h);
  const mode = q.mode || 'push', r2 = r * r;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const k = y * S.W + x, j = (y - y0) * w + x - x0;
    const rx = x - cx, ry = y - cy;
    const t = 1 - (rx * rx + ry * ry) / r2;
    if (t <= 0 || (q.sel && !q.sel[k * 4 + 3])) { nx[j] = q.ox[k]; ny[j] = q.oy[k]; continue; }
    const g = t * t * force;
    if (mode === 'reconstruct') {
      const m = Math.max(0, 1 - g);
      nx[j] = q.ox[k] * m; ny[j] = q.oy[k] * m;
      continue;
    }
    let ux = 0, uy = 0;
    if (mode === 'push') { ux = dx * g; uy = dy * g; }
    else if (mode === 'twirlCW') { const a = g * 0.28; ux = -ry * a; uy = rx * a; }
    else if (mode === 'twirlCCW') { const a = g * 0.28; ux = ry * a; uy = -rx * a; }
    else if (mode === 'pinch') { const a = g * 0.22; ux = -rx * a; uy = -ry * a; }
    else if (mode === 'expand') { const a = g * 0.22; ux = rx * a; uy = ry * a; }
    nx[j] = liqSample(q.ox, x - ux, y - uy) - ux;
    ny[j] = liqSample(q.oy, x - ux, y - uy) - uy;
  }
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const k = y * S.W + x, j = (y - y0) * w + x - x0;
    q.ox[k] = nx[j]; q.oy[k] = ny[j];
    // plus proche voisin : aucun pixel intermédiaire créé
    q.dst[k] = q.src[clamp(Math.round(y + ny[j]), 0, S.H - 1) * S.W + clamp(Math.round(x + nx[j]), 0, S.W - 1)];
  }
  q.box = [Math.min(q.box[0], x0), Math.min(q.box[1], y0), Math.max(q.box[2], x1), Math.max(q.box[3], y1)];
}

function liqMove(p) {
  const q = S.liq, b = S.brush.liquify, r = Math.max(2, b.size / 2);
  const dx = p.x - q.last.x, dy = p.y - q.last.y;
  const n = Math.ceil(Math.hypot(dx, dy) / (r / 4));
  if (!n) {
    if (q.mode !== 'push') liqDab(q, p.x, p.y, 0, 0, r, b.op / 100);
    else return;
  } else {
    for (let i = 1; i <= n; i++) liqDab(q, q.last.x + dx * i / n, q.last.y + dy * i / n, dx / n, dy / n, r, b.op / 100);
  }
  q.last = p;
  const [x0, y0, x1, y1] = q.box;
  if (x1 > x0) q.c.putImageData(q.img, 0, 0, x0, y0, x1 - x0, y1 - y0);
  draw();
}

function liqEnd(cancel) {
  const q = S.liq; S.liq = null;
  const [x0, y0, x1, y1] = q.box;
  if (x1 > x0) {
    if (cancel) q.c.putImageData(q.before, 0, 0);
    else {
      const w = x1 - x0, h = y1 - y0, before = new ImageData(w, h);
      for (let y = 0; y < h; y++) {
        const a = ((y0 + y) * S.W + x0) * 4;
        before.data.set(q.before.data.subarray(a, a + w * 4), y * w * 4);
      }
      pushPixelRect(q.tgt.l, q.tgt.c, x0, y0, before, q.c.getImageData(x0, y0, w, h));
      S.cb.dirty();
      if (!$('side').hidden) S.cb.ui();
    }
  }
  draw();
}

export function startStroke(p) {
  if (S.tool === 'liquify') { liqStart(p); return; }
  const tgt = getEditTarget();
  if (!tgt) return;
  const h = $('color').value, rgb = hexToRgb(h), isErase = S.tool === 'gomme';
  if (isErase && !tgt.isMask && tgt.l.lockA) { say('Alpha verrouillé : déverrouille le calque pour gommer.'); return; }
  S.cur = {
    lock: !tgt.isMask && !!tgt.l.lockA,
    t: S.tool,
    erase: isErase,
    target: tgt,
    rgb: tgt.isMask ? [255, 255, 255] : rgb,
    maskVal: tgt.isMask ? (isErase ? 0 : rgbLum01(rgb)) : 1,
    box: EMPTY_RECT(),
    fresh: EMPTY_RECT(),
    last: null,
    start: p,
    wait: [],
    line: null,
    stab: S.tool === 'encre' ? S.toolOpts.encre.stab / 100 : 0,
    smooth: p,
    raw: null
  };
  S.cur.snapping = S.snap && !S.cur.erase && S.showGuides && S.vps.some(v => v.vis);
  if (!S.cur.snapping) { paintTo(p); flushStroke(); draw(); }
}

export function moveStroke(p) {
  if (S.liq) { liqMove(p); return; }
  const cur = S.cur;
  if (cur.stab) {
    cur.raw = p;
    const q = cur.smooth, t = 1 - cur.stab * 0.85;
    p = { x: q.x + (p.x - q.x) * t, y: q.y + (p.y - q.y) * t, pr: q.pr + (p.pr - q.pr) * t, tilt: p.tilt };
    cur.smooth = p;
  }
  if (cur.snapping && !cur.line) {
    cur.wait.push(p);
    const s = cur.start, dx = p.x - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy);
    if (d * S.cam.s < 10) return;
    let best = null, score = -1;
    for (const v of S.vps) {
      if (!v.vis || (S.forced && v.id !== S.forced)) continue;
      const q = solve(v);
      let ux = q.inf ? q.dx : q.x - s.x, uy = q.inf ? q.dy : q.y - s.y;
      const L = Math.hypot(ux, uy) || 1;
      ux /= L; uy /= L;
      const c = Math.abs(ux * dx + uy * dy) / d;
      if (c > score) { score = c; best = { ux, uy }; }
    }
    if (!best) cur.snapping = false; else cur.line = best;
    const w = cur.wait; cur.wait = [];
    paintTo(projectStroke(cur.start));
    w.forEach(q => paintTo(projectStroke(q)));
  } else {
    paintTo(projectStroke(p));
  }
}

export function endStroke(cancel) {
  if (S.liq) { liqEnd(cancel); return; }
  const cur = S.cur;
  if (!cur) return;
  // Stabilisation : le trait rattrape la position réelle du stylet au lever.
  if (!cancel && cur.raw && !(cur.snapping && !cur.line)) {
    paintTo(projectStroke({ ...cur.raw, pr: cur.smooth.pr }));
    flushStroke();
  }
  if (!cancel && cur.box[2] < 0) { paintTo(cur.start); flushStroke(); }
  const [x0, y0, x1, y1] = cur.box, w = x1 - x0, h = y1 - y0;
  if (w > 0) {
    if (!cancel) {
      const tgt = cur.target, c = tgt.c.getContext('2d');
      const bx0 = Math.max(0, x0), by0 = Math.max(0, y0);
      const bx1 = Math.min(S.W, x1), by1 = Math.min(S.H, y1);
      const bw = bx1 - bx0, bh = by1 - by0;
      if (bw > 0 && bh > 0) {
        const before = c.getImageData(bx0, by0, bw, bh);
        if (tgt.isMask) {
          maskStrokeApply(c, S.stroke, [bx0, by0, bx1, by1], cur.maskVal);
        } else if (hasSel()) {
          ensureSelWork();
          S.swx.setTransform(1, 0, 0, 1, 0, 0);
          S.swx.globalCompositeOperation = 'source-over';
          S.swx.clearRect(bx0, by0, bw, bh);
          S.swx.drawImage(S.stroke, bx0, by0, bw, bh, bx0, by0, bw, bh);
          S.swx.globalCompositeOperation = 'destination-in';
          S.swx.drawImage(S.selMask, bx0, by0, bw, bh, bx0, by0, bw, bh);
          S.swx.globalCompositeOperation = 'source-over';
          c.globalCompositeOperation = cur.erase ? 'destination-out' : cur.lock ? 'source-atop' : 'source-over';
          c.drawImage(S.selWork, bx0, by0, bw, bh, bx0, by0, bw, bh);
          c.globalCompositeOperation = 'source-over';
        } else {
          c.globalCompositeOperation = cur.erase ? 'destination-out' : cur.lock ? 'source-atop' : 'source-over';
          c.drawImage(S.stroke, 0, 0);
          c.globalCompositeOperation = 'source-over';
        }
        pushPixelRect(tgt.l, tgt.c, bx0, by0, before, c.getImageData(bx0, by0, bw, bh));
        S.cb.dirty();
        if (!$('side').hidden) S.cb.ui();
      }
    }
    for (let j = y0; j < y1; j++) S.amask.fill(0, (j * S.W + x0) * 4, (j * S.W + x1) * 4);
    S.sx.clearRect(x0, y0, w, h);
    // Couvre aussi un trait annulé, dont les points sont déjà dans le cache de trame.
    toneDirty(cur.target.l, x0, y0, x1, y1);
  }
  S.cur = null;
  draw();
}

/* ---------- sélection ---------- */
export function ensureSelCanvases() {
  if (!S.selMask) { S.selMask = document.createElement('canvas'); S.smx = S.selMask.getContext('2d'); }
  if (!S.selOverlay) { S.selOverlay = document.createElement('canvas'); S.sox = S.selOverlay.getContext('2d'); }
  if (S.selMask.width !== S.W || S.selMask.height !== S.H) { S.selMask.width = S.W; S.selMask.height = S.H; }
  if (S.selOverlay.width !== S.W || S.selOverlay.height !== S.H) { S.selOverlay.width = S.W; S.selOverlay.height = S.H; }
}

export function freeSelCanvases() {
  if (S.selMask) S.selMask.width = S.selMask.height = 0;
  if (S.selOverlay) S.selOverlay.width = S.selOverlay.height = 0;
  if (S.selWork) S.selWork.width = S.selWork.height = 0;
}

export function rebuildSelOverlay() {
  if (!S.selMask || S.selMask.width !== S.W || S.selMask.height !== S.H) { S.selHasMask = false; return; }
  const d = S.smx.getImageData(0, 0, S.W, S.H).data;
  let any = false;
  for (let i = 3; i < d.length; i += 4) { if (d[i]) { any = true; break; } }
  S.selHasMask = any;
  S.sox.setTransform(1, 0, 0, 1, 0, 0);
  S.sox.globalCompositeOperation = 'source-over';
  S.sox.clearRect(0, 0, S.W, S.H);
  if (!any) { freeSelCanvases(); return; }
  S.sox.fillStyle = 'rgba(23,99,198,0.22)';
  S.sox.fillRect(0, 0, S.W, S.H);
  S.sox.globalCompositeOperation = 'destination-out';
  S.sox.drawImage(S.selMask, 0, 0);
  S.sox.globalCompositeOperation = 'source-over';
}

export function selUi() {
  const bar = $('selBar');
  const open = S.selPts.length > 0;
  const activeMask = hasSel();
  const show = !S.tr && !S.curves && (S.tool === 'sel' || open || activeMask);
  bar.hidden = !show;
  if (!show) return;
  const showModes = S.tool === 'sel' || open;
  $('sModeNew').hidden = $('sModeAdd').hidden = $('sModeSub').hidden = $('sModeInt').hidden = !showModes;
  $('sModeNew').classList.toggle('on', S.selMode === 'new');
  $('sModeAdd').classList.toggle('on', S.selMode === 'add');
  $('sModeSub').classList.toggle('on', S.selMode === 'sub');
  $('sModeInt').classList.toggle('on', S.selMode === 'int');
  $('sUndo').hidden = !open;
  $('sClose').hidden = !(open && S.selPts.length >= 3);
  $('sTr').hidden = open || !activeMask;
  $('sInv').hidden = open || !activeMask;
  $('sFill').hidden = open || !activeMask;
  $('sErase').hidden = open || !activeMask;
  $('sClear').hidden = !(open || activeMask);
  const showRight = open || activeMask;
  $('sSep').hidden = !(showModes && showRight);
}

export function clearSel() {
  S.selPts = []; S.selUndo = []; S.selHover = null; S.selClosingTap = false;
  S.selHasMask = false;
  freeSelCanvases();
  selUi();
  draw();
}

export function cancelOpenPath() {
  S.selPts = []; S.selUndo = []; S.selHover = null; S.selClosingTap = false;
  selUi();
  draw();
}

export function setSelMode(m) {
  S.selMode = m;
  try { localStorage.setItem('pdf-sel-mode', m); } catch {}
  selUi(); draw();
}

export function commitSelPath() {
  if (S.selPts.length < 3) { say('Ajoute au moins 3 points.'); return false; }
  if ((S.selMode === 'sub' || S.selMode === 'int') && !hasSel()) {
    say('Aucune sélection active (choisis Remplacer ou Ajouter).');
    return false;
  }
  const path = new Path2D();
  path.moveTo(S.selPts[0].x, S.selPts[0].y);
  for (let i = 1; i < S.selPts.length; i++) path.lineTo(S.selPts[i].x, S.selPts[i].y);
  path.closePath();

  ensureSelCanvases();
  S.smx.setTransform(1, 0, 0, 1, 0, 0);
  if (S.selMode === 'new') {
    S.smx.globalCompositeOperation = 'source-over';
    S.smx.clearRect(0, 0, S.W, S.H);
    S.smx.fillStyle = '#fff';
    S.smx.fill(path, 'nonzero');
  } else if (S.selMode === 'add') {
    S.smx.globalCompositeOperation = 'source-over';
    S.smx.fillStyle = '#fff';
    S.smx.fill(path, 'nonzero');
  } else if (S.selMode === 'sub') {
    S.smx.globalCompositeOperation = 'destination-out';
    S.smx.fillStyle = '#fff';
    S.smx.fill(path, 'nonzero');
    S.smx.globalCompositeOperation = 'source-over';
  } else if (S.selMode === 'int') {
    S.sox.setTransform(1, 0, 0, 1, 0, 0);
    S.sox.globalCompositeOperation = 'source-over';
    S.sox.clearRect(0, 0, S.W, S.H);
    S.sox.fillStyle = '#fff';
    S.sox.fill(path, 'nonzero');
    S.smx.globalCompositeOperation = 'destination-in';
    S.smx.drawImage(S.selOverlay, 0, 0);
    S.smx.globalCompositeOperation = 'source-over';
  }
  S.selPts = []; S.selUndo = []; S.selHover = null; S.selClosingTap = false;
  rebuildSelOverlay();
  if (!S.selHasMask) say('Sélection vide.');
  selUi(); draw();
  return true;
}

export function invertSel() {
  if (!hasSel()) return;
  ensureSelCanvases();
  S.sox.setTransform(1, 0, 0, 1, 0, 0);
  S.sox.globalCompositeOperation = 'source-over';
  S.sox.clearRect(0, 0, S.W, S.H);
  S.sox.fillStyle = '#fff';
  S.sox.fillRect(0, 0, S.W, S.H);
  S.sox.globalCompositeOperation = 'destination-out';
  S.sox.drawImage(S.selMask, 0, 0);
  S.smx.setTransform(1, 0, 0, 1, 0, 0);
  S.smx.globalCompositeOperation = 'source-over';
  S.smx.clearRect(0, 0, S.W, S.H);
  S.smx.drawImage(S.selOverlay, 0, 0);
  S.sox.globalCompositeOperation = 'source-over';
  rebuildSelOverlay();
  selUi(); draw();
}

export function selUndoPoint() {
  if (!S.selUndo.length) { cancelOpenPath(); return; }
  S.selPts.length = S.selUndo.pop();
  selUi(); draw();
}

export function selDown(p) {
  S.selHover = null;
  if (S.selPts.length >= 3 && Math.hypot(p.x - S.selPts[0].x, p.y - S.selPts[0].y) * S.cam.s < 24) {
    S.selClosingTap = true; commitSelPath(); return;
  }
  S.selClosingTap = false;
  S.selUndo.push(S.selPts.length);
  S.selPts.push({ x: p.x, y: p.y });
  selUi();
}

export function selMove(p) {
  if (S.selClosingTap || !S.selPts.length) return;
  const last = S.selPts[S.selPts.length - 1];
  if (!last || Math.hypot(p.x - last.x, p.y - last.y) * S.cam.s >= 3) S.selPts.push({ x: p.x, y: p.y });
}

export function selUp() { S.selClosingTap = false; selUi(); }

export function eraseSel(silent) {
  if (!hasSel()) return;
  const tgt = getEditTarget(); if (!tgt) return;
  if (!tgt.isMask && tgt.l.lockA) { say('Alpha verrouillé.'); return; }
  const c = tgt.c.getContext('2d'), before = c.getImageData(0, 0, S.W, S.H);
  c.save(); c.globalCompositeOperation = 'destination-out'; c.drawImage(S.selMask, 0, 0); c.restore();
  pushPixelRect(tgt.l, tgt.c, 0, 0, before, c.getImageData(0, 0, S.W, S.H));
  S.cb.dirty(); if (!$('side').hidden) S.cb.ui();
  if (!silent) say(tgt.isMask ? 'Zone masquée' : 'Sélection effacée');
  draw();
}

/* ---------- remplissage & pipette ---------- */
function ensurePickCanvas() {
  if (!S.pickCanvas) { S.pickCanvas = document.createElement('canvas'); S.pickCtx = S.pickCanvas.getContext('2d', { willReadFrequently: true }); }
  if (S.pickCanvas.width !== S.W || S.pickCanvas.height !== S.H) { S.pickCanvas.width = S.W; S.pickCanvas.height = S.H; }
}

function drawSourceTo(ctx, src) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, S.W, S.H);
  if (src === 'all') {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S.W, S.H);
    S.noTone = true; renderNodeList(ctx, null, true, 0); S.noTone = false;
    ctx.globalAlpha = 1;
  } else {
    const l = S.layers[S.active]; if (!l || !l.vis) return;
    if (S.editMask && l.mask) {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S.W, S.H);
      ctx.drawImage(l.mask.c, 0, 0);
    } else if (l.type === 'group') {
      S.noTone = true; renderNodeList(ctx, l.id, true, 0); S.noTone = false;
    } else if (l.c) {
      ctx.drawImage(l.c, 0, 0);
    }
  }
}

export function fillSel() {
  if (!hasSel()) return;
  const tgt = getEditTarget(); if (!tgt) return;
  const op = S.toolOpts.fill.op / 100, c = tgt.c.getContext('2d'), before = c.getImageData(0, 0, S.W, S.H);
  ensureSelWork();
  S.swx.setTransform(1, 0, 0, 1, 0, 0); S.swx.globalCompositeOperation = 'source-over'; S.swx.clearRect(0, 0, S.W, S.H);
  S.swx.fillStyle = tgt.isMask ? '#fff' : $('color').value; S.swx.fillRect(0, 0, S.W, S.H);
  S.swx.globalCompositeOperation = 'destination-in'; S.swx.drawImage(S.selMask, 0, 0);
  S.swx.globalCompositeOperation = 'source-over';
  if (tgt.isMask) {
    const v = hexLum01($('color').value);
    c.save();
    c.globalAlpha = op; c.globalCompositeOperation = 'destination-out'; c.drawImage(S.selWork, 0, 0);
    if (v > 0) { c.globalAlpha = op * v; c.globalCompositeOperation = 'lighter'; c.drawImage(S.selWork, 0, 0); }
    c.restore();
  } else {
    c.save(); c.globalAlpha = op; c.globalCompositeOperation = tgt.l.lockA ? 'source-atop' : 'source-over'; c.drawImage(S.selWork, 0, 0); c.restore();
  }
  pushPixelRect(tgt.l, tgt.c, 0, 0, before, c.getImageData(0, 0, S.W, S.H));
  S.cb.dirty(); if (!$('side').hidden) S.cb.ui();
  say(tgt.isMask ? 'Masque rempli' : 'Sélection remplie');
  draw();
}

// Tampons réutilisés d'un remplissage à l'autre (évite de réallouer plusieurs Mo à chaque fois).
let fillVis = null, fillArea = null;

export function floodFillAt(p) {
  const tgt = getEditTarget(); if (!tgt) return;
  const W = S.W, H = S.H, N = W * H;
  const sx0 = Math.floor(p.x), sy0 = Math.floor(p.y);
  if (sx0 < 0 || sy0 < 0 || sx0 >= W || sy0 >= H) return;
  const mask = hasSel() ? S.smx.getImageData(0, 0, W, H).data : null;
  const i0 = sy0 * W + sx0, idx0 = i0 * 4;
  if (mask && !mask[idx0 + 3]) { say('Clique dans la sélection.'); return; }

  const dstCtx = tgt.c.getContext('2d'), full = dstCtx.getImageData(0, 0, W, H), d = full.data;
  // Source « calque » : ce sont les pixels de la cible, inutile de les relire.
  let src = d;
  if (S.toolOpts.fill.src === 'all' || tgt.isMask) {
    ensurePickCanvas();
    drawSourceTo(S.pickCtx, S.toolOpts.fill.src);
    src = S.pickCtx.getImageData(0, 0, W, H).data;
  }
  const tR = src[idx0], tG = src[idx0 + 1], tB = src[idx0 + 2], tA = src[idx0 + 3];
  const tol = S.toolOpts.fill.tol * 2.55;

  if (!fillVis || fillVis.length !== N) { fillVis = new Uint8Array(N); fillArea = new Int32Array(N); }
  else fillVis.fill(0);
  const vis = fillVis, area = fillArea;
  const match = i => {
    if (vis[i]) return false;
    const k = i * 4;
    if (mask && !mask[k + 3]) return false;
    const a = src[k + 3];
    if (tA === 0 && a === 0) return true;
    return Math.abs(a - tA) <= tol && Math.abs(src[k] - tR) <= tol && Math.abs(src[k + 1] - tG) <= tol && Math.abs(src[k + 2] - tB) <= tol;
  };

  // Remplissage par segments horizontaux : une entrée de pile par segment, pas par pixel.
  let n = 0, bx0 = sx0, bx1 = sx0, by0 = sy0, by1 = sy0;
  const stack = [i0];
  while (stack.length) {
    let i = stack.pop();
    if (!match(i)) continue;
    const y = (i / W) | 0, row = y * W;
    while (i > row && match(i - 1)) i--;
    let up = false, down = false;
    const start = i - row;
    for (; i < row + W && match(i); i++) {
      vis[i] = 1; area[n++] = i;
      if (y > 0) { const m = match(i - W); if (m && !up) stack.push(i - W); up = m; }
      if (y < H - 1) { const m = match(i + W); if (m && !down) stack.push(i + W); down = m; }
    }
    const end = i - row - 1;
    if (start < bx0) bx0 = start; if (end > bx1) bx1 = end;
    if (y < by0) by0 = y; if (y > by1) by1 = y;
  }
  if (!n) return;

  // Débord sous le trait : on ne s'enfonce que dans le dégradé du bord.
  const diff = i => {
    const k = i * 4, da = Math.abs(src[k + 3] - tA);
    return tA === 0 ? da : Math.max(da, Math.abs(src[k] - tR), Math.abs(src[k + 1] - tG), Math.abs(src[k + 2] - tB));
  };
  let from = 0;
  for (let step = 0; step < S.toolOpts.fill.grow; step++) {
    const to = n;
    for (let q = from; q < to; q++) {
      const i = area[q], x = i % W, y = (i / W) | 0;
      const L = x > 0 && !vis[i - 1], R = x < W - 1 && !vis[i + 1], U = y > 0 && !vis[i - W], D = y < H - 1 && !vis[i + W];
      if (!(L || R || U || D)) continue; // pixel intérieur : rien à étendre
      const di = diff(i);
      const grow = (j, gx, gy) => {
        if ((mask && !mask[j * 4 + 3]) || diff(j) < di) return;
        vis[j] = 1; area[n++] = j;
        if (gx < bx0) bx0 = gx; if (gx > bx1) bx1 = gx;
        if (gy < by0) by0 = gy; if (gy > by1) by1 = gy;
      };
      if (L) grow(i - 1, x - 1, y);
      if (R) grow(i + 1, x + 1, y);
      if (U) grow(i - W, x, y - 1);
      if (D) grow(i + W, x, y + 1);
    }
    from = to;
    if (n === to) break;
  }

  // Seul le rectangle touché est copié, réécrit et gardé dans l'historique.
  const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1;
  const before = dstCtx.createImageData(bw, bh);
  for (let y = 0; y < bh; y++) {
    const o = ((by0 + y) * W + bx0) * 4;
    before.data.set(d.subarray(o, o + bw * 4), y * bw * 4);
  }

  const [fR, fG, fB] = hexToRgb($('color').value), fOp = S.toolOpts.fill.op / 100;
  const fLum = rgbLum01([fR, fG, fB]);
  const lock = !tgt.isMask && !!tgt.l.lockA;
  // Zone vide au départ : la couleur passe SOUS ce qui est déjà dessiné sur ce calque.
  const under = d[idx0 + 3] === 0;
  for (let q = 0; q < n; q++) {
    const k = area[q] * 4;
    const a = mask ? fOp * mask[k + 3] / 255 : fOp;
    if (tgt.isMask) {
      const oldA = d[k + 3] / 255;
      d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = Math.round((oldA * (1 - a) + fLum * a) * 255);
      continue;
    }
    const oA = d[k + 3];
    if (!lock && a === 1 && (!under || oA === 0)) { d[k] = fR; d[k + 1] = fG; d[k + 2] = fB; d[k + 3] = 255; continue; }
    const srcA = oA / 255, outA = lock ? srcA : a + srcA * (1 - a);
    if (!outA) continue;
    const wNew = lock ? a : (under ? a * (1 - srcA) : a) / outA;
    d[k] = Math.round(fR * wNew + d[k] * (1 - wNew));
    d[k + 1] = Math.round(fG * wNew + d[k + 1] * (1 - wNew));
    d[k + 2] = Math.round(fB * wNew + d[k + 2] * (1 - wNew));
    d[k + 3] = Math.round(outA * 255);
  }
  dstCtx.putImageData(full, 0, 0, bx0, by0, bw, bh);
  const after = dstCtx.createImageData(bw, bh);
  for (let y = 0; y < bh; y++) {
    const o = ((by0 + y) * W + bx0) * 4;
    after.data.set(d.subarray(o, o + bw * 4), y * bw * 4);
  }
  if (S.pickCanvas) S.pickCanvas.width = S.pickCanvas.height = 0;
  pushPixelRect(tgt.l, tgt.c, bx0, by0, before, after);
  S.cb.dirty(); if (!$('side').hidden) S.cb.ui();
  draw();
}

export function sampleColorAt(sx0, sy0) {
  const d = screenToDoc(sx0, sy0), x = Math.floor(d.x), y = Math.floor(d.y);
  if (x < 0 || y < 0 || x >= S.W || y >= S.H) return null;
  if (!S.pickState?.data) return null;
  const k = (y * S.W + x) * 4, a = S.pickState.data[k + 3];
  if (!a) return { empty: true, hex: null };
  return { empty: false, hex: rgbToHex(S.pickState.data[k], S.pickState.data[k + 1], S.pickState.data[k + 2]) };
}

function showLoupe(sx0, sy0, res, isTouch) {
  const lp = $('loupe'), ring = $('loupeRing'), dot = $('loupeDot'), txt = $('loupeTxt');
  const offY = isTouch ? -76 : 0;
  const lx = clamp(sx0, 46, innerWidth - 46), ly = clamp(sy0 + offY, 54, innerHeight - 54);
  lp.style.left = lx + 'px'; lp.style.top = ly + 'px';
  dot.style.left = sx0 + 'px'; dot.style.top = sy0 + 'px';
  ring.style.setProperty('--old', S.pickState.oldHex);
  if (!res || res.empty) { ring.classList.add('empty'); txt.textContent = 'Transparent'; }
  else { ring.classList.remove('empty'); ring.style.setProperty('--new', res.hex); txt.textContent = res.hex.toUpperCase(); }
  lp.hidden = false; dot.hidden = false;
}

export function hideLoupe() { $('loupe').hidden = true; $('loupeDot').hidden = true; }
export function cancelLongPress() { if (S.lpTimer) { clearTimeout(S.lpTimer); S.lpTimer = 0; } S.lpId = null; S.lpStart = null; }

export function beginPick(id, sx0, sy0, isTouch) {
  ensurePickCanvas();
  drawSourceTo(S.pickCtx, S.toolOpts.pick.src);
  S.pickState = { id, isTouch, oldHex: $('color').value, data: S.pickCtx.getImageData(0, 0, S.W, S.H).data, last: null };
  const res = sampleColorAt(sx0, sy0); S.pickState.last = res;
  showLoupe(sx0, sy0, res, isTouch);
}

export function updatePick(sx0, sy0) {
  if (!S.pickState) return;
  const res = sampleColorAt(sx0, sy0); S.pickState.last = res;
  showLoupe(sx0, sy0, res, S.pickState.isTouch);
}

export function endPick(cancel) {
  if (!S.pickState) return;
  const p = S.pickState; S.pickState = null; hideLoupe();
  if (S.pickCanvas) S.pickCanvas.width = S.pickCanvas.height = 0;
  if (!cancel && p.last && !p.last.empty && p.last.hex) {
    $('color').value = p.last.hex;
    say('Couleur : ' + p.last.hex.toUpperCase());
  }
}

export function closeToolProps() { S.toolPropsFor = null; $('toolProps').hidden = true; }

export function renderToolProps() {
  const box = $('toolProps');
  if (!S.toolPropsFor) { box.hidden = true; return; }
  box.hidden = false; box.replaceChildren();
  const isFill = S.toolPropsFor === 'fill';
  const o = S.toolOpts[S.toolPropsFor];
  const aaBtn = () => el('button', {
    className: 'tp-toggle' + (o.aa ? ' on' : ''),
    textContent: o.aa ? 'Anticrénelage activé' : 'Anticrénelage désactivé',
    onclick: () => { o.aa = !o.aa; saveToolOpts(); renderToolProps(); }
  });
  if (S.toolPropsFor === 'liquify') {
    const modes = [
      ['push', 'Pousser'],
      ['twirlCW', 'Tourbillon +'],
      ['twirlCCW', 'Tourbillon −'],
      ['pinch', 'Pincer'],
      ['expand', 'Gonfler'],
      ['reconstruct', 'Reconstruire']
    ];
    const list = el('div', { className: 'tp-row' });
    modes.forEach(([id, label]) => {
      list.append(el('button', {
        className: 'tp-toggle' + (o.mode === id ? ' on' : ''),
        textContent: label,
        onclick: () => { o.mode = id; saveToolOpts(); renderToolProps(); }
      }));
    });
    box.append(
      el('div', { className: 'tp-head' }, el('span', { textContent: 'Liquify' }), ib('x', 'Fermer', false, closeToolProps)),
      el('div', { className: 'tp-lbl', textContent: 'Mode' }),
      list
    );
    return;
  }
  if (S.toolPropsFor === 'encre') {
    const row = (label, key, max) => {
      const val = el('span', { textContent: o[key] + '%' });
      const rng = el('input', { type: 'range', min: 0, max, value: o[key], oninput: e => { o[key] = +e.target.value; val.textContent = o[key] + '%'; saveToolOpts(); } });
      return el('div', { className: 'tp-row' }, el('div', { className: 'tp-lbl' }, el('span', { textContent: label }), val), rng);
    };
    box.append(
      el('div', { className: 'tp-head' }, el('span', { textContent: 'Encre' }), ib('x', 'Fermer', false, closeToolProps)),
      row('Taille minimale', 'min', 100),
      row('Stabilisation', 'stab', 100),
      aaBtn());
    return;
  }
  if (S.toolPropsFor === 'fin' || S.toolPropsFor === 'gras') {
    box.append(
      el('div', { className: 'tp-head' }, el('span', { textContent: S.toolPropsFor === 'fin' ? 'Crayon fin' : 'Crayon gras' }), ib('x', 'Fermer', false, closeToolProps)),
      aaBtn()
    );
    return;
  }
  if (S.toolPropsFor === 'gomme') {
    const setMode = mode => {
      if (o.mode === mode) return;
      o.mode = mode; saveToolOpts(); renderToolProps();
      say(mode === 'size' ? 'Gomme : pression sur la taille (opacité fixe)' : 'Gomme : pression sur l’opacité');
    };
    const seg = el('div', { className: 'tp-seg' },
      el('button', { className: o.mode === 'opacity' ? 'on' : '', textContent: 'Opacité', onclick: () => setMode('opacity') }),
      el('button', { className: o.mode === 'size' ? 'on' : '', textContent: 'Taille', onclick: () => setMode('size') })
    );
    box.append(
      el('div', { className: 'tp-head' }, el('span', { textContent: 'Gomme' }), ib('x', 'Fermer', false, closeToolProps)),
      el('div', { className: 'tp-lbl', textContent: 'Pression du stylet' }),
      seg
    );
    if (o.mode === 'size') {
      const mVal = el('span', { textContent: o.min + '%' });
      const mRng = el('input', { type: 'range', min: 0, max: 100, value: o.min, oninput: e => { o.min = +e.target.value; mVal.textContent = o.min + '%'; saveToolOpts(); } });
      box.append(
        el('div', { className: 'tp-row' }, el('div', { className: 'tp-lbl' }, el('span', { textContent: 'Taille minimale' }), mVal), mRng),
        el('div', { className: 'tp-lbl', textContent: 'Opacité fixe selon le curseur.' })
      );
    } else {
      box.append(el('div', { className: 'tp-lbl', textContent: 'Taille fixe, opacité selon la pression.' }));
    }
    box.append(aaBtn());
    return;
  }
  const head = el('div', { className: 'tp-head' }, el('span', { textContent: isFill ? 'Remplissage' : 'Pipette' }), ib('x', 'Fermer', false, closeToolProps));
  const seg = el('div', { className: 'tp-seg' },
    el('button', { className: o.src === 'layer' ? 'on' : '', textContent: 'Calque', onclick: () => { o.src = 'layer'; saveToolOpts(); renderToolProps(); } }),
    el('button', { className: o.src === 'all' ? 'on' : '', textContent: 'Tout', onclick: () => { o.src = 'all'; saveToolOpts(); renderToolProps(); } }));
  box.append(head, el('div', { className: 'tp-lbl', textContent: 'Source' }), seg);
  if (isFill) {
    const tVal = el('span', { textContent: o.tol + '%' });
    const tRng = el('input', { type: 'range', min: 0, max: 100, value: o.tol, oninput: e => { o.tol = +e.target.value; tVal.textContent = o.tol + '%'; saveToolOpts(); } });
    const oVal = el('span', { textContent: o.op + '%' });
    const oRng = el('input', { type: 'range', min: 5, max: 100, value: o.op, oninput: e => { o.op = +e.target.value; oVal.textContent = o.op + '%'; saveToolOpts(); } });
    const gVal = el('span', { textContent: o.grow + ' px' });
    const gRng = el('input', { type: 'range', min: 0, max: 8, value: o.grow, oninput: e => { o.grow = +e.target.value; gVal.textContent = o.grow + ' px'; saveToolOpts(); } });
    box.append(
      el('div', { className: 'tp-row' }, el('div', { className: 'tp-lbl' }, el('span', { textContent: 'Débord sous le trait' }), gVal), gRng),
      el('div', { className: 'tp-row' }, el('div', { className: 'tp-lbl' }, el('span', { textContent: 'Tolérance' }), tVal), tRng),
      el('div', { className: 'tp-row' }, el('div', { className: 'tp-lbl' }, el('span', { textContent: 'Opacité' }), oVal), oRng)
    );
    if (hasSel()) box.append(el('button', { textContent: 'Remplir la sélection', onclick: () => { fillSel(); closeToolProps(); } }));
  }
}

export function openToolProps(t) { S.toolPropsFor = t; renderToolProps(); }

export function scrubErase() {
  if (S.curves) { say('Valide ou annule les courbes avant.'); return; }
  if (S.tr) { say('Valide ou annule la transformation avant.'); return; }
  const tgt = getEditTarget(); if (!tgt) return;
  if (!tgt.isMask && tgt.l.lockA) { say('Alpha verrouillé.'); return; }
  if (hasSel()) {
    eraseSel(true);
    say(tgt.isMask ? 'Zone masquée' : 'Sélection effacée');
  } else {
    const c = tgt.c.getContext('2d'), before = c.getImageData(0, 0, S.W, S.H), d = before.data;
    let empty = true;
    for (let i = 3; i < d.length; i += 4) { if (d[i]) { empty = false; break; } }
    if (empty) { say(tgt.isMask ? 'Le masque est déjà entièrement masqué.' : 'Le calque est déjà vide.'); return; }
    c.clearRect(0, 0, S.W, S.H);
    pushPixelRect(tgt.l, tgt.c, 0, 0, before, c.getImageData(0, 0, S.W, S.H));
    S.cb.dirty(); if (!$('side').hidden) S.cb.ui();
    say(tgt.isMask ? 'Masque effacé (tout masqué)' : 'Calque effacé');
  }
  navigator.vibrate?.(12);
  draw();
}

/* ---------- transformation ---------- */
export function openTransform() {
  if (S.curves || S.tr) return;
  const tgt = getEditTarget(); if (!tgt) return;
  const isMask = tgt.isMask;
  const l = tgt.l, c = tgt.c.getContext('2d'), full = c.getImageData(0, 0, S.W, S.H);
  const selD = hasSel() ? S.smx.getImageData(0, 0, S.W, S.H).data : null;
  let x0 = S.W, y0 = S.H, x1 = -1, y1 = -1;
  for (let y = 0; y < S.H; y++) {
    for (let x = 0; x < S.W; x++) {
      const k = (y * S.W + x) * 4;
      if (full.data[k + 3] && (!selD || selD[k + 3])) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) { say(isMask ? 'Masque vide.' : (selD ? 'Zone sélectionnée vide.' : 'Calque vide.')); return; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const cut = document.createElement('canvas'); cut.width = w; cut.height = h;
  const cx = cut.getContext('2d'), base = document.createElement('canvas'); base.width = S.W; base.height = S.H;
  base.getContext('2d').putImageData(full, 0, 0);
  if (selD) {
    const bx = base.getContext('2d');
    bx.globalCompositeOperation = 'destination-out'; bx.drawImage(S.selMask, 0, 0); bx.globalCompositeOperation = 'source-over';
    const sc = document.createElement('canvas'); sc.width = S.W; sc.height = S.H;
    const scx = sc.getContext('2d'); scx.putImageData(full, 0, 0);
    scx.globalCompositeOperation = 'destination-in'; scx.drawImage(S.selMask, 0, 0);
    cx.drawImage(sc, x0, y0, w, h, 0, 0, w, h);
  } else {
    cx.drawImage(base, x0, y0, w, h, 0, 0, w, h);
    base.getContext('2d').clearRect(x0, y0, w, h);
  }
  S.tr = { l, c: tgt.c, isMask, base, cut, before: full, cx: x0 + w / 2, cy: y0 + h / 2, hw: w / 2, hh: h / 2, s: 1, fx: 1 };
  $('trBar').hidden = false; selUi(); applyTr();
}

export function applyTr() {
  const t = S.tr;
  S.tx.globalCompositeOperation = 'source-over';
  S.tx.clearRect(0, 0, S.W, S.H);
  S.tx.drawImage(t.base, 0, 0);
  S.tx.save();
  S.tx.imageSmoothingEnabled = false; // plus proche voisin : aucun pixel intermédiaire créé
  S.tx.translate(t.cx, t.cy);
  S.tx.scale(t.fx * t.s, t.s);
  S.tx.drawImage(t.cut, -t.hw, -t.hh);
  S.tx.restore();
  draw();
}

export function closeTransform(ok) {
  if (!S.tr) return;
  const t = S.tr; S.tr = null; $('trBar').hidden = true;
  if (ok) {
    const c = t.c.getContext('2d');
    c.clearRect(0, 0, S.W, S.H);
    c.drawImage(S.tmp, 0, 0);
    pushPixelRect(t.l, t.c, 0, 0, t.before, c.getImageData(0, 0, S.W, S.H));
    S.cb.dirty();
    if (!$('side').hidden) S.cb.ui();
  }
  if (S.tool === 'transform') S.tool = S.lastPencil;
  selUi(); draw();
}

export function trDown(p) {
  const hit = trCorners().findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) < 22 / S.cam.s);
  S.tdrag = hit >= 0 ? { mode: 's', h: hit } : { mode: 'm', x: p.x, y: p.y, cx: S.tr.cx, cy: S.tr.cy };
}

export function trMove(p) {
  const t = S.tr;
  if (S.tdrag.mode === 'm') { t.cx = t.tdrag ? t.cx : t.cx; t.cx = S.tdrag.cx + (p.x - S.tdrag.x); t.cy = S.tdrag.cy + (p.y - S.tdrag.y); }
  else { const d = Math.hypot(p.x - t.cx, p.y - t.cy), base = Math.hypot(t.hw, t.hh); t.s = clamp(d / base, 0.05, 10); }
  applyTr();
}

/* ---------- courbes ---------- */
const cv = $('curve'), cc = cv.getContext('2d');
let craf = 0;

function lut(pts) {
  const a = [...pts].sort((p, q) => p[0] - q[0]), out = new Uint8Array(256);
  for (let x = 0; x < 256; x++) {
    if (x <= a[0][0]) { out[x] = a[0][1]; continue; }
    if (x >= a[a.length - 1][0]) { out[x] = a[a.length - 1][1]; continue; }
    let i = 0; while (a[i + 1][0] < x) i++;
    const [x0, y0] = a[i], [x1, y1] = a[i + 1];
    out[x] = Math.round(clamp(y0 + (y1 - y0) * (x - x0) / (x1 - x0), 0, 255));
  }
  return out;
}

export function renderCurvesNow() {
  craf = 0;
  if (!S.curves) return;
  const { before, pts, mode } = S.curves, L = lut(pts), out = new ImageData(new Uint8ClampedArray(before.data), S.W, S.H), d = out.data;
  if (mode === 'a') {
    for (let i = 0; i < d.length; i += 4) d[i + 3] = L[d[i + 3]];
  } else {
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const v = d[i], a = d[i + 3] / 255;
      if (a >= 0.999) { d[i] = d[i + 1] = d[i + 2] = L[v]; continue; }
      const u = v / 255 * a + (1 - a);
      const n = L[Math.round(u * 255)] / 255;
      const r = clamp((n - (1 - a)) / a, 0, 1);
      d[i] = d[i + 1] = d[i + 2] = Math.round(r * 255);
    }
  }
  S.tx.putImageData(out, 0, 0);
  plot(pts);
  draw();
}

function preview() { if (!craf) craf = requestAnimationFrame(renderCurvesNow); }

function plot(pts) {
  cc.clearRect(0, 0, 256, 256);
  cc.strokeStyle = '#ddd'; cc.lineWidth = 1;
  for (let i = 1; i < 4; i++) { cc.beginPath(); cc.moveTo(i * 64, 0); cc.lineTo(i * 64, 256); cc.stroke(); cc.beginPath(); cc.moveTo(0, i * 64); cc.lineTo(256, i * 64); cc.stroke(); }
  cc.strokeStyle = '#1763c6'; cc.lineWidth = 2;
  cc.beginPath(); pts.forEach((p, i) => i ? cc.lineTo(p[0], 256 - p[1]) : cc.moveTo(p[0], 256 - p[1])); cc.stroke();
  cc.fillStyle = '#fff'; cc.strokeStyle = '#1763c6'; cc.lineWidth = 2;
  pts.forEach(p => { cc.beginPath(); cc.arc(p[0], 256 - p[1], 6, 0, 7); cc.fill(); cc.stroke(); });
}

export function openCurves() {
  if (S.cur || S.tr) return;
  const tgt = getEditTarget(); if (!tgt) return;
  const c = tgt.c.getContext('2d'), before = c.getImageData(0, 0, S.W, S.H);
  S.curves = { l: tgt.l, c: tgt.c, isMask: tgt.isMask, before, pts: [[0, 0], [255, 255]], mode: 'v' };
  $('cVal').className = 'on'; $('cAlpha').className = '';
  $('dCur').hidden = false; selUi(); preview();
}

export function closeCurves(ok) {
  if (!S.curves) return;
  if (craf) { cancelAnimationFrame(craf); craf = 0; }
  const s = S.curves; S.curves = null; $('dCur').hidden = true;
  if (ok) {
    renderCurvesNow();
    const c = s.c.getContext('2d');
    c.putImageData(S.tx.getImageData(0, 0, S.W, S.H), 0, 0);
    pushPixelRect(s.l, s.c, 0, 0, s.before, c.getImageData(0, 0, S.W, S.H));
    S.cb.dirty();
    if (!$('side').hidden) S.cb.ui();
  }
  selUi(); draw();
}

export function setCurveMode(m) {
  S.curves.mode = m; S.curves.pts = [[0, 0], [255, 255]];
  $('cAlpha').className = m === 'a' ? 'on' : ''; $('cVal').className = m === 'v' ? 'on' : '';
  preview();
}

let cdrag = null, tap = { t: 0 };
const cpt = e => {
  const r = cv.getBoundingClientRect();
  return [clamp((e.clientX - r.left) / r.width * 255, 0, 255), clamp(255 - (e.clientY - r.top) / r.height * 255, 0, 255)];
};

cv.addEventListener('pointerdown', e => {
  e.preventDefault(); const p = cpt(e);
  const i = S.curves.pts.findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 16);
  if (i >= 0) { cdrag = i; cv.setPointerCapture(e.pointerId); return; }
  const now = performance.now();
  if (now - tap.t < 300) { S.curves.pts.push(p); S.curves.pts.sort((a, b) => a[0] - b[0]); preview(); }
  tap.t = now;
});
cv.addEventListener('pointermove', e => {
  if (cdrag === null) return;
  const p = cpt(e), q = S.curves.pts;
  q[cdrag] = [cdrag === 0 ? 0 : cdrag === q.length - 1 ? 255 : clamp(p[0], q[cdrag - 1][0] + 5, q[cdrag + 1][0] - 5), p[1]];
  preview();
});
cv.addEventListener('pointerup', () => { cdrag = null; });
