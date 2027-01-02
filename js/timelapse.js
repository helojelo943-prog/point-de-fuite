// Timelapse léger et optionnel : captures événementielles compressées dans IndexedDB
// (base séparée pdf-timelapse), lecteur/timeline minimal et export MediaRecorder zéro dépendance.

import { $, S, clamp, say } from './state.js';
import { composed } from './render.js';
import { save } from './io.js';

const OPTS_KEY = 'pdf-tl-opts';
const DB_NAME = 'pdf-timelapse';
const DB_VER = 1;
const MAX_FRAMES = 1000;
const DEBOUNCE_MS = 450;
const RETRY_MS = 350;
const HOLD_LAST_MS = 700;
const VALID_RES = [720, 1080, 1440];
const VALID_FPS = [15, 24, 30, 60];

const opts = { enabled: false, includeUndo: true, maxSide: 1080, fps: 30 };
const meta = { nextSeq: 0, count: 0, stride: 1, sinceLast: 0, bytes: 0, mime: null };

let inited = false;
let uiBound = false;
let dbPromise = null;
let dbWarned = false;
let encFormat = null;
let capTimer = 0;
let dirtyPending = false;
let sessionGen = 0;
let keys = [];
let curIdx = -1;
let drawToken = 0;
let playing = false;
let playTimer = 0;
let exporting = false;
let exportCancel = false;
let clearArmTimer = 0;

function loadOpts() {
  try {
    const raw = JSON.parse(localStorage.getItem(OPTS_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return;
    opts.enabled = !!raw.enabled;
    if (typeof raw.includeUndo === 'boolean') opts.includeUndo = raw.includeUndo;
    if (VALID_RES.includes(+raw.maxSide)) opts.maxSide = +raw.maxSide;
    if (VALID_FPS.includes(+raw.fps)) opts.fps = +raw.fps;
  } catch {}
}

function saveOpts() {
  try { localStorage.setItem(OPTS_KEY, JSON.stringify(opts)); } catch {}
}

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') { rej(new Error('no-idb')); return; }
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('frames')) db.createObjectStore('frames', { keyPath: 'seq' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error || new Error('idb'));
  }).catch(err => {
    dbPromise = null;
    if (!dbWarned) { dbWarned = true; say('Stockage timelapse indisponible.'); }
    throw err;
  });
  return dbPromise;
}

function reqPromise(req) {
  return new Promise((res, rej) => {
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error || new Error('idb-req'));
  });
}

function txDone(tx) {
  return new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error || new Error('idb-tx'));
    tx.onabort = () => rej(tx.error || new Error('idb-abort'));
  });
}

async function loadMeta() {
  try {
    const db = await openDb();
    const tx = db.transaction('meta', 'readonly');
    const saved = await reqPromise(tx.objectStore('meta').get('state'));
    if (saved && typeof saved === 'object') {
      meta.nextSeq = Math.max(0, saved.nextSeq | 0);
      meta.count = Math.max(0, saved.count | 0);
      meta.stride = Math.max(1, saved.stride | 0);
      meta.sinceLast = Math.max(0, saved.sinceLast | 0);
      meta.bytes = Math.max(0, +saved.bytes || 0);
      meta.mime = saved.mime || null;
    }
  } catch {}
}

async function saveMeta() {
  try {
    const db = await openDb();
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put({ ...meta }, 'state');
    await txDone(tx);
  } catch {}
}

// Vérifie réellement blob.type : certains navigateurs/WebKit retombent silencieusement en PNG.
async function detectEncFormat() {
  if (encFormat) return encFormat;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const blob = await new Promise(res => c.toBlob(res, 'image/webp', 0.72));
    c.width = c.height = 0;
    if (blob && blob.type === 'image/webp') {
      encFormat = { mime: 'image/webp', q: 0.72 };
      return encFormat;
    }
  } catch {}
  encFormat = { mime: 'image/jpeg', q: 0.76 };
  return encFormat;
}

function ensureTlCanvas(w, h) {
  if (!S.tlCanvas) {
    S.tlCanvas = document.createElement('canvas');
    S.tlCtx = S.tlCanvas.getContext('2d');
  }
  if (S.tlCanvas.width !== w || S.tlCanvas.height !== h) {
    S.tlCanvas.width = w;
    S.tlCanvas.height = h;
  }
}

function pausePending() {
  if (capTimer) { clearTimeout(capTimer); capTimer = 0; }
}

function scheduleCapture(delay = DEBOUNCE_MS) {
  pausePending();
  if (!opts.enabled || exporting) return;
  capTimer = setTimeout(() => { capTimer = 0; captureNow(false); }, delay);
}

function markChange(isUndo) {
  if (!opts.enabled || exporting) return;
  if (isUndo && !opts.includeUndo) return;
  scheduleCapture(DEBOUNCE_MS);
}

async function decimate(gen) {
  const db = await openDb();
  if (gen !== sessionGen) return;
  const tx = db.transaction(['frames', 'meta'], 'readwrite');
  const store = tx.objectStore('frames');
  const allKeys = await reqPromise(store.getAllKeys());
  if (allKeys.length <= MAX_FRAMES) return;

  // Garde toujours la 1re et la dernière frame, supprime 1 frame sur 2 au milieu.
  const toDel = [];
  for (let i = 1; i < allKeys.length - 1; i += 2) toDel.push(allKeys[i]);
  let freedBytes = 0;
  for (const k of toDel) {
    const rec = await reqPromise(store.get(k));
    if (rec) freedBytes += rec.size || rec.blob?.size || 0;
    store.delete(k);
  }
  meta.count = Math.max(0, allKeys.length - toDel.length);
  meta.bytes = Math.max(0, meta.bytes - freedBytes);
  meta.stride = Math.min(1024, meta.stride * 2);
  tx.objectStore('meta').put({ ...meta }, 'state');
  await txDone(tx);
}

async function captureNow(force = false) {
  if (!force && !opts.enabled) return;
  if (exporting) return;
  if (S.cur || S.curves || S.tr || S.liq) {
    scheduleCapture(RETRY_MS);
    return;
  }
  if (S.tlBusy) {
    dirtyPending = true;
    return;
  }
  if (!force) {
    meta.sinceLast++;
    if (meta.sinceLast < meta.stride) { saveMeta(); return; }
    meta.sinceLast = 0;
  }

  const gen = sessionGen;
  S.tlBusy = true;
  let blob = null;
  let w = 2;
  let h = 2;
  let fmt = null;
  try {
    fmt = await detectEncFormat();
    if (gen !== sessionGen) return;
    const src = composed();
    const scale = Math.min(1, opts.maxSide / Math.max(S.W, S.H));
    // Dimensions paires requises par certains encodeurs vidéo matériels (H.264).
    w = Math.max(2, Math.round((S.W * scale) / 2) * 2);
    h = Math.max(2, Math.round((S.H * scale) / 2) * 2);
    ensureTlCanvas(w, h);
    S.tlCtx.setTransform(1, 0, 0, 1, 0, 0);
    S.tlCtx.globalCompositeOperation = 'source-over';
    S.tlCtx.globalAlpha = 1;
    S.tlCtx.fillStyle = '#fff';
    S.tlCtx.fillRect(0, 0, w, h);
    S.tlCtx.imageSmoothingEnabled = true;
    S.tlCtx.imageSmoothingQuality = 'high';
    S.tlCtx.drawImage(src, 0, 0, w, h);
    blob = await new Promise(res => S.tlCanvas.toBlob(res, fmt.mime, fmt.q));
  } catch {
    blob = null;
  } finally {
    S.tlBusy = false;
  }

  if (blob && gen === sessionGen) {
    try {
      const db = await openDb();
      if (gen !== sessionGen) return;
      const seq = ++meta.nextSeq;
      meta.count++;
      meta.bytes += blob.size;
      meta.mime = fmt.mime;
      const tx = db.transaction(['frames', 'meta'], 'readwrite');
      tx.objectStore('frames').put({ seq, ts: Date.now(), w, h, size: blob.size, blob });
      tx.objectStore('meta').put({ ...meta }, 'state');
      await txDone(tx);
      if (meta.count > MAX_FRAMES) await decimate(gen);
      updateStatsUi();
    } catch {}
  }

  if (dirtyPending) {
    dirtyPending = false;
    if (opts.enabled && !exporting) scheduleCapture(DEBOUNCE_MS);
  }
}

export async function getFrameKeys() {
  try {
    const db = await openDb();
    const tx = db.transaction('frames', 'readonly');
    return await reqPromise(tx.objectStore('frames').getAllKeys());
  } catch {
    return [];
  }
}

export async function getFrame(seq) {
  try {
    const db = await openDb();
    const tx = db.transaction('frames', 'readonly');
    return await reqPromise(tx.objectStore('frames').get(seq));
  } catch {
    return null;
  }
}

export async function resetTimelapse(captureInitial = false) {
  stopPlay();
  pausePending();
  dirtyPending = false;
  sessionGen++;
  drawToken++;
  meta.nextSeq = 0;
  meta.count = 0;
  meta.stride = 1;
  meta.sinceLast = 0;
  meta.bytes = 0;
  meta.mime = null;
  keys = [];
  curIdx = -1;
  try {
    const db = await openDb();
    const tx = db.transaction(['frames', 'meta'], 'readwrite');
    tx.objectStore('frames').clear();
    tx.objectStore('meta').put({ ...meta }, 'state');
    await txDone(tx);
  } catch {}
  if (captureInitial && opts.enabled) scheduleCapture(200);
  syncModalUi();
}

function formatBytes(b) {
  if (b < 1024 * 1024) return (b / 1024).toFixed(b < 10240 ? 1 : 0) + ' Ko';
  return (b / (1024 * 1024)).toFixed(1) + ' Mo';
}

function updateStatsUi() {
  const el = $('tlStats');
  if (!el) return;
  const n = meta.count;
  const strideTxt = meta.stride > 1 ? ` · 1/${meta.stride}` : '';
  el.textContent = `${n} image${n > 1 ? 's' : ''} · ${formatBytes(meta.bytes)}${strideTxt}`;
}

function fitDraw(ctx, img, cw, ch) {
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cw, ch);
  const k = Math.min(cw / img.width, ch / img.height);
  const dw = img.width * k;
  const dh = img.height * k;
  ctx.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
}

function ensurePreviewSize(w, h) {
  const cv = $('tlPreview');
  if (!cv) return null;
  const pw = Math.max(2, Math.round(w / 2) * 2);
  const ph = Math.max(2, Math.round(h / 2) * 2);
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  return cv;
}

async function decodeBlob(blob) {
  if (typeof createImageBitmap === 'function') return await createImageBitmap(blob);
  return await new Promise((res, rej) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = e => { URL.revokeObjectURL(url); rej(e); };
    img.src = url;
  });
}

function closeDecoded(img) {
  if (img && typeof img.close === 'function') img.close();
}

async function showFrameAt(idx) {
  if (!keys.length) return;
  const i = clamp(idx | 0, 0, keys.length - 1);
  curIdx = i;
  const token = ++drawToken;
  const rec = await getFrame(keys[i]);
  if (!rec?.blob || token !== drawToken) return;
  let img = null;
  try {
    img = await decodeBlob(rec.blob);
    if (token !== drawToken) return;
    const cv = ensurePreviewSize(rec.w || img.width, rec.h || img.height);
    if (!cv) return;
    const ctx = cv.getContext('2d');
    fitDraw(ctx, img, cv.width, cv.height);
  } catch {}
  finally { closeDecoded(img); }
  const rng = $('tlRange');
  const pos = $('tlPos');
  if (rng) rng.value = String(i);
  if (pos) pos.textContent = `${i + 1}/${keys.length}`;
}

function stopPlay() {
  playing = false;
  if (playTimer) { clearTimeout(playTimer); playTimer = 0; }
  const b = $('tlPlay');
  if (b) { b.textContent = '▶'; b.setAttribute('aria-label', 'Lire'); }
}

function togglePlay() {
  if (exporting || !keys.length) return;
  if (playing) { stopPlay(); return; }
  playing = true;
  const b = $('tlPlay');
  if (b) { b.textContent = '❚❚'; b.setAttribute('aria-label', 'Pause'); }
  if (curIdx >= keys.length - 1) curIdx = -1;
  const step = async () => {
    if (!playing) return;
    const next = curIdx + 1;
    if (next >= keys.length) { stopPlay(); return; }
    const t0 = performance.now();
    await showFrameAt(next);
    if (!playing) return;
    const wait = Math.max(0, 1000 / opts.fps - (performance.now() - t0));
    playTimer = setTimeout(step, wait);
  };
  step();
}

function pickVideoMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4;codecs=avc1',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm'
  ];
  for (const m of candidates) {
    if (typeof MediaRecorder.isTypeSupported !== 'function' || MediaRecorder.isTypeSupported(m)) return m;
  }
  return null;
}

const sleep = ms => new Promise(res => setTimeout(res, ms));

function setExportBusy(busy) {
  exporting = busy;
  ['tlEn', 'tlUndo', 'tlRes', 'tlFps', 'tlPlay', 'tlRange', 'tlClear', 'tlExport'].forEach(id => {
    const el = $(id);
    if (el) el.disabled = busy;
  });
  const closeBtn = $('tlClose');
  if (closeBtn) closeBtn.textContent = busy ? 'Annuler' : 'Fermer';
  const prog = $('tlProgWrap');
  if (prog) prog.hidden = !busy;
}

async function exportVideo() {
  if (exporting) return;
  stopPlay();
  pausePending();
  keys = await getFrameKeys();
  if (!keys.length) { say('Aucune image enregistrée.'); return; }
  const mime = pickVideoMime();
  const cv = $('tlPreview');
  if (!mime || !cv || typeof cv.captureStream !== 'function') {
    say('Export vidéo non pris en charge par ce navigateur.');
    return;
  }

  const first = await getFrame(keys[0]);
  if (!first) { say('Lecture du timelapse impossible.'); return; }
  const scale = Math.min(1, opts.maxSide / Math.max(first.w || S.W, first.h || S.H));
  const vw = Math.max(2, Math.round(((first.w || S.W) * scale) / 2) * 2);
  const vh = Math.max(2, Math.round(((first.h || S.H) * scale) / 2) * 2);
  ensurePreviewSize(vw, vh);
  $('tlPreviewWrap').hidden = false;
  const ctx = cv.getContext('2d');

  const cleanMime = mime.startsWith('video/mp4') ? 'video/mp4' : 'video/webm';
  const ext = cleanMime === 'video/mp4' ? 'mp4' : 'webm';
  const chunks = [];
  let stream = null;
  let rec = null;
  exportCancel = false;
  setExportBusy(true);
  $('tlBarFill').style.width = '0%';
  $('tlProgTxt').textContent = 'Préparation…';

  try {
    // Utilise le canvas visible #tlPreview pour fiabiliser captureStream sur Safari/iPadOS.
    stream = cv.captureStream(opts.fps);
    rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: opts.maxSide >= 1440 ? 6_000_000 : 4_000_000 });
    const stopped = new Promise((res, rej) => {
      rec.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      rec.onerror = e => rej(e.error || new Error('recorder'));
      rec.onstop = () => res();
    });

    const frameMs = 1000 / opts.fps;
    rec.start();
    const tStart = performance.now();
    for (let i = 0; i < keys.length; i++) {
      if (exportCancel) break;
      const recData = await getFrame(keys[i]);
      if (recData?.blob) {
        let img = null;
        try {
          img = await decodeBlob(recData.blob);
          fitDraw(ctx, img, cv.width, cv.height);
        } finally { closeDecoded(img); }
      }
      const pct = Math.round(((i + 1) / keys.length) * 100);
      $('tlBarFill').style.width = pct + '%';
      $('tlProgTxt').textContent = `Encodage ${i + 1}/${keys.length} (${pct} %)`;
      $('tlRange').value = String(i);
      $('tlPos').textContent = `${i + 1}/${keys.length}`;
      const target = tStart + (i + 1) * frameMs;
      const wait = target - performance.now();
      if (wait > 0) await sleep(wait);
    }
    if (!exportCancel) {
      $('tlProgTxt').textContent = 'Finalisation…';
      await sleep(HOLD_LAST_MS);
    }
    if (rec.state !== 'inactive') rec.stop();
    await stopped;

    if (exportCancel) {
      say('Export annulé.');
      return;
    }
    const blob = new Blob(chunks, { type: cleanMime });
    if (!blob.size) { say('Vidéo vide.'); return; }
    await save(`timelapse.${ext}`, blob);
  } catch {
    say("Impossible d'exporter la vidéo.");
  } finally {
    if (stream) stream.getTracks().forEach(t => t.stop());
    setExportBusy(false);
    if (keys.length) showFrameAt(keys.length - 1);
  }
}

function disarmClear() {
  if (clearArmTimer) { clearTimeout(clearArmTimer); clearArmTimer = 0; }
  const b = $('tlClear');
  if (b) { b.textContent = 'Effacer'; b.classList.remove('warn'); }
}

function syncModalUi() {
  updateStatsUi();
  const en = $('tlEn'); if (en) en.checked = opts.enabled;
  const un = $('tlUndo'); if (un) un.checked = opts.includeUndo;
  const rs = $('tlRes'); if (rs) rs.value = String(opts.maxSide);
  const fp = $('tlFps'); if (fp) fp.value = String(opts.fps);
  const has = keys.length > 0;
  const pw = $('tlPreviewWrap'); if (pw) pw.hidden = !has;
  const ex = $('tlExport'); if (ex) ex.disabled = exporting || !has;
  const cl = $('tlClear'); if (cl) cl.disabled = exporting || !has;
  const rng = $('tlRange'); if (rng) rng.max = String(Math.max(0, keys.length - 1));
  if (!has && $('tlPos')) $('tlPos').textContent = '0/0';
}

function bindUi() {
  if (uiBound) return;
  uiBound = true;
  $('tlEn').onchange = async e => {
    opts.enabled = !!e.target.checked;
    saveOpts();
    if (opts.enabled) {
      S.cb.tlMark = markChange;
      S.cb.tlPause = pausePending;
      S.cb.tlReset = () => { if (opts.enabled) resetTimelapse(true); };
      if (!meta.count) await captureNow(true);
      keys = await getFrameKeys();
      syncModalUi();
      if (keys.length) showFrameAt(keys.length - 1);
      say('Timelapse activé.');
    } else {
      pausePending();
      say('Timelapse en pause.');
    }
  };
  $('tlUndo').onchange = e => { opts.includeUndo = !!e.target.checked; saveOpts(); };
  $('tlRes').onchange = e => {
    const v = +e.target.value;
    if (VALID_RES.includes(v)) { opts.maxSide = v; saveOpts(); }
  };
  $('tlFps').onchange = e => {
    const v = +e.target.value;
    if (VALID_FPS.includes(v)) { opts.fps = v; saveOpts(); }
  };
  $('tlPlay').onclick = togglePlay;
  $('tlRange').oninput = e => { stopPlay(); showFrameAt(+e.target.value); };
  $('tlExport').onclick = exportVideo;
  $('tlClear').onclick = async () => {
    if (exporting || !keys.length) return;
    const b = $('tlClear');
    if (!b.classList.contains('warn')) {
      b.textContent = 'Confirmer ?';
      b.classList.add('warn');
      clearArmTimer = setTimeout(disarmClear, 3000);
      return;
    }
    disarmClear();
    await resetTimelapse(opts.enabled);
    say('Timelapse effacé.');
  };
  $('tlClose').onclick = () => {
    if (exporting) { exportCancel = true; return; }
    stopPlay();
    disarmClear();
    $('dTl').hidden = true;
  };
}

export async function initTimelapse() {
  loadOpts();
  if (!inited) {
    inited = true;
    S.cb.tlMark = markChange;
    S.cb.tlPause = pausePending;
    S.cb.tlReset = () => { if (opts.enabled) resetTimelapse(true); };
    await loadMeta();
  }
}

export async function openTimelapse() {
  await initTimelapse();
  bindUi();
  keys = await getFrameKeys();
  meta.count = keys.length;
  syncModalUi();
  $('dTl').hidden = false;
  if (keys.length) showFrameAt(keys.length - 1);
}
