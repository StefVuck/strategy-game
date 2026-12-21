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
const dry = (x, y, m = 2) => sampleField(world.R, x, y) > m && sampleField(world.H, x, y) > 0.01;
const clear = (x, y) => dry(x, y, 3) && forestAt(world, x, y) < -0.05;

const huts = [
  { x: V[0] - 9, y: V[1] - 6, k: 0, v: 0 },
  { x: V[0] + 8, y: V[1] - 8, k: 1, v: 0 },
  { x: V[0] - 12, y: V[1] + 6, k: 2, v: 0 },
  { x: V[0] + 11, y: V[1] + 5, k: 0, v: 0 },
  { x: V[0] + 1, y: V[1] - 15, k: 2, v: 0.5, site: true },
  { x: V[0] - 20, y: V[1] - 3, k: 1, v: 0.75 },
  { x: V[0] + 21, y: V[1] - 4, k: 0, v: 0.9 },
];
const SITE = huts[4];
const granaryAt = { x: V[0] + 3, y: V[1] + 13, v: 0.35 };
const pile = { x: V[0] - 4, y: V[1] + 6 };
const baskets = { x: V[0] + 5, y: V[1] + 6 };
const stonePile = { x: V[0] + 1, y: V[1] + 10 };
const pick = (cands) => cands.map(([dx, dy]) => [V[0] + dx, V[1] + dy]).find(([x, y]) => clear(x, y)) || [V[0] + cands[0][0], V[1] + cands[0][1]];
const OUTCROP = pick([[26, -20], [-28, 10], [24, 22], [-22, -24], [30, 0]]);
const PEN = pick([[20, 12], [-24, 16], [18, -20], [-6, 22]]);
const boulders = [];
for (let k = 0; k < 9; k++) {
  const a = k * 2.4, r = 1 + (k % 4) * 1.6;
  const x = OUTCROP[0] + Math.cos(a) * r * 1.4, y = OUTCROP[1] + Math.sin(a) * r * 0.8;
  if (dry(x, y)) boulders.push({ x, y, spr: S.boulder[k % 4] });
}
const sheep = Array.from({ length: 5 }, (_, i) => ({ x: PEN[0] + (i - 2) * 1.6, y: PEN[1] + (i % 2), tx: PEN[0], ty: PEN[1], t: i }));
const fence = [];
for (let u = -6; u <= 6; u += 1.5) { fence.push([PEN[0] + u, PEN[1] - 3.5], [PEN[0] + u, PEN[1] + 3.5]); }
for (let v = -2; v <= 2; v += 1.5) { fence.push([PEN[0] - 6, PEN[1] + v], [PEN[0] + 6, PEN[1] + v]); }
const gardens = [[0, -7], [1, 7], [3, 7]].map(([i, dx]) => ({ x: huts[i].x + dx, y: huts[i].y + 1.5 }));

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
function stampGarden(d, gd, snowy) {
  const g = d.canvas.getContext('2d');
  const px0 = Math.round((gd.x - 3) * DS - d.x0 * DS), py0 = Math.round((gd.y - 2) * DS - d.y0 * DS);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 22; x++) {
    const row = y % 4;
    let col = row === 3 ? PAL.soil[2] : row === 2 ? PAL.soil[3] : PAL.lush[(x * 7 + y * 3) % 5 < 2 ? 4 : row ? 2 : 3];
    if (snowy) col = row === 2 ? PAL.snow[2] : PAL.snow[row ? 3 : 4];
    g.fillStyle = col;
    g.fillRect(px0 + x, py0 + y, 1, 1);
  }
}
for (const d of [detail, detailSnow]) {
  for (const h of huts) stampPath(d, V, [h.x, h.y + 1]);
  stampPath(d, V, riverSpot);
  stampPath(d, V, [granaryAt.x, granaryAt.y]);
  stampPath(d, V, OUTCROP);
  for (const gd of gardens) stampGarden(d, gd, d === detailSnow);
}

const trees = [];
for (let gy = 0; gy < DSIZE; gy += 2.3) for (let gx = 0; gx < DSIZE; gx += 2.3) {
  const x = detail.x0 + gx + (ihash(gx * 10, gy * 10, 1) - 0.5) * 2, y = detail.y0 + gy + (ihash(gx * 10, gy * 10, 2) - 0.5) * 2;
  const f = forestAt(world, x, y);
  const h = sampleField(world.H, x, y);
  if (h < 0.01 || sampleField(world.R, x, y) < 1) continue;
  if (Math.hypot(x - OUTCROP[0], y - OUTCROP[1]) < 7 || Math.hypot(x - PEN[0], y - PEN[1]) < 9) continue;
  const lone = f <= 0 && ihash(gx * 10, gy * 10, 3) < 0.012 && Math.hypot(x - V[0], y - V[1]) > 16;
  if (!(f > 0 && ihash(gx * 10, gy * 10, 4) < 0.55 + f * 4) && !lone) continue;
  const r = ihash(gx * 10, gy * 10, 5);
  const con = h > 0.3 || r < 0.15;
  const spr = con ? S.conifer[(r * 40 | 0) % 4] : S.broad[(r * 60 | 0) % 6];
  const size = con ? 3 + ((r * 40 | 0) % 2) : 3 + ((r * 60 | 0) % 3);
  trees.push({ x, y, spr, sh: S.shadow[size - 3], alive: true, shake: 0, marked: false });
}
const forest = trees.filter(t => Math.hypot(t.x - V[0], t.y - V[1]) > 18 && Math.hypot(t.x - V[0], t.y - V[1]) < 50);
const FELL = (() => { let best = forest[0], bn = 0; for (const t of forest) { const n = forest.filter(o => Math.hypot(o.x - t.x, o.y - t.y) < 8).length - Math.hypot(t.x - V[0], t.y - V[1]) * 0.15; if (n > bn) { bn = n; best = t; } } return [best.x, best.y]; })();
function markMore() {
  const live = forest.filter(t => t.alive && !t.marked).sort((a, b) => Math.hypot(a.x - FELL[0], a.y - FELL[1]) - Math.hypot(b.x - FELL[0], b.y - FELL[1]));
  const need = 14 - forest.filter(t => t.alive && t.marked).length;
  for (let i = 0; i < need && i < live.length; i++) live[i].marked = true;
}
markMore();

const bushes = [];
const bushSpots = [[V[0] - 26, V[1] - 16], [V[0] + 30, V[1] + 14], [V[0] - 30, V[1] + 20]].filter(([x, y]) => dry(x, y));
for (const [cx, cy] of bushSpots) {
  for (let i = 0; i < 6; i++) {
    const x = cx + (rand() - 0.5) * 12, y = cy + (rand() - 0.5) * 8;
    if (!dry(x, y, 1)) continue;
    bushes.push({ x, y, spr: S.bush[i % 3], bare: S.bushBare[i % 3] });
  }
}

const NAMES = ['Edda', 'Osric', 'Wynn', 'Hild', 'Bran', 'Cuthbert', 'Aelf'];
const JOBS = ['wood', 'wood', 'forage', 'water', 'build', 'stone', 'fire'];
const ROLE = { wood: 'Woodcutter', forage: 'Forager', water: 'Water carrier', build: 'Builder', stone: 'Quarrier', fire: 'Fire keeper' };
const TRAITS = [['Steady', 'Early riser'], ['Strong', 'Quick temper'], ['Keen eyed', 'Homesick'], ['Hardy', 'Talkative'], ['Careful', 'Slow'], ['Patient', 'Glutton'], ['Old', 'Storyteller']];
const villagers = NAMES.map((name, i) => ({
  name, i, job: JOBS[i], home: huts[[0, 0, 1, 1, 2, 3, 3][i]], x: V[0] + (rand() - 0.5) * 10, y: V[1] + (rand() - 0.5) * 10,
  state: 'pick', tx: 0, ty: 0, timer: 0, carry: '', target: null, goal: 'idle', inside: false,
  food: 0.55 + rand() * 0.45, warmth: 0.7 + rand() * 0.3, rest: 0.5 + rand() * 0.4, moving: false,
}));
const stock = { wood: 24, food: 18, water: 6, stone: 5 };

// Buildings unlocked through the craft tree, placed on open ground away from everything else.
const taken = [...huts, granaryAt, pile, baskets, stonePile, { x: PEN[0], y: PEN[1] }, { x: OUTCROP[0], y: OUTCROP[1] }, { x: V[0], y: V[1] }, ...gardens];
function place(cands, gap = 8) {
  for (const [dx, dy] of cands) {
    const x = V[0] + dx, y = V[1] + dy;
    if (!clear(x, y) || taken.some(o => Math.hypot(o.x - x, o.y - y) < gap)) continue;
    const o = { x, y }; taken.push(o); return o;
  }
  const o = { x: V[0] + cands[0][0], y: V[1] + cands[0][1] }; taken.push(o); return o;
}
const crafts = [
  { at: place([[-4, -9], [5, -2], [-6, 2], [0, 6]], 5), spr: () => S.well, need: 0.2 },
  { at: place([[-22, 8], [16, -16], [-18, -14], [24, 4], [-26, -6]]), spr: () => S.workshop, need: 0.45 },
  { at: place([[-14, 15], [12, 15], [-20, 18], [6, 18]], 6), spr: () => S.rack, need: 0.65 },
  { at: place([[14, -18], [-24, -12], [26, 10], [-14, -20], [20, 16]]), spr: t => S.smithy[Math.floor(t / 300) % 2], need: 0.85 },
];
const BURN = huts[3];
const children = [0, 2, 4].map((p, k) => ({ parent: villagers[p], x: V[0], y: V[1], k, t: villagers[p].i }));
let comePath = null;
{
  const k = Math.max(0, world.river.findIndex(q => Math.hypot(q[0] - riverSpot[0], q[1] - riverSpot[1]) < 3) - 70);
  const q = world.river[k];
  comePath = resample([[q[0], q[1] - 6], [V[0] - 6, V[1] + 2]], 0.5);
}

function assign(job, delta) {
  const counts = {};
  for (const v of villagers) counts[v.job] = (counts[v.job] || 0) + 1;
  const move = (v, to) => { if (v.target) v.target.claimed = false; v.job = to; v.state = 'pick'; v.carry = ''; };
  if (delta > 0) {
    const from = villagers.filter(v => v.job !== job).sort((a, b) => counts[b.job] - counts[a.job])[0];
    if (from) move(from, job);
  } else {
    const v = villagers.find(v => v.job === job);
    if (v) move(v, job === 'forage' ? 'wood' : 'forage');
  }
}

function nearestMarked(v) {
  const c = forest.filter(t => t.alive && t.marked && !t.claimed);
  c.sort((a, b) => Math.hypot(a.x - v.x, a.y - v.y) - Math.hypot(b.x - v.x, b.y - v.y));
  return c[0];
}

function simVillage(dt, cam) {
  const { winter, night, build } = cam;
  const building = build > 0.02 && build < 0.98 && cam.vgrow < 0.5;
  for (const v of villagers) {
    v.food = Math.max(0, v.food - dt * 0.012);
    v.warmth = Math.max(0, v.warmth - dt * (0.004 + winter * 0.03 + night * 0.01));
    v.rest = v.inside ? Math.min(1, v.rest + dt * 0.1) : Math.max(0, v.rest - dt * 0.006);
    if (Math.hypot(v.x - V[0], v.y - V[1]) < 7) v.warmth = Math.min(1, v.warmth + dt * 0.12);
    const sleepy = night > 0.5 && v.job !== 'fire' && cam.blaze < 0.5;
    if (v.inside) { if (!sleepy) { v.inside = false; v.state = 'pick'; } else continue; }
    if (sleepy && v.goal !== 'sleep') {
      if (v.target) v.target.claimed = false;
      v.carry = ''; v.goal = 'sleep'; v.tx = v.home.x - 2; v.ty = v.home.y + 0.6; v.state = 'walk';
    }
    if (v.state === 'pick') {
      v.target = null;
      if (cam.blaze > 0.5 && v.job !== 'fire') { v.goal = 'draw'; v.tx = riverSpot[0] + (rand() - 0.5) * 4; v.ty = riverSpot[1]; }
      else if (v.food < 0.3 && stock.food > 0) { v.goal = 'eat'; v.tx = baskets.x + 2; v.ty = baskets.y + 1; }
      else if (v.warmth < 0.25 || (night > 0.5 && v.job === 'fire')) { v.goal = 'warm'; const a = v.i; v.tx = V[0] + Math.cos(a) * 3.5; v.ty = V[1] + Math.sin(a) * 2.5; }
      else if (v.job === 'build' && building) { v.goal = 'hammer'; v.tx = SITE.x - 5 + rand() * 10; v.ty = SITE.y + 1.5; }
      else if (v.job === 'wood' || v.job === 'build') { const t = nearestMarked(v); if (!t) { markMore(); v.goal = 'idle'; v.tx = V[0]; v.ty = V[1] + 4; } else { t.claimed = true; v.goal = 'chop'; v.target = t; v.tx = t.x - 1.5; v.ty = t.y + 0.5; } }
      else if (v.job === 'stone' && boulders.length) { const bo = boulders[Math.floor(rand() * boulders.length)]; v.goal = 'quarry'; v.tx = bo.x - 2; v.ty = bo.y + 0.8; }
      else if (v.job === 'forage' && bushes.length) { const bsh = bushes[Math.floor(rand() * bushes.length)]; v.goal = 'gather'; v.target = bsh; v.tx = bsh.x + 1.5; v.ty = bsh.y + 0.8; }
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
        v.timer = { chop: 3, gather: 2, draw: 1.5, tend: 3 + rand() * 3, eat: 1.5, warm: 3, idle: 2, haul: 0.5, quarry: 3.5, hammer: 2.5, sleep: 0.3 }[v.goal] || 1;
      } else { v.x += dx / d * sp; v.y += dy / d * sp; }
    } else if (v.state === 'work') {
      v.timer -= dt;
      if (v.goal === 'chop' && v.target) v.target.shake = Math.sin(performance.now() / 50) * 0.6;
      if (v.timer <= 0) {
        const haul = (carry, to) => { v.carry = carry; v.goal = 'haul'; v.tx = to.x + (rand() - 0.5) * 2; v.ty = to.y + 1.5; v.state = 'walk'; };
        if (v.goal === 'sleep') { v.inside = true; continue; }
        if (v.goal === 'chop') { if (v.target) { v.target.alive = false; v.target.shake = 0; markMore(); } haul('log', pile); continue; }
        if (v.goal === 'gather') { haul('berry', baskets); continue; }
        if (v.goal === 'quarry') { haul('stone', stonePile); continue; }
        if (v.goal === 'draw') { haul('water', cam.blaze > 0.5 ? { x: BURN.x - 3 + rand() * 6, y: BURN.y + 1 } : { x: V[0] + 2, y: V[1] + 1 }); continue; }
        if (v.goal === 'haul') {
          if (v.carry === 'log') stock.wood += 1;
          if (v.carry === 'berry') stock.food += 2;
          if (v.carry === 'water') stock.water += 1;
          if (v.carry === 'stone') stock.stone += 1;
          v.carry = '';
        }
        if (v.goal === 'eat') { stock.food = Math.max(0, stock.food - 1); v.food = 1; }
        if (v.goal === 'warm') v.warmth = 1;
        v.state = 'pick';
      }
    }
  }
  if (stock.wood > 0 && rand() < dt * 0.25 * (1 + winter * 3)) stock.wood--;
  for (const c of children) {
    const p = c.parent, a = performance.now() / 900 + c.k * 2;
    const tx = p.x + Math.cos(a) * 2.2, ty = p.y + 1.2 + Math.sin(a) * 1;
    const d = Math.hypot(tx - c.x, ty - c.y);
    c.moving = d > 0.3;
    if (d > 0.05) { const sp = Math.min(d, dt * 6.5); c.x += (tx - c.x) / d * sp; c.y += (ty - c.y) / d * sp; }
  }
  for (const sh of sheep) {
    const dx = sh.tx - sh.x, dy = sh.ty - sh.y, d = Math.hypot(dx, dy);
    if (d < 0.2) { sh.tx = PEN[0] + (rand() - 0.5) * 9; sh.ty = PEN[1] + (rand() - 0.5) * 4.5; }
    else if (rand() < 0.6) { sh.x += dx / d * dt * 0.8; sh.y += dy / d * dt * 0.8; }
  }
}

const TASK = { chop: 'Felling a marked tree', gather: 'Picking berries', quarry: 'Breaking stone', draw: 'Drawing water', hammer: 'Raising the new cottage', tend: 'Keeping the fire', eat: 'Eating', warm: 'Warming up by the fire', idle: 'Waiting for orders', sleep: 'Going home to sleep' };
function taskText(v) {
  if (v.inside) return 'Asleep at home';
  if (v.goal === 'haul') return { log: 'Carrying a log to the woodpile', berry: 'Bringing berries to the baskets', stone: 'Carrying stone to the pile', water: 'Bringing water to the fire' }[v.carry] || 'Hauling';
  return TASK[v.goal] || 'Thinking';
}
function thought(v) {
  if (v.food < 0.3) return 'Hungry. Is there anything in the baskets?';
  if (v.warmth < 0.3) return 'Cold to the bone.';
  if (v.rest < 0.25) return 'Tired. Longing for bed.';
  return ['Glad of a hot meal last night.', 'Worried the woodpile is too small for winter.', 'Misses the old village.', 'Thinks the new cottage will be the best yet.'][v.i % 4];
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

const dV = c => Math.hypot(c.at[0] - V[0], c.at[1] - V[1]);
const nearForeign = cities.filter(c => c.realm > 0).sort((a, b) => dV(a) - dV(b))[0];
const tradeRoute = findPath(roadCost, nearForeign.at, V);
const TRADER = { name: 'Osric', from: nearForeign.name, color: REALMS[nearForeign.realm].color };
S.trader = [villager('#2f3f7a', 0, 'pack'), villager('#2f3f7a', 1, 'pack')];
function traderAt(now) {
  const n = tradeRoute.length, walk = Math.min(70, n - 8);
  const u = (now / 1000 % 36) / 36, k = Math.min(1, u / 0.7);
  const p = tradeRoute[Math.round(n - 7 - walk * (1 - k))];
  return { x: p[0], y: p[1], moving: u < 0.7, a: smooth(0, 0.04, u) * (1 - smooth(0.95, 1, u)) };
}

// Before borders: realms are villages sworn to lords, and lords sworn to crowns.
const lords = cities.filter(c => c.realm >= 0);
for (const c of lords) c.lord = c;
const villages = [];
for (let k = 0; k < 30000 && villages.length < 110; k++) {
  const x = 20 + ihash(k, 7, 811) * (W - 40), y = 20 + ihash(k, 8, 812) * (W - 40);
  const h = sampleField(world.H, x, y);
  if (h < 0.02 || h > 0.42 || sampleField(world.R, x, y) < 2) continue;
  if (lords.some(c => Math.hypot(c.at[0] - x, c.at[1] - y) < 34) || villages.some(v => Math.hypot(v.at[0] - x, v.at[1] - y) < 28)) continue;
  const byD = lords.map(c => [c, Math.hypot(c.at[0] - x, c.at[1] - y)]).sort((a, b) => a[1] - b[1]);
  if (byD[0][1] > 160) continue;
  let lord = byD[0][0];
  if (ihash(k, 9, 813) < 0.14) { const o = byD.find(([c]) => c.realm !== lord.realm); if (o && o[1] < byD[0][1] * 1.7) lord = o[0]; }
  villages.push({ at: [Math.round(x), Math.round(y)], lord, realm: lord.realm });
}
const sworn = [...lords, ...villages];
for (const r of REALMS) r.cx = r.cy = r.n = 0;
for (const v of sworn) { const r = REALMS[v.realm]; r.cx += v.at[0]; r.cy += v.at[1]; r.n++; }
for (const r of REALMS) { r.cx /= r.n; r.cy /= r.n; }

const reach = document.createElement('canvas'), prov = document.createElement('canvas');
reach.width = reach.height = prov.width = prov.height = GW;
{
  const lab = new Int16Array(GW * GW).fill(-1), fade = new Float32Array(GW * GW);
  for (let i = 0; i < GW * GW; i++) {
    const x = (i % GW) * G, y = ((i / GW) | 0) * G;
    if (sampleField(world.H, x, y) < 0.005) continue;
    let bi = -1, bd = 1e9;
    for (let j = 0; j < sworn.length; j++) {
      const v = sworn[j], R = v.lord === v ? 46 : 30;
      let d = Math.hypot(v.at[0] - x, v.at[1] - y) / R;
      if (d > 1.3) continue;
      d /= 0.75 + 0.5 * vnoise(x / 14, y / 14, 900 + j);
      if (d < 1 && d < bd) { bd = d; bi = j; }
    }
    lab[i] = bi; fade[i] = bd;
  }
  const rg = reach.getContext('2d'), ri = rg.createImageData(GW, GW);
  const pg = prov.getContext('2d'), pi = pg.createImageData(GW, GW);
  const realmOf = i => lab[i] < 0 ? -1 : sworn[lab[i]].realm, lordOf = i => lab[i] < 0 ? null : sworn[lab[i]].lord;
  for (let i = 0; i < GW * GW; i++) {
    if (lab[i] < 0) continue;
    const x = i % GW, y = (i / GW) | 0, o = realmOf(i), c = REALMS[o].color;
    let edge = false, ledge = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const mx = x + dx, my = y + dy;
      if (mx < 0 || my < 0 || mx >= GW || my >= GW) continue;
      const m = my * GW + mx;
      if (realmOf(m) !== o) edge = true;
      else if (lordOf(m) !== lordOf(i)) ledge = true;
    }
    const k = edge ? 0.6 : 1;
    ri.data[i * 4] = c[0] * k; ri.data[i * 4 + 1] = c[1] * k; ri.data[i * 4 + 2] = c[2] * k;
    ri.data[i * 4 + 3] = edge ? 210 : 40 + 60 * (1 - fade[i]);
    if (ledge) { pi.data[i * 4] = 40; pi.data[i * 4 + 1] = 30; pi.data[i * 4 + 2] = 30; pi.data[i * 4 + 3] = 170; }
  }
  rg.putImageData(ri, 0, 0); pg.putImageData(pi, 0, 0);
}

// ---------- Camera and scroll ----------
const anchors = {
  V: () => V, WORLD: () => [W * 0.5, W * 0.5],
  EDDA: () => [villagers[0].x, villagers[0].y], SITE: () => [SITE.x, SITE.y + 2], BURN: () => [BURN.x, BURN.y],
  MANOR: () => { const xs = [V[0], WHEAT[0], GREY[0], SALT[0]], ys = [V[1], WHEAT[1], GREY[1], SALT[1]]; return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; },
  ASHFORD_WHEAT: () => [(V[0] + WHEAT[0]) / 2, (V[1] + WHEAT[1]) / 2],
  REALM: () => [REALMS[0].cx, REALMS[0].cy],
  TRADER: () => tradeRoute[Math.max(0, tradeRoute.length - 40)],
  ROUTE: () => [(nearForeign.at[0] + V[0]) / 2, (nearForeign.at[1] + V[1]) / 2],
};
const KEYS = ['craft', 'families', 'blaze', 'labour', 'card', 'orders', 'build', 'night', 'atlas', 'L', 'p', 'st', 'labels', 'ring', 'winter', 'vgrow', 'grow', 'carts', 'realm', 'rail', 'dim', 'needs', 'trader', 'route', 'parcels', 'rules', 'reeves', 'ledger'];
const steps = [...document.querySelectorAll('[data-cam]')].map(el => {
  const c = JSON.parse(el.dataset.cam);
  const k = { el, at: anchors[c.at || 'V'], dx: c.dx || 0, dy: c.dy || 0 };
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
  const pa = a.at(), pb = b.at();
  c.cx = lerp(pa[0] + a.dx, pb[0] + b.dx, zoomT); c.cy = lerp(pa[1] + a.dy, pb[1] + b.dy, zoomT);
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
let cardT = 0, labourKey = '';
const hud = {
  card: document.getElementById('card'),
  labour: document.getElementById('labour'),
  cursor: document.querySelector('.gauge .cursor'),
  span: document.querySelector('.gauge .span'),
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
  if (cam.L > 2.5 && cam.card < 0.5) { cam.cx += Math.sin(now / 7000) * 12 / cam.L; cam.cy += Math.cos(now / 9000) * 8 / cam.L; }
  const L = Math.min(cam.L, 4), SP = Math.sin(cam.p * Math.PI / 180);
  const pix = ART * cam.L / L;
  bw = Math.ceil(innerWidth / pix); bh = Math.ceil(innerHeight / pix);
  if (buf.width !== bw || buf.height !== bh) { buf.width = bw; buf.height = bh; }
  const OX = bw * focusX, OY = bh * 0.55;
  const P = (x, y) => [OX + (x - cam.cx) * L, OY + (y - cam.cy) * L * SP];

  simVillage(dt, cam);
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
    const hard = smooth(0.55, 1, cam.rail), a = b.globalAlpha;
    if (hard < 1) { b.globalAlpha = a * (1 - hard); b.drawImage(reach, 0, 0, W, W); }
    if (hard > 0) { b.globalAlpha = a * hard; b.drawImage(terr, 0, 0, W, W); }
    b.globalAlpha = 1;
  }
  const rA = cam.parcels * (1 - smooth(0.6, 0.9, cam.L));
  if (rA > 0.01) {
    b.globalAlpha = rA;
    b.imageSmoothingEnabled = false;
    b.drawImage(prov, 0, 0, W, W);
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
    const oA = cam.orders * dA;
    if (oA > 0.02) for (const t of forest) {
      if (!t.alive || !t.marked) continue;
      const [x, y] = P(t.x, t.y);
      if (inView(x, y)) draws.push([y + 0.01, S.flagAxe, x + 2, y - t.spr.height + 2, oA]);
    }
    for (const bsh of bushes) {
      const [x, y] = P(bsh.x, bsh.y);
      if (!inView(x, y)) continue;
      draws.push([y, cam.winter > 0.5 ? bsh.bare : bsh.spr, x, y, dA]);
      if (oA > 0.02) draws.push([y + 0.01, S.flagPick, x + 1, y - 4, oA]);
    }
    for (const bo of boulders) {
      const [x, y] = P(bo.x, bo.y);
      draws.push([y, bo.spr, x, y, dA]);
    }
    if (oA > 0.02 && boulders.length) { const [x, y] = P(OUTCROP[0], OUTCROP[1]); draws.push([y + 5, S.flagPick, x, y - 5, oA]); }
    const penOn = cam.vgrow >= 0.6 || cam.grow > 0;
    if (penOn) {
      for (const [fx, fy] of fence) { const [x, y] = P(fx, fy); draws.push([y, S.post, x, y, dA]); }
      for (const sh of sheep) { const [x, y] = P(sh.x, sh.y); draws.push([y, S.sheep[Math.floor(now / 400 + sh.t) % 2], x, y, dA]); }
    }
    const siteDone = cam.vgrow >= SITE.v || cam.grow > 0 || cam.build >= 0.98;
    for (const h of huts) {
      const [x, y] = P(h.x, h.y);
      if (h.site && !siteDone) {
        if (cam.build > 0.02) {
          draws.push([y, S.stage[Math.min(3, Math.floor(cam.build * 4))], x, y, dA]);
          draws.push([y + 1, S.logs[6], x + 11, y + 2, dA]);
        } else if (oA > 0.02) draws.push([y, S.stage[0], x, y, oA]);
        continue;
      }
      if (h.v > cam.vgrow + 0.001 && cam.grow <= 0 && !h.site) continue;
      draws.push([y, S.cottage[h.k], x, y, dA]);
    }
    if (cam.vgrow >= granaryAt.v || cam.grow > 0) { const [x, y] = P(granaryAt.x, granaryAt.y); draws.push([y, S.granary, x, y, dA]); }
    { const [x, y] = P(pile.x, pile.y); draws.push([y, S.logs[Math.min(12, Math.floor(stock.wood / 4))], x, y, dA]); }
    { const [x, y] = P(stonePile.x, stonePile.y); for (let k = 0; k < Math.min(6, Math.ceil(stock.stone / 3)); k++) draws.push([y, S.boulder[1 + (k % 2) * 2 - (k % 2)], x + (k % 3) * 4 - 4, y - Math.floor(k / 3) * 2, dA]); }
    { const [x, y] = P(baskets.x, baskets.y); draws.push([y, S.basket[stock.food > 0 ? 1 : 0], x, y, dA]); draws.push([y, S.basket[stock.food > 8 ? 1 : 0], x + 4, y + 1, dA]); }
    { const [x, y] = P(V[0], V[1]); draws.push([y, S.fire[Math.floor(now / 140) % 3], x, y, dA]); }
    const craftLvl = cam.grow > 0 ? 1 : cam.craft;
    for (const c of crafts) {
      const a = smooth(c.need - 0.08, c.need, craftLvl);
      if (a <= 0) continue;
      const [x, y] = P(c.at.x, c.at.y);
      draws.push([y, c.spr(now), x, y, a * dA]);
    }
    if (cam.families > 0.02) {
      for (const c of children) {
        if (c.parent.inside) continue;
        const [x, y] = P(c.x, c.y);
        draws.push([y, S.child[c.t][c.moving ? Math.floor(now / 140 + c.k) % 2 : 0], x, y, dA * cam.families]);
      }
      for (let k = 0; k < 3; k++) {
        const t = ((now / 26000) + k * 0.012) % 1;
        const q = comePath[Math.floor(t * (comePath.length - 1))];
        const [x, y] = P(q[0], q[1] + (k % 2) * 0.8);
        draws.push([y, S.villager[(k + 4) % 7][5][Math.floor(now / 170 + k) % 2], x, y, dA * cam.families * smooth(0.97, 0.9, t)]);
      }
    }
    {
      const tr = traderAt(now);
      const [x, y] = P(tr.x, tr.y);
      draws.push([y + 0.1, S.trader[tr.moving ? Math.floor(now / 170) % 2 : 0], x, y, dA * tr.a]);
    }
    if (cam.card > 0.02) { const v = villagers[0]; const [x, y] = P(v.x, v.y); draws.push([y - 0.2, S.ring, x, y, cam.card * dA]); }
    for (const v of villagers) {
      if (v.inside) continue;
      const [x, y] = P(v.x, v.y);
      const working = v.state === 'work' && ['chop', 'quarry', 'hammer'].includes(v.goal);
      const fr = v.moving || working ? Math.floor(now / (working ? 220 : 160) + v.i) % 2 : 0;
      const ci = { '': 0, log: 1, berry: 2, water: 3, stone: 4 }[v.carry];
      draws.push([y + 0.1, S.villager[v.i][ci][fr], x, y - (working && fr ? 1 : 0), dA]);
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

  if (dA > 0.02) {
    const sources = [[V[0], V[1], 0]];
    const siteDone = cam.vgrow >= SITE.v || cam.grow > 0 || cam.build >= 0.98;
    for (const h of huts) if ((h.v <= cam.vgrow || cam.grow > 0 || (h.site && siteDone)) && (!h.site || siteDone)) sources.push([h.x, h.y, 1, h]);
    for (const [sx, sy, chimney, h] of sources) {
      let [x, y] = P(sx, sy);
      if (chimney) { const spr = S.cottage[h.k]; x += spr.width - 4 - spr.ax; y -= spr.ay + 1; } else y -= 4;
      if (chimney && cam.winter < 0.3 && cam.night < 0.3 && ihash(sx | 0, sy | 0, 5) < 0.5) continue;
      for (let k = 0; k < 6; k++) {
        const ph = (now / 2400 + k / 6 + ihash(sx | 0, 1, 6)) % 1;
        const sz = ph < 0.3 ? 1 : 2;
        b.globalAlpha = dA * (1 - ph) * 0.9;
        b.fillStyle = PAL.smoke[Math.max(1, 5 - Math.floor(ph * 4))];
        b.fillRect(Math.round(x + ph * 7 + Math.sin(ph * 9 + k) * 1.2), Math.round(y - ph * 16), sz, sz);
      }
    }
    b.globalAlpha = 1;
  }
  if (cam.blaze > 0.01 && dA > 0.02) {
    const spr = S.cottage[BURN.k];
    const [hx, hy] = P(BURN.x, BURN.y);
    const x0 = Math.round(hx - spr.ax), y0 = Math.round(hy - spr.ay);
    b.globalAlpha = cam.blaze * 0.65 * dA;
    b.fillStyle = PAL.bark[0];
    b.fillRect(x0 + 2, y0 + 1, spr.width - 4, 5);
    for (let k = 0; k < 16; k++) {
      const ph = (now / 2200 + k / 16) % 1;
      b.globalAlpha = cam.blaze * dA * (1 - ph) * 0.85;
      b.fillStyle = PAL.mud[ph < 0.4 ? 0 : 1];
      const sz = 2 + Math.floor(ph * 4);
      b.fillRect(Math.round(x0 + spr.width / 2 + ph * 14 + Math.sin(k * 1.7 + ph * 6) * 3 - sz / 2), Math.round(y0 - 6 - ph * 34), sz, sz);
    }
    for (let k = 0; k < 46; k++) {
      const ph = (now / 520 + k / 46 + ihash(k, 2, 8)) % 1;
      const fx = x0 + 1 + Math.floor(ihash(k, 3, 8) * (spr.width - 2));
      const base = y0 + 2 + Math.abs(fx - x0 - spr.width / 2) * 0.35;
      const hgt = 4 + ihash(k, 4, 8) * 9;
      b.globalAlpha = cam.blaze * dA * Math.min(1, (1 - ph) * 1.6);
      b.fillStyle = PAL.ember[Math.min(5, 1 + Math.floor((1 - ph) * 5))];
      b.fillRect(fx + Math.round(Math.sin(now / 120 + k) * 0.6), Math.round(base - ph * hgt), 1, ph < 0.5 ? 2 : 1);
    }
    b.globalCompositeOperation = 'lighter';
    b.globalAlpha = cam.blaze * dA * (0.5 + Math.sin(now / 80) * 0.1);
    b.fillStyle = 'rgba(255,120,30,0.35)';
    b.beginPath(); b.ellipse(x0 + spr.width / 2, y0 + 3, spr.width * 0.9, 9, 0, 0, Math.PI * 2); b.fill();
    b.globalCompositeOperation = 'source-over';
    b.globalAlpha = 1;
  }
  if (cam.night > 0.01) {
    const n = cam.night * dA;
    b.globalCompositeOperation = 'multiply';
    b.fillStyle = `rgb(${lerp(255, 62, n) | 0},${lerp(255, 72, n) | 0},${lerp(255, 132, n) | 0})`;
    b.fillRect(0, 0, bw, bh);
    b.globalCompositeOperation = 'lighter';
    const [fx, fy] = P(V[0], V[1] - 0.5);
    const flick = 1 + Math.sin(now / 90) * 0.04;
    for (const [r, a] of [[30, 0.07], [22, 0.08], [15, 0.1], [8, 0.14]]) {
      const rr = r * L / 4 * flick;
      b.fillStyle = `rgba(255,150,50,${a * n})`;
      b.beginPath(); b.ellipse(Math.round(fx), Math.round(fy), rr, rr * SP, 0, 0, Math.PI * 2); b.fill();
    }
    b.globalCompositeOperation = 'source-over';
    b.fillStyle = PAL.ember[4];
    b.globalAlpha = n;
    for (const h of huts) {
      if (h.v > cam.vgrow && cam.grow <= 0 && !(h.site && cam.build >= 0.98)) continue;
      const spr = S.cottage[h.k];
      const [x, y] = P(h.x, h.y);
      b.fillRect(Math.round(x) + 1, Math.round(y) - (h.k === 2 ? 4 : 3), 2, 1);
    }
    b.globalAlpha = 1;
  }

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
    for (const v of villages) {
      const [x, y] = P(v.at[0], v.at[1]);
      b.fillStyle = '#2a2026'; b.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 4);
      b.fillStyle = `rgb(${REALMS[v.realm].color})`; b.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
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

  const fealty = smooth(0.3, 0.8, cam.realm) * (1 - smooth(0.55, 1, cam.rail) * 0.7);
  if (fealty > 0.01) {
    vctx.globalAlpha = fealty;
    for (const v of sworn) {
      const to = v.lord === v ? caps[v.realm] : v.lord;
      if (to === v) continue;
      const [ax, ay] = Q(v.at[0], v.at[1]), [bx, by] = Q(to.at[0], to.at[1]);
      const c = REALMS[v.realm].color;
      vctx.strokeStyle = `rgba(${c.map(k => k * 0.6 | 0).join(',')},0.85)`;
      vctx.lineWidth = v.lord === v ? 2 : 1;
      vctx.setLineDash(v.lord === v ? [6, 4] : []);
      vctx.beginPath(); vctx.moveTo(ax, ay); vctx.lineTo(bx, by); vctx.stroke();
    }
    vctx.setLineDash([]);
    vctx.globalAlpha = 1;
  }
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
  if (cam.route > 0.01) {
    const n = Math.floor(tradeRoute.length * Math.min(1, cam.route * 1.2));
    const col = `rgba(${TRADER.color.join(',')},`;
    vctx.globalAlpha = cam.route;
    vctx.lineJoin = 'round';
    vctx.beginPath();
    for (let i = 0; i < n; i += 2) { const [x, y] = Q(tradeRoute[i][0], tradeRoute[i][1]); i ? vctx.lineTo(x, y) : vctx.moveTo(x, y); }
    vctx.strokeStyle = 'rgba(20,18,26,0.6)'; vctx.lineWidth = 4; vctx.stroke();
    vctx.strokeStyle = col + '1)'; vctx.lineWidth = 2; vctx.setLineDash([2, 5]); vctx.stroke(); vctx.setLineDash([]);
    const s = (now / 30000) % 2, u = s > 1 ? 2 - s : s;
    const q = tradeRoute[Math.floor(u * (n - 1))];
    if (q) {
      const [x, y] = Q(q[0], q[1]);
      vctx.fillStyle = '#f6ecd2'; vctx.beginPath(); vctx.arc(x, y, 6, 0, Math.PI * 2); vctx.fill();
      vctx.fillStyle = col + '1)'; vctx.beginPath(); vctx.arc(x, y, 4, 0, Math.PI * 2); vctx.fill();
    }
    const m = tradeRoute[Math.floor(n * 0.5)];
    if (m && cam.L < 2.5) { const [x, y] = Q(m[0], m[1]); pill(x, y - 18, `${TRADER.name}’s road from ${TRADER.from}`); }
    vctx.globalAlpha = 1;
  }
  if (cam.trader > 0.01 && dA > 0.5) {
    const tr = traderAt(now);
    const [x, y] = Q(tr.x, tr.y);
    vctx.globalAlpha = cam.trader * tr.a * dA;
    pill(x, y - 11 * pix - 14, `${TRADER.name}, a trader from ${TRADER.from}`);
    vctx.globalAlpha = 1;
  }
  if (cam.parcels > 0.01) {
    const hA = cam.parcels * smooth(2, 3, cam.L);
    const mA = cam.parcels * smooth(0.6, 0.85, cam.L) * (1 - smooth(1.8, 2.6, cam.L));
    vctx.lineWidth = 1.5;
    const outline = (pts, text, col, a) => {
      vctx.globalAlpha = a;
      vctx.beginPath();
      pts.forEach(([wx, wy], i) => { const [x, y] = Q(wx, wy); i ? vctx.lineTo(x, y) : vctx.moveTo(x, y); });
      vctx.closePath();
      vctx.fillStyle = col.replace('1)', '0.12)'); vctx.fill();
      vctx.strokeStyle = col; vctx.setLineDash([6, 4]); vctx.stroke(); vctx.setLineDash([]);
      if (text) { const [x, y] = Q(...pts.reduce((m, p) => [m[0] + p[0] / pts.length, m[1] + p[1] / pts.length], [0, 0])); pill(x, y, text); }
    };
    const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const ring = (cx, cy, r, ry = r) => Array.from({ length: 28 }, (_, k) => [cx + Math.cos(k / 28 * Math.PI * 2) * r, cy + Math.sin(k / 28 * Math.PI * 2) * ry]);
    if (hA > 0.02) {
      const siteDone = cam.vgrow >= SITE.v || cam.grow > 0 || cam.build >= 0.98;
      huts.forEach((h, i) => {
        if (h.v > cam.vgrow && cam.grow <= 0 && !(h.site && siteDone)) return;
        const gd = gardens.find(g => Math.abs(g.y - h.y - 1.5) < 0.1 && Math.abs(g.x - h.x) < 8);
        const x0 = Math.min(h.x, gd ? gd.x : h.x) - 5, x1 = Math.max(h.x, gd ? gd.x : h.x) + 5;
        outline(rect(x0 + 1, h.y - 6, x1 - 1, h.y + 3), i === 0 ? 'Household plot' : '', 'rgba(246,228,160,1)', hA);
      });
      outline(ring(V[0], V[1] + 3, 9, 6), 'Common', 'rgba(240,170,120,1)', hA);
      outline(rect(PEN[0] - 7, PEN[1] - 4.5, PEN[0] + 7, PEN[1] + 4.5), 'Pasture', 'rgba(170,220,150,1)', hA);
      outline(ring(FELL[0], FELL[1], 10, 8), 'Felling', 'rgba(150,200,240,1)', hA);
      outline(ring(OUTCROP[0], OUTCROP[1], 7, 5), 'Quarry', 'rgba(200,200,210,1)', hA);
    }
    if (mA > 0.02) {
      for (const st of settlements) {
        if (cam.grow < st.g + 0.02) continue;
        const t = Math.min(1, (cam.grow - st.g) / 0.45);
        const r = (8 + 44 * t) * (st.name === 'Ashford' ? 1.3 : st.name === 'Greyhollow' ? 0.6 : 1);
        const pts = Array.from({ length: 40 }, (_, k) => { const a = k / 40 * Math.PI * 2, rr = r * (0.7 + 0.55 * vnoise(Math.cos(a) * 2 + st.at[0], Math.sin(a) * 2, 333)); return [st.at[0] + Math.cos(a) * rr, st.at[1] + Math.sin(a) * rr]; });
        outline(pts, '', 'rgba(246,228,160,1)', mA);
      }
      for (const f of fields) {
        if (f.g > cam.grow) continue;
        const ca = Math.cos(f.a), sa = Math.sin(f.a);
        outline([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [f.x + u * f.w / 2 * ca - v * f.h / 2 * sa, f.y + u * f.w / 2 * sa + v * f.h / 2 * ca]), '', 'rgba(240,210,120,1)', mA * 0.8);
      }
      outline(ring(FELL[0], FELL[1], 30, 24), 'Ashford woodland', 'rgba(150,200,240,1)', mA);
      vctx.globalAlpha = mA;
      if (cam.grow > 0.4) { const fl = fields.find(f => f.g <= cam.grow); if (fl) { const [x, y] = Q(fl.x, fl.y); pill(x, y, 'Field'); } }
    }
    vctx.globalAlpha = 1;
  }
  if (cam.ring > 0.01) {
    const [x, y] = Q(V[0], V[1]);
    const r = 46 * L * pix;
    vctx.globalAlpha = cam.ring;
    vctx.strokeStyle = 'rgba(255,244,214,0.9)'; vctx.lineWidth = 2; vctx.setLineDash([8, 6]);
    vctx.beginPath(); vctx.ellipse(x, y, r, r * SP, 0, 0, Math.PI * 2); vctx.stroke(); vctx.setLineDash([]);
    vctx.font = 'italic 15px "EB Garamond", Georgia, serif';
    vctx.fillStyle = 'rgba(255,244,214,0.95)';
    vctx.fillText('a morning’s walk', x + r * 0.62, y - r * SP * 0.85);
    const res = [[FELL, 'Timber'], [OUTCROP, 'Stone'], [riverSpot, 'Water and fish'], ...bushSpots.map(p => [p, 'Berries'])];
    for (const [p, t] of res) { const [px, py] = Q(p[0], p[1]); pill(px, py - 26, t); }
    vctx.globalAlpha = 1;
  }

  const oA = cam.orders * dA;
  if (oA > 0.02) {
    vctx.globalAlpha = oA;
    const zone = (x0, y0, x1, y1, text, col) => {
      const [ax, ay] = Q(x0, y0), [bx, by] = Q(x1, y1);
      vctx.fillStyle = col.replace('1)', '0.16)');
      vctx.fillRect(ax, ay, bx - ax, by - ay);
      vctx.strokeStyle = col; vctx.lineWidth = 2; vctx.setLineDash([7, 5]);
      vctx.strokeRect(ax, ay, bx - ax, by - ay); vctx.setLineDash([]);
      pill((ax + bx) / 2, ay - 14, text);
    };
    zone(V[0] - 7, V[1] + 4, V[0] + 9, V[1] + 12, 'Stockpile', 'rgba(246,228,160,1)');
    if (cam.build < 0.98) zone(SITE.x - 9, SITE.y - 3, SITE.x + 9, SITE.y + 2, 'Build: cottage', 'rgba(150,200,240,1)');
    const [fx, fy] = Q(FELL[0], FELL[1]);
    pill(fx, fy - 46, `Fell ${forest.filter(t => t.alive && t.marked).length} trees`);
    const [ox, oy] = Q(OUTCROP[0], OUTCROP[1]);
    pill(ox, oy - 40, 'Quarry stone');
    if (bushSpots.length) { const [hx, hy] = Q(bushSpots[0][0], bushSpots[0][1]); pill(hx, hy - 34, 'Harvest berries'); }
    vctx.globalAlpha = 1;
  }

  if (cam.labels > 0.01 && dA > 0.5) {
    vctx.globalAlpha = cam.labels * dA;
    vctx.font = '600 12px "EB Garamond", Georgia, serif';
    for (const v of villagers) {
      if (v.inside) continue;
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
      const lx = Math.min(innerWidth - 90, x);
      if (cam.rules > 0.01) { vctx.globalAlpha = sA * cam.rules; pill(lx, y + 18, RULES[s.name]); }
      if (cam.reeves > 0.01) {
        const r = REEVES[s.name];
        vctx.globalAlpha = sA * cam.reeves;
        pill(lx, y + 18, `${r.title} ${r.name}: ${r.traits}`);
        vctx.fillStyle = 'rgba(20,18,26,0.72)'; vctx.fillRect(lx - 30, y + 32, 60, 6);
        vctx.fillStyle = r.loyal > 0.5 ? '#8fc070' : '#d86040'; vctx.fillRect(lx - 29, y + 33, 58 * r.loyal, 4);
        if (cam.ledger > 0.01 && r.ledger) { vctx.globalAlpha = sA * cam.reeves * cam.ledger; pill(lx, y + 54, r.ledger); }
      }
      vctx.globalAlpha = sA;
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

  if (cam.card > 0.02 && dA > 0.5) {
    const v = villagers[0];
    const [x, y] = Q(v.x, v.y);
    hud.card.style.opacity = cam.card;
    hud.card.style.transform = `translate(${Math.round(Math.min(innerWidth - 300, x + 40))}px, ${Math.round(Math.max(70, y - 210))}px)`;
    if (now - cardT > 200) {
      cardT = now;
      hud.card.querySelector('.task').textContent = taskText(v);
      hud.card.querySelector('.thought').textContent = '“' + thought(v) + '”';
      for (const k of ['food', 'warmth', 'rest']) hud.card.querySelector('.' + k).style.width = Math.round(v[k] * 100) + '%';
    }
  } else hud.card.style.opacity = 0;

  const lab = cam.labour * dA;
  hud.labour.style.opacity = lab;
  hud.labour.style.pointerEvents = lab > 0.5 ? 'auto' : 'none';
  if (lab > 0.02) {
    const key = villagers.map(v => v.job).join();
    if (key !== labourKey) {
      labourKey = key;
      hud.labour.querySelector('tbody').innerHTML = Object.keys(ROLE).map(j => {
        const who = villagers.filter(v => v.job === j);
        return `<tr><th>${ROLE[j]}</th><td class="who">${who.map(v => `<i style="background:${TUNICS[v.i]}" title="${v.name}"></i>`).join('')}</td>` +
          `<td><button data-j="${j}" data-d="-1" aria-label="Fewer">&minus;</button><b>${who.length}</b><button data-j="${j}" data-d="1" aria-label="More">+</button></td></tr>`;
      }).join('');
    }
  }

  if (cam.dim > 0) { vctx.fillStyle = `rgba(16,14,24,${cam.dim * 0.55})`; vctx.fillRect(0, 0, innerWidth, innerHeight); }

  updateHud(cam);
  requestAnimationFrame(frame);
}

function pill(x, y, text) {
  vctx.font = 'italic 14px "EB Garamond", Georgia, serif';
  const w = vctx.measureText(text).width + 16;
  x = Math.min(innerWidth - w / 2 - 8, Math.max(w / 2 + 8, x));
  vctx.fillStyle = 'rgba(20,18,26,0.72)';
  vctx.beginPath(); vctx.roundRect(x - w / 2, y - 12, w, 21, 10); vctx.fill();
  vctx.fillStyle = '#f6ecd2';
  vctx.fillText(text, x, y + 3);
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

const gaugeAt = L => Math.min(1, Math.max(0, (Math.log(12) - Math.log(L)) / (Math.log(12) - Math.log(0.42))));
document.querySelectorAll('.gauge .mk').forEach(m => { m.style.left = (gaugeAt(+m.dataset.l) * 100) + '%'; });
const RULES = {
  Ashford: 'Own rule: market day every third day',
  Wheatley: 'Realm rule: surplus grain to Ashford',
  Greyhollow: 'Own rule: never fell the Grey Wood',
  Saltmere: 'Realm rule: surplus to Ashford',
};
const REEVES = {
  Ashford: { title: 'You', name: 'rule here', traits: 'in person', loyal: 1 },
  Wheatley: { title: 'Reeve', name: 'Godric', traits: 'content (fed, on the road)', loyal: 0.85, ledger: 'Reports 140 grain · holds 138' },
  Greyhollow: { title: 'Reeve', name: 'Aelwyn', traits: 'restless (short of food, cut off)', loyal: 0.45, ledger: 'Reports 60 iron · holds 41' },
  Saltmere: { title: 'Reeve', name: 'Brun', traits: 'idle (well fed, rarely checked)', loyal: 0.7, ledger: 'Reports all well · levy 9 days late' },
};
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
let lastHud = '';
function updateHud(cam) {
  const st = Math.round(cam.st);
  hud.cursor.style.left = (gaugeAt(cam.L) * 100).toFixed(2) + '%';
  const span = cam.L >= 6 ? 'a yard and a fire' : cam.L >= 2.6 ? 'a village' : cam.L >= 1.2 ? 'a parish' : cam.L >= 0.7 ? 'a shire' : 'a kingdom';
  if (hud.span.textContent !== span) hud.span.textContent = span;
  let html;
  if (st === 0) {
    const season = (cam.winter > 0.5 ? 'Winter' : SEASONS[2]) + (cam.night > 0.5 ? ', night' : '');
    const people = 7 + Math.round(cam.families * 3) + Math.floor(cam.vgrow * 12);
    html = `<b>${season}</b><span>People <i>${people}</i></span><span>Wood <i>${stock.wood}</i></span><span>Food <i>${stock.food}</i></span><span>Stone <i>${stock.stone}</i></span><span>Water <i>${stock.water}</i></span>`;
    hud.eye.textContent = 'Ashford, up close';
  } else if (st === 1) {
    const n = settlements.filter(s => cam.grow >= s.g + 0.02).length;
    const pop = settlements.reduce((a, s) => a + (cam.grow >= s.g ? Math.round(lerp(s.pop0 || 12, s.pop1, Math.min(1, (cam.grow - s.g) / (1 - s.g)))) : 0), 0);
    const r = roads.filter(r => cam.grow >= r.g1).length;
    html = `<b>The Manor</b><span>Settlements <i>${n}</i></span><span>Households <i>${Math.round(pop / 5)}</i></span><span>Roads <i>${r}</i></span>`;
    hud.eye.textContent = 'Ashford and its villages';
  } else {
    const km = Math.round(rails.reduce((a, r) => a + r.pts.length * Math.min(1, Math.max(0, (cam.rail - r.r0) / (r.r1 - r.r0))), 0) * 0.25);
    html = `<b>The Realm</b><span>Sworn villages <i>${sworn.filter(c => c.realm === 0).length}</i></span><span>Rivals <i>${REALMS.length - 1}</i></span><span>Railway <i>${km} km</i></span>`;
    hud.eye.textContent = REALMS[0].name;
  }
  if (html !== lastHud) { hud.panel.innerHTML = html; lastHud = html; }
}

{
  const v = villagers[0], c = hud.card;
  c.querySelector('.name').textContent = v.name;
  c.querySelector('.role').textContent = ROLE[v.job];
  c.querySelector('.traits').innerHTML = TRAITS[0].map(t => `<span>${t}</span>`).join('');
  const pc = c.querySelector('canvas'), pg = pc.getContext('2d');
  pg.imageSmoothingEnabled = false;
  pg.fillStyle = PAL.grass[3]; pg.fillRect(0, 0, pc.width, pc.height);
  pg.drawImage(S.villager[0][0][0], 0, 0, 5, 9, 12, 2, 40, 72);
}
hud.labour.addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (btn) assign(btn.dataset.j, +btn.dataset.d);
});
document.body.classList.add("ready");
window.READY = true;
requestAnimationFrame(frame);
})();
