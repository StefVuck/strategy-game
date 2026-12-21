// Procedural world for the storybook: one map, read at three distances.
const W = 1024;

const PAL = (() => {
  const raw = {
    grass: [[42,59,64],[61,89,64],[93,124,58],[135,160,74],[170,181,101],[207,208,138]],
    steppe: [[62,56,72],[95,84,88],[133,116,98],[165,141,112],[190,165,129],[215,194,154]],
    soil: [[62,52,70],[94,77,79],[132,112,95],[168,146,111],[194,173,132],[217,199,158]],
    sand: [[77,70,86],[122,106,98],[179,157,120],[209,188,142],[230,212,164],[246,235,196]],
    rock: [[38,39,63],[51,52,79],[76,75,94],[110,103,95],[143,133,113],[176,165,135]],
    snow: [[58,61,99],[90,95,140],[140,154,204],[195,205,230],[232,238,244],[251,253,248]],
    lush: [[31,47,56],[44,70,54],[61,98,52],[78,125,51],[100,150,57],[128,172,72]],
    marsh: [[36,48,56],[52,69,58],[74,93,60],[99,117,69],[124,138,82],[152,162,102]],
    mud: [[35,31,42],[53,45,49],[74,62,58],[94,79,68],[116,98,79],[140,122,96]],
    conifer: [[17,31,46],[24,48,58],[34,69,64],[47,91,69],[67,114,74],[94,138,85]],
    broadleaf: [[19,40,48],[29,66,54],[42,93,56],[53,122,53],[74,143,58],[102,163,70]],
    autumn: [[58,38,48],[106,58,44],[154,90,44],[196,124,50],[222,160,70],[240,196,106]],
    bark: [[30,24,32],[46,34,38],[69,50,44],[92,68,52],[116,90,64],[140,114,80]],
    water: [[20,47,106],[27,59,122],[36,104,166],[47,134,189],[95,179,176],[238,246,238]],
    thatch: [[74,62,58],[122,100,64],[176,151,79],[216,192,112],[230,212,138],[244,232,176]],
    plaster: [[92,88,102],[138,132,128],[176,167,150],[210,200,178],[232,222,198],[246,240,224]],
    ember: [[106,42,26],[168,68,28],[216,112,30],[240,160,48],[248,200,88],[255,240,176]],
    smoke: [[90,95,120],[125,130,150],[163,168,182],[198,200,204],[226,224,216],[246,242,230]],
    floor: [[24,36,40],[31,50,44],[42,65,46],[56,82,50],[72,99,56],[92,118,66]],
  };
  const out = {};
  for (const k in raw) out[k] = raw[k].map(c => `rgb(${c[0]},${c[1]},${c[2]})`);
  out.raw = raw;
  return out;
})();

function ihash(x, y, s) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = ihash(xi, yi, s), b = ihash(xi + 1, yi, s), c = ihash(xi, yi + 1, s), d = ihash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s, oct = 5) {
  let sum = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(x * f, y * f, s + i * 17);
    norm += amp; amp *= 0.5; f *= 2.03;
  }
  return sum / norm;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

function rawHeight(x, y) {
  const u = x / W, v = y / W;
  const wx = (fbm(u * 3, v * 3, 11, 3) - 0.5) * 0.3, wy = (fbm(u * 3 + 5, v * 3 + 9, 12, 3) - 0.5) * 0.3;
  const pu = u + wx, pv = v + wy;
  let mask = 1 - smooth(0.26, 0.50, Math.hypot(pu - 0.40, (pv - 0.47) * 1.1));
  mask = Math.max(mask, 1 - smooth(0.06, 0.19, Math.hypot(pu - 0.84, pv - 0.20)));
  mask = Math.max(mask, 1 - smooth(0.04, 0.12, Math.hypot(pu - 0.80, pv - 0.84)));
  const n = fbm(u * 7, v * 7, 13, 6);
  let h = (mask - 0.42) * 0.42 + (n - 0.5) * 0.42;
  const mw = 1 - smooth(0.03, 0.25, Math.hypot(pu - 0.18, pv - 0.20));
  const r = 1 - Math.abs(2 * fbm(u * 8, v * 8, 14, 5) - 1);
  h += mw * (0.1 + r * r * 0.62);
  const e = Math.min(u, v, 1 - u, 1 - v);
  h -= (1 - smooth(0, 0.08, e)) * 0.7;
  return h;
}

function buildWorld() {
  const N = W * W;
  const H = new Float32Array(N);
  const M = new Float32Array(N);
  const F = new Float32Array(N);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    H[i] = rawHeight(x, y);
    M[i] = fbm(x / 150, y / 150, 21, 4);
    F[i] = fbm(x / 55, y / 55, 31, 5);
  }

  // River: a wiggled spline from the hills to the sea, past the home village.
  const ctrl = [[0.20, 0.21], [0.27, 0.31], [0.35, 0.40], [0.44, 0.48], [0.52, 0.55], [0.61, 0.58], [0.71, 0.60], [0.82, 0.62], [0.95, 0.63]]
    .map(p => [p[0] * W, p[1] * W]);
  const river = [];
  for (let s = 0; s < ctrl.length - 1; s++) {
    const p0 = ctrl[Math.max(0, s - 1)], p1 = ctrl[s], p2 = ctrl[s + 1], p3 = ctrl[Math.min(ctrl.length - 1, s + 2)];
    for (let t = 0; t < 1; t += 0.004) {
      const t2 = t * t, t3 = t2 * t;
      const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      river.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  const base = resample(river, 1);
  river.length = 0;
  for (let k = 0; k < base.length; k++) {
    const a = base[Math.max(0, k - 2)], b = base[Math.min(base.length - 1, k + 2)];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const off = (fbm(k / 160, 0.5, 41, 2) - 0.5) * 170 + (fbm(k / 45, 3.5, 42, 2) - 0.5) * 40;
    river.push([base[k][0] - dy / l * off, base[k][1] + dx / l * off]);
  }
  let mouth = river.length - 1;
  for (let k = Math.floor(river.length * 0.5); k < river.length; k++) {
    const [x, y] = river[k];
    if (H[(y | 0) * W + (x | 0)] < -0.02) { mouth = k; break; }
  }
  river.length = mouth + 1;

  const R = new Float32Array(N).fill(99);
  for (let k = 0; k < river.length; k++) {
    const t = k / river.length;
    const w = 0.8 + t * 3.2;
    const [cx, cy] = river[k];
    const rad = 14;
    for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
      if (x < 0 || y < 0 || x >= W || y >= W) continue;
      const d = Math.hypot(x - cx, y - cy) - w;
      const i = y * W + x;
      if (d < R[i]) R[i] = d;
    }
  }
  for (let i = 0; i < N; i++) {
    if (R[i] < 14 && H[i] > 0) H[i] = Math.max(0.012, H[i] - 0.06 * Math.exp(-Math.max(0, R[i]) / 7));
  }

  const vk = Math.floor(river.length * 0.42);
  const rv = river[vk], rv2 = river[vk + 4];
  const ndx = rv2[0] - rv[0], ndy = rv2[1] - rv[1], nl = Math.hypot(ndx, ndy);
  const V = [Math.round(rv[0] + ndy / nl * 13), Math.round(rv[1] - ndx / nl * 13)];
  for (let y = V[1] - 90; y < V[1] + 90; y++) for (let x = V[0] - 90; x < V[0] + 90; x++) {
    const d = Math.hypot(x - V[0], y - V[1]);
    if (d < 90) M[y * W + x] += 0.4 * (1 - d / 90);
  }

  return { H, M, F, R, river, V };
}

function sampleField(A, x, y) {
  const xi = Math.max(0, Math.min(W - 2, Math.floor(x))), yi = Math.max(0, Math.min(W - 2, Math.floor(y)));
  const fx = x - xi, fy = y - yi, i = yi * W + xi;
  return lerp(lerp(A[i], A[i + 1], fx), lerp(A[i + W], A[i + W + 1], fx), fy);
}

function forestAt(world, x, y) {
  const h = sampleField(world.H, x, y), m = sampleField(world.M, x, y), f = sampleField(world.F, x, y);
  if (h < 0.02 || h > 0.5) return 0;
  const dv = Math.hypot(x - world.V[0], y - world.V[1]);
  let v = f * 0.9 + m * 0.5 - 0.66 - Math.max(0, h - 0.3) * 0.6;
  v -= (1 - smooth(18, 40, dv)) * 0.5;
  if (sampleField(world.R, x, y) < 2) v -= 0.5;
  return v;
}

function materialAt(world, x, y, h, sh) {
  const m = sampleField(world.M, x, y);
  const r = sampleField(world.R, x, y);
  if (r < 0) return ['water', r > -0.7 ? 3 : 2];
  if (h < 0) {
    if (h > -0.006) return ['water', 5];
    if (h > -0.03) return ['water', 4];
    if (h > -0.08) return ['water', 3];
    if (h > -0.16) return ['water', 2];
    return ['water', h > -0.3 ? 1 : 0];
  }
  if (h < 0.014 && r > 6) return ['sand', Math.min(5, sh + 1)];
  if (h > 0.62) return ['snow', Math.min(5, sh + 1)];
  if (h > 0.42) return ['rock', sh];
  if (h > 0.34 && m < 0.55) return ['steppe', sh];
  if (r < 3 && m > 0.5) return ['marsh', sh];
  if (m < 0.40) return ['steppe', sh];
  if (m > 0.6) return ['lush', sh];
  return ['grass', sh];
}

function shadeAt(world, x, y) {
  const H = world.H;
  const hx = sampleField(H, x + 1, y) - sampleField(H, x - 1, y);
  const hy = sampleField(H, x, y + 1) - sampleField(H, x, y - 1);
  const lit = -(hx + hy) * 60;
  let sh = 3;
  if (lit > 0.35) sh = 4; else if (lit < -0.45) sh = 1; else if (lit < -0.15) sh = 2;
  const h0 = sampleField(H, x, y);
  for (let k = 2; k <= 22; k += 2) {
    if (sampleField(H, x - k * 0.7, y - k * 0.7) * 90 > h0 * 90 + k * 0.6) { sh = Math.min(sh, 1); break; }
  }
  return sh;
}

function bakeBase(world, bare) {
  const c = document.createElement('canvas');
  c.width = c.height = W;
  const g = c.getContext('2d');
  const img = g.createImageData(W, W);
  const d = img.data;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const h = world.H[i];
    let sh = h > 0 ? shadeAt(world, x, y) : 3;
    let [mat, s] = materialAt(world, x, y, h, sh);
    if (mat !== 'water') {
      const fo = forestAt(world, x, y);
      if (!bare && fo > 0 && ihash(x, y, 77) < 0.55 + fo * 3) {
        mat = h > 0.26 ? 'conifer' : 'broadleaf';
        const clump = vnoise(x / 1.7, y / 1.7, 91);
        s = Math.max(1, Math.min(4, sh - 1 + (clump > 0.6 ? 1 : 0) + (clump < 0.3 ? -1 : 0)));
        if (mat === 'broadleaf' && ihash(x, y, 93) < 0.015) mat = 'autumn';
      } else if (ihash(x, y, 5) < 0.06) s = Math.max(0, Math.min(5, s + (ihash(x, y, 6) < 0.5 ? 1 : -1)));
    }
    const col = PAL.raw[mat][s];
    d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Fine ground for the hearth, four art pixels to a world pixel, in autumn and in snow.
const DS = 4, DSIZE = 288;
function bakeDetail(world) {
  const x0 = world.V[0] - DSIZE / 2, y0 = world.V[1] - DSIZE / 2;
  const n = DSIZE * DS;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
  const ca = mk(), cb = mk();
  const ga = ca.getContext('2d'), gb = cb.getContext('2d');
  const ia = ga.createImageData(n, n), ib = gb.createImageData(n, n);
  for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {
    const x = x0 + px / DS, y = y0 + py / DS;
    const h = sampleField(world.H, x, y) + (vnoise(x / 3, y / 3, 61) - 0.5) * 0.004;
    const sh = h > 0 ? shadeAt(world, x, y) : 3;
    let [mat, s] = materialAt(world, x, y, h, sh);
    let sm = mat, ss = s;
    if (mat !== 'water') {
      if (forestAt(world, x, y) > 0) { mat = 'floor'; s = Math.max(1, s - 1); }
      const r = ihash(px, py, 7);
      if (r < 0.05) s = Math.min(5, s + 1);
      else if (r < 0.09) s = Math.max(0, s - 1);
      const tuft = vnoise(x * 1.3, y * 1.3, 66);
      if (tuft > 0.78 && mat !== 'floor') s = Math.min(5, s + 1);
      sm = 'snow'; ss = mat === 'floor' ? Math.max(1, s) : Math.min(5, s + 1);
    } else if (s >= 2 && sampleField(world.R, x, y) > -1.2 && sampleField(world.R, x, y) < 0) { sm = 'snow'; ss = 2; }
    const i = (py * n + px) * 4;
    const c1 = PAL.raw[mat][s], c2 = PAL.raw[sm][ss];
    ia.data[i] = c1[0]; ia.data[i + 1] = c1[1]; ia.data[i + 2] = c1[2]; ia.data[i + 3] = 255;
    ib.data[i] = c2[0]; ib.data[i + 1] = c2[1]; ib.data[i + 2] = c2[2]; ib.data[i + 3] = 255;
  }
  ga.putImageData(ia, 0, 0); gb.putImageData(ib, 0, 0);
  return [{ canvas: ca, x0, y0 }, { canvas: cb, x0, y0 }];
}

// The sovereign's map: parchment land, inked coasts, contoured sea.
function bakeAtlas(world) {
  const c = document.createElement('canvas');
  c.width = c.height = W;
  const g = c.getContext('2d');
  const img = g.createImageData(W, W);
  const d = img.data;
  const H = world.H;
  const put = (i, col) => { d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255; };
  for (let y = 1; y < W - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, h = H[i];
    if (h < 0) {
      const band = Math.floor(-h / 0.035);
      const edge = Math.floor(-H[i + 1] / 0.035) !== band || Math.floor(-H[i + W] / 0.035) !== band;
      let col = h > -0.06 ? [158, 190, 196] : [132, 168, 184];
      if (edge && band < 5) col = [104, 142, 164];
      if (H[i - 1] >= 0 || H[i + 1] >= 0 || H[i - W] >= 0 || H[i + W] >= 0) col = [70, 56, 52];
      put(i, col);
      continue;
    }
    if (world.R[i] < 0.6) { put(i, [88, 128, 160]); continue; }
    let col = h > 0.42 ? [196, 176, 140] : [232, 218, 180];
    const band = Math.floor(h / 0.07);
    if (Math.floor(H[i + 1] / 0.07) !== band || Math.floor(H[i + W] / 0.07) !== band) col = [204, 184, 146];
    if (h > 0.42 && (x + y) % 4 === 0) col = [150, 128, 104];
    if (h > 0.62) col = [244, 240, 228];
    if (forestAt(world, x, y) > 0 && ihash(x, y, 404) < 0.3) col = [138, 150, 104];
    put(i, col);
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Least-cost paths over a quarter-resolution grid: roads and railways follow the land.
const G = 4, GW = W / G;
function costGrid(world, railway) {
  const C = new Float32Array(GW * GW);
  for (let gy = 0; gy < GW; gy++) for (let gx = 0; gx < GW; gx++) {
    const x = gx * G + 2, y = gy * G + 2;
    const h = sampleField(world.H, x, y);
    const r = sampleField(world.R, x, y);
    if (h < 0) { C[gy * GW + gx] = Infinity; continue; }
    const sl = Math.abs(sampleField(world.H, x + 4, y) - sampleField(world.H, x - 4, y)) + Math.abs(sampleField(world.H, x, y + 4) - sampleField(world.H, x, y - 4));
    let c = 1 + sl * (railway ? 900 : 300) + Math.max(0, h - 0.35) * 20;
    if (r < 0) c += railway ? 12 : 25;
    if (forestAt(world, x, y) > 0) c += 1.2;
    C[gy * GW + gx] = c;
  }
  return C;
}

function findPath(C, a, b, reuse) {
  const sx = Math.round(a[0] / G), sy = Math.round(a[1] / G), tx = Math.round(b[0] / G), ty = Math.round(b[1] / G);
  const dist = new Float64Array(GW * GW).fill(Infinity);
  const prev = new Int32Array(GW * GW).fill(-1);
  const heap = [];
  const push = (n, f) => {
    heap.push([n, f]);
    let i = heap.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (heap[p][1] <= heap[i][1]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < heap.length && heap[l][1] < heap[m][1]) m = l;
        if (r < heap.length && heap[r][1] < heap[m][1]) m = r;
        if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
      }
    }
    return top;
  };
  const s = sy * GW + sx, t = ty * GW + tx;
  dist[s] = 0; push(s, 0);
  const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  while (heap.length) {
    const [n, f] = pop();
    if (n === t) break;
    const nx = n % GW, ny = (n / GW) | 0;
    const g0 = dist[n];
    if (f - Math.hypot(nx - tx, ny - ty) > g0 + 1e-3) continue;
    for (const [dx, dy, dl] of dirs) {
      const mx = nx + dx, my = ny + dy;
      if (mx < 0 || my < 0 || mx >= GW || my >= GW) continue;
      const m = my * GW + mx;
      let c = C[m];
      if (!isFinite(c) && m !== t) continue;
      if (!isFinite(c)) c = 1;
      if (reuse && reuse[m]) c *= 0.45;
      const g1 = g0 + c * dl;
      if (g1 < dist[m]) { dist[m] = g1; prev[m] = n; push(m, g1 + Math.hypot(mx - tx, my - ty)); }
    }
  }
  const cells = [];
  for (let n = t; n !== -1; n = prev[n]) cells.push(n);
  cells.reverse();
  if (reuse) for (const n of cells) reuse[n] = 1;
  let pts = cells.map(n => [(n % GW) * G + 2, ((n / GW) | 0) * G + 2]);
  pts[0] = a.slice(); pts[pts.length - 1] = b.slice();
  for (let it = 0; it < 3; it++) {
    const q = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], r = pts[i + 1];
      q.push([p[0] * 0.75 + r[0] * 0.25, p[1] * 0.75 + r[1] * 0.25], [p[0] * 0.25 + r[0] * 0.75, p[1] * 0.25 + r[1] * 0.75]);
    }
    q.push(pts[pts.length - 1]);
    pts = q;
  }
  return resample(pts, 1);
}

function resample(pts, step) {
  const out = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    let [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    let seg = Math.hypot(bx - ax, by - ay);
    while (acc + seg >= step) {
      const t = (step - acc) / seg;
      ax = ax + (bx - ax) * t; ay = ay + (by - ay) * t;
      out.push([ax, ay]);
      seg = Math.hypot(bx - ax, by - ay); acc = 0;
    }
    acc += seg;
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function findSite(world, near, rMin, rMax, score) {
  let best = null, bestS = -Infinity;
  for (let k = 0; k < 4000; k++) {
    const a = ihash(k, 1, 501) * Math.PI * 2, r = rMin + ihash(k, 2, 502) * (rMax - rMin);
    const x = near[0] + Math.cos(a) * r, y = near[1] + Math.sin(a) * r;
    if (x < 30 || y < 30 || x > W - 30 || y > W - 30) continue;
    const h = sampleField(world.H, x, y);
    if (h < 0.015 || sampleField(world.R, x, y) < 2) continue;
    const s = score(x, y, h);
    if (s > bestS) { bestS = s; best = [Math.round(x), Math.round(y)]; }
  }
  return best;
}

function coastDist(world, x, y) {
  for (let r = 2; r < 40; r += 2) for (let a = 0; a < 12; a++) {
    const t = a / 12 * Math.PI * 2;
    if (sampleField(world.H, x + Math.cos(t) * r, y + Math.sin(t) * r) < -0.01) return r;
  }
  return 40;
}
