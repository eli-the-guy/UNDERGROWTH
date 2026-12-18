// ====================== COLONY ======================
// Room bookkeeping, role ratios, brood life cycle, queen, food use and pheromone decay. Works for every colony, yours or a rival's.
function recount() {
  for (const K of colonies) {
    for (let r = 1; r <= 4; r++) K.rt[r].length = 0;
    K.jobs = 0;
    K.n = 0;
  }
  for (let i = 0; i < W * H; i++) {
    const r = room[i],
      d = desig[i];
    if (!r && !d) continue;
    const K = colonies[own[i]];
    if (!K) continue;
    if (r && tiles[i] === AIR && built[i]) K.rt[r].push(i);
    if (d || (r && !built[i] && tiles[i] === AIR)) K.jobs++;
  }
  for (const a of ants) C.n++;
  for (const e of enemies) if (e.col) e.col.n++;
  for (const K of colonies) {
    K.cap = 40 + 25 * K.rt[2].length;
    K.bedCap = K.rt[1].length;
    K.bedUsed = K.brood.length;
  }
}
function unitsOf(K) {
  return K.team === 0 ? ants : enemies.filter((e) => e.col === K);
}
function roleCounts(K) {
  K = K || C;
  const o = { worker: 0, forager: 0, soldier: 0 };
  for (const a of unitsOf(K))
    if (a.role !== "queen" && !a.dead && o[a.role] !== undefined) o[a.role]++;
  return o;
}
function pickRole(K) {
  const rc = roleCounts(K),
    tot = rc.worker + rc.forager + rc.soldier + 1,
    r = K.ratio,
    sum = r.w + r.f + r.s || 1;
  const def = {
    worker: r.w / sum - rc.worker / tot,
    forager: r.f / sum - rc.forager / tot,
    soldier: r.s / sum - rc.soldier / tot,
  };
  return Object.keys(def).sort((a, b) => def[b] - def[a])[0];
}
function randRoomTile(K, r) {
  const L = K.rt[r];
  return L.length ? L[Math.floor(Math.random() * L.length)] : -1;
}
function nearestRoomTile(K, r, x, y) {
  const L = K.rt[r];
  let b = -1,
    bd = 1e9;
  for (let k = 0; k < L.length; k++) {
    const i = L[k],
      d = Math.abs((i % W) - x) + Math.abs(((i / W) | 0) - y);
    if (d < bd) {
      bd = d;
      b = i;
    }
  }
  return b;
}

function colonyUpdate(K, dt) {
  for (let k = K.brood.length - 1; k >= 0; k--) {
    const b = K.brood[k];
    b.t += dt * (b.tend > 0 ? 1.35 : 1);
    b.tend -= dt;
    if (b.stage === 0 && b.t > 8) {
      b.stage = 1;
      b.t = 0;
    } else if (b.stage === 1) {
      if (K.food > 0) {
        K.food -= 0.5 * dt;
      } else b.t -= dt;
      if (b.t > 14) {
        b.stage = 2;
        b.t = 0;
      }
    } else if (b.stage === 2 && b.t > 9) {
      K.brood.splice(k, 1);
      const u = mkUnit(K.team, pickRole(K), b.x, b.y, K);
      K.born++;
      u.txt = "Hatched";
    }
  }
  const q = K.queen;
  if (q && !q.dead) {
    K.layT -= dt;
    if (K.layT <= 0) {
      K.layT = K.team === 0 ? 5.5 : 7;
      const used = new Set(K.brood.map((b) => b.y * W + b.x));
      const L = K.rt[1].filter((i) => !used.has(i));
      if (L.length && K.food >= 14 && K.n < K.maxPop) {
        const i = L[Math.floor(Math.random() * L.length)];
        K.brood.push({ x: i % W, y: (i / W) | 0, stage: 0, t: 0, tend: 0 });
      }
    }
  }
  K.food = Math.max(0, K.food - K.n * 0.011 * dt);
  if (K.food <= 0) {
    for (const a of unitsOf(K))
      if (a.role !== "queen" && Math.random() < dt * 0.05) a.hp -= 1;
  }
  K.food = Math.min(K.food, K.cap);
}
function colonyTick(dt) {
  for (const K of colonies) if (!K.dead) colonyUpdate(K, dt);
  G.phT = (G.phT || 0) + dt;
  if (G.phT > 0.5) {
    G.phT = 0;
    for (let i = 0; i < W * H; i++) {
      const v = foodPh[i];
      if (v > 0) foodPh[i] = v < 0.03 ? 0 : v * 0.992;
    }
    for (const s of sources) {
      if (s.regen && s.amt < s.max) {
        s.rt += 0.5;
        if (s.rt >= 1 / s.regen) {
          s.rt = 0;
          s.amt = Math.min(s.max, s.amt + 1);
        }
      }
    }
  }
}
