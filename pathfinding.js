// ====================== PATHFINDING ======================
// A* over the tile grid. Walkers need a supporting surface (they climb walls and ceilings); fliers use any open tile.
// ---------- A* (binary heap, 8-way). Walkers need a supporting surface; fliers use any open tile.
const gScore = new Float32Array(W * H),
  seen = new Uint32Array(W * H),
  cl = new Uint32Array(W * H),
  parent = new Int32Array(W * H);
const heapI = new Int32Array(700000),
  heapF = new Float32Array(700000);
let hn = 0,
  stampN = 0;
function hpush(i, f) {
  let k = hn++;
  while (k > 0) {
    const p = (k - 1) >> 1;
    if (heapF[p] <= f) break;
    heapI[k] = heapI[p];
    heapF[k] = heapF[p];
    k = p;
  }
  heapI[k] = i;
  heapF[k] = f;
}
function hpop() {
  const r = heapI[0];
  hn--;
  if (hn > 0) {
    const i = heapI[hn],
      f = heapF[hn];
    let k = 0;
    for (;;) {
      let c = 2 * k + 1;
      if (c >= hn) break;
      if (c + 1 < hn && heapF[c + 1] < heapF[c]) c++;
      if (heapF[c] >= f) break;
      heapI[k] = heapI[c];
      heapF[k] = heapF[c];
      k = c;
    }
    heapI[k] = i;
    heapF[k] = f;
  }
  return r;
}
const DX = [1, -1, 0, 0, 1, 1, -1, -1],
  DY = [0, 0, 1, -1, 1, -1, 1, -1];
function passable(i, fly) {
  return tiles[i] === AIR && (fly || walk[i] === 1);
}
function astar(sx, sy, gx, gy, fly, goalFn, maxN) {
  maxN = maxN || 6000;
  if (!inb(sx, sy) || hn > 690000) return null;
  const s = sy * W + sx,
    st = ++stampN;
  hn = 0;
  gScore[s] = 0;
  seen[s] = st;
  parent[s] = -1;
  hpush(s, 0);
  const goalI = gy * W + gx;
  let n = 0;
  while (hn > 0) {
    const c = hpop();
    if (cl[c] === st) continue;
    cl[c] = st;
    if (goalFn ? goalFn(c) : c === goalI) {
      const p = [];
      let k = c;
      while (k !== s) {
        p.push(k);
        k = parent[k];
      }
      p.reverse();
      return p;
    }
    if (++n > maxN) return null;
    const cx = c % W,
      cy = (c / W) | 0;
    for (let k = 0; k < 8; k++) {
      const nx = cx + DX[k],
        ny = cy + DY[k];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx;
      if (cl[ni] === st) continue;
      if (tiles[ni] !== AIR || (!fly && !walk[ni])) continue;
      if (k >= 4 && (tiles[cy * W + nx] !== AIR || tiles[ny * W + cx] !== AIR))
        continue;
      let cost = k < 4 ? 1 : 1.4142;
      if (!fly && !(ny < H - 1 && SOLID[tiles[ni + W]])) cost += 0.45;
      const ng = gScore[c] + cost;
      if (seen[ni] !== st || ng < gScore[ni]) {
        seen[ni] = st;
        gScore[ni] = ng;
        parent[ni] = c;
        const dx = Math.abs(nx - gx),
          dy = Math.abs(ny - gy);
        hpush(ni, ng + dx + dy - 0.5858 * Math.min(dx, dy));
      }
    }
  }
  return null;
}
function nearPassable(x, y, fly, rmax) {
  x = Math.round(x - 0.5);
  y = Math.round(y - 0.5);
  rmax = rmax || 6;
  for (let r = 0; r <= rmax; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = x + dx,
          ny = y + dy;
        if (inb(nx, ny) && passable(ny * W + nx, fly)) return ny * W + nx;
      }
  return -1;
}
