// Rendu Canvas : pile de calques/groupes, masques, sélection et boucle RAF.

import {
  S, view, vx, ensureGrpCanvas, ensureLiveMask, ensureLayerWork,
  docToScreen, screenToDoc, $, SEL_COLORS
} from './state.js';
import { toneCanvas } from './tone.js';
import { drawGuides, drawHandles, seg } from './perspective.js';

let raf = 0;

export function draw() {
  if (!raf) raf = requestAnimationFrame(render);
}

export const hasSel = () =>
  S.selHasMask && S.selMask && S.selMask.width === S.W && S.selMask.height === S.H;

export function ensureSelWork() {
  if (!S.selWork) { S.selWork = document.createElement('canvas'); S.swx = S.selWork.getContext('2d'); }
  if (S.selWork.width !== S.W || S.selWork.height !== S.H) { S.selWork.width = S.W; S.selWork.height = S.H; }
}

export function maskStrokeApply(dstCtx, srcStroke, box, v) {
  const x0 = Math.max(0, box[0]), y0 = Math.max(0, box[1]);
  const x1 = Math.min(S.W, box[2]), y1 = Math.min(S.H, box[3]);
  const w = x1 - x0, h = y1 - y0;
  if (w <= 0 || h <= 0) return;
  let src = srcStroke;
  if (hasSel()) {
    ensureSelWork();
    S.swx.setTransform(1, 0, 0, 1, 0, 0);
    S.swx.globalCompositeOperation = 'source-over';
    S.swx.clearRect(x0, y0, w, h);
    S.swx.drawImage(srcStroke, x0, y0, w, h, x0, y0, w, h);
    S.swx.globalCompositeOperation = 'destination-in';
    S.swx.drawImage(S.selMask, x0, y0, w, h, x0, y0, w, h);
    S.swx.globalCompositeOperation = 'source-over';
    src = S.selWork;
  }
  dstCtx.save();
  dstCtx.setTransform(1, 0, 0, 1, 0, 0);
  dstCtx.globalAlpha = 1;
  dstCtx.globalCompositeOperation = 'destination-out';
  dstCtx.drawImage(src, x0, y0, w, h, x0, y0, w, h);
  if (v > 0) {
    dstCtx.globalAlpha = v;
    dstCtx.globalCompositeOperation = 'lighter';
    dstCtx.drawImage(src, x0, y0, w, h, x0, y0, w, h);
  }
  dstCtx.restore();
}

export function compositeMaskedStroke(dstCtx, baseCanvas, isErase, box, lock) {
  const [x0, y0, x1, y1] = box, w = x1 - x0, h = y1 - y0;
  dstCtx.save();
  dstCtx.setTransform(1, 0, 0, 1, 0, 0);
  dstCtx.globalCompositeOperation = 'source-over';
  dstCtx.clearRect(0, 0, S.W, S.H);
  dstCtx.drawImage(baseCanvas, 0, 0);
  if (w > 0 && h > 0) {
    ensureSelWork();
    S.swx.setTransform(1, 0, 0, 1, 0, 0);
    S.swx.globalCompositeOperation = 'source-over';
    S.swx.clearRect(x0, y0, w, h);
    S.swx.drawImage(S.stroke, x0, y0, w, h, x0, y0, w, h);
    S.swx.globalCompositeOperation = 'destination-in';
    S.swx.drawImage(S.selMask, x0, y0, w, h, x0, y0, w, h);
    S.swx.globalCompositeOperation = 'source-over';
    dstCtx.globalCompositeOperation = isErase ? 'destination-out' : lock ? 'source-atop' : 'source-over';
    dstCtx.drawImage(S.selWork, x0, y0, w, h, x0, y0, w, h);
    dstCtx.globalCompositeOperation = 'source-over';
  }
  dstCtx.restore();
}

export function applyMaskToCanvas(src, maskC) {
  ensureLayerWork();
  S.layerWorkCtx.setTransform(1, 0, 0, 1, 0, 0);
  S.layerWorkCtx.globalAlpha = 1;
  S.layerWorkCtx.globalCompositeOperation = 'source-over';
  S.layerWorkCtx.clearRect(0, 0, S.W, S.H);
  S.layerWorkCtx.drawImage(src, 0, 0);
  S.layerWorkCtx.globalCompositeOperation = 'destination-in';
  S.layerWorkCtx.drawImage(maskC, 0, 0);
  S.layerWorkCtx.globalCompositeOperation = 'source-over';
  return S.layerWorkCanvas;
}

function getLayerSourceCanvas(l, i) {
  if (l.type === 'group') return null;
  let src = l.c;
  if (i === S.active && !S.editMask && S.cur) {
    if (hasSel()) {
      compositeMaskedStroke(S.tx, l.c, S.cur.erase, S.cur.box, S.cur.lock);
    } else {
      S.tx.globalCompositeOperation = 'source-over';
      S.tx.clearRect(0, 0, S.W, S.H);
      S.tx.drawImage(l.c, 0, 0);
      S.tx.globalCompositeOperation = S.cur.erase ? 'destination-out' : S.cur.lock ? 'source-atop' : 'source-over';
      S.tx.drawImage(S.stroke, 0, 0);
    }
    src = S.tmp;
  } else if (i === S.active && !S.editMask && (S.curves || S.tr)) {
    src = S.tmp;
  }
  return src;
}

function getLayerMaskCanvas(l, i) {
  if (!l.mask || !l.mask.vis) return null;
  if (i === S.active && S.editMask && S.cur) {
    ensureLiveMask();
    S.liveMaskCtx.setTransform(1, 0, 0, 1, 0, 0);
    S.liveMaskCtx.globalAlpha = 1;
    S.liveMaskCtx.globalCompositeOperation = 'source-over';
    S.liveMaskCtx.clearRect(0, 0, S.W, S.H);
    S.liveMaskCtx.drawImage(l.mask.c, 0, 0);
    maskStrokeApply(S.liveMaskCtx, S.stroke, S.cur.box, S.cur.maskVal);
    return S.liveMaskCanvas;
  } else if (i === S.active && S.editMask && (S.curves || S.tr)) {
    return S.tmp;
  }
  return l.mask.c;
}

export function renderNodeList(dst, parentId, isExport, depth = 0) {
  for (let i = 0; i < S.layers.length; i++) {
    const n = S.layers[i];
    if ((n.parentId ?? null) !== parentId || !n.vis) continue;
    if (n.type === 'group') {
      const pool = ensureGrpCanvas(depth);
      pool.ctx.setTransform(1, 0, 0, 1, 0, 0);
      pool.ctx.globalAlpha = 1;
      pool.ctx.globalCompositeOperation = 'source-over';
      pool.ctx.clearRect(0, 0, S.W, S.H);
      renderNodeList(pool.ctx, n.id, isExport, depth + 1);
      const mC = isExport ? (n.mask && n.mask.vis ? n.mask.c : null) : getLayerMaskCanvas(n, i);
      if (mC) {
        pool.ctx.setTransform(1, 0, 0, 1, 0, 0);
        pool.ctx.globalAlpha = 1;
        pool.ctx.globalCompositeOperation = 'destination-in';
        pool.ctx.drawImage(mC, 0, 0);
        pool.ctx.globalCompositeOperation = 'source-over';
      }
      dst.globalAlpha = n.op;
      dst.globalCompositeOperation = n.blend || 'source-over';
      dst.drawImage(pool.c, 0, 0);
      dst.globalCompositeOperation = 'source-over';
      dst.globalAlpha = 1;
    } else {
      let src = isExport ? n.c : getLayerSourceCanvas(n, i);
      const mC = isExport ? (n.mask && n.mask.vis ? n.mask.c : null) : getLayerMaskCanvas(n, i);
      // Pendant une transformation ou des courbes, le calque actif reste en gris (aperçu fluide).
      const toned = n.tone?.on && !S.noTone && !(!isExport && i === S.active && (S.curves || S.tr || S.liq));
      if (toned) {
        src = toneCanvas(n, src, mC, !isExport && i === S.active ? S.cur : null);
      } else if (mC) src = applyMaskToCanvas(src, mC);
      dst.globalAlpha = toned ? 1 : n.op;
      dst.globalCompositeOperation = n.blend || 'source-over';
      dst.drawImage(src, 0, 0);
      dst.globalCompositeOperation = 'source-over';
      dst.globalAlpha = 1;
    }
  }
}

/* ---------- hachures hors sélection ---------- */
let fx = null, fxc = null, hatchTimer = 0;

function paintHatch() {
  const d = devicePixelRatio || 1;
  if (fx.width !== view.width || fx.height !== view.height) { fx.width = view.width; fx.height = view.height; }
  const n = Math.round(16 * d);
  const rc = Math.cos(S.cam.r) * S.cam.s * d, rs = Math.sin(S.cam.r) * S.cam.s * d;
  fxc.setTransform(1, 0, 0, 1, 0, 0);
  fxc.globalCompositeOperation = 'source-over';
  fxc.clearRect(0, 0, fx.width, fx.height);
  // La toile sert seulement de découpe ; les barres sont peintes par-dessus.
  fxc.save();
  fxc.setTransform(rc, rs, -rs, rc, camX(d), camY(d));
  fxc.beginPath();
  fxc.rect(0, 0, S.W, S.H);
  fxc.clip();
  const off = (performance.now() * 0.005 * d) % n;
  // Barres liées à la toile (elles suivent rotation et déplacement), mais sans le zoom :
  // épaisseur et espacement restent constants à l'écran.
  const c = Math.cos(S.cam.r), si = Math.sin(S.cam.r);
  const dx = fx.width / 2 - camX(d), dy = fx.height / 2 - camY(d);
  const cx = c * dx + si * dy, cy = c * dy - si * dx;
  const R = Math.hypot(fx.width, fx.height) / 2 + n;
  const base = off - cy - R;
  fxc.setTransform(c, si, -si, c, camX(d), camY(d));
  fxc.lineWidth = n * 0.2;
  fxc.strokeStyle = 'rgba(105,112,125,.22)';
  fxc.beginPath();
  for (let x = base + Math.floor((cx - 3 * R - base) / n) * n; x < cx + R; x += n) {
    fxc.moveTo(x, cy + R);
    fxc.lineTo(x + 2 * R, cy - R);
  }
  fxc.stroke();
  fxc.restore();
  fxc.setTransform(rc, rs, -rs, rc, camX(d), camY(d));
  fxc.globalCompositeOperation = 'destination-out';
  fxc.drawImage(S.selMask, 0, 0);
}

function syncHatch() {
  const on = !S.tr && hasSel();
  if (!on) {
    if (hatchTimer) { clearInterval(hatchTimer); hatchTimer = 0; }
    if (fx) fx.hidden = true;
    return;
  }
  if (!fx) {
    fx = document.createElement('canvas');
    fx.id = 'selFx';
    fxc = fx.getContext('2d');
    view.after(fx);
  }
  fx.hidden = false;
  paintHatch();
  if (!hatchTimer) hatchTimer = setInterval(() => { if (!S.tr && hasSel()) paintHatch(); else syncHatch(); }, 50);
}

export function drawSelection(c, scale) {
  if (!S.selPts.length) return;
  const col = SEL_COLORS[S.selMode] || '#1763c6';
  c.save();
  const p = new Path2D();
  p.moveTo(S.selPts[0].x, S.selPts[0].y);
  for (let i = 1; i < S.selPts.length; i++) p.lineTo(S.selPts[i].x, S.selPts[i].y);
  c.lineWidth = 2.4 / scale;
  c.strokeStyle = 'rgba(255,255,255,.92)';
  c.setLineDash([]);
  c.stroke(p);
  c.lineWidth = 1.5 / scale;
  c.strokeStyle = col;
  c.setLineDash([6 / scale, 4 / scale]);
  c.stroke(p);
  if (S.selHover) {
    c.beginPath();
    c.moveTo(S.selPts[S.selPts.length - 1].x, S.selPts[S.selPts.length - 1].y);
    c.lineTo(S.selHover.x, S.selHover.y);
    c.lineWidth = 1.3 / scale;
    c.strokeStyle = col;
    c.globalAlpha = 0.65;
    c.setLineDash([4 / scale, 4 / scale]);
    c.stroke();
    c.globalAlpha = 1;
  }
  c.setLineDash([]);
  const last = S.selPts[S.selPts.length - 1];
  c.fillStyle = col;
  c.beginPath();
  c.arc(last.x, last.y, 4 / scale, 0, Math.PI * 2);
  c.fill();
  const near = S.selHover && S.selPts.length >= 3 &&
    Math.hypot(S.selHover.x - S.selPts[0].x, S.selHover.y - S.selPts[0].y) * scale < 24;
  c.fillStyle = near ? col : '#fff';
  c.strokeStyle = col;
  c.lineWidth = 2 / scale;
  c.beginPath();
  c.arc(S.selPts[0].x, S.selPts[0].y, (near ? 11 : 8) / scale, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.restore();
}

export function trCorners() {
  const t = S.tr;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({
    x: t.cx + a * t.hw * t.s * t.fx,
    y: t.cy + b * t.hh * t.s
  }));
}

export function drawTr() {
  const c = trCorners();
  vx.strokeStyle = '#1763c6';
  vx.lineWidth = 1.5 / S.cam.s;
  vx.beginPath();
  c.forEach((p, i) => i ? vx.lineTo(p.x, p.y) : vx.moveTo(p.x, p.y));
  vx.closePath();
  vx.stroke();
  c.forEach(p => {
    vx.fillStyle = '#fff';
    vx.beginPath();
    vx.arc(p.x, p.y, 7 / S.cam.s, 0, 7);
    vx.fill();
    vx.stroke();
  });
}

/* ---------- image composée ---------- */
// La toile complète n'est recomposée que si son contenu change : déplacer / zoomer ne fait que la redessiner.
let comp = null, cx = null, compKey = '';
const ids = new WeakMap();
let nextRef = 1;
const ref = o => { if (!o) return 0; let n = ids.get(o); if (!n) ids.set(o, n = nextRef++); return n; };

const contentKey = () => [S.rev, S.W, S.H, ...S.layers.map(l => [
  ref(l), ref(l.c), l.vis, l.op, l.blend, l.parentId,
  l.mask ? ref(l.mask.c) + ':' + l.mask.vis : '',
  l.tone ? [l.tone.on, l.tone.lpi, l.tone.angle].join(':') : ''
].join())].join('|');

function compose(rect) {
  // Pendant un trait, tous les canvas intermédiaires sont découpés sur la zone touchée.
  const list = rect ? [cx, S.tx, S.layerWorkCtx, S.liveMaskCtx, S.swx, ...S.grpPool.map(p => p.ctx)].filter(Boolean) : [];
  for (const g of list) {
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.beginPath();
    g.rect(rect[0] - 2, rect[1] - 2, rect[2] - rect[0] + 4, rect[3] - rect[1] + 4);
    g.clip();
  }
  cx.fillStyle = '#fff';
  cx.fillRect(0, 0, S.W, S.H);
  renderNodeList(cx, null, false);
  for (const g of list) g.restore();
}

export function composed() {
  if (!comp) { comp = document.createElement('canvas'); cx = comp.getContext('2d'); }
  if (comp.width !== S.W || comp.height !== S.H) { comp.width = S.W; comp.height = S.H; compKey = ''; }
  const cur = S.cur;
  if (cur || S.curves || S.tr || S.liq) {
    if (!cur) compose(null);
    else if (!cur.composed) { compose(null); cur.composed = true; cur.compRect = null; }
    else if (cur.compRect) { compose(cur.compRect); cur.compRect = null; }
    compKey = '';
  } else {
    const key = contentKey();
    if (key !== compKey) { compose(null); compKey = key; }
  }
  return comp;
}

export function render() {
  raf = 0;
  const r = view.getBoundingClientRect(), d = devicePixelRatio || 1;
  if (view.width !== Math.round(r.width * d) || view.height !== Math.round(r.height * d)) {
    view.width = Math.round(r.width * d);
    view.height = Math.round(r.height * d);
  }
  vx.setTransform(1, 0, 0, 1, 0, 0);
  vx.clearRect(0, 0, view.width, view.height);
  const rc = Math.cos(S.cam.r) * S.cam.s * d, rs = Math.sin(S.cam.r) * S.cam.s * d;
  vx.setTransform(rc, rs, -rs, rc, camX(d), camY(d));
  // Au-delà de 100 % : vrais pixels, sans lissage d'affichage.
  vx.imageSmoothingEnabled = S.cam.s <= 1;
  vx.drawImage(composed(), 0, 0);
  vx.imageSmoothingEnabled = true;
  drawGuides(vx, S.cam.s);
  if ((S.showGuides && S.tool === 'persp') || S.adding) drawHandles();
  if (!S.tr && (hasSel() || S.selPts.length)) drawSelection(vx, S.cam.s);
  syncHatch();
  if (S.tr) drawTr();
  if (S.pending) {
    vx.strokeStyle = '#e0245e';
    vx.lineWidth = 2 / S.cam.s;
    seg(vx, S.pending[0], S.pending[1]);
  }
  if (S.ring) {
    vx.strokeStyle = '#666';
    vx.lineWidth = 1 / S.cam.s;
    vx.beginPath();
    vx.arc(S.ring.x, S.ring.y, S.brush[S.tool] ? S.brush[S.tool].size / 2 : 4, 0, 7);
    vx.stroke();
  }
}

const camX = d => S.cam.x * d;
const camY = d => S.cam.y * d;

export function updateRotBtn() {
  const deg = Math.round(((S.cam.r * 180 / Math.PI) % 360 + 540) % 360 - 180);
  const show = Math.abs(deg) > 0;
  $('rotReset').hidden = !show;
  if (show) $('rotVal').textContent = deg + '°';
}

export function stopCamAnim() {
  if (S.camAnim) { cancelAnimationFrame(S.camAnim); S.camAnim = 0; }
}

export function targetCamFor(mode) {
  const r = $('stage').getBoundingClientRect();
  const s = mode === 'cover' ? Math.max(r.width / S.W, r.height / S.H) : Math.min(r.width / S.W, r.height / S.H) * 0.92;
  return { x: (r.width - S.W * s) / 2, y: (r.height - S.H * s) / 2, s, r: 0 };
}

export function animateCam(mode) {
  stopCamAnim();
  const from = { x: S.cam.x, y: S.cam.y, s: S.cam.s, r: S.cam.r };
  const to = targetCamFor(mode);
  const cFrom = docToScreen(S.W / 2, S.H / 2, from);
  const cTo = docToScreen(S.W / 2, S.H / 2, to);
  const da = Math.atan2(Math.sin(to.r - from.r), Math.cos(to.r - from.r));
  const t0 = performance.now(), dur = 180;
  function tick(now) {
    const u = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - u, 3);
    const cx = cFrom.x + (cTo.x - cFrom.x) * e;
    const cy = cFrom.y + (cTo.y - cFrom.y) * e;
    const s = from.s * Math.pow(to.s / Math.max(1e-6, from.s), e), ang = from.r + da*e;
    const dc = Math.cos(ang) * s, ds = Math.sin(ang) * s;
    S.cam.x = cx - (S.W / 2 * dc - S.H / 2 * ds);
    S.cam.y = cy - (S.W / 2 * ds + S.H / 2 * dc);
    S.cam.s = s; S.cam.r = ang;
    if (u >= 1) { S.cam.x = to.x; S.cam.y = to.y; S.cam.s = to.s; S.cam.r = 0; S.camAnim = 0; }
    else S.camAnim = requestAnimationFrame(tick);
    updateRotBtn();
    draw();
  }
  S.camAnim = requestAnimationFrame(tick);
}

export function resetRot() {
  stopCamAnim();
  const r = view.getBoundingClientRect(), cx = r.width / 2, cy = r.height / 2, da = -S.cam.r;
  const c = Math.cos(da), s = Math.sin(da), vx0 = S.cam.x - cx, vy0 = S.cam.y - cy;
  S.cam.x = cx + vx0 * c - vy0 * s;
  S.cam.y = cy + vx0 * s + vy0 * c;
  S.cam.r = 0;
  updateRotBtn();
  draw();
}

export function fit() {
  stopCamAnim();
  const to = targetCamFor('fit');
  S.cam.x = to.x; S.cam.y = to.y; S.cam.s = to.s; S.cam.r = 0;
  updateRotBtn();
  draw();
}

export function sizeRing() {
  const r = view.getBoundingClientRect();
  S.ring = screenToDoc(r.width / 2, r.height / 2);
  draw();
}
