// Points de fuite, résolution géométrique et tracé des guides.

import { S, vx, VP_COLORS, say, snapshotState } from './state.js';
import { pushState } from './history.js';

export function seg(c, a, b) {
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(b.x, b.y);
  c.stroke();
}

export function solve(v) {
  let a = 0, b = 0, c = 0, e = 0, f = 0, dx = 0, dy = 0;
  for (const [p, q] of v.lines) {
    let ux = q.x - p.x, uy = q.y - p.y;
    const L = Math.hypot(ux, uy) || 1;
    ux /= L; uy /= L;
    const nx = -uy, ny = ux, k = nx * p.x + ny * p.y;
    a += nx * nx; b += nx * ny; c += ny * ny; e += nx * k; f += ny * k;
    if (ux * dx + uy * dy < 0) { ux = -ux; uy = -uy; }
    dx += ux; dy += uy;
  }
  const det = a * c - b * b;
  if (det / ((a + c) ** 2) < 3e-6) {
    const L = Math.hypot(dx, dy) || 1;
    return { inf: true, dx: dx / L, dy: dy / L };
  }
  return { inf: false, x: (c * e - b * f) / det, y: (a * f - b * e) / det };
}

export function drawGuides(c, scale, force) {
  if (!S.showGuides && !force) return;
  c.save();
  c.beginPath();
  c.rect(0, 0, S.W, S.H);
  c.clip();
  const diag = Math.hypot(S.W, S.H);
  const corners = [[0, 0], [S.W, 0], [S.W, S.H], [0, S.H]];
  for (const v of S.vps) {
    if (!v.vis) continue;
    const p = solve(v);
    c.strokeStyle = v.color;
    c.globalAlpha = v.op;
    c.lineWidth = 1.2 / scale;
    c.beginPath();
    if (p.inf) {
      const step = diag / v.dens;
      for (let k = -v.dens; k <= v.dens; k++) {
        const ox = S.W / 2 - p.dy * step * k;
        const oy = S.H / 2 + p.dx * step * k;
        c.moveTo(ox - p.dx * diag, oy - p.dy * diag);
        c.lineTo(ox + p.dx * diag, oy + p.dy * diag);
      }
    } else {
      const far = Math.max(...corners.map(([x, y]) => Math.hypot(x - p.x, y - p.y)));
      let a0 = 0, span = Math.PI * 2;
      if (p.x < 0 || p.x > S.W || p.y < 0 || p.y > S.H) {
        const ref = Math.atan2(S.H / 2 - p.y, S.W / 2 - p.x);
        const ds = corners.map(([x, y]) => {
          const d = Math.atan2(y - p.y, x - p.x) - ref;
          return Math.atan2(Math.sin(d), Math.cos(d));
        });
        a0 = ref + Math.min(...ds);
        span = Math.max(...ds) - Math.min(...ds);
      }
      for (let k = 0; k < v.dens; k++) {
        const a = a0 + span * (k + 0.5) / v.dens;
        c.moveTo(p.x, p.y);
        c.lineTo(p.x + Math.cos(a) * far, p.y + Math.sin(a) * far);
      }
    }
    c.stroke();
  }
  const h = S.vps.filter(v => v.horizon && v.vis).slice(0, 2).map(solve);
  if (h.length === 2) {
    let [p, q] = h;
    if (p.inf) [p, q] = [q, p];
    if (!p.inf) {
      let ux = q.inf ? q.dx : q.x - p.x;
      let uy = q.inf ? q.dy : q.y - p.y;
      const L = Math.hypot(ux, uy) || 1;
      ux /= L; uy /= L;
      const t = (S.W / 2 - p.x) * ux + (S.H / 2 - p.y) * uy;
      const m = { x: p.x + ux * t, y: p.y + uy * t };
      c.globalAlpha = 1;
      c.strokeStyle = '#e8a200';
      c.lineWidth = 2 / scale;
      seg(c, { x: m.x - ux * diag * 4, y: m.y - uy * diag * 4 }, { x: m.x + ux * diag * 4, y: m.y + uy * diag * 4 });
    }
  }
  const g = S.guides?.thirds;
  if (g && g.vis) {
    c.strokeStyle = g.color;
    c.globalAlpha = g.op;
    c.lineWidth = 1.2 / scale;
    const x1 = S.W / 3, x2 = (S.W * 2) / 3;
    const y1 = S.H / 3, y2 = (S.H * 2) / 3;
    c.beginPath();
    c.moveTo(x1, 0); c.lineTo(x1, S.H);
    c.moveTo(x2, 0); c.lineTo(x2, S.H);
    c.moveTo(0, y1); c.lineTo(S.W, y1);
    c.moveTo(0, y2); c.lineTo(S.W, y2);
    c.stroke();
  }
  c.restore();
  c.globalAlpha = 1;
}

export function drawHandles() {
  for (const v of S.vps) {
    if (!v.vis) continue;
    vx.strokeStyle = v.color;
    vx.fillStyle = v.color;
    vx.lineWidth = 2 / S.cam.s;
    if (!v.lock) {
      for (const l of v.lines) {
        seg(vx, l[0], l[1]);
        for (const p of l) {
          vx.beginPath();
          vx.arc(p.x, p.y, 8 / S.cam.s, 0, 7);
          vx.stroke();
        }
      }
    }
    const p = solve(v);
    if (!p.inf) {
      vx.beginPath();
      vx.arc(p.x, p.y, 5 / S.cam.s, 0, 7);
      vx.fill();
    }
  }
}

export function finishLine() {
  const [a, b] = S.pending;
  S.pending = null;
  if (Math.hypot(a.x - b.x, a.y - b.y) * S.cam.s < 20) {
    say('Ligne trop courte, recommence.');
    return;
  }
  if (S.adding.target) {
    const s = snapshotState();
    S.adding.target.lines.push([a, b]);
    S.adding = null;
    pushState(s);
  } else {
    S.adding.lines.push([a, b]);
    if (S.adding.lines.length < 2) {
      say('Trace une 2e arête parallèle à la première.');
      return;
    }
    const s = snapshotState();
    S.vps.push({
      id: S.nextId++,
      lines: S.adding.lines,
      color: VP_COLORS[S.vps.length % VP_COLORS.length],
      op: 0.7,
      dens: 24,
      vis: true,
      lock: false,
      horizon: false
    });
    S.adding = null;
    pushState(s);
  }
  S.cb.ui();
  S.cb.dirty();
}
