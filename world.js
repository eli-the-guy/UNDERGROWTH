// ====================== WORLD ======================
// Tile data, procedural world generation (terrain, caves, water, trees, food), terrain drawing.
"use strict";
const W = 600,
  H = 190,
  T = 8;
const AIR = 0,
  DIRT = 1,
  STONE = 2,
  SAND = 3,
  CLAY = 4,
  WATER = 5,
  WOOD = 6,
  LEAF = 7,
  BED = 8,
  ROOT = 9;
const SOLID = new Uint8Array(10);
[1, 2, 3, 4, 6, 7, 8, 9].forEach((t) => (SOLID[t] = 1));
const DIGSEC = { 1: 1.1, 3: 0.6, 4: 2.6, 9: 3.2 };
const tiles = new Uint8Array(W * H),
  dug = new Uint8Array(W * H),
  room = new Uint8Array(W * H),
  built = new Uint8Array(W * H),
  desig = new Uint8Array(W * H),
  own = new Uint8Array(W * H),
  resv = new Int32Array(W * H),
  walk = new Uint8Array(W * H),
  foodPh = new Float32Array(W * H),
  occ = new Uint8Array(W * H),
  badUntil = new Float32Array(W * H);
let surf = new Int16Array(W),
  surf0 = new Int16Array(W);
const idx = (x, y) => y * W + x,
  inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ROOMS = {
  1: { n: "Nursery", c: "#e8c76a" },
  2: { n: "Pantry", c: "#86b85a" },
  3: { n: "Barracks", c: "#d0674f" },
  4: { n: "Queen chamber", c: "#b98ae0" },
};
const decor = [],
  sources = [],
  sourceAt = new Map(),
  parts = [];
let nest = { x: 120, y: 44 };

function mk(seed) {
  let s = seed >>> 0;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x, y, sd) {
  let h =
    Math.imul(x | 0, 374761393) +
    Math.imul(y | 0, 668265263) +
    Math.imul(sd | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, sd) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    xf = x - xi,
    yf = y - yi,
    u = xf * xf * (3 - 2 * xf),
    v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, sd),
    b = hash2(xi + 1, yi, sd),
    c = hash2(xi, yi + 1, sd),
    d = hash2(xi + 1, yi + 1, sd);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, sd, o) {
  o = o || 3;
  let s = 0,
    a = 0.5,
    f = 1,
    n = 0;
  for (let i = 0; i < o; i++) {
    s += a * vnoise(x * f, y * f, sd + i * 17);
    n += a;
    a *= 0.5;
    f *= 2;
  }
  return s / n;
}

// ---- terrain canvas (one texture, tiles repainted when they change)
const cv = document.getElementById("game"),
  ctx = cv.getContext("2d");
const terr = document.createElement("canvas");
terr.width = W * T;
terr.height = H * T;
const tctx = terr.getContext("2d");
const BASE = {
  1: [121, 84, 56],
  2: [112, 112, 122],
  3: [204, 178, 112],
  4: [172, 100, 68],
  6: [104, 72, 44],
  7: [70, 124, 48],
  8: [44, 36, 50],
  9: [88, 60, 38],
};
const sh = (c, k) =>
  `rgb(${(c[0] * k) | 0},${(c[1] * k) | 0},${(c[2] * k) | 0})`;
function solidAt(x, y) {
  if (x < 0 || x >= W) return true;
  return y >= 0 && y < H && SOLID[tiles[y * W + x]] === 1;
}
function calcWalk(x, y) {
  if (!inb(x, y)) return;
  const i = y * W + x;
  if (tiles[i] !== AIR) {
    walk[i] = 0;
    return;
  }
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++)
      if ((dx || dy) && solidAt(x + dx, y + dy)) {
        walk[i] = 1;
        return;
      }
  walk[i] = 0;
}
function drawTile(x, y) {
  if (!inb(x, y)) return;
  const i = y * W + x,
    t = tiles[i],
    px = x * T,
    py = y * T;
  tctx.clearRect(px, py, T, T);
  const dep = clamp((y - surf0[x]) / 90, 0, 1);
  if (t === AIR) {
    if (dug[i]) {
      const k = 1 - dep * 0.5;
      tctx.fillStyle = `rgb(${(46 * k) | 0},${(33 * k) | 0},${(24 * k) | 0})`;
      tctx.fillRect(px, py, T, T);
      const h = hash2(x, y, 3);
      if (h > 0.72) {
        tctx.fillStyle = "rgba(255,220,170,.06)";
        tctx.fillRect(
          px + (((h * 50) | 0) % 6),
          py + (((h * 97) | 0) % 6),
          2,
          1,
        );
      }
    }
    return;
  }
  if (t === WATER) {
    tctx.fillStyle = "rgba(58,128,190,.74)";
    tctx.fillRect(px, py, T, T);
    if (y > 0 && tiles[i - W] !== WATER) {
      tctx.fillStyle = "rgba(200,235,255,.7)";
      tctx.fillRect(px, py, T, 1);
    }
    return;
  }
  const b = BASE[t],
    h = hash2(x, y, 11),
    k = (0.88 + h * 0.24) * (1 - dep * 0.5);
  tctx.fillStyle = sh(b, k);
  tctx.fillRect(px, py, T, T);
  const h2 = hash2(x, y, 23);
  tctx.fillStyle = sh(b, k * (h2 > 0.5 ? 1.2 : 0.78));
  tctx.fillRect(px + (((h2 * 977) | 0) % 6), py + (((h2 * 313) | 0) % 6), 2, 2);
  if (h2 > 0.8)
    tctx.fillRect(
      px + (((h2 * 131) | 0) % 7),
      py + (((h2 * 71) | 0) % 7),
      1,
      1,
    );
  if (t === STONE && h > 0.6) {
    tctx.fillStyle = sh(b, k * 0.62);
    tctx.fillRect(px + 1, py + (((h * 40) | 0) % 6) + 1, 5, 1);
  }
  if (t === WOOD) {
    tctx.fillStyle = sh(b, k * 0.72);
    tctx.fillRect(px + 2, py, 1, T);
    tctx.fillRect(px + 5, py, 1, T);
  }
  if (t === LEAF) {
    tctx.fillStyle = sh([120, 180, 70], k);
    tctx.fillRect(px + (((h * 997) | 0) % 6), py + (((h * 313) | 0) % 6), 2, 2);
  }
  if (t === BED) {
    tctx.fillStyle = "rgba(255,255,255,.05)";
    tctx.fillRect(px, py, T, 1);
  }
  const nb = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  for (let d = 0; d < 4; d++) {
    const nx = x + nb[d][0],
      ny = y + nb[d][1];
    if (!inb(nx, ny)) continue;
    const ni = ny * W + nx;
    if (tiles[ni] !== AIR) continue;
    if (d === 0 && !dug[ni] && (t === DIRT || t === CLAY)) {
      tctx.fillStyle = sh([88, 150, 50], 0.85 + h * 0.3);
      tctx.fillRect(px, py, T, 3);
      tctx.fillStyle = sh([132, 190, 70], 0.9);
      tctx.fillRect(px + (((h * 977) | 0) % 7), py, 1, 1);
    } else {
      tctx.fillStyle = dug[ni] ? "rgba(0,0,0,.34)" : "rgba(0,0,0,.18)";
      if (d === 0) tctx.fillRect(px, py, T, 1);
      else if (d === 1) tctx.fillRect(px + T - 1, py, 1, T);
      else if (d === 2) tctx.fillRect(px, py + T - 1, T, 1);
      else tctx.fillRect(px, py, 1, T);
    }
  }
}
function setTile(x, y, t) {
  if (!inb(x, y)) return;
  const i = y * W + x;
  tiles[i] = t;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      calcWalk(x + dx, y + dy);
      if (Math.abs(dx) + Math.abs(dy) < 2) drawTile(x + dx, y + dy);
    }
}
// ---- background rule for dug-out tiles
// A freshly dug tile with 3 or fewer solid neighbours (diagonals included) becomes sky background and stays sky.
// Otherwise it is colony (dark tunnel) and only turns to sky when 2 or more sky tiles touch it.
// Room tiles are always colony. dug: 0 = sky, 1 = colony tunnel, 2 = natural cave (never changes).
function skyNeighbors(x, y) {
  let n = 0;
  for (let k = 0; k < 8; k++) {
    const nx = x + DX[k],
      ny = y + DY[k];
    if (ny < 0) {
      n++;
      continue;
    }
    if (nx < 0 || nx >= W || ny >= H) continue;
    const i = ny * W + nx;
    if (tiles[i] === AIR && dug[i] === 0) n++;
  }
  return n;
}
function solidCount(x, y) {
  let n = 0;
  for (let k = 0; k < 8; k++) if (solidAt(x + DX[k], y + DY[k])) n++;
  return n;
}
function setBg(x, y, v) {
  dug[y * W + x] = v;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) drawTile(x + dx, y + dy);
}
function bgEval(x, y) {
  const i = y * W + x;
  if (tiles[i] !== AIR || dug[i] !== 1 || room[i]) return false;
  if (solidCount(x, y) > 3 && skyNeighbors(x, y) < 2) return false;
  setBg(x, y, 0);
  return true;
}
// Call after a tile is dug: re-checks that tile and everything touching it, and spreads sky outward.
function bgAfterDig(x, y) {
  const q = [[x, y]];
  for (let k = 0; k < 8; k++)
    if (inb(x + DX[k], y + DY[k])) q.push([x + DX[k], y + DY[k]]);
  while (q.length) {
    const [cx, cy] = q.pop();
    if (bgEval(cx, cy))
      for (let k = 0; k < 8; k++) {
        const nx = cx + DX[k],
          ny = cy + DY[k];
        if (inb(nx, ny)) q.push([nx, ny]);
      }
  }
}
function fullRedraw() {
  tctx.clearRect(0, 0, terr.width, terr.height);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      calcWalk(x, y);
    }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawTile(x, y);
}
function topSolid(x) {
  for (let y = 0; y < H; y++) if (tiles[y * W + x] !== AIR) return y;
  return H;
}

function addSource(x, y, kind, amt, regen) {
  const i = y * W + x;
  if (sourceAt.has(i)) return null;
  const s = { x, y, kind, amt, max: amt, regen: regen || 0, rt: 0 };
  sources.push(s);
  sourceAt.set(i, s);
  return s;
}

function genWorld(seed) {
  const rnd = mk(seed),
    sd = ((seed * 2654435761) >>> 0) % 65521;
  tiles.fill(0);
  dug.fill(0);
  room.fill(0);
  built.fill(0);
  desig.fill(0);
  own.fill(0);
  resv.fill(0);
  foodPh.fill(0);
  badUntil.fill(0);
  decor.length = 0;
  sources.length = 0;
  sourceAt.clear();
  const sx = Math.floor(W / 2) + Math.floor((rnd() - 0.5) * 24);
  for (let x = 0; x < W; x++)
    surf[x] = clamp(
      Math.round(
        52 +
          (fbm(x / 90, 0.5, sd, 4) - 0.5) * 40 +
          (fbm(x / 190, 7.5, sd + 11, 3) - 0.5) * 30 +
          (fbm(x / 14, 2.5, sd + 3, 2) - 0.5) * 5,
      ),
      30,
      82,
    );
  const base = surf[sx];
  for (let x = sx - 16; x <= sx + 16; x++) {
    const k = clamp((Math.abs(x - sx) - 6) / 10, 0, 1);
    surf[x] = Math.round(base * (1 - k) + surf[x] * k);
  }
  // ponds
  const pondCols = [],
    pondWL = new Map(),
    pondX = [];
  for (let p = 0, np = Math.max(1, Math.round(W / 150)); p < np; p++) {
    let pcx,
      tr = 0;
    do {
      pcx = 20 + Math.floor(rnd() * (W - 40));
      tr++;
    } while (
      (Math.abs(pcx - sx) < 44 || pondX.some((q) => Math.abs(q - pcx) < 60)) &&
      tr < 80
    );
    pondX.push(pcx);
    const pw = 10 + Math.floor(rnd() * 5);
    let wl = 1e9;
    for (let x = pcx - pw - 3; x <= pcx + pw + 3; x++)
      wl = Math.min(wl, surf[x]);
    for (let x = pcx - pw; x <= pcx + pw; x++) {
      const dep = Math.round(7 * Math.cos((((x - pcx) / pw) * Math.PI) / 2));
      surf[x] = Math.max(surf[x], wl) + dep;
      pondCols.push(x);
      pondWL.set(x, wl);
    }
  }
  surf0.set(surf);
  const avg = surf.reduce((a, b) => a + b, 0) / W,
    wtab = Math.round(avg + 64);
  for (let x = 0; x < W; x++)
    for (let y = surf[x]; y < H; y++) {
      const d = y - surf[x];
      let t = DIRT;
      if (y >= H - 3) t = BED;
      else {
        const st = fbm(x / 20, y / 18, sd + 30, 3),
          stT = 0.73 - Math.min(0.14, d / 260) - (d > 60 ? 0.03 : 0);
        if (d > 7 && st > stT) t = STONE;
        else if (d < 36 && fbm(x / 11, y / 9, sd + 9, 2) > 0.68) t = SAND;
        else if (d > 4 && fbm(x / 9, y / 7, sd + 3, 2) > 0.71) t = CLAY;
      }
      tiles[y * W + x] = t;
    }
  // natural caves, some flooded
  for (let x = 0; x < W; x++)
    for (let y = surf[x] + 10; y < H - 5; y++) {
      if (Math.abs(x - sx) < 18 && y - surf[x] < 34) continue;
      if (fbm(x / 13, y / 9, sd + 50, 3) > 0.67) {
        const i = y * W + x;
        tiles[i] = y >= wtab ? WATER : AIR;
        dug[i] = 2;
      }
    }
  for (const x of pondCols) {
    const wl = pondWL.get(x);
    for (let y = wl; y < surf[x]; y++) tiles[y * W + x] = WATER;
  }
  for (const x of pondCols) {
    const wl = pondWL.get(x);
    tiles[wl * W + x] = WOOD;
  } // log bridge so walkers can cross ponds
  // ---- surface features
  const free = (x, w) => {
    for (let k = -w; k <= w; k++) {
      if (x + k < 2 || x + k >= W - 2) return false;
      if (Math.abs(x + k - sx) < 12) return false;
      if (tiles[(surf[x + k] - 1) * W + x + k] !== AIR) return false;
      if (pondCols.includes(x + k)) return false;
    }
    return true;
  };
  let tries = 0,
    trees = 0;
  while (trees < Math.round(W / 30) && tries++ < 2000) {
    const x = 6 + Math.floor(rnd() * (W - 12));
    if (!free(x, 5)) continue;
    if (
      Math.abs(surf[x] - surf[x + 1]) > 0 ||
      Math.abs(surf[x] - surf[x - 1]) > 1
    )
      continue;
    const g = surf[x],
      hgt = 9 + Math.floor(rnd() * 8);
    for (let h = 1; h <= hgt; h++) {
      setRaw(x, g - h, WOOD);
      setRaw(x + 1, g - h, WOOD);
    }
    for (let k = 0; k < 3; k++) {
      setRaw(x - 1, g + k, ROOT);
      setRaw(x + 2, g + k, ROOT);
      setRaw(x - 2 - (k > 0 ? 1 : 0), g + 1 + k, ROOT);
      setRaw(x + 3 + (k > 0 ? 1 : 0), g + 1 + k, ROOT);
      setRaw(x, g + k, ROOT);
      setRaw(x + 1, g + k, ROOT);
    }
    const cy = g - hgt - 2,
      rx = 5 + rnd() * 3,
      ry = 3.5 + rnd() * 2;
    for (let yy = -6; yy <= 6; yy++)
      for (let xx = -9; xx <= 9; xx++) {
        const q =
          (xx * xx) / (rx * rx) +
          (yy * yy) / (ry * ry) +
          (hash2(x + xx, cy + yy, 5) - 0.5) * 0.5;
        if (q < 1) setRaw(x + xx, cy + yy, LEAF, true);
      }
    for (let n = 0; n < 2; n++) {
      const side = n ? x + 2 : x - 1,
        y = g - 3 - Math.floor(rnd() * (hgt - 4));
      addSource(side, y, "fruit", 12, 0.04);
    }
    trees++;
  }
  for (let n = 0; n < Math.round(W / 20); n++) {
    const x = 4 + Math.floor(rnd() * (W - 8));
    if (!free(x, 3)) continue;
    const g = surf[x];
    for (let yy = -2; yy <= 0; yy++)
      for (let xx = -3; xx <= 3; xx++) {
        if (
          (xx * xx) / 9 + (yy * yy) / 3 + (hash2(x + xx, yy, 9) - 0.5) * 0.6 <
          1
        )
          setRaw(x + xx, g - 1 + yy, LEAF, true);
      }
    addSource(x + 4, surf[x + 4] - 1, "berry", 9, 0.05);
  }
  for (let n = 0; n < Math.round(W / 28); n++) {
    const x = 4 + Math.floor(rnd() * (W - 8));
    if (!free(x, 3)) continue;
    const g = surf[x];
    for (let yy = 0; yy < 2; yy++)
      for (let xx = -1; xx <= 2; xx++) setRaw(x + xx, g - 1 - yy, STONE);
  }
  for (let n = 0; n < Math.round(W / 80); n++) {
    const x = 6 + Math.floor(rnd() * (W - 16));
    if (!free(x, 5)) continue;
    const g = surf[x];
    for (let xx = 0; xx < 8; xx++)
      for (let yy = 0; yy < 2; yy++)
        if (surf[x + xx] >= g - 1 && surf[x + xx] <= g + 1)
          setRaw(x + xx, surf[x + xx] - 1 - yy, WOOD);
  }
  for (let x = 2; x < W - 2; x++) {
    const y = surf[x] - 1;
    if (tiles[y * W + x] !== AIR) continue;
    const r = rnd();
    if (r < 0.3)
      decor.push({ k: "tuft", x, y, c: Math.floor(rnd() * 3), ph: rnd() * 6 });
    else if (r < 0.37 && !pondCols.includes(x)) {
      decor.push({
        k: "flower",
        x,
        y,
        c: Math.floor(rnd() * 5),
        ph: rnd() * 6,
      });
      addSource(x, y, "flower", 5, 0.12);
    }
  }
  for (let n = 0; n < Math.round(W / 30); n++) {
    const x = 4 + Math.floor(rnd() * (W - 8));
    const y = surf[x] - 1;
    if (tiles[y * W + x] === AIR) addSource(x, y, "crumb", 8, 0);
  }
  // cave mushrooms
  for (let x = 2; x < W - 2; x++)
    for (let y = surf[x] + 10; y < H - 6; y++) {
      const i = y * W + x;
      if (
        tiles[i] === AIR &&
        dug[i] &&
        SOLID[tiles[i + W]] &&
        hash2(x, y, 41) > 0.93
      ) {
        decor.push({
          k: "mush",
          x,
          y,
          c: Math.floor(hash2(x, y, 5) * 3),
          ph: 0,
        });
        addSource(x, y, "mushroom", 7, 0.015);
      }
    }
  // ---- your starter nest
  const gy = surf[sx];
  nest = carveNest(sx, gy, 0);
  C.nest = nest;
  fullRedraw();
  for (let y = gy; y <= gy + 8; y++) bgAfterDig(sx, y);
  return { sx, gy };
}
// Carves a ready-made nest (entrance shaft, queen chamber, nursery, pantry) owned by colony id. Returns the surface entrance tile.
function carveNest(sx, gy, id) {
  for (let x = sx - 12; x <= sx + 12; x++)
    for (let y = gy + 1; y <= gy + 16; y++) {
      const i = y * W + x;
      if (
        tiles[i] === STONE ||
        tiles[i] === WATER ||
        (tiles[i] === AIR && dug[i] === 2)
      ) {
        tiles[i] = DIRT;
        dug[i] = 0;
      }
    }
  const carve = (x, y, r) => {
    const i = y * W + x;
    tiles[i] = AIR;
    dug[i] = 1;
    own[i] = id;
    if (r) {
      room[i] = r;
      built[i] = 1;
    }
  };
  for (let y = gy; y <= gy + 8; y++) carve(sx, y, 0);
  for (let x = sx - 3; x <= sx + 3; x++)
    for (let y = gy + 9; y <= gy + 10; y++) carve(x, y, 4);
  for (let x = sx + 4; x <= sx + 8; x++)
    for (let y = gy + 9; y <= gy + 10; y++) carve(x, y, 1);
  for (let x = sx - 7; x <= sx - 4; x++)
    for (let y = gy + 9; y <= gy + 10; y++) carve(x, y, 2);
  return { x: sx, y: gy - 1 };
}
// Redraws a rectangle of tiles after they were changed outside the normal setTile path.
function refreshArea(x0, y0, x1, y1) {
  x0 = clamp(x0, 0, W - 1);
  x1 = clamp(x1, 0, W - 1);
  y0 = clamp(y0, 0, H - 1);
  y1 = clamp(y1, 0, H - 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) calcWalk(x, y);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) drawTile(x, y);
}
function setRaw(x, y, t, onlyAir) {
  if (!inb(x, y)) return;
  const i = y * W + x;
  if (onlyAir && tiles[i] !== AIR) return;
  if (t === ROOT && tiles[i] === AIR) return;
  tiles[i] = t;
}
