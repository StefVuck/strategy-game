// The storybook: one world, a camera driven by the reader's scroll.
(() => {
const view = document.getElementById('view');
const vctx = view.getContext('2d');
const buf = document.createElement('canvas');
const bctx = buf.getContext('2d');
let ART = 2;

const world = buildWorld();
const base = bakeBase(world);
const bare = bakeBase(world, true);
const atlas = bakeAtlas(world);
const [detail, detailSnow] = bakeDetail(world);
const S = buildSprites();
const V = world.V;

const rand = (() => { let k = 1; return () => ihash(k++, 7, 913); })();

// ---------- The hearth ----------
let riverSpot = null, bestD = 1e9;
for (const [x, y] of world.river) { const d = Math.hypot(x - V[0], y - V[1]); if (d < bestD) { bestD = d; riverSpot = [x, y]; } }
const toward = (p, q, d) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) / l * d, p[1] + (q[1] - p[1]) / l * d]; };
riverSpot = toward(riverSpot, V, 2.2);

const huts = [
  { x: V[0] - 9, y: V[1] - 6, k: 0, v: 0 },
  { x: V[0] + 8, y: V[1] - 8, k: 1, v: 0 },
  { x: V[0] - 12, y: V[1] + 6, k: 2, v: 0 },
  { x: V[0] + 11, y: V[1] + 5, k: 0, v: 0 },
  { x: V[0] + 1, y: V[1] - 15, k: 2, v: 0.5 },
  { x: V[0] - 20, y: V[1] - 3, k: 1, v: 0.75 },
  { x: V[0] + 21, y: V[1] - 4, k: 0, v: 0.9 },
];
const granaryAt = { x: V[0] + 3, y: V[1] + 13, v: 0.35 };
const pile = { x: V[0] - 4, y: V[1] + 6 };
const baskets = { x: V[0] + 5, y: V[1] + 6 };

function stampPath(d, a, b) {
  const g = d.canvas.getContext('2d');
  const pts = resample([a, b], 0.25);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
  pts.forEach((p, k) => { const t = k / (pts.length - 1), w = Math.sin(t * Math.PI) * (vnoise(k / 40, a[0], 71) - 0.5) * 6; p[0] += nx * w; p[1] += ny * w; });
  for (const [x, y] of pts) {
    const px = Math.round((x - d.x0) * DS), py = Math.round((y - d.y0) * DS);
    for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
      if (ox * ox + oy * oy > 5) continue;
      const r = ihash(px + ox, py + oy, 3);
      g.fillStyle = r < 0.15 ? PAL.soil[2] : r < 0.3 ? PAL.soil[4] : PAL.soil[3];
      g.fillRect(px + ox, py + oy, 1, 1);
    }
  }
}
for (const d of [detail, detailSnow]) {
  for (const h of huts) stampPath(d, V, [h.x, h.y + 1]);
  stampPath(d, V, riverSpot);
  stampPath(d, V, [granaryAt.x, granaryAt.y]);
}

const trees = [];
for (let gy = 0; gy < DSIZE; gy += 2.3) for (let gx = 0; gx < DSIZE; gx += 2.3) {
  const x = detail.x0 + gx + (ihash(gx * 10, gy * 10, 1) - 0.5) * 2, y = detail.y0 + gy + (ihash(gx * 10, gy * 10, 2) - 0.5) * 2;
  const f = forestAt(world, x, y);
  const h = sampleField(world.H, x, y);
  if (h < 0.01 || sampleField(world.R, x, y) < 1) continue;
  const lone = f <= 0 && ihash(gx * 10, gy * 10, 3) < 0.012 && Math.hypot(x - V[0], y - V[1]) > 16;
  if (!(f > 0 && ihash(gx * 10, gy * 10, 4) < 0.55 + f * 4) && !lone) continue;
  const r = ihash(gx * 10, gy * 10, 5);
  const con = h > 0.3 || r < 0.15;
  const spr = con ? S.conifer[(r * 40 | 0) % 4] : S.broad[(r * 60 | 0) % 6];
  const size = con ? 3 + ((r * 40 | 0) % 2) : 3 + ((r * 60 | 0) % 3);
  trees.push({ x, y, spr, sh: S.shadow[size - 3], alive: true, shake: 0 });
}

const bushes = [];
for (const [cx, cy] of [[V[0] - 26, V[1] - 16], [V[0] + 30, V[1] + 14], [V[0] - 30, V[1] + 20]]) {
  for (let i = 0; i < 6; i++) {
    const x = cx + (rand() - 0.5) * 12, y = cy + (rand() - 0.5) * 8;
    if (sampleField(world.R, x, y) < 1) continue;
    bushes.push({ x, y, spr: S.bush[i % 3] });
  }
}

const NAMES = ['Edda', 'Osric', 'Wynn', 'Hild', 'Bran', 'Cuthbert', 'Aelf'];
const JOBS = ['wood', 'wood', 'forage', 'water', 'wood', 'forage', 'fire'];
const villagers = NAMES.map((name, i) => ({
  name, i, job: JOBS[i], x: V[0] + (rand() - 0.5) * 10, y: V[1] + (rand() - 0.5) * 10,
  state: 'pick', tx: 0, ty: 0, timer: 0, carry: '', target: null, food: 0.55 + rand() * 0.45, warmth: 0.7 + rand() * 0.3, moving: false,
}));
const stock = { wood: 24, food: 18, water: 6, day: 11 };

function nearestTree(v) {
  const c = trees.filter(t => t.alive && Math.hypot(t.x - V[0], t.y - V[1]) < 48 && Math.hypot(t.x - V[0], t.y - V[1]) > 16);
  c.sort((a, b) => Math.hypot(a.x - v.x, a.y - v.y) - Math.hypot(b.x - v.x, b.y - v.y));
  return c[Math.floor(rand() * Math.min(5, c.length))];
}

function simVillage(dt, winter) {
  for (const v of villagers) {
    v.food = Math.max(0, v.food - dt * 0.012);
    v.warmth = Math.max(0, v.warmth - dt * (0.004 + winter * 0.03));
    if (Math.hypot(v.x - V[0], v.y - V[1]) < 7) v.warmth = Math.min(1, v.warmth + dt * 0.12);
    if (v.state === 'pick') {
      if (v.food < 0.3 && stock.food > 0) { v.goal = 'eat'; v.tx = baskets.x + 2; v.ty = baskets.y + 1; }
      else if (v.warmth < 0.25) { v.goal = 'warm'; const a = v.i; v.tx = V[0] + Math.cos(a) * 3.5; v.ty = V[1] + Math.sin(a) * 2.5; }
      else if (v.job === 'wood') { const t = nearestTree(v); if (!t) { v.goal = 'idle'; v.tx = V[0]; v.ty = V[1] + 4; } else { v.goal = 'chop'; v.target = t; v.tx = t.x - 1.5; v.ty = t.y + 0.5; } }
      else if (v.job === 'forage') { const b = bushes[Math.floor(rand() * bushes.length)]; v.goal = 'pick'; v.target = b; v.tx = b.x + 1.5; v.ty = b.y + 0.8; }
      else if (v.job === 'water') { v.goal = 'draw'; v.tx = riverSpot[0] + (rand() - 0.5) * 3; v.ty = riverSpot[1]; }
      else { v.goal = 'tend'; const a = rand() * 6.28; v.tx = V[0] + Math.cos(a) * 4; v.ty = V[1] + Math.sin(a) * 3; }
      v.state = 'walk';
    }
    if (v.state === 'walk') {
      const dx = v.tx - v.x, dy = v.ty - v.y, d = Math.hypot(dx, dy);
      const sp = 5.5 * dt;
      v.moving = true;
      if (d <= sp) {
        v.x = v.tx; v.y = v.ty; v.state = 'work'; v.moving = false;
        v.timer = { chop: 3, pick: 2, draw: 1.5, tend: 3 + rand() * 3, eat: 1.5, warm: 3, idle: 2, haul: 0.5 }[v.goal] || 1;
      } else { v.x += dx / d * sp; v.y += dy / d * sp; }
    } else if (v.state === 'work') {
      v.timer -= dt;
      if (v.goal === 'chop' && v.target) v.target.shake = Math.sin(performance.now() / 50) * 0.6;
      if (v.timer <= 0) {
        if (v.goal === 'chop') { if (v.target) { v.target.alive = false; v.target.shake = 0; } v.carry = 'log'; v.goal = 'haul'; v.tx = pile.x + (rand() - 0.5) * 2; v.ty = pile.y + 1.5; v.state = 'walk'; continue; }
        if (v.goal === 'pick') { v.carry = 'berry'; v.goal = 'haul'; v.tx = baskets.x + (rand() - 0.5) * 2; v.ty = baskets.y + 1.5; v.state = 'walk'; continue; }
        if (v.goal === 'draw') { v.carry = 'water'; v.goal = 'haul'; v.tx = V[0] + 2; v.ty = V[1] + 2; v.state = 'walk'; continue; }
        if (v.goal === 'haul') {
          if (v.carry === 'log') stock.wood += 1;
          if (v.carry === 'berry') stock.food += 2;
          if (v.carry === 'water') stock.water += 1;
          v.carry = '';
        }
        if (v.goal === 'eat') { stock.food = Math.max(0, stock.food - 1); v.food = 1; }
        if (v.goal === 'warm') v.warmth = 1;
        v.state = 'pick';
      }
    }
  }
  if (stock.wood > 0 && rand() < dt * 0.25 * (1 + winter * 3)) stock.wood--;
}

// ---------- The manor ----------
const coastAt = world.river[world.river.length - 18];
const SALT = findSite(world, coastAt, 6, 40, (x, y, h) => -coastDist(world, x, y) * 2 - Math.abs(h - 0.03) * 200 - Math.hypot(x - coastAt[0], y - coastAt[1]) * 0.2);
const GREY = findSite(world, [W * 0.24, W * 0.33], 0, 70, (x, y, h) => -Math.abs(h - 0.33) * 100 - (forestAt(world, x, y) > 0 ? 20 : 0) - Math.hypot(x - V[0], y - V[1]) * 0.05);
const WHEAT = findSite(world, [V[0] - 60, V[1] + 110], 0, 60, (x, y, h) => {
  const sl = Math.abs(sampleField(world.H, x + 3, y) - sampleField(world.H, x - 3, y)) + Math.abs(sampleField(world.H, x, y + 3) - sampleField(world.H, x, y - 3));
  return -sl * 800 - (forestAt(world, x, y) > -0.05 ? 30 : 0) - h * 40;
});
const settlements = [
  { name: 'Ashford', at: V, kind: 'Hall and market', g: 0, pop0: 7, pop1: 160 },
  { name: 'Wheatley', at: WHEAT, kind: 'Grain', g: 0.28, pop0: 0, pop1: 70 },
  { name: 'Greyhollow', at: GREY, kind: 'Stone and iron', g: 0.48, pop0: 0, pop1: 45 },
  { name: 'Saltmere', at: SALT, kind: 'Fish and salt', g: 0.64, pop0: 0, pop1: 60 },
];
const roadCost = costGrid(world, false);
const reuse = new Uint8Array(GW * GW);
const roads = [
  { pts: findPath(roadCost, V, WHEAT, reuse), g0: 0.22, g1: 0.38 },
  { pts: findPath(roadCost, V, GREY, reuse), g0: 0.42, g1: 0.58 },
  { pts: findPath(roadCost, V, SALT, reuse), g0: 0.58, g1: 0.74 },
  { pts: findPath(roadCost, WHEAT, SALT, reuse), g0: 0.8, g1: 0.95 },
];

const houses = [];
for (const h of huts) houses.push({ x: h.x, y: h.y, g: -1, v: h.v, hut: h });
for (const s of settlements) {
  const n = s.name === 'Ashford' ? 34 : 12;
  let made = 0;
  for (let k = 0; k < 600 && made < n; k++) {
    const road = roads.find(r => r.pts[0][0] === s.at[0] && r.pts[0][1] === s.at[1]) || roads.find(r => Math.hypot(r.pts[r.pts.length - 1][0] - s.at[0], r.pts[r.pts.length - 1][1] - s.at[1]) < 2);
    let x, y;
    if (road && rand() < 0.6) {
      const fromStart = road.pts[0][0] === s.at[0];
      const idx = Math.floor(rand() * Math.min(road.pts.length - 1, s.name === 'Ashford' ? 55 : 28));
      const p = road.pts[fromStart ? idx : road.pts.length - 1 - idx];
      const side = rand() < 0.5 ? -1 : 1;
      x = p[0] + side * (2.5 + rand() * 2); y = p[1] + (rand() - 0.5) * 3;
    } else {
      const a = rand() * 6.28, r = 6 + rand() * (s.name === 'Ashford' ? 26 : 12);
      x = s.at[0] + Math.cos(a) * r; y = s.at[1] + Math.sin(a) * r * 0.8;
    }
    if (sampleField(world.H, x, y) < 0.01 || sampleField(world.R, x, y) < 1.5) continue;
    if (houses.some(o => Math.hypot(o.x - x, o.y - y) < 4.2)) continue;
    if (s.name === 'Ashford' && Math.hypot(x - V[0], y - V[1]) < 9) continue;
    houses.push({ x, y, g: s.g + 0.02 + (made / n) * (s.name === 'Ashford' ? 0.95 : 0.3), v: 2 });
    made++;
  }
}

const fields = [];
for (const s of settlements) {
  if (s.name === 'Greyhollow') continue;
  const n = s.name === 'Saltmere' ? 8 : s.name === 'Wheatley' ? 34 : 26;
  const ang = rand() * 3.14;
  let made = 0;
  for (let k = 0; k < 900 && made < n; k++) {
    const a = rand() * 6.28, r = 12 + rand() * (s.name === 'Wheatley' ? 44 : 34);
    const x = s.at[0] + Math.cos(a) * r, y = s.at[1] + Math.sin(a) * r;
    const h = sampleField(world.H, x, y);
    if (h < 0.015 || h > 0.3 || sampleField(world.R, x, y) < 2.5) continue;
    if (fields.some(f => Math.hypot(f.x - x, f.y - y) < 12)) continue;
    if (houses.some(o => Math.hypot(o.x - x, o.y - y) < 5)) continue;
    const crop = [PAL.raw.thatch[3], PAL.raw.lush[3], PAL.raw.soil[3], PAL.raw.thatch[4], PAL.raw.grass[4]][Math.floor(rand() * 5)];
    fields.push({ x, y, a: ang + (rand() - 0.5) * 0.4, w: 10 + rand() * 5, h: 6 + rand() * 3, crop, g: s.g + 0.05 + (made / n) * 0.3 });
    made++;
  }
}

const dev = document.createElement('canvas');
dev.width = dev.height = W;
const dctx = dev.getContext('2d');
let devKey = '';
function bakeDev(grow) {
  const key = Math.round(grow * 60);
  if (key === devKey) return;
  devKey = key;
  dctx.clearRect(0, 0, W, W);
  for (const s of settlements) {
    if (grow < s.g) continue;
    const t = Math.min(1, (grow - s.g) / 0.45);
    const r = (8 + 44 * t) * (s.name === 'Ashford' ? 1.3 : s.name === 'Greyhollow' ? 0.6 : 1);
    dctx.save();
    dctx.beginPath();
    for (let k = 0; k < 40; k++) {
      const a = k / 40 * Math.PI * 2;
      const rr = r * (0.7 + 0.55 * vnoise(Math.cos(a) * 2 + s.at[0], Math.sin(a) * 2, 333));
      const x = s.at[0] + Math.cos(a) * rr, y = s.at[1] + Math.sin(a) * rr;
      k ? dctx.lineTo(x, y) : dctx.moveTo(x, y);
    }
    dctx.clip();
    dctx.drawImage(bare, 0, 0);
    dctx.restore();
  }
  for (const f of fields) {
    if (f.g > grow) continue;
    const ca = Math.cos(f.a), sa = Math.sin(f.a);
    for (let u = -f.w / 2; u < f.w / 2; u += 0.5) for (let v = -f.h / 2; v < f.h / 2; v += 0.5) {
      const x = Math.round(f.x + u * ca - v * sa), y = Math.round(f.y + u * sa + v * ca);
      const stripe = Math.floor(v + f.h) % 2;
      const c = f.crop;
      const k = stripe ? 1 : 0.86;
      dctx.fillStyle = `rgb(${c[0] * k | 0},${c[1] * k | 0},${c[2] * k | 0})`;
      dctx.fillRect(x, y, 1, 1);
    }
  }
  for (const r of roads) {
    const t = Math.min(1, Math.max(0, (grow - r.g0) / (r.g1 - r.g0)));
    const n = Math.floor(r.pts.length * t);
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
      const [x, y] = r.pts[i];
      const wet = sampleField(world.R, x, y) < 0 || sampleField(world.H, x, y) < 0;
      if (pass === 0) { dctx.fillStyle = wet ? PAL.bark[1] : PAL.soil[1]; dctx.fillRect(Math.round(x - 1.5), Math.round(y - 1.5), 3, 3); }
      else { dctx.fillStyle = wet ? PAL.bark[4] : PAL.soil[4]; dctx.fillRect(Math.round(x - 1), Math.round(y - 1), 2, 2); }
    }
  }
}

const carts = [];
roads.forEach((r, i) => { for (let k = 0; k < 3; k++) carts.push({ r, s: (k / 3 + i * 0.17) % 1, dir: k % 2 ? 1 : -1, load: [PAL.thatch[4], PAL.rock[4], '#8fb4c8'][(i + k) % 3] }); });

// ---------- The realm ----------
const cities = settlements.map(s => ({ name: s.name, at: s.at }));
const CITY_NAMES = ['Varrow', 'Hale', 'Merrow', 'Kestle', 'Duncombe', 'Orrin', 'Thornby', 'Larkhold', 'Eastwick', 'Brannoch', 'Felsby', 'Rook'];
for (let k = 0, ni = 0; k < 6000 && ni < CITY_NAMES.length; k++) {
  const x = 40 + ihash(k, 3, 801) * (W - 80), y = 40 + ihash(k, 4, 802) * (W - 80);
  const h = sampleField(world.H, x, y);
  if (h < 0.02 || h > 0.36 || sampleField(world.R, x, y) < 2) continue;
  if (cities.some(c => Math.hypot(c.at[0] - x, c.at[1] - y) < 125)) continue;
  cities.push({ name: CITY_NAMES[ni++], at: [Math.round(x), Math.round(y)] });
}
const REALMS = [
  { name: 'Realm of Ashford', color: [196, 64, 52] },
  { name: 'Kingdom of Varrow', color: [52, 92, 168] },
  { name: 'Merrow League', color: [214, 160, 40] },
  { name: 'Duchy of Hale', color: [120, 70, 150] },
  { name: 'March of Orrin', color: [60, 140, 110] },
];
const caps = [cities[0]];
while (caps.length < REALMS.length) {
  let best = null, bd = -1;
  for (const c of cities) {
    if (caps.includes(c)) continue;
    const d = Math.min(...caps.map(k => Math.hypot(k.at[0] - c.at[0], k.at[1] - c.at[1])));
    if (d > bd) { bd = d; best = c; }
  }
  caps.push(best);
}
const FORMS = [n => `Realm of ${n}`, n => `Kingdom of ${n}`, n => `${n} League`, n => `Duchy of ${n}`, n => `March of ${n}`];
caps.forEach((c, i) => { REALMS[i].name = FORMS[i](c.name); c.capital = i; });
const owner = new Int8Array(GW * GW).fill(-1);
{
  const dist = new Float64Array(GW * GW).fill(Infinity);
  const q = [];
  [...caps.map((c, i) => [c, i]), ...settlements.slice(1).map(s => [{ at: s.at }, 0])].forEach(([c, i]) => { const n = Math.round(c.at[1] / G) * GW + Math.round(c.at[0] / G); dist[n] = 0; owner[n] = i; q.push([n, 0]); });
  while (q.length) {
    let bi = 0;
    for (let i = 1; i < q.length; i++) if (q[i][1] < q[bi][1]) bi = i;
    const [n, d0] = q[bi]; q[bi] = q[q.length - 1]; q.pop();
    if (d0 > dist[n]) continue;
    const nx = n % GW, ny = (n / GW) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const mx = nx + dx, my = ny + dy;
      if (mx < 0 || my < 0 || mx >= GW || my >= GW) continue;
      const m = my * GW + mx;
      const c = roadCost[m];
      if (!isFinite(c)) continue;
      const d1 = d0 + c * (owner[n] === 0 ? 2.8 : 1);
      if (d1 < dist[m]) { dist[m] = d1; owner[m] = owner[n]; q.push([m, d1]); }
    }
    if (q.length > 4000) q.sort((a, b) => a[1] - b[1]);
  }
}
for (const c of cities) c.realm = owner[Math.round(c.at[1] / G) * GW + Math.round(c.at[0] / G)];
const terr = document.createElement('canvas');
terr.width = terr.height = GW;
{
  const g = terr.getContext('2d');
  const img = g.createImageData(GW, GW);
  for (let i = 0; i < GW * GW; i++) {
    const o = owner[i];
    if (o < 0) continue;
    const x = i % GW, y = (i / GW) | 0;
    let edge = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const mx = x + dx, my = y + dy;
      if (mx < 0 || my < 0 || mx >= GW || my >= GW) continue;
      const p = owner[my * GW + mx];
      if (p >= 0 && p !== o) edge = true;
    }
    const c = REALMS[o].color;
    const k = edge ? 0.6 : 1;
    img.data[i * 4] = c[0] * k; img.data[i * 4 + 1] = c[1] * k; img.data[i * 4 + 2] = c[2] * k;
    img.data[i * 4 + 3] = edge ? 230 : 70;
  }
  g.putImageData(img, 0, 0);
}
for (const r of REALMS) r.cx = r.cy = r.n = 0;
for (let i = 0; i < GW * GW; i++) if (owner[i] >= 0) { const r = REALMS[owner[i]]; r.cx += (i % GW) * G; r.cy += ((i / GW) | 0) * G; r.n++; }
for (const r of REALMS) { r.cx /= r.n; r.cy /= r.n; }

const railCost = costGrid(world, true);
const railReuse = new Uint8Array(GW * GW);
const own = cities.filter(c => c.realm === 0 && c !== cities[0]);
own.sort((a, b) => Math.hypot(a.at[0] - V[0], a.at[1] - V[1]) - Math.hypot(b.at[0] - V[0], b.at[1] - V[1]));
const rails = [SALT, GREY, ...own.filter(c => c.at !== SALT && c.at !== GREY).slice(0, 2).map(c => c.at)].map((to, i) => ({ pts: findPath(railCost, V, to, railReuse), r0: i * 0.18, r1: i * 0.18 + 0.4 }));
const foreign = cities.find(c => c.realm === 1);
if (foreign) rails.push({ pts: findPath(railCost, SALT, foreign.at, railReuse), r0: 0.7, r1: 1 });
const trains = rails.map((r, i) => ({ r, s: (i * 0.31) % 1, dir: 1 }));

// ---------- Camera and scroll ----------
const anchors = {
  V: () => V, WORLD: () => [W * 0.5, W * 0.5],
  MANOR: () => { const xs = [V[0], WHEAT[0], GREY[0], SALT[0]], ys = [V[1], WHEAT[1], GREY[1], SALT[1]]; return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; },
  ASHFORD_WHEAT: () => [(V[0] + WHEAT[0]) / 2, (V[1] + WHEAT[1]) / 2],
  REALM: () => [REALMS[0].cx, REALMS[0].cy],
};
const KEYS = ['atlas', 'L', 'p', 'st', 'labels', 'ring', 'winter', 'vgrow', 'grow', 'carts', 'realm', 'rail', 'dim', 'needs'];
const steps = [...document.querySelectorAll('[data-cam]')].map(el => {
  const c = JSON.parse(el.dataset.cam);
  const at = anchors[c.at || 'V']();
  const k = { el, cx: at[0] + (c.dx || 0), cy: at[1] + (c.dy || 0) };
  for (const key of KEYS) k[key] = c[key] ?? 0;
  k.L = c.L ?? 4; k.p = c.p ?? 40;
  return k;
});

function camAt() {
  const mid = window.scrollY + innerHeight * 0.5;
  const ys = steps.map(s => s.el.offsetTop + s.el.offsetHeight * 0.5);
  let i = 0;
  while (i < steps.length - 1 && ys[i + 1] < mid) i++;
  const a = steps[i], b = steps[Math.min(steps.length - 1, i + 1)];
  let t = b === a ? 0 : Math.min(1, Math.max(0, (mid - ys[i]) / (ys[i + 1] - ys[i])));
  t = t * t * (3 - 2 * t);
  const c = {};
  for (const key of KEYS) c[key] = lerp(a[key], b[key], t);
  c.L = Math.exp(lerp(Math.log(a.L), Math.log(b.L), t));
  const zoomT = Math.abs(Math.log(a.L / b.L)) > 0.3 ? smooth(0.0, 0.7, t) : t;
  c.cx = lerp(a.cx, b.cx, zoomT); c.cy = lerp(a.cy, b.cy, zoomT);
  c.index = i; c.t = t;
  return c;
}

let bw = 0, bh = 0;
function resize() {
  ART = innerWidth > 1800 ? 3 : 2;
  view.width = innerWidth * devicePixelRatio; view.height = innerHeight * devicePixelRatio;
}
addEventListener('resize', resize);
resize();

const flakes = Array.from({ length: 260 }, (_, i) => ({ x: ihash(i, 1, 9), y: ihash(i, 2, 9), s: 0.4 + ihash(i, 3, 9) }));
const hud = {
  stage: [...document.querySelectorAll('.ribbon li')],
  panel: document.getElementById('panel'),
  eye: document.getElementById('eye'),
};

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const cam = camAt();
  const narrow = innerWidth < 900;
  const focusX = narrow ? 0.5 : 0.64;
  if (cam.L > 2.5) { cam.cx += Math.sin(now / 7000) * 12 / cam.L; cam.cy += Math.cos(now / 9000) * 8 / cam.L; }
  const L = Math.min(cam.L, 4), SP = Math.sin(cam.p * Math.PI / 180);
  const pix = ART * cam.L / L;
  bw = Math.ceil(innerWidth / pix); bh = Math.ceil(innerHeight / pix);
  if (buf.width !== bw || buf.height !== bh) { buf.width = bw; buf.height = bh; }
  const OX = bw * focusX, OY = bh * 0.55;
  const P = (x, y) => [OX + (x - cam.cx) * L, OY + (y - cam.cy) * L * SP];

  simVillage(dt, cam.winter);
  for (const c of carts) { c.s += dt * 0.025 * c.dir * (60 / c.r.pts.length) ; if (c.s > 1 || c.s < 0) { c.dir *= -1; c.s = Math.min(1, Math.max(0, c.s)); } }
  for (const tr of trains) { tr.s += dt * 0.05 * (200 / tr.r.pts.length) * tr.dir; if (tr.s > 1 || tr.s < 0) { tr.dir *= -1; tr.s = Math.min(1, Math.max(0, tr.s)); } }

  const b = bctx;
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.fillStyle = PAL.water[0];
  b.fillRect(0, 0, bw, bh);
  if (cam.atlas > 0) { b.globalAlpha = cam.atlas; b.fillStyle = 'rgb(132,168,184)'; b.fillRect(0, 0, bw, bh); b.globalAlpha = 1; }
  b.imageSmoothingEnabled = L < 1;
  b.setTransform(L, 0, 0, L * SP, OX - cam.cx * L, OY - cam.cy * L * SP);
  b.drawImage(base, 0, 0);
  bakeDev(Math.max(cam.grow, cam.realm > 0 ? 1 : 0));
  b.drawImage(dev, 0, 0);
  const dA = smooth(1.5, 2.6, cam.L);
  if (dA > 0) {
    b.globalAlpha = dA;
    b.imageSmoothingEnabled = false;
    b.drawImage(detail.canvas, detail.x0, detail.y0, DSIZE, DSIZE);
    if (cam.winter > 0) { b.globalAlpha = dA * cam.winter; b.drawImage(detailSnow.canvas, detail.x0, detail.y0, DSIZE, DSIZE); }
    b.globalAlpha = 1;
  }
  if (cam.atlas > 0) {
    b.globalAlpha = cam.atlas;
    b.imageSmoothingEnabled = L < 1;
    b.drawImage(atlas, 0, 0);
  }
  if (cam.realm > 0) {
    b.globalAlpha = cam.realm * (1 + cam.atlas * 0.6) > 1 ? 1 : cam.realm * (1 + cam.atlas * 0.6);
    b.imageSmoothingEnabled = false;
    b.drawImage(terr, 0, 0, W, W);
    b.globalAlpha = 1;
  }
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.imageSmoothingEnabled = false;

  const draws = [];
  const inView = (x, y, m = 20) => x > -m && y > -m && x < bw + m && y < bh + m;
  if (dA > 0) {
    for (const t of trees) {
      const [x, y] = P(t.x, t.y);
      if (!inView(x, y)) continue;
      if (!t.alive) { draws.push([y, S.stump, x, y, dA]); continue; }
      draws.push([y - 0.5, t.sh, x, y, dA * 0.9]);
      draws.push([y, t.spr, x + t.shake, y, dA]);
    }
    for (const bsh of bushes) { const [x, y] = P(bsh.x, bsh.y); if (inView(x, y)) draws.push([y, bsh.spr, x, y, dA]); }
    for (const h of huts) {
      if (h.v > cam.vgrow + 0.001 && cam.grow <= 0) continue;
      const [x, y] = P(h.x, h.y); draws.push([y, S.cottage[h.k], x, y, dA]);
    }
    if (cam.vgrow >= granaryAt.v || cam.grow > 0) { const [x, y] = P(granaryAt.x, granaryAt.y); draws.push([y, S.granary, x, y, dA]); }
    { const [x, y] = P(pile.x, pile.y); draws.push([y, S.logs[Math.min(12, Math.floor(stock.wood / 4))], x, y, dA]); }
    { const [x, y] = P(baskets.x, baskets.y); draws.push([y, S.basket[stock.food > 0 ? 1 : 0], x, y, dA]); draws.push([y, S.basket[stock.food > 8 ? 1 : 0], x + 4, y + 1, dA]); }
    { const [x, y] = P(V[0], V[1]); draws.push([y, S.fire[Math.floor(now / 140) % 3], x, y, dA]); }
    for (const v of villagers) {
      const [x, y] = P(v.x, v.y);
      const fr = v.moving ? Math.floor(now / 160 + v.i) % 2 : 0;
      const ci = { '': 0, log: 1, berry: 2, water: 3 }[v.carry];
      draws.push([y + 0.1, S.villager[v.i][ci][fr], x, y, dA]);
    }
  }
  const mA = 1 - dA;
  if (mA > 0 && cam.realm < 1) {
    const g = Math.max(cam.grow, 0);
    for (const h of houses) {
      if (h.g > g) continue;
      if (h.g < 0 && h.v > Math.max(cam.vgrow, g > 0 ? 1 : 0)) continue;
      const [x, y] = P(h.x, h.y);
      if (inView(x, y)) draws.push([y, S.mapHouse, x, y, mA * (1 - cam.realm)]);
    }
    if (g > 0.1) { const [x, y] = P(V[0], V[1] - 2); draws.push([y, S.hall, x, y, mA * smooth(0.1, 0.2, g) * (1 - cam.realm)]); }
  }
  draws.sort((a, b2) => a[0] - b2[0]);
  for (const [, spr, x, y, a] of draws) {
    b.globalAlpha = a;
    b.drawImage(spr, Math.round(x - spr.ax), Math.round(y - spr.ay));
  }
  b.globalAlpha = 1;

  if (cam.carts > 0 && L < 3) {
    for (const c of carts) {
      const t = Math.min(1, Math.max(0, (cam.grow - c.r.g0) / (c.r.g1 - c.r.g0)));
      if (t < 1) continue;
      const pts = c.r.pts;
      const i = Math.floor(c.s * (pts.length - 1));
      const j = Math.min(pts.length - 1, Math.max(0, i + c.dir * 3));
      const [x, y] = P(pts[i][0], pts[i][1]);
      const [x2, y2] = P(pts[j][0], pts[j][1]);
      b.globalAlpha = cam.carts * (1 - cam.realm);
      b.fillStyle = PAL.bark[2]; b.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 2);
      b.fillStyle = c.load; b.fillRect(Math.round(x) - 1, Math.round(y) - 2, 3, 1);
      b.fillStyle = PAL.mud[3]; b.fillRect(Math.round(x2), Math.round(y2) - 1, 2, 2);
      b.globalAlpha = 1;
    }
  }

  if (cam.realm > 0.05) {
    for (const c of cities) {
      const [x, y] = P(c.at[0], c.at[1]);
      const spr = c.capital !== undefined ? (c.icon ||= townIcon(true, `rgb(${REALMS[c.capital].color})`)) : (S.town ||= townIcon(false));
      b.globalAlpha = cam.realm;
      b.drawImage(spr, Math.round(x - spr.ax), Math.round(y - spr.ay));
    }
    b.globalAlpha = 1;
  }

  // Present the art buffer, then draw crisp overlays at full resolution.
  const dpr = devicePixelRatio;
  vctx.setTransform(1, 0, 0, 1, 0, 0);
  vctx.imageSmoothingEnabled = false;
  vctx.drawImage(buf, 0, 0, bw * pix * dpr, bh * pix * dpr);
  vctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const Q = (x, y) => { const [a, c] = P(x, y); return [a * pix, c * pix]; };

  if (cam.rail > 0) {
    for (const r of rails) {
      const t = Math.min(1, Math.max(0, (cam.rail - r.r0) / (r.r1 - r.r0)));
      const n = Math.floor(r.pts.length * t);
      if (n < 2) continue;
      vctx.lineJoin = 'round';
      vctx.strokeStyle = 'rgba(30,26,34,0.9)'; vctx.lineWidth = 4;
      vctx.beginPath();
      for (let i = 0; i < n; i += 2) { const [x, y] = Q(r.pts[i][0], r.pts[i][1]); i ? vctx.lineTo(x, y) : vctx.moveTo(x, y); }
      vctx.stroke();
      vctx.strokeStyle = 'rgba(232,222,198,0.95)'; vctx.lineWidth = 1.5; vctx.setLineDash([3, 3]);
      vctx.stroke(); vctx.setLineDash([]);
    }
    for (const tr of trains) {
      const t = Math.min(1, Math.max(0, (cam.rail - tr.r.r0) / (tr.r.r1 - tr.r.r0)));
      if (t < 1) continue;
      const pts = tr.r.pts;
      const head = Math.floor(tr.s * (pts.length - 1));
      for (let k = 0; k < 5; k++) {
        const idx = Math.max(0, Math.min(pts.length - 1, head - tr.dir * k * 6));
        const [x, y] = Q(pts[idx][0], pts[idx][1]);
        vctx.fillStyle = k === 0 ? '#2a2630' : k === 1 ? '#3a3440' : ['#8a5a3a', '#6a6a72', '#8a5a3a'][k % 3];
        const s = k === 0 ? 8 : 6;
        vctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
        if (k === 0) { vctx.fillStyle = '#c8402e'; vctx.fillRect(Math.round(x - 2), Math.round(y - 2), 4, 4); }
      }
      const [hx, hy] = Q(pts[head][0], pts[head][1]);
      for (let k = 0; k < 4; k++) {
        const ph = ((now / 600 + k / 4) % 1);
        vctx.fillStyle = `rgba(226,224,216,${0.7 * (1 - ph)})`;
        const s = 4 + ph * 8;
        vctx.fillRect(Math.round(hx + ph * 14 - s / 2), Math.round(hy - 6 - ph * 18 - s / 2), s, s);
      }
    }
  }

  vctx.textAlign = 'center';
  if (cam.ring > 0.01) {
    const [x, y] = Q(V[0], V[1]);
    const r = 46 * L * pix;
    vctx.globalAlpha = cam.ring;
    vctx.strokeStyle = 'rgba(255,244,214,0.9)'; vctx.lineWidth = 2; vctx.setLineDash([8, 6]);
    vctx.beginPath(); vctx.ellipse(x, y, r, r * SP, 0, 0, Math.PI * 2); vctx.stroke(); vctx.setLineDash([]);
    vctx.font = 'italic 15px "EB Garamond", Georgia, serif';
    vctx.fillStyle = 'rgba(255,244,214,0.95)';
    vctx.fillText('a morning’s walk', x + r * 0.62, y - r * SP * 0.85);
    vctx.globalAlpha = 1;
  }

  if (cam.labels > 0.01 && dA > 0.5) {
    vctx.globalAlpha = cam.labels * dA;
    vctx.font = '600 12px "EB Garamond", Georgia, serif';
    for (const v of villagers) {
      const [x, y] = Q(v.x, v.y);
      const top = y - 9 * pix - 8;
      vctx.fillStyle = 'rgba(20,18,26,0.55)';
      vctx.fillRect(x - 22, top - 13, 44, 22);
      vctx.fillStyle = '#f6ecd2';
      vctx.fillText(v.name, x, top);
      if (cam.needs > 0) {
        vctx.fillStyle = '#2a2430'; vctx.fillRect(x - 18, top + 3, 36, 3); vctx.fillRect(x - 18, top + 7, 36, 2);
        vctx.fillStyle = '#d8a848'; vctx.fillRect(x - 18, top + 3, 36 * v.food, 3);
        vctx.fillStyle = '#e0603a'; vctx.fillRect(x - 18, top + 7, 36 * v.warmth, 2);
      }
    }
    vctx.globalAlpha = 1;
  }

  if (cam.winter > 0.02) {
    vctx.fillStyle = `rgba(250,252,255,${0.85 * cam.winter})`;
    for (const f of flakes) {
      const x = ((f.x * innerWidth + Math.sin(now / 900 + f.y * 9) * 20) % innerWidth + innerWidth) % innerWidth;
      const y = ((f.y * innerHeight + now * 0.04 * f.s) % innerHeight);
      const s = f.s > 1 ? 4 : 2;
      vctx.fillRect(Math.round(x), Math.round(y), s, s);
    }
  }

  const sA = smooth(0.4, 0.9, cam.grow) * (1 - smooth(1.8, 3, L)) * (1 - cam.realm);
  if (sA > 0.01) {
    vctx.globalAlpha = sA;
    for (const s of settlements) {
      if (cam.grow < s.g + 0.02) continue;
      const [x, y] = Q(s.at[0], s.at[1]);
      const pop = Math.round(lerp(s.pop0 || 12, s.pop1, Math.min(1, (cam.grow - s.g) / (1 - s.g))));
      label(Math.min(innerWidth - 90, x), y - 40, s.name, `${pop} souls · ${s.kind}`);
    }
    vctx.globalAlpha = 1;
  }
  if (cam.realm > 0.3) {
    vctx.globalAlpha = smooth(0.3, 0.8, cam.realm);
    vctx.font = '13px "EB Garamond", Georgia, serif';
    for (const c of cities) {
      const [x, y] = Q(c.at[0], c.at[1]);
      vctx.fillStyle = 'rgba(20,18,26,0.7)';
      vctx.fillText(c.name, x + 1, y + 13 * 1 + 9);
      vctx.fillStyle = '#f6ecd2';
      vctx.fillText(c.name, x, y + 21);
    }
    vctx.font = '600 19px "IM Fell English SC", Georgia, serif';
    for (const r of REALMS) {
      let [x, y] = Q(r.cx, r.cy);
      const tw = vctx.measureText(r.name.toUpperCase().split('').join(' ')).width / 2 + 16;
      x = Math.min(innerWidth - tw, Math.max(tw, x)); y = Math.min(innerHeight - 150, Math.max(110, y));
      vctx.fillStyle = cam.atlas > 0.5 ? 'rgba(246,236,210,0.8)' : 'rgba(20,18,26,0.55)';
      vctx.fillText(r.name.toUpperCase().split('').join(' '), x + 1, y + 1 - 34);
      vctx.fillStyle = cam.atlas > 0.5 ? `rgb(${r.color.map(c => c * 0.75 | 0).join(',')})` : `rgb(${r.color.map(c => Math.min(255, c + 70)).join(',')})`;
      vctx.fillText(r.name.toUpperCase().split('').join(' '), x, y - 34);
    }
    vctx.globalAlpha = 1;
  }

  if (cam.dim > 0) { vctx.fillStyle = `rgba(16,14,24,${cam.dim * 0.55})`; vctx.fillRect(0, 0, innerWidth, innerHeight); }

  updateHud(cam);
  requestAnimationFrame(frame);
}

function label(x, y, title, sub) {
  vctx.font = '600 16px "IM Fell English SC", Georgia, serif';
  const w = Math.max(vctx.measureText(title).width, 120) + 20;
  vctx.fillStyle = 'rgba(246,236,210,0.94)';
  vctx.fillRect(x - w / 2, y - 18, w, 38);
  vctx.fillStyle = 'rgba(40,30,30,0.9)';
  vctx.fillRect(x - 1, y + 20, 2, 14);
  vctx.fillStyle = '#2a2026';
  vctx.fillText(title, x, y - 1);
  vctx.font = 'italic 12px "EB Garamond", Georgia, serif';
  vctx.fillStyle = '#5a4a44';
  vctx.fillText(sub, x, y + 14);
}

const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
let lastHud = '';
function updateHud(cam) {
  const st = Math.round(cam.st);
  hud.stage.forEach((li, i) => li.classList.toggle('on', i === st));
  let html;
  if (st === 0) {
    const season = cam.winter > 0.5 ? 'Winter' : SEASONS[2];
    const people = 7 - (cam.vgrow > 0.95 ? 0 : 0) + Math.floor(cam.vgrow * 12);
    html = `<b>${season}</b><span>People <i>${people}</i></span><span>Wood <i>${stock.wood}</i></span><span>Food <i>${stock.food}</i></span><span>Water <i>${stock.water}</i></span>`;
    hud.eye.textContent = 'The villager’s eye';
  } else if (st === 1) {
    const n = settlements.filter(s => cam.grow >= s.g + 0.02).length;
    const pop = settlements.reduce((a, s) => a + (cam.grow >= s.g ? Math.round(lerp(s.pop0 || 12, s.pop1, Math.min(1, (cam.grow - s.g) / (1 - s.g)))) : 0), 0);
    const r = roads.filter(r => cam.grow >= r.g1).length;
    html = `<b>The Manor</b><span>Settlements <i>${n}</i></span><span>Households <i>${Math.round(pop / 5)}</i></span><span>Roads <i>${r}</i></span>`;
    hud.eye.textContent = 'The steward’s view';
  } else {
    const km = Math.round(rails.reduce((a, r) => a + r.pts.length * Math.min(1, Math.max(0, (cam.rail - r.r0) / (r.r1 - r.r0))), 0) * 0.25);
    html = `<b>The Realm</b><span>Cities <i>${cities.filter(c => c.realm === 0).length}</i></span><span>Rivals <i>${REALMS.length - 1}</i></span><span>Railway <i>${km} km</i></span>`;
    hud.eye.textContent = 'The sovereign’s map';
  }
  if (html !== lastHud) { hud.panel.innerHTML = html; lastHud = html; }
}

document.body.classList.add("ready");
window.READY = true;
requestAnimationFrame(frame);
})();
