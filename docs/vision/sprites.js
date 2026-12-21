// Pixel sprites drawn from the material ramps. Each sprite has an anchor at its foot.
function makeSprite(w, h, ax, ay, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const p = (x, y, col) => { if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); } };
  draw(p, g);
  c.ax = ax; c.ay = ay;
  return c;
}

function broadleafTree(size, seed, ramp) {
  const r = size, w = r * 2 + 3, h = r * 2 + 5;
  return makeSprite(w, h, Math.floor(w / 2), h - 1, p => {
    const cx = w / 2 - 0.5, cy = r + 0.5;
    for (let y = 0; y < r * 2 + 2; y++) for (let x = 0; x < w; x++) {
      const dx = x - cx, dy = (y - cy) * 1.1;
      const bump = (ihash(x, y, seed) - 0.5) * 1.4;
      const d = Math.hypot(dx, dy) + bump * 0.6;
      if (d > r + 0.4) continue;
      const lit = -(dx + dy) / r;
      let s = 3;
      if (lit > 0.45) s = 4; else if (lit < -0.55) s = 1; else if (lit < -0.05) s = 2;
      if (d > r - 0.6 && lit < 0) s = Math.max(0, s - 1);
      if (ihash(x, y, seed + 9) < 0.12) s = Math.min(5, s + 1);
      p(x, y, PAL[ramp][s]);
    }
    const tx = Math.floor(w / 2);
    for (let y = r * 2 + 1; y < h; y++) { p(tx, y, PAL.bark[2]); p(tx - 1, y, PAL.bark[3]); }
  });
}

function coniferTree(size, seed) {
  const w = size * 2 + 1, h = size * 3 + 3;
  return makeSprite(w, h, size, h - 1, p => {
    for (let y = 0; y < size * 3; y++) {
      const tier = (y % size) / size;
      const half = Math.floor((y / (size * 3)) * size + tier * 1.5);
      for (let x = -half; x <= half; x++) {
        let s = x < 0 ? 3 : x === 0 ? 3 : 1;
        if (x < -half + 2 && x < 0) s = 4;
        if (y % size === size - 1) s = Math.max(0, s - 1);
        if (ihash(x, y, seed) < 0.1) s = Math.min(5, s + 1);
        p(size + x, y, PAL.conifer[s]);
      }
    }
    for (let y = size * 3; y < h; y++) p(size, y, PAL.bark[2]);
  });
}

function treeShadow(size) {
  const w = size * 3 + 4, h = size + 2;
  return makeSprite(w, h, 2, Math.floor(h / 2), p => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x - w / 2) / (w / 2), dy = (y - h / 2) / (h / 2);
      if (dx * dx + dy * dy < 1) p(x, y, 'rgba(18,26,40,0.38)');
    }
  });
}

function cottage(seed, big) {
  const w = big ? 17 : 13, h = big ? 14 : 12;
  return makeSprite(w, h, Math.floor(w / 2), h - 1, p => {
    const roofH = big ? 7 : 6;
    for (let y = 0; y < roofH; y++) {
      const inset = Math.max(0, roofH - 1 - y - 3);
      for (let x = inset; x < w - inset; x++) {
        let s = x < w / 2 ? 4 : 2;
        if (y === roofH - 1) s = 1;
        else if (y === 0) s = 5;
        if (ihash(x, y, seed) < 0.15 && y > 0 && y < roofH - 1) s = Math.max(1, s - 1);
        p(x, y, PAL.thatch[s]);
      }
    }
    for (let y = roofH; y < h; y++) for (let x = 1; x < w - 1; x++) {
      let s = x < w * 0.62 ? 3 : 1;
      if (y === roofH) s = Math.max(0, s - 2);
      p(x, y, PAL.plaster[s]);
    }
    const dx = Math.floor(w * 0.3);
    for (let y = h - 4; y < h; y++) { p(dx, y, PAL.bark[1]); p(dx + 1, y, PAL.bark[2]); }
    p(Math.floor(w * 0.55), roofH + 2, PAL.water[0]);
    p(Math.floor(w * 0.55) + 1, roofH + 2, PAL.water[1]);
    for (let x = 1; x < w - 1; x++) p(x, h - 1, PAL.bark[1]);
    p(w - 4, 0, PAL.rock[2]); p(w - 4, 1, PAL.rock[3]);
  });
}

function hall() {
  const w = 22, h = 20;
  return makeSprite(w, h, 11, h - 1, p => {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 6; x++) p(x + 15, y + 2, PAL.rock[x < 3 ? 4 : 2]);
    for (let x = 15; x < 21; x += 2) p(x, 1, PAL.rock[3]);
    p(17, 0, '#b03a2e'); p(18, 0, '#b03a2e'); p(17, -1, PAL.bark[1]);
    for (let y = 4; y < 11; y++) {
      const inset = Math.max(0, 10 - y - 3);
      for (let x = inset; x < 16 - inset; x++) p(x, y, PAL.thatch[y === 10 ? 1 : x < 8 ? 4 : 2]);
    }
    for (let y = 11; y < h; y++) for (let x = 1; x < 21; x++) p(x, y, PAL.rock[x < 13 ? 4 : 2]);
    for (let x = 1; x < 21; x += 3) p(x, 11, PAL.rock[1]);
    for (let y = h - 5; y < h; y++) { p(7, y, PAL.bark[1]); p(8, y, PAL.bark[2]); p(9, y, PAL.bark[1]); }
    p(4, 14, PAL.water[0]); p(12, 14, PAL.water[0]); p(17, 14, PAL.water[0]);
  });
}

function granary() {
  const w = 12, h = 15;
  return makeSprite(w, h, 6, h - 1, p => {
    for (let y = 0; y < 6; y++) {
      const half = Math.min(6, y + 1);
      for (let x = 6 - half; x < 6 + half; x++) p(x, y, PAL.thatch[x < 6 ? 4 : 2]);
    }
    for (let y = 6; y < 12; y++) for (let x = 1; x < 11; x++) p(x, y, PAL.bark[x < 6 ? 4 : 3]);
    for (let x = 1; x < 11; x += 3) for (let y = 6; y < 12; y++) p(x, y, PAL.bark[2]);
    for (let y = 12; y < h; y++) { p(2, y, PAL.bark[1]); p(9, y, PAL.bark[1]); p(5, y, PAL.bark[1]); }
  });
}

function mapHouse(seed) {
  return makeSprite(5, 5, 2, 4, p => {
    for (let x = 0; x < 5; x++) { p(x, 1, PAL.thatch[x < 3 ? 4 : 2]); p(x, 2, PAL.thatch[1]); }
    for (let x = 1; x < 4; x++) p(x, 0, PAL.thatch[5]);
    for (let x = 0; x < 5; x++) { p(x, 3, PAL.plaster[x < 3 ? 3 : 1]); p(x, 4, PAL.plaster[x < 3 ? 2 : 1]); }
  });
}

function bush(seed, bare) {
  return makeSprite(7, 5, 3, 4, p => {
    for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) {
      const d = Math.hypot((x - 3) / 3.4, (y - 2.6) / 2.4);
      if (d > 1) continue;
      p(x, y, bare ? PAL.bark[x + y < 5 ? 3 : 2] : PAL.broadleaf[x + y < 5 ? 4 : 2]);
      if (!bare && ihash(x, y, seed) < 0.2) p(x, y, '#b8324a');
      if (bare && y < 2 && ihash(x, y, seed) < 0.6) p(x, y, PAL.snow[4]);
    }
  });
}

function stump() {
  return makeSprite(3, 2, 1, 1, p => { p(0, 0, PAL.bark[4]); p(1, 0, PAL.bark[5]); p(2, 0, PAL.bark[3]); p(0, 1, PAL.bark[2]); p(1, 1, PAL.bark[2]); p(2, 1, PAL.bark[1]); });
}

function logPile(n) {
  return makeSprite(9, 6, 4, 5, p => {
    const rows = [[0, 9], [1, 8], [2, 7]];
    let k = 0;
    for (let r = 0; r < 3; r++) for (let x = rows[r][0]; x < rows[r][1]; x += 2) {
      if (k++ >= n) return;
      const y = 4 - r * 2;
      p(x, y, PAL.bark[4]); p(x + 1, y, PAL.bark[3]); p(x, y + 1, PAL.bark[2]); p(x + 1, y + 1, PAL.bark[1]);
    }
  });
}

function basket(full) {
  return makeSprite(4, 4, 2, 3, p => {
    for (let x = 0; x < 4; x++) { p(x, 2, PAL.thatch[2]); p(x, 3, PAL.thatch[1]); p(x, 1, PAL.thatch[3]); }
    if (full) { p(1, 0, '#b8324a'); p(2, 0, '#c84a5a'); p(1, 1, '#8a2236'); p(2, 1, '#b8324a'); }
  });
}

const TUNICS = ['#9a4a3a', '#3f6a8a', '#7a7a3a', '#6a4a7a', '#a8783a', '#4a7a5a', '#8a5a4a'];
function villager(tunic, frame, carry) {
  return makeSprite(5, 9, 2, 8, p => {
    if (carry === 'log') { for (let x = 0; x < 5; x++) p(x, 0, PAL.bark[x < 2 ? 4 : 3]); }
    if (carry === 'berry') { p(1, 0, '#b8324a'); p(2, 0, '#c84a5a'); p(3, 0, '#8a2236'); }
    if (carry === 'water') { p(1, 0, PAL.rock[3]); p(2, 0, PAL.water[3]); p(3, 0, PAL.rock[2]); }
    if (carry === 'pack') { p(1, 0, PAL.thatch[3]); p(2, 0, PAL.thatch[4]); p(3, 0, PAL.thatch[2]); p(3, 1, PAL.thatch[1]); }
    if (carry === 'stone') { p(1, 0, PAL.rock[4]); p(2, 0, PAL.rock[5]); p(3, 0, PAL.rock[3]); }
    p(2, 1, '#4a3428'); p(1, 2, '#e2b48c'); p(2, 2, '#e8c09a'); p(3, 2, '#c8966e');
    for (let y = 3; y < 6; y++) { p(1, y, tunic); p(2, y, tunic); p(3, y, 'rgba(0,0,0,0.25)'); p(3, y, tunic); }
    p(3, 4, 'rgba(20,20,30,0.35)'); p(3, 5, 'rgba(20,20,30,0.35)');
    if (frame === 0) { p(1, 6, '#3a3030'); p(3, 6, '#3a3030'); p(1, 7, '#2a2228'); p(3, 7, '#2a2228'); }
    else { p(2, 6, '#3a3030'); p(2, 7, '#2a2228'); p(1, 7, '#2a2228'); }
  });
}

function fireSprite(t) {
  return makeSprite(7, 6, 3, 5, p => {
    p(1, 5, PAL.rock[2]); p(5, 5, PAL.rock[2]); p(2, 5, PAL.bark[2]); p(3, 5, PAL.bark[1]); p(4, 5, PAL.bark[2]);
    const f = Math.floor(t * 8) % 3;
    p(3, 4, PAL.ember[2]); p(2, 4, PAL.ember[1]); p(4, 4, PAL.ember[1]);
    p(3, 3, PAL.ember[f === 0 ? 4 : 3]); p(2 + (f === 1 ? 0 : 2), 3, PAL.ember[3]);
    p(3, 2 - (f === 2 ? 1 : 0), PAL.ember[5]);
  });
}

function townIcon(capital, color) {
  return makeSprite(11, 11, 5, 9, p => {
    for (let y = 4; y < 10; y++) for (let x = 1; x < 10; x++) p(x, y, PAL.rock[x < 6 ? 4 : 2]);
    for (let x = 1; x < 10; x += 2) p(x, 3, PAL.rock[3]);
    for (let y = 1; y < 10; y++) { p(4, y, PAL.rock[4]); p(5, y, PAL.rock[3]); p(6, y, PAL.rock[2]); }
    p(5, 8, PAL.bark[1]); p(5, 9, PAL.bark[1]);
    for (let x = 0; x < 11; x++) p(x, 10, 'rgba(18,26,40,0.5)');
    if (capital) { p(5, 0, PAL.bark[1]); p(6, 0, color); p(7, 0, color); p(6, 1, color); }
    else { p(4, 0, '#a8483a'); p(5, 0, '#c8584a'); }
  });
}


// A cottage in four stages of building: pegs and frame, walls, half-thatched, done.
function cottageStage(stage) {
  const w = 17, h = 14, roofH = 7;
  return makeSprite(w, h, 8, h - 1, p => {
    const post = (x, y0) => { for (let y = y0; y < h; y++) p(x, y, PAL.bark[x < 8 ? 3 : 2]); };
    if (stage === 0) {
      for (const x of [1, w - 2]) { p(x, h - 1, PAL.bark[3]); p(x, h - 2, PAL.bark[4]); }
      for (let x = 1; x < w - 1; x++) if (x % 2) p(x, h - 1, 'rgba(240,230,200,0.8)');
      return;
    }
    if (stage >= 2) for (let y = roofH; y < h; y++) for (let x = 1; x < w - 1; x++) {
      if (stage === 2 && y < roofH + 2 && x > 9) continue;
      p(x, y, PAL.plaster[x < w * 0.62 ? 3 : 1]);
    }
    for (const x of [1, 5, 11, w - 2]) post(x, roofH);
    for (let x = 1; x < w - 1; x++) p(x, roofH, PAL.bark[3]);
    for (let y = 0; y < roofH; y++) {
      const inset = Math.max(0, roofH - 1 - y - 3);
      for (let x = inset; x < w - inset; x++) {
        const rafter = x % 4 === 1 || y === roofH - 1 || y === 0;
        if (stage === 3 && x < w * 0.55) { p(x, y, PAL.thatch[x < w / 2 ? 4 : 2]); continue; }
        if (rafter) p(x, y, PAL.bark[y === roofH - 1 ? 2 : 4]);
      }
    }
    if (stage >= 2) { for (let y = h - 4; y < h; y++) { p(5, y, PAL.bark[1]); p(6, y, PAL.bark[2]); } }
  });
}

function boulder(seed, big) {
  const w = big ? 9 : 6, h = big ? 6 : 4;
  return makeSprite(w, h, Math.floor(w / 2), h - 1, p => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot((x - w / 2 + 0.5) / (w / 2), (y - h + 1) / h * 1.05);
      if (d > 1) continue;
      const lit = -(x - w / 2) / w - (y - h / 2) / h;
      let s = lit > 0.25 ? 5 : lit > -0.05 ? 4 : lit > -0.35 ? 3 : 2;
      if (ihash(x, y, seed) < 0.15) s = Math.max(1, s - 1);
      p(x, y, PAL.rock[s]);
    }
  });
}

function sheep(frame) {
  return makeSprite(6, 5, 3, 4, p => {
    for (let x = 1; x < 5; x++) { p(x, 1, PAL.plaster[5]); p(x, 2, PAL.plaster[x < 3 ? 4 : 3]); }
    p(2, 0, PAL.plaster[5]); p(3, 0, PAL.plaster[4]);
    p(5, 1, '#3a3030'); p(5, 2, '#2a2228');
    if (frame) { p(1, 3, '#2a2228'); p(4, 3, '#2a2228'); } else { p(2, 3, '#2a2228'); p(3, 3, '#2a2228'); }
  });
}

function fencePost() {
  return makeSprite(1, 3, 0, 2, p => { p(0, 0, PAL.bark[4]); p(0, 1, PAL.bark[3]); p(0, 2, PAL.bark[2]); });
}

function markFlag(col) {
  return makeSprite(4, 6, 0, 5, p => {
    for (let y = 0; y < 6; y++) p(0, y, PAL.bark[1]);
    for (let y = 0; y < 3; y++) for (let x = 1; x < 4 - (y === 1 ? 0 : 1); x++) p(x, y, col);
  });
}

function selectRing() {
  return makeSprite(11, 5, 5, 2, p => {
    for (let y = 0; y < 5; y++) for (let x = 0; x < 11; x++) {
      const d = Math.hypot((x - 5) / 5.4, (y - 2) / 2.4);
      if (d > 0.8 && d <= 1.05) p(x, y, '#f6e4a0');
    }
  });
}

function well() {
  return makeSprite(9, 11, 4, 10, p => {
    for (let x = 0; x < 9; x++) p(x, 1, PAL.thatch[x < 4 ? 4 : 2]);
    for (let x = 1; x < 8; x++) p(x, 0, PAL.thatch[5]);
    for (let x = 0; x < 9; x++) p(x, 2, PAL.thatch[1]);
    for (let y = 3; y < 7; y++) { p(1, y, PAL.bark[3]); p(7, y, PAL.bark[2]); }
    p(4, 3, PAL.bark[1]); p(4, 4, PAL.rock[3]); p(3, 5, PAL.rock[3]); p(4, 5, PAL.water[1]);
    for (let y = 7; y < 11; y++) for (let x = 0; x < 9; x++) p(x, y, PAL.rock[(x + y) % 3 === 0 ? 2 : x < 5 ? 4 : 3]);
    for (let x = 1; x < 8; x++) p(x, 7, PAL.water[0]);
  });
}

function workshop() {
  return makeSprite(18, 12, 9, 11, p => {
    for (let y = 0; y < 4; y++) for (let x = y; x < 18; x++) p(x, y, PAL.thatch[y === 3 ? 1 : x < 9 ? 4 : 2]);
    for (let y = 4; y < 12; y++) { p(3, y, PAL.bark[3]); p(16, y, PAL.bark[2]); }
    for (let y = 4; y < 12; y++) for (let x = 12; x < 16; x++) p(x, y, PAL.bark[(x + y) % 2 ? 4 : 3]);
    for (let x = 5; x < 11; x++) p(x, 8, PAL.bark[5]);
    p(5, 9, PAL.bark[2]); p(5, 10, PAL.bark[2]); p(10, 9, PAL.bark[2]); p(10, 10, PAL.bark[2]);
    for (let x = 6; x < 10; x++) p(x, 7, PAL.bark[4]);
    for (let x = 0; x < 18; x++) p(x, 11, PAL.soil[2]);
  });
}

function rack() {
  return makeSprite(11, 8, 5, 7, p => {
    for (let y = 0; y < 8; y++) { p(0, y, PAL.bark[3]); p(10, y, PAL.bark[2]); }
    for (let x = 0; x < 11; x++) p(x, 0, PAL.bark[4]);
    for (const x of [2, 4, 6, 8]) { p(x, 1, PAL.soil[x % 4 ? 4 : 3]); p(x, 2, PAL.soil[x % 4 ? 3 : 2]); p(x, 3, PAL.water[x % 4 ? 3 : 4]); }
  });
}

function smithy(t) {
  return makeSprite(16, 13, 8, 12, p => {
    for (let y = 0; y < 5; y++) { const inset = Math.max(0, 2 - y); for (let x = inset; x < 16 - inset; x++) p(x, y, PAL.thatch[y === 4 ? 1 : x < 8 ? 4 : 2]); }
    p(12, 0, PAL.rock[2]); p(12, -1, PAL.rock[3]);
    for (let y = 5; y < 13; y++) for (let x = 1; x < 15; x++) p(x, y, PAL.rock[(x * 3 + y) % 5 === 0 ? 2 : x < 9 ? 4 : 3]);
    for (let y = 7; y < 13; y++) for (let x = 3; x < 9; x++) p(x, y, '#1a1418');
    const glow = t ? 4 : 3;
    p(4, 10, PAL.ember[glow]); p(5, 10, PAL.ember[glow + 1]); p(4, 11, PAL.ember[2]); p(5, 11, PAL.ember[3]); p(6, 11, PAL.ember[1]);
    p(7, 11, PAL.rock[1]); p(8, 10, PAL.rock[2]); p(7, 10, PAL.rock[2]);
  });
}

function child(tunic, frame) {
  return makeSprite(3, 6, 1, 5, p => {
    p(1, 0, '#4a3428'); p(0, 1, '#e2b48c'); p(1, 1, '#e8c09a'); p(2, 1, '#c8966e');
    for (let y = 2; y < 4; y++) for (let x = 0; x < 3; x++) p(x, y, tunic);
    if (frame) { p(0, 4, '#3a3030'); p(2, 5, '#2a2228'); } else { p(0, 5, '#2a2228'); p(2, 4, '#3a3030'); p(2, 5, '#2a2228'); }
  });
}

function buildSprites() {
  const S = {};
  S.broad = [];
  for (let i = 0; i < 6; i++) S.broad.push(broadleafTree(3 + (i % 3), 100 + i, i === 5 ? 'autumn' : 'broadleaf'));
  S.conifer = [];
  for (let i = 0; i < 4; i++) S.conifer.push(coniferTree(3 + (i % 2), 200 + i));
  S.shadow = [3, 4, 5, 6].map(treeShadow);
  S.cottage = [cottage(1), cottage(2), cottage(3, true)];
  S.hall = hall();
  S.granary = granary();
  S.mapHouse = mapHouse(1);
  S.bush = [bush(1), bush(2), bush(3)];
  S.bushBare = [bush(1, true), bush(2, true), bush(3, true)];
  S.stump = stump();
  S.logs = [];
  for (let n = 0; n <= 12; n++) S.logs.push(logPile(n));
  S.basket = [basket(false), basket(true)];
  S.villager = TUNICS.map(t => ['', 'log', 'berry', 'water', 'stone', 'pack'].map(c => [villager(t, 0, c), villager(t, 1, c)]));
  S.fire = [0, 0.13, 0.26].map(fireSprite);
  S.stage = [0, 1, 2, 3].map(cottageStage);
  S.boulder = [boulder(1, true), boulder(2, false), boulder(3, true), boulder(4, false)];
  S.sheep = [sheep(0), sheep(1)];
  S.post = fencePost();
  S.flagAxe = markFlag('#e0603a');
  S.flagPick = markFlag('#e8c048');
  S.ring = selectRing();
  S.well = well();
  S.workshop = workshop();
  S.rack = rack();
  S.smithy = [smithy(0), smithy(1)];
  S.child = TUNICS.map(t => [child(t, 0), child(t, 1)]);
  return S;
}
