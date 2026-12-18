// ====================== AI ======================
// Worker job board, forager pheromone/A* behaviour, soldier orders, wild enemies, rival colonies, combat and the director.
// Every colony AI reads its colony from u.col, so the same worker/forager/soldier code runs for you and for rivals.
const dist2 = (a, b) => (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);
function say(u, t) {
  u.txt = t;
}
function spawnPart(x, y, n, c, sp) {
  for (let k = 0; k < n; k++)
    parts.push({
      x,
      y,
      vx: (Math.random() - 0.5) * (sp || 2),
      vy: -Math.random() * (sp || 2),
      l: 0.5 + Math.random() * 0.5,
      c,
      s: 1 + Math.random() * 1.4,
    });
}
function foes(u) {
  return u.team === 0 ? enemies : ants;
}

// ---- jobs (each colony only works its own designations)
function jobOK(u, i) {
  const K = u.col || C;
  if (own[i] !== K.id) return false;
  if (resv[i] && resv[i] !== u.id) return false;
  if (G.time < badUntil[i]) return false;
  const x = i % W,
    y = (i / W) | 0;
  if (desig[i] === 1) {
    if (!DIGSEC[tiles[i]]) return false;
  } else if (desig[i] === 2) {
    if (tiles[i] !== AIR || K.dirt < 1 || occ[i]) return false;
    if (!(u.fly || walk[i])) return false;
  } else if (room[i] && !built[i]) {
    if (tiles[i] !== AIR || !(u.fly || walk[i])) return false;
    return true;
  } else return false;
  if (desig[i] === 2) return true;
  for (let k = 0; k < 8; k++) {
    const nx = x + DX[k],
      ny = y + DY[k];
    if (inb(nx, ny) && passable(ny * W + nx, u.fly)) return true;
  }
  return false;
}
function findJobNear(u) {
  const ux = Math.floor(u.x),
    uy = Math.floor(u.y);
  let best = -1,
    bd = 1e9;
  for (let r = 0; r <= 40; r += 1) {
    for (let dy = -r; dy <= r; dy++) {
      const y = uy + dy;
      if (y < 0 || y >= H) continue;
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = ux + dx;
        if (x < 0 || x >= W) continue;
        const i = y * W + x;
        if (!(desig[i] || (room[i] && !built[i]))) continue;
        if (!jobOK(u, i)) continue;
        const d = Math.abs(dx) + Math.abs(dy);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
    }
    if (best >= 0 && r >= bd / 1.4 + 1) break;
  }
  return best;
}
function failJob(u, delay) {
  if (u.job !== null && u.job >= 0) {
    resv[u.job] = 0;
    badUntil[u.job] = G.time + (delay || 10);
  }
  u.job = null;
  u.st = "idle";
  u.t = 0.5 + Math.random();
  u.path = null;
}
function releaseJob(u) {
  if (u.job !== null && u.job >= 0 && resv[u.job] === u.id) resv[u.job] = 0;
  u.job = null;
}

function dumpSpot(K) {
  for (let a = 0; a < 14; a++) {
    const dir = Math.random() < 0.5 ? -1 : 1,
      x = clamp(
        Math.round(K.nest.x + dir * (7 + Math.random() * 18)),
        3,
        W - 4,
      ),
      ty = topSolid(x);
    if (ty < 2 || ty >= H) continue;
    const t = tiles[ty * W + x];
    if (t !== DIRT && t !== SAND && t !== CLAY) continue;
    if (surf0[x] - ty >= 4) continue;
    const x2 = x + dir,
      ty2 = topSolid(x2);
    if (ty2 < 2 || ty2 >= H) continue;
    const i2 = (ty2 - 1) * W + x2;
    if (tiles[i2] !== AIR || dug[i2] || sourceAt.has(i2)) continue;
    const si = (ty - 1) * W + x;
    if (!walk[si]) continue;
    return { si, x, y: ty - 1, dx: x2, dy: ty2 - 1 };
  }
  return null;
}

function workerAI(u, dt) {
  if (u.cmd) return cmdAI(u, dt);
  const K = u.col || C;
  switch (u.st) {
    case "idle": {
      if (u.t > 0) return;
      if (u.carry && u.carry.k === "dirt") {
        const sp = dumpSpot(K);
        if (!sp) {
          u.carry = null;
          K.dirt++;
          return;
        }
        const p = planTo(u, sp.x, sp.y, null, 7000);
        if (!p) {
          u.carry = null;
          K.dirt++;
          return;
        }
        u.spot = sp;
        setPath(u, p);
        u.st = "dump";
        say(u, "A* to the spoil heap");
        return;
      }
      const j = findJobNear(u);
      if (j >= 0) {
        u.job = j;
        resv[j] = u.id;
        const tx = j % W,
          ty = (j / W) | 0;
        let p;
        if (desig[j] === 1 || desig[j] === 2) {
          p = planTo(u, tx, ty, adjGoal(tx, ty), 5000);
          say(u, desig[j] === 1 ? "A* to dig site" : "A* to wall site");
        } else {
          p = planTo(u, tx, ty, null, 5000);
          say(u, "A* to room floor");
        }
        if (!p) {
          if (G.pathBudget > 0) failJob(u, 8);
          else {
            releaseJob(u);
          }
          return;
        }
        setPath(u, p);
        u.st = "goJob";
        return;
      }
      u.t = 1.5 + Math.random() * 3;
      if (K.brood.length && Math.random() < 0.6) {
        const b = K.brood[Math.floor(Math.random() * K.brood.length)];
        const p = planTo(u, b.x, b.y, adjGoal(b.x, b.y), 800);
        if (p) {
          setPath(u, p);
          u.st = "tend";
          u.tb = b;
          say(u, "Tending brood");
          return;
        }
      }
      const r = randRoomTile(K, Math.random() < 0.5 ? 2 : 4);
      if (r >= 0) {
        const p = planTo(u, r % W, (r / W) | 0, null, 1500);
        if (p) {
          setPath(u, p);
          u.st = "stroll";
          say(u, "Strolling the nest");
          return;
        }
      }
      say(u, "Resting");
      return;
    }
    case "goJob": {
      const r = follow(u, dt);
      if (r === 2) {
        failJob(u, 4);
        return;
      }
      if (r === 1) {
        const j = u.job,
          t = tiles[j];
        if (desig[j] === 1 && DIGSEC[t]) {
          u.st = "work";
          u.t = DIGSEC[t] / u.dig;
          u.tmax = u.t;
          say(u, "Digging");
        } else if (desig[j] === 2) {
          u.st = "work";
          u.t = 1.4;
          u.tmax = 1.4;
          say(u, "Building wall");
        } else if (room[j] && !built[j]) {
          u.st = "work";
          u.t = 1.5;
          u.tmax = 1.5;
          say(u, "Furnishing room");
        } else failJob(u, 1);
      }
      return;
    }
    case "work": {
      const j = u.job;
      if (u.t > 0) {
        if (Math.random() < dt * 6)
          spawnPart((j % W) + 0.5, ((j / W) | 0) + 0.5, 1, "#a07a50", 1.4);
        return;
      }
      const x = j % W,
        y = (j / W) | 0;
      if (desig[j] === 1 && DIGSEC[tiles[j]]) {
        const t = tiles[j];
        desig[j] = 0;
        dug[j] = 1;
        setTile(x, y, AIR);
        bgAfterDig(x, y);
        spawnPart(x + 0.5, y + 0.5, 6, "#8a633f", 2.5);
        if (t !== SAND || Math.random() < 0.5) u.carry = { k: "dirt", n: 1 };
      } else if (desig[j] === 2) {
        if (tiles[j] === AIR && K.dirt >= 1 && !occ[j]) {
          K.dirt--;
          desig[j] = 0;
          dug[j] = 1;
          setTile(x, y, DIRT);
        } else {
          u.t = 0.6;
          if (K.dirt < 1) {
            failJob(u, 3);
          }
          return;
        }
      } else if (room[j] && !built[j]) {
        built[j] = 1;
        drawRoomTile(j);
      }
      releaseJob(u);
      u.st = "idle";
      u.t = 0.1;
      u.path = null;
      return;
    }
    case "dump": {
      const r = follow(u, dt);
      if (r === 2) {
        u.carry = null;
        K.dirt++;
        u.st = "idle";
        return;
      }
      if (r === 1) {
        const sp = u.spot,
          di = sp.dy * W + sp.dx;
        if (tiles[di] === AIR && !dug[di] && !occ[di]) {
          setTile(sp.dx, sp.dy, DIRT);
        }
        u.carry = null;
        K.dirt++;
        u.st = "idle";
        u.t = 0.1;
        say(u, "Dumped spoil");
      }
      return;
    }
    case "tend": {
      const r = follow(u, dt);
      if (r === 1) {
        if (u.tb) u.tb.tend = 6;
        u.st = "idle";
        u.t = 2 + Math.random() * 2;
        say(u, "Tending brood");
      } else if (r === 2) {
        u.st = "idle";
      }
      return;
    }
    case "stroll": {
      const r = follow(u, dt);
      if (r > 0) {
        u.st = "idle";
        u.t = 1.5 + Math.random() * 3;
        say(u, "Resting");
      }
      return;
    }
  }
}

// ---- forager: pheromone-guided with local sensing, A* home
function nearestSource(u, rad) {
  let b = null,
    bd = rad * rad;
  for (const s of sources) {
    if (s.amt < 1) continue;
    const dx = s.x + 0.5 - u.x,
      dy = s.y + 0.5 - u.y,
      d = dx * dx + dy * dy;
    if (d < bd && G.time >= (s.bad || 0)) {
      bd = d;
      b = s;
    }
  }
  return b;
}
function foragerAI(u, dt) {
  if (u.cmd) return cmdAI(u, dt);
  const K = u.col || C;
  switch (u.st) {
    case "idle":
    case "search": {
      if (u.t > 0) return;
      if (u.carry) {
        const hi = nearestRoomTile(K, 2, u.x, u.y),
          home = hi >= 0 ? hi : nearestRoomTile(K, 4, u.x, u.y);
        if (home < 0) return;
        const p = planTo(u, home % W, (home / W) | 0, null, 9000);
        if (!p) return;
        u.ph = 2.2;
        setPath(u, p);
        u.st = "return";
        say(u, "A* home, laying trail");
        return;
      }
      if (K.food >= K.cap - 4) {
        say(u, "Colony is full, waiting");
        u.t = 2;
        return;
      }
      const here = tileOf(u),
        underground = u.y > surf[clamp(Math.floor(u.x), 0, W - 1)] + 0.5;
      const s = nearestSource(u, 7.5);
      if (s) {
        const p = planTo(u, s.x, s.y, null, 4000);
        if (p) {
          u.src = s;
          setPath(u, p);
          u.st = "goFood";
          say(u, "Food sensed, A* to it");
          return;
        } else s.bad = G.time + 10;
      }
      if (!underground) {
        let bi = -1,
          bv = Math.max(0.12, foodPh[here]);
        for (let r = 1; r <= 2; r++)
          for (let k = 0; k < 8; k++) {
            const nx = Math.floor(u.x) + DX[k] * r,
              ny = Math.floor(u.y) + DY[k] * r;
            if (!inb(nx, ny)) continue;
            const ni = ny * W + nx;
            if (ni === u.last || !passable(ni, u.fly)) continue;
            if (foodPh[ni] > bv * 1.02) {
              bv = foodPh[ni];
              bi = ni;
            }
          }
        if (bi >= 0) {
          const p = planTo(u, bi % W, (bi / W) | 0, null, 200);
          if (p) {
            u.last = here;
            setPath(u, p);
            u.st = "trail";
            say(u, "Following pheromone trail (" + bv.toFixed(1) + ")");
            return;
          }
        }
      }
      let gx, gy;
      if (underground) {
        gx = K.nest.x;
        gy = K.nest.y;
      } else {
        if (Math.random() < 0.18) u.wd *= -1;
        gx = clamp(
          Math.floor(u.x) + u.wd * (8 + Math.floor(Math.random() * 12)),
          2,
          W - 3,
        );
        if (gx <= 3 || gx >= W - 4) u.wd *= -1;
        gy = surf[gx] - 1 - (u.fly ? Math.floor(Math.random() * 6) : 0);
      }
      const tgt = nearPassable(gx + 0.5, gy + 0.5, u.fly, 5);
      if (tgt < 0) {
        u.wd *= -1;
        u.t = 0.3;
        return;
      }
      const p = planTo(u, tgt % W, (tgt / W) | 0, null, 3500);
      if (!p) {
        u.wd *= -1;
        u.t = 0.4;
        return;
      }
      setPath(u, p);
      u.st = "wander";
      say(
        u,
        underground ? "A* to the nest exit" : "Random walk, scanning for food",
      );
      return;
    }
    case "wander": {
      const r = follow(u, dt);
      if (r > 0) {
        u.st = "search";
        u.t = 0.05;
      } else if (u.pi % 4 === 0 && nearestSource(u, 6)) u.st = "search";
      return;
    }
    case "trail": {
      const r = follow(u, dt);
      if (r > 0) {
        u.st = "search";
        u.t = 0.02;
      }
      return;
    }
    case "goFood": {
      const r = follow(u, dt);
      if (r === 2) {
        u.st = "search";
        return;
      }
      if (r === 1) {
        if (u.src && u.src.amt >= 1) {
          u.st = "harvest";
          u.t = 0.8;
          u.tmax = 0.8;
          say(u, "Collecting " + NAMES[G.species].food.toLowerCase());
        } else u.st = "search";
      }
      return;
    }
    case "harvest": {
      if (u.t > 0) return;
      const s = u.src;
      if (s && s.amt >= 1) {
        const n = Math.min(3, Math.floor(s.amt));
        s.amt -= n;
        u.carry = { k: "food", n };
        u.ph = 2.2;
        if (s.amt < 1 && !s.regen) {
          sources.splice(sources.indexOf(s), 1);
          sourceAt.delete(s.y * W + s.x);
        }
      }
      u.st = "search";
      u.t = 0.05;
      return;
    }
    case "return": {
      const r = follow(u, dt);
      if (r === 2) {
        u.st = "search";
        u.t = 0.2;
        return;
      }
      if (r === 1) {
        if (u.carry) {
          K.food += u.carry.n * 3;
          u.carry = null;
        }
        u.st = "search";
        u.t = 0.1;
        say(u, "Delivered food");
      }
      return;
    }
  }
}

// ---- soldiers & commands
function nearestEnemy(u, rad, hostileOnly) {
  let b = null,
    bd = rad * rad;
  for (const e of foes(u)) {
    if (e.dead) continue;
    if (hostileOnly && e.role === "prey") continue;
    const d = dist2(u, e);
    if (d < bd) {
      bd = d;
      b = e;
    }
  }
  return b;
}
function chase(u, e, dt) {
  u.rt -= dt;
  u.ctgt = e;
  const R = u.rng;
  if (u.rt <= 0 || !u.path) {
    u.rt = 0.45;
    const tx = Math.floor(e.x),
      ty = Math.floor(e.y);
    if (dist2(u, e) > R * R) {
      const far = dist2(u, e) > 1600;
      const p = planTo(u, tx, ty, adjGoal(tx, ty), far ? 40000 : 3500);
      if (p) setPath(u, p);
      else {
        u.rt = 1.2;
        return false;
      }
    }
  }
  if (dist2(u, e) > R * R * 0.8) follow(u, dt);
  return true;
}
function cmdAI(u, dt) {
  const c = u.cmd;
  if (c.type === "move") {
    if (!u.path && !c.planned) {
      c.planned = true;
      const g = nearPassable(c.x, c.y, u.fly, 8);
      if (g < 0) {
        u.cmd = null;
        return;
      }
      const p = planTo(u, g % W, (g / W) | 0, null, 30000);
      if (!p) {
        c.planned = false;
        c.tries = (c.tries || 0) + 1;
        if (c.tries > 4) u.cmd = null;
        return;
      }
      setPath(u, p);
      say(u, "Ordered move: A* path, " + p.length + " steps");
    }
    const r = follow(u, dt);
    if (r === 2) c.planned = false;
    if (r === 1 && c.planned) {
      u.path = null;
      if (u.role === "soldier") u.cmd = { type: "hold", x: u.x, y: u.y };
      else {
        u.cmd = null;
        u.st = "idle";
        u.t = 0.3;
      }
    }
  } else if (c.type === "attack") {
    const e = c.target;
    if (!e || e.dead) {
      u.cmd = u.role === "soldier" ? { type: "hold", x: u.x, y: u.y } : null;
      u.path = null;
      return;
    }
    say(u, "Hunting " + ename(e) + ": chase with A*");
    chase(u, e, dt);
  } else if (c.type === "hold") {
    const e = nearestEnemy(u, 5, true);
    if (e) {
      say(u, "Holding ground, engaging");
      chase(u, e, dt);
    } else {
      const dx = c.x - u.x,
        dy = c.y - u.y;
      if (dx * dx + dy * dy > 2.5 && !u.path) {
        const g = nearPassable(c.x, c.y, u.fly, 3);
        if (g >= 0) {
          const p = planTo(u, g % W, (g / W) | 0, null, 5000);
          if (p) setPath(u, p);
        }
      }
      if (u.path) follow(u, dt);
      else say(u, "Holding position");
    }
  } else if (c.type === "amove") {
    const e = nearestEnemy(u, 9, true);
    if (e) {
      say(u, "Attack-move: engaging " + ename(e));
      chase(u, e, dt);
      u.amoveHit = true;
    } else {
      if (u.amoveHit || (!u.path && !c.planned)) {
        u.amoveHit = false;
        c.planned = false;
        u.path = null;
      }
      if (!u.path && !c.planned) {
        c.planned = true;
        const g = nearPassable(c.x, c.y, u.fly, 8);
        if (g < 0) {
          u.cmd = null;
          return;
        }
        const p = planTo(u, g % W, (g / W) | 0, null, 30000);
        if (!p) {
          c.planned = false;
          c.tries = (c.tries || 0) + 1;
          if (c.tries > 5) u.cmd = null;
          return;
        }
        setPath(u, p);
      }
      say(u, "Attack-move: A* to rally point");
      const r = follow(u, dt);
      if (r === 1 && c.planned) {
        u.path = null;
        u.cmd = { type: "hold", x: u.x, y: u.y };
      }
    }
  }
}
function soldierAI(u, dt) {
  if (u.cmd) return cmdAI(u, dt);
  const K = u.col || C;
  const e =
    nearestEnemy(u, 14, true) ||
    (u.team === 0 && C.food < C.cap * 0.8 ? nearestEnemy(u, 9, false) : null);
  if (e) {
    say(u, "Guarding: chasing " + ename(e) + " with A*");
    u.st = "fight";
    chase(u, e, dt);
    return;
  }
  if (u.st === "fight") {
    u.st = "idle";
    u.path = null;
    u.t = 0.4;
  }
  if (u.st === "idle") {
    if (u.t > 0) return;
    const home = K.rt[3].length
      ? randRoomTile(K, 3)
      : nearestRoomTile(K, 4, K.nest.x, K.nest.y);
    const t = home >= 0 ? home : K.nest.y * W + K.nest.x;
    const p = planTo(u, t % W, (t / W) | 0, null, 9000);
    if (p && p.length) {
      setPath(u, p);
      u.st = "patrol";
      say(u, K.rt[3].length ? "A* to the barracks" : "A* to guard post");
    } else {
      u.t = 2;
    }
    return;
  }
  if (u.st === "patrol") {
    const r = follow(u, dt);
    if (r > 0) {
      u.st = "idle";
      u.t = 4 + Math.random() * 5;
      say(u, "Standing guard");
      if (!K.rt[3].length && Math.random() < 0.5) {
        u.t = 0.3;
      }
    }
  }
}
function queenAI(u, dt) {
  const K = u.col || C;
  say(u, "Laying eggs (" + K.brood.length + " brood)");
  if (u.st === "idle" && u.t <= 0) {
    const r = randRoomTile(K, 4);
    if (r >= 0 && Math.abs((r % W) - u.x) + Math.abs(((r / W) | 0) - u.y) > 0) {
      const p = planTo(u, r % W, (r / W) | 0, null, 500);
      if (p) {
        setPath(u, p);
        u.st = "stroll";
      }
    }
    u.t = 4 + Math.random() * 4;
  } else if (u.st === "stroll") {
    if (follow(u, dt) > 0) {
      u.st = "idle";
    }
  }
}
function unitAI(u, dt) {
  switch (u.role) {
    case "worker":
      workerAI(u, dt);
      break;
    case "forager":
      foragerAI(u, dt);
      break;
    case "soldier":
      soldierAI(u, dt);
      break;
    case "queen":
      queenAI(u, dt);
  }
}

// ---- combat
function strike(a, b, dt) {
  if (a.atkcd > 0 || a.atk <= 0) return;
  a.atkcd = a.cd;
  const dmg = Math.max(0.5, a.atk - (b.armor || 0));
  b.hp -= dmg;
  b.flash = 0.15;
  a.lunge = 0.12;
  spawnPart(b.x, b.y, 3, "#e0583f", 2);
  if (b.hp <= 0 && !b.dead) kill(b, a);
}
function destroyRival(K) {
  if (K.dead) return;
  K.dead = true;
  K.brood.length = 0;
  const side = K.nest.x < nest.x ? "western" : "eastern";
  logEv("The " + side + " rival colony has fallen! Its survivors scatter.");
  for (const e of enemies) {
    if (e.col !== K || e.dead) continue;
    releaseJob(e);
    const T2 = ETYPES[e.fly ? "wasp" : "raider"];
    e.col = null;
    e.role = e.fly ? "wasp" : "raider";
    e.maxhp = T2.hp;
    e.hp = Math.min(e.hp, T2.hp);
    e.atk = T2.atk;
    e.rng = T2.rng;
    e.cd = T2.cd;
    e.spd = T2.spd;
    e.cmd = null;
    e.path = null;
    e.st = "idle";
    e.carry = null;
    e.raid = true;
  }
  const g = nearPassable(K.nest.x + 0.5, K.nest.y + 0.5, false, 5);
  if (g >= 0)
    addSource(
      g % W,
      (g / W) | 0,
      "crumb",
      Math.max(20, Math.min(60, Math.floor(K.food))),
      0,
    );
  G.nestT = Math.max(G.nestT, 70 + Math.random() * 40);
}
function kill(b, by) {
  b.dead = true;
  spawnPart(b.x, b.y, 10, b.team ? "#3a2a20" : "#2a1a10", 3);
  if (b.team === 1) {
    C.kills++;
    if (b.col) {
      if (b.role === "queen") destroyRival(b.col);
    } else if (b.role !== "raider" && b.role !== "wasp") {
      const n = { spider: 12, beetle: 22, prey: 14 }[b.role] || 8;
      const g = nearPassable(b.x, b.y, false, 4);
      if (g >= 0) addSource(g % W, (g / W) | 0, "carcass", n, 0) || 0;
    }
  } else if (b.role === "queen") {
    G.over = true;
  }
}
function combatTick(dt) {
  for (const a of ants) {
    if (a.dead || a.role === "queen") continue;
    a.atkcd -= dt;
    const e =
      a.role === "soldier"
        ? a.cmd && a.cmd.type === "attack"
          ? a.cmd.target
          : null
        : null;
    let tgt = e && !e.dead && dist2(a, e) <= a.rng * a.rng ? e : null;
    if (!tgt) {
      let bd = a.rng * a.rng;
      for (const x of enemies) {
        if (x.dead) continue;
        if (x.role === "prey" && a.role !== "soldier") continue;
        const d = dist2(a, x);
        if (d < bd) {
          bd = d;
          tgt = x;
        }
      }
    }
    if (tgt) strike(a, tgt, dt);
  }
  if (C.queen) {
    C.queen.atkcd -= dt;
  }
  for (const e of enemies) {
    if (e.dead || e.atk <= 0) continue;
    e.atkcd -= dt;
    let tgt = null,
      bd = e.rng * e.rng;
    for (const a of ants) {
      if (a.dead) continue;
      const d = dist2(e, a);
      if (d < bd) {
        bd = d;
        tgt = a;
      }
    }
    if (tgt) strike(e, tgt, dt);
  }
  for (const l of [ants, enemies])
    for (let k = l.length - 1; k >= 0; k--) {
      const u = l[k];
      if (u.flash > 0) u.flash -= dt;
      if (u.lunge > 0) u.lunge -= dt;
      if (u.hp <= 0 && !u.dead) kill(u, null);
      if (u.dead) {
        releaseJob(u);
        l.splice(k, 1);
      }
    }
}

// ---- wild enemies (spiders, beetles, caterpillars) and scattered raiders
function climbSpot(u) {
  for (let a = 0; a < 30; a++) {
    const x = clamp(
        Math.floor(u.x) + Math.floor((Math.random() - 0.5) * 28),
        2,
        W - 3,
      ),
      y = surf[x] - 3 - Math.floor(Math.random() * 12);
    if (inb(x, y) && tiles[y * W + x] === AIR && walk[y * W + x])
      return y * W + x;
  }
  return -1;
}
function enemyAI(u, dt) {
  const E = ETYPES[u.role];
  u.rt -= dt;
  if (u.role === "prey") {
    if (u.t > 0) {
      u.t -= dt;
      return;
    }
    if (!u.path) {
      const gx = clamp(
          Math.floor(u.x) +
            (Math.random() < 0.5 ? -1 : 1) *
              (3 + Math.floor(Math.random() * 6)),
          3,
          W - 4,
        ),
        g = nearPassable(gx + 0.5, surf[gx] - 0.5, false, 3);
      if (g >= 0) {
        const p = planTo(u, g % W, (g / W) | 0, null, 1200);
        if (p) setPath(u, p);
      }
      u.t = 1 + Math.random() * 3;
    }
    if (follow(u, dt) > 0) {
      u.path = null;
    }
    return;
  }
  if (!u.tgt || u.tgt.dead) u.tgt = null;
  if (u.rt <= 0) {
    u.rt = 0.55 + Math.random() * 0.3;
    let b = null,
      bd = E.aggro * E.aggro;
    for (const a of ants) {
      if (a.dead) continue;
      const d = dist2(u, a);
      if (d < bd) {
        bd = d;
        b = a;
      }
    }
    const rw = u.role === "raider" || u.role === "wasp";
    if (b) u.tgt = b;
    else if (rw) u.tgt = C.queen || null;
    if (u.tgt) {
      const tx = Math.floor(u.tgt.x),
        ty = Math.floor(u.tgt.y);
      if (dist2(u, u.tgt) > u.rng * u.rng) {
        const p = planTo(u, tx, ty, adjGoal(tx, ty), rw ? 30000 : 6000);
        if (p) setPath(u, p);
        else if (!rw) u.tgt = null;
      }
    }
  }
  if (u.tgt) {
    if (dist2(u, u.tgt) > u.rng * 0.9) {
      if (u.path) follow(u, dt);
    }
    return;
  }
  if (u.t > 0) {
    u.t -= dt;
    return;
  }
  if (!u.path) {
    const dir = u.wd,
      gx = clamp(
        Math.floor(u.x) + dir * (6 + Math.floor(Math.random() * 14)),
        3,
        W - 4,
      );
    if (!u.fly && Math.random() < 0.4) {
      const c = climbSpot(u);
      if (c >= 0) {
        const p = planTo(u, c % W, (c / W) | 0, null, 4000);
        if (p) {
          setPath(u, p);
          u.t = 0.5 + Math.random() * 2;
          return;
        }
      }
    }
    const g = nearPassable(
      gx + 0.5,
      surf[gx] - 0.5 - (u.fly ? Math.random() * 6 : 0),
      u.fly,
      4,
    );
    if (g >= 0) {
      const p = planTo(u, g % W, (g / W) | 0, null, 2500);
      if (p) setPath(u, p);
    }
    if (Math.random() < 0.25) u.wd *= -1;
    u.t = 1 + Math.random() * 3;
  }
  if (u.path && follow(u, dt) > 0) u.path = null;
}

// ---- rival colonies: a real nest with a queen, brood, workers, foragers and soldiers that dig, forage and raid you
function placeRival() {
  for (let a = 0; a < 400; a++) {
    const far = a < 250 ? 110 : 70,
      x = 26 + Math.floor(Math.random() * (W - 52));
    if (Math.abs(x - nest.x) < far) continue;
    if (
      colonies.some(
        (K) => K !== C && !K.dead && Math.abs(K.nest.x - x) < far - 20,
      )
    )
      continue;
    const y = surf[x] - 1;
    if (tiles[y * W + x] !== AIR) continue;
    let ok = true;
    for (let k = -12; k <= 12 && ok; k++) {
      const xx = x + k,
        sy = surf[xx];
      if (
        Math.abs(sy - surf[x]) > (Math.abs(k) <= 3 ? 1 : 6) ||
        tiles[(sy - 1) * W + xx] === WATER ||
        tiles[(sy - 1) * W + xx] === WOOD
      )
        ok = false;
      if (Math.abs(k) <= 4) {
        const t = tiles[sy * W + xx];
        if (t !== DIRT && t !== SAND && t !== CLAY) ok = false;
      }
    }
    if (ok) return { x, gy: surf[x] };
  }
  return null;
}
function spawnRival(announce) {
  const p = placeRival();
  if (!p) return null;
  const K = mkColony(colonies.length, 1);
  K.food = 55;
  K.ratio = { w: 35, f: 40, s: 25 };
  K.maxPop = 90;
  K.raidT = 150 + Math.random() * 80;
  K.layT = 3;
  colonies.push(K);
  K.nest = carveNest(p.x, p.gy, K.id);
  refreshArea(p.x - 13, p.gy - 2, p.x + 13, p.gy + 17);
  for (let y = p.gy; y <= p.gy + 8; y++) bgAfterDig(p.x, y);
  recount();
  mkUnit(1, "queen", p.x, p.gy + 10, K);
  const spots = K.rt[1].concat(K.rt[2], K.rt[4]),
    put = (r, n) => {
      for (let k = 0; k < n; k++) {
        const t = spots[Math.floor(Math.random() * spots.length)];
        mkUnit(1, r, t % W, (t / W) | 0, K);
      }
    };
  put("worker", 4);
  put("forager", 3);
  put("soldier", 3);
  for (let k = 0; k < 2; k++) {
    const t = K.rt[1][k * 2];
    if (t !== undefined)
      K.brood.push({ x: t % W, y: (t / W) | 0, stage: 0, t: k * 3, tend: 0 });
  }
  if (announce)
    logEv(
      "A rival " +
        (G.species === "bee" ? "wasp" : "ant") +
        " colony has settled to the " +
        (p.x < nest.x ? "west" : "east") +
        ", about " +
        Math.abs(p.x - nest.x) +
        " tiles away.",
      true,
    );
  return K;
}
function rivalBrain(K, dt) {
  K.raidT -= dt;
  if (K.raidT > 0) return;
  K.raidT = Math.max(60, 150 - G.time / 10) + Math.random() * 50;
  const sol = enemies.filter(
    (e) => e.col === K && e.role === "soldier" && !e.dead && !e.cmd,
  );
  if (sol.length < 3 || !C.queen || C.queen.dead) return;
  const n = Math.ceil(sol.length * 0.75);
  for (let k = 0; k < n; k++) {
    const u = sol[k];
    clearUnitState(u);
    u.cmd = {
      type: "amove",
      x: C.queen.x + (Math.random() - 0.5) * 3,
      y: C.queen.y,
    };
    u.amoveHit = false;
  }
  logEv(
    "The " +
      (K.nest.x < nest.x ? "western" : "eastern") +
      " rival colony is marching on you with " +
      n +
      " soldiers!",
    true,
  );
}

// ---- director: wild bugs, beetle waves, rival colony upkeep
function spawnEnemy(type, x) {
  x = clamp(Math.round(x), 3, W - 4);
  const fly = ETYPES[type].fly;
  let y = surf[x] - 1;
  if (fly) y -= 8;
  const g = nearPassable(x + 0.5, y + 0.5, fly, 6);
  if (g < 0) return null;
  return mkUnit(1, type, g % W, (g / W) | 0);
}
function director(dt) {
  G.preyT -= dt;
  if (G.preyT <= 0) {
    G.preyT = 30 + Math.random() * 25;
    if (enemies.filter((e) => e.role === "prey").length < 8)
      spawnEnemy("prey", nest.x + (Math.random() - 0.5) * 240);
  }
  if (G.peaceful) return;
  for (const K of colonies) if (K !== C && !K.dead) rivalBrain(K, dt);
  G.nestT -= dt;
  {
    const want = Math.min(4, 2 + Math.floor(G.time / 600)),
      alive = colonies.filter((K) => K !== C && !K.dead).length;
    if (alive < want && G.nestT <= 0) {
      G.nestT = spawnRival(true) ? 80 + Math.random() * 40 : 15;
    }
  }
  G.spiderT -= dt;
  if (G.spiderT <= 0) {
    G.spiderT = 60 + Math.random() * 50;
    if (G.time > 90 && enemies.filter((e) => e.role === "spider").length < 4) {
      const sx =
        nest.x + (Math.random() < 0.5 ? -1 : 1) * (70 + Math.random() * 60);
      if (spawnEnemy("spider", sx))
        logEv("A spider is stalking the surface", true);
    }
  }
  G.raidT -= dt;
  if (G.raidT <= 0) {
    G.wave++;
    G.raidT = 150 + Math.random() * 60;
    const sx =
        nest.x + (Math.random() < 0.5 ? -1 : 1) * (80 + Math.random() * 50),
      k = 1 + Math.floor(G.wave / 2);
    let n = 0;
    for (let i = 0; i < Math.min(4, k); i++)
      if (spawnEnemy("beetle", sx + i * 3)) n++;
    if (n)
      logEv(
        "Stag beetles (" +
          n +
          ") lumber in from the " +
          (sx < nest.x ? "west" : "east"),
        true,
      );
  }
}
