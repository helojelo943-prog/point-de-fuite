// Historique Undo/Redo (dirty rect pour les pixels, snapshot unique pour la structure).

import { S, snapshotState, restoreState } from './state.js';
import { toneDirty } from './tone.js';

const MAX_UNDO = 30;

export function pushEntry(e) {
  S.undo.push(e);
  if (S.undo.length > MAX_UNDO) S.undo.shift();
  S.redo = [];
  S.rev++;
}

export function pushState(before) {
  pushEntry({ before, after: snapshotState() });
}

export function pushPixelRect(targetLayer, targetCanvas, x, y, before, after) {
  toneDirty(targetLayer, x, y, x + after.width, y + after.height);
  pushEntry({ px: targetLayer, c: targetCanvas, x, y, before, after });
}

export function stepHistory(from, to, key, hooks = {}) {
  if (S.cur || S.curves) return;
  if (from === S.undo && S.selPts.length > 0 && hooks.selUndoPoint) {
    hooks.selUndoPoint();
    return;
  }
  if (S.tr && hooks.closeTransform) {
    hooks.closeTransform(false);
    return;
  }
  const e = from.pop();
  if (!e) return;
  if (e.c) e.c.getContext('2d').putImageData(e[key], e.x, e.y);
  else if (e.px) e.px.c.getContext('2d').putImageData(e[key], e.x, e.y);
  else restoreState(e[key]);
  if (e.px) toneDirty(e.px, e.x, e.y, e.x + e[key].width, e.y + e[key].height);
  to.push(e);
  S.rev++;
  S.adding = S.pending = null;
  S.cb.ui();
  S.cb.dirty();
}
