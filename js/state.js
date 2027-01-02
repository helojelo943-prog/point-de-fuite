// État central, schéma de nœud unique et utilitaires communs.

export const $ = id => document.getElementById(id);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const GROUP_COLORS = [
  '#e5a93c', '#3bb273', '#e05a47', '#9b6dff',
  '#26b8c4', '#e86fbf', '#8d99ae', '#b59f3b'
];
export const VP_COLORS = ['#2f9e44', '#e03131', '#1971c2', '#9c36b5', '#e8590c', '#0c8599'];
export const SEL_COLORS = { new: '#1763c6', add: '#2f9e44', sub: '#e03131', int: '#9c36b5' };

export const ICONS = {
  grip: 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01',
  folder: 'M3 6h6l2 2h10v10a2 2 0 01-2 2H5a2 2 0 01-2-2V6z',
  mask: 'M4 4h16v16H4zM12 8a4 4 0 100 8 4 4 0 000-8z',
  chevD: 'M6 9l6 6 6-6', chevR: 'M9 6l6 6-6 6', checkS: 'M5 12l5 5L20 7',
  menu: 'M4 6h16M4 12h16M4 18h16',
  undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 016 6',
  redo: 'M15 7l5 5-5 5M20 12H10a6 6 0 00-6 6',
  magnet: 'M5 4v8a7 7 0 0014 0V4h-4v8a3 3 0 01-6 0V4zM5 8h4M15 8h4',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  fs: 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7',
  fsExit: 'M4 14h6v6M20 10h-6V4M10 14l-7 7M14 10l7-7',
  rot: 'M21 12a9 9 0 11-3-6.7L21 8M21 3v5h-5',
  vp: 'M12 6L3 20M12 6l9 14M12 6v14M3 6h18',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  new: 'M6 3h8l5 5v13H6zM12 11v6M9 14h6',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4',
  open: 'M3 6h6l2 3h10v10H3z',
  save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  export: 'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7',
  ink: 'M12 3l6 9-4 7h-4l-4-7zM12 3v8M11 12a1 1 0 102 0 1 1 0 10-2 0M9 22h6',
  fine: 'M4 20l1-4L17 4l3 3L8 19zM14 7l3 3',
  fat: 'M4 20l1-6L14 5l5 5-9 9zM5 14l5 5M11 8l5 5',
  eraser: 'M8 20l-5-5L14 4l7 7-9 9zM8 10l7 7M12 20h9',
  bucket: 'M19 11l-8-8-8.6 8.6a2 2 0 000 2.8l5.2 5.2a2 2 0 002.8 0L19 11zM5 2l5 5M2 13h15M20 15s2 2.2 2 3.5a2 2 0 01-4 0c0-1.3 2-3.5 2-3.5z',
  pipette: 'M13.5 4.5l6 6M15 6l2.5-2.5a2.12 2.12 0 013 3L18 9M15 6l-9.5 9.5-2 5 5-2L18 9',
  lasso: 'M4 10c0-3.5 3.6-6 8-6s8 2.5 8 6-3.6 6-8 6c-1.8 0-3.5-.4-4.8-1.2M8 15c-1 1.5-.8 3.5.5 5M7 14.5a1.5 1.5 0 103 0 1.5 1.5 0 00-3 0',
  selNew: 'M5 5h14v14H5z',
  selAdd: 'M3.5 9.5h11v11h-11zM17.5 3v6M14.5 6h6',
  selSub: 'M3.5 9.5h11v11h-11zM14.5 6h6',
  selInt: 'M4 4h11v11H4zM9 9h11v11H9zM9 12l3-3M9 15l6-6M12 15l3-3',
  invert: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 3v18M12 7h7M12 11h8.8M12 15h8M12 19h5',
  liquify: 'M3 8c3-5 6 5 9 0s6-5 9 0M3 16c3-5 6 5 9 0s6-5 9 0',
  thirds: 'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',
  move: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  nodes: 'M5 19L19 5M3 19a2 2 0 104 0 2 2 0 10-4 0M17 5a2 2 0 104 0 2 2 0 10-4 0',
  curves: 'M4 4v16h16M5 18c8 0 4-12 14-12',
  plus: 'M12 5v14M5 12h14',
  dup: 'M9 9h11v11H9zM5 15H4V4h11v1',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  merge: 'M12 3v11M7 9l5 5 5-5M5 20h14',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  flip: 'M12 3v18M9 7L3 17h6zM15 7l6 10h-6z',
  x: 'M6 6l12 12M18 6L6 18',
  check: 'M4 13l5 5L20 6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM9 12a3 3 0 106 0 3 3 0 10-6 0',
  eyeoff: 'M3 3l18 18M6 7c-3 2-4 5-4 5s4 7 10 7c2 0 3-.5 4-1M10 5h2c6 0 10 7 10 7l-2 3',
  lock: 'M6 11h12v10H6zM8 11V8a4 4 0 018 0v3',
  unlock: 'M6 11h12v10H6zM8 11V8a4 4 0 018-1',
  target: 'M5 12a7 7 0 1014 0 7 7 0 10-14 0M12 2v5M12 17v5M2 12h5M17 12h5',
  horizon: 'M2 12h20M7 12a5 5 0 0110 0',
  line: 'M4 20L16 8M18 2v8M14 6h8',
  timelapse: 'M12 21a9 9 0 100-18 9 9 0 000 18zM10 8.5l5.5 3.5-5.5 3.5z'
};

export const icon = n => {
  const w = document.createElement('span');
  w.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + ICONS[n] + '"/></svg>';
  return w.firstChild;
};

export function el(tag, props, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
}

export const ib = (n, label, on, fn) => {
  const b = el('button', { className: on ? 'on' : '', ariaLabel: label, title: label, onclick: fn });
  b.append(icon(n));
  return b;
};

export function say(t) {
  const m = $('msg');
  m.textContent = t;
  m.hidden = false;
  clearTimeout(say.t);
  say.t = setTimeout(() => { m.hidden = true; }, 3200);
}

export const hexToRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const rgbToHex = (r, g, b) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
export const rgbLum01 = rgb => clamp((0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255, 0, 1);
export const hexLum01 = h => rgbLum01(hexToRgb(h));

// Schéma unique de nœud (calque ou groupe) : source de vérité pour undo/redo, dup, JSON, etc.
export const LAYER_DEFAULTS = Object.freeze({
  type: 'layer',
  parentId: null,
  op: 1,
  vis: true,
  collapsed: false,
  color: null,
  blend: 'source-over',
  tone: null,
  lockA: false,
  mask: null
});

export const view = $('view');
export const vx = view.getContext('2d');

// État global unique partagé entre modules
export const defaultGuides = () => ({ thirds: { vis: false, color: '#0c8599', op: 0.55 } });

export const S = {
  W: 2560,
  H: 1440,
  layers: [],
  rev: 0,
  active: 0,
  editMask: false,
  layerSeq: 1,
  multiSel: new Set(),
  openOpId: null,
  justMovedId: null,
  justMovedTimer: 0,
  vps: [],
  nextId: 1,
  tool: 'fin',
  lastPencil: 'fin',
  snap: true,
  showGuides: true,
  guides: defaultGuides(),
  forced: null,
  fs: false,
  brush: {
    encre: { size: 8, op: 100 },
    fin: { size: 4, op: 100 },
    gras: { size: 28, op: 80 },
    gomme: { size: 40, op: 100 },
    liquify: { size: 80, op: 60 }
  },
  toolOpts: {
    fill: { src: 'all', tol: 24, op: 100, grow: 3 },
    pick: { src: 'all' },
    encre: { min: 15, stab: 0, aa: true },
    fin: { aa: true },
    gras: { aa: true },
    gomme: { mode: 'opacity', min: 15, aa: true },
    liquify: { mode: 'push' }
  },
  toolPropsFor: null,
  fillPending: null,
  lpTimer: 0,
  lpId: null,
  lpStart: null,
  pickState: null,
  pickCanvas: null,
  pickCtx: null,
  cam: { x: 0, y: 0, s: 1, r: 0 },
  camAnim: 0,
  undo: [],
  redo: [],
  stroke: document.createElement('canvas'),
  tmp: document.createElement('canvas'),
  sx: null,
  tx: null,
  sdata: null,
  amask: null,
  grpPool: [],
  liveMaskCanvas: null,
  liveMaskCtx: null,
  layerWorkCanvas: null,
  layerWorkCtx: null,
  selMask: null,
  smx: null,
  selOverlay: null,
  sox: null,
  selWork: null,
  swx: null,
  selHasMask: false,
  selMode: 'new',
  selPts: [],
  selUndo: [],
  selHover: null,
  selClosingTap: false,
  cur: null,
  ring: null,
  tr: null,
  tdrag: null,
  curves: null,
  adding: null,
  pending: null,
  drag: null,
  downloads: null,
  tlCanvas: null,
  tlCtx: null,
  tlBusy: false,
  // Callbacks enregistrés par app.js / render.js / ui-layers.js / io.js
  cb: {
    draw: () => {},
    ui: () => {},
    dirty: () => {},
    clearSel: () => {},
    selUi: () => {},
    tlMark: null,
    tlPause: null,
    tlReset: null
  }
};

try {
  const sv = JSON.parse(localStorage.getItem('pdf-tool-opts') || 'null');
  if (sv) {
    if (sv.fill) {
      if (sv.fill.src === 'layer' || sv.fill.src === 'all') S.toolOpts.fill.src = sv.fill.src;
      if (Number.isFinite(+sv.fill.tol)) S.toolOpts.fill.tol = clamp(+sv.fill.tol, 0, 100);
      if (Number.isFinite(+sv.fill.grow)) S.toolOpts.fill.grow = clamp(+sv.fill.grow, 0, 8);
      if (Number.isFinite(+sv.fill.op)) S.toolOpts.fill.op = clamp(+sv.fill.op, 5, 100);
    }
    if (sv.pick && (sv.pick.src === 'layer' || sv.pick.src === 'all')) S.toolOpts.pick.src = sv.pick.src;
    if (sv.encre) {
      S.toolOpts.encre.aa = sv.encre.aa !== false;
      if (Number.isFinite(+sv.encre.min)) S.toolOpts.encre.min = clamp(+sv.encre.min, 0, 100);
      if (Number.isFinite(+sv.encre.stab)) S.toolOpts.encre.stab = clamp(+sv.encre.stab, 0, 100);
    }
    if (sv.fin) S.toolOpts.fin.aa = sv.fin.aa !== false;
    if (sv.gras) S.toolOpts.gras.aa = sv.gras.aa !== false;
    if (sv.gomme) {
      if (sv.gomme.mode === 'opacity' || sv.gomme.mode === 'size') S.toolOpts.gomme.mode = sv.gomme.mode;
      if (Number.isFinite(+sv.gomme.min)) S.toolOpts.gomme.min = clamp(+sv.gomme.min, 0, 100);
      S.toolOpts.gomme.aa = sv.gomme.aa !== false;
    }
    if (sv.liquify && ['push', 'twirlCW', 'twirlCCW', 'pinch', 'expand', 'reconstruct'].includes(sv.liquify.mode)) {
      S.toolOpts.liquify.mode = sv.liquify.mode;
    }
  }
} catch {}

try {
  const m = localStorage.getItem('pdf-sel-mode');
  if (['new', 'add', 'sub', 'int'].includes(m)) S.selMode = m;
} catch {}

export const saveToolOpts = () => {
  try { localStorage.setItem('pdf-tool-opts', JSON.stringify(S.toolOpts)); } catch {}
};

export const EMPTY_RECT = () => [1e9, 1e9, -1e9, -1e9];

export function mk(w = S.W, h = S.H) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function mkMask(fillWhite = true) {
  const c = mk();
  const ctx = c.getContext('2d');
  if (fillWhite) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S.W, S.H); }
  return { c, vis: true };
}

export function layer(name, opts = {}) {
  const isGroup = (opts.type || LAYER_DEFAULTS.type) === 'group';
  return {
    id: opts.id || ('n' + (S.layerSeq++)),
    type: isGroup ? 'group' : 'layer',
    parentId: opts.parentId ?? LAYER_DEFAULTS.parentId,
    name,
    c: isGroup ? null : mk(),
    op: opts.op ?? LAYER_DEFAULTS.op,
    vis: opts.vis !== false,
    collapsed: !!(opts.collapsed ?? LAYER_DEFAULTS.collapsed),
    color: isGroup ? (opts.color || GROUP_COLORS[0]) : LAYER_DEFAULTS.color,
    blend: opts.blend || LAYER_DEFAULTS.blend,
    tone: opts.tone || null,
    lockA: !!opts.lockA,
    mask: opts.mask ? { c: opts.mask.c, vis: opts.mask.vis !== false } : null
  };
}

export function cloneLayerNode(src, newParentId = src.parentId, nameSuffix = ' copie') {
  const n = layer(src.name + nameSuffix, {
    type: src.type,
    parentId: newParentId,
    op: src.op,
    vis: src.vis,
    collapsed: src.collapsed,
    color: src.color,
    blend: src.blend,
    tone: src.tone,
    lockA: src.lockA
  });
  if (n.type === 'layer' && src.c) n.c.getContext('2d').drawImage(src.c, 0, 0);
  if (src.mask) {
    const mc = mk();
    mc.getContext('2d').drawImage(src.mask.c, 0, 0);
    n.mask = { c: mc, vis: src.mask.vis };
  }
  return n;
}

export function serializeLayerNode(l) {
  return {
    id: l.id,
    type: l.type || LAYER_DEFAULTS.type,
    parentId: l.parentId ?? null,
    name: l.name,
    op: l.op,
    vis: l.vis,
    collapsed: !!l.collapsed,
    color: l.color || null,
    blend: l.blend || LAYER_DEFAULTS.blend,
    tone: l.tone || null,
    lockA: !!l.lockA,
    png: l.type === 'group' ? null : l.c.toDataURL(),
    mask: l.mask ? { vis: l.mask.vis, png: l.mask.c.toDataURL() } : null
  };
}

export function snapshotState() {
  return {
    layers: S.layers.map(l => ({
      l,
      name: l.name,
      op: l.op,
      vis: l.vis,
      parentId: l.parentId ?? null,
      collapsed: !!l.collapsed,
      color: l.color || null,
      blend: l.blend || LAYER_DEFAULTS.blend,
      tone: l.tone || null,
      lockA: !!l.lockA,
      mask: l.mask ? { c: l.mask.c, vis: l.mask.vis } : null
    })),
    active: S.active,
    editMask: S.editMask,
    vps: JSON.stringify(S.vps)
  };
}

export function restoreState(s) {
  S.layers = s.layers.map(o => {
    if (o.name !== undefined) o.l.name = o.name;
    o.l.op = o.op;
    o.l.vis = o.vis;
    o.l.parentId = o.parentId ?? null;
    o.l.collapsed = !!o.collapsed;
    o.l.color = o.color || null;
    o.l.blend = o.blend || LAYER_DEFAULTS.blend;
    o.l.tone = o.tone || null;
    o.l.lockA = !!o.lockA;
    o.l.mask = o.mask ? { c: o.mask.c, vis: o.mask.vis } : null;
    return o.l;
  });
  S.active = clamp(s.active | 0, 0, Math.max(0, S.layers.length - 1));
  S.editMask = !!(s.editMask && S.layers[S.active]?.mask);
  S.vps = JSON.parse(s.vps);
  S.multiSel.clear();
  if (S.openOpId && !S.layers.some(x => x.id === S.openOpId)) S.openOpId = null;
}

export function activeLayer() {
  return S.layers[S.active] || null;
}

export function isHiddenByVis(node) {
  let curId = node.parentId;
  const seen = new Set();
  while (curId && !seen.has(curId)) {
    seen.add(curId);
    const p = S.layers.find(x => x.id === curId);
    if (!p) break;
    if (!p.vis) return true;
    curId = p.parentId;
  }
  return false;
}

export function isHiddenByAncestor(node) {
  let curId = node.parentId;
  const seen = new Set();
  while (curId && !seen.has(curId)) {
    seen.add(curId);
    const p = S.layers.find(x => x.id === curId);
    if (!p) break;
    if (!p.vis || p.collapsed) return true;
    curId = p.parentId;
  }
  return false;
}

export function activeTargetCanvas() {
  const l = activeLayer();
  if (!l) return null;
  if (S.editMask && l.mask) return l.mask.c;
  if (l.type !== 'layer') return null;
  return l.c;
}

export function getEditTarget(quiet) {
  const l = activeLayer();
  if (!l) return null;
  if (S.editMask) {
    if (!l.mask) { S.editMask = false; if (!quiet) say('Aucun masque sur ce calque.'); return null; }
    if (!l.vis || isHiddenByVis(l)) { if (!quiet) say('Affiche le calque ou le groupe avant.'); return null; }
    if (!l.mask.vis) { if (!quiet) say('Affiche le masque avant de le modifier.'); return null; }
    return { l, c: l.mask.c, isMask: true };
  }
  if (l.type === 'group') { if (!quiet) say('Sélectionne un calque ou un masque pour dessiner.'); return null; }
  if (!l.vis || isHiddenByVis(l)) { if (!quiet) say('Ce calque est masqué.'); return null; }
  return { l, c: l.c, isMask: false };
}

export function maxSubtreeDepth(node) {
  if (!node || node.type !== 'group') return 0;
  let best = 0;
  for (const ch of S.layers) {
    if ((ch.parentId ?? null) === node.id && ch.type === 'group') {
      best = Math.max(best, 1 + maxSubtreeDepth(ch));
    }
  }
  return best;
}

export function hasAncestorInSet(node, idSet) {
  let curId = node.parentId;
  const seen = new Set();
  while (curId && !seen.has(curId)) {
    if (idSet.has(curId)) return true;
    seen.add(curId);
    const p = S.layers.find(x => x.id === curId);
    curId = p ? p.parentId : null;
  }
  return false;
}

export function ancestorColors(node) {
  const cols = [];
  let curId = node.parentId;
  const seen = new Set();
  while (curId && !seen.has(curId)) {
    seen.add(curId);
    const p = S.layers.find(x => x.id === curId);
    if (!p) break;
    if (p.type === 'group') cols.unshift(p.color || GROUP_COLORS[0]);
    curId = p.parentId;
  }
  return cols;
}

export function groupDepth(g) {
  let d = 0, curId = g.parentId;
  while (curId) {
    const p = S.layers.find(x => x.id === curId);
    if (!p) break;
    d++;
    curId = p.parentId;
  }
  return d;
}

export function isDescendant(candidateId, ancestorId) {
  let curId = candidateId;
  const seen = new Set();
  while (curId && !seen.has(curId)) {
    if (curId === ancestorId) return true;
    seen.add(curId);
    const n = S.layers.find(x => x.id === curId);
    curId = n ? n.parentId : null;
  }
  return false;
}

export function collectSubtreeIndices(rootId) {
  const out = [];
  const byParent = new Map();
  for (let i = 0; i < S.layers.length; i++) {
    const p = S.layers[i].parentId ?? null;
    if (!byParent.has(p)) byParent.set(p, []);
    byParent.get(p).push(i);
  }
  const walk = id => {
    const kids = byParent.get(id) || [];
    for (const idx of kids) {
      out.push(idx);
      if (S.layers[idx].type === 'group') walk(S.layers[idx].id);
    }
  };
  walk(rootId);
  return out;
}

export function setSize(w, h) {
  S.W = w; S.H = h;
  S.stroke = mk(); S.tmp = mk();
  S.sx = S.stroke.getContext('2d');
  S.tx = S.tmp.getContext('2d');
  S.sdata = S.sx.createImageData(S.W, S.H);
  S.amask = S.sdata.data;
  freeTempCanvases();
  S.cb.clearSel();
}

export function screenToDoc(sx0, sy0) {
  const dx = (sx0 - S.cam.x) / S.cam.s;
  const dy = (sy0 - S.cam.y) / S.cam.s;
  const c = Math.cos(-S.cam.r), s = Math.sin(-S.cam.r);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

export function docToScreen(dx, dy, cm = S.cam) {
  const c = Math.cos(cm.r) * cm.s, s = Math.sin(cm.r) * cm.s;
  return { x: cm.x + dx * c - dy * s, y: cm.y + dx * s + dy * c };
}

export function normalizeMaskCanvas(mc) {
  const ctx = mc.getContext('2d');
  const id = ctx.getImageData(0, 0, S.W, S.H), d = id.data;
  let hasRGB = false, hasTrans = false;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 255) { hasTrans = true; if (hasRGB) break; }
    if (d[i] < 250 || d[i + 1] < 250 || d[i + 2] < 250) { hasRGB = true; if (hasTrans) break; }
  }
  if (!hasRGB) return;
  for (let i = 0; i < d.length; i += 4) {
    const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    const a = Math.round(lum * d[i + 3]);
    d[i] = d[i + 1] = d[i + 2] = 255;
    d[i + 3] = a;
  }
  ctx.putImageData(id, 0, 0);
}

export function ensureGrpCanvas(depth) {
  let entry = S.grpPool[depth];
  if (!entry) { const c = mk(); entry = { c, ctx: c.getContext('2d') }; S.grpPool[depth] = entry; }
  if (entry.c.width !== S.W || entry.c.height !== S.H) { entry.c.width = S.W; entry.c.height = S.H; }
  return entry;
}

export function ensureLiveMask() {
  if (!S.liveMaskCanvas) { S.liveMaskCanvas = mk(); S.liveMaskCtx = S.liveMaskCanvas.getContext('2d'); }
  if (S.liveMaskCanvas.width !== S.W || S.liveMaskCanvas.height !== S.H) { S.liveMaskCanvas.width = S.W; S.liveMaskCanvas.height = S.H; }
}

export function ensureLayerWork() {
  if (!S.layerWorkCanvas) { S.layerWorkCanvas = mk(); S.layerWorkCtx = S.layerWorkCanvas.getContext('2d'); }
  if (S.layerWorkCanvas.width !== S.W || S.layerWorkCanvas.height !== S.H) { S.layerWorkCanvas.width = S.W; S.layerWorkCanvas.height = S.H; }
}

export function freeTempCanvases() {
  if (S.pickCanvas) { S.pickCanvas.width = S.pickCanvas.height = 0; }
  if (S.liveMaskCanvas) { S.liveMaskCanvas.width = S.liveMaskCanvas.height = 0; }
  if (S.layerWorkCanvas) { S.layerWorkCanvas.width = S.layerWorkCanvas.height = 0; }
  if (S.tlCanvas && !S.tlBusy) { S.tlCanvas.width = S.tlCanvas.height = 0; }
  for (const entry of S.grpPool) {
    if (entry && entry.c) entry.c.width = entry.c.height = 0;
  }
  S.grpPool = [];
}
