// ====================== AI ======================
// Worker job board, forager pheromone/A* behaviour, soldier orders, enemy behaviour, combat and the raid director.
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

// ---- jobs
function jobOK(u, i) {
  if (resv[i] && resv[i] !== u.id) return false;
  if (G.time < badUntil[i]) return false;
  const x = i % W,
    y = (i / W) | 0;
  if (desig[i] === 1) {
    if (!DIGSEC[tiles[i]]) return false;
  } else if (desig[i] === 2) {
    if (tiles[i] !== AIR || C.dirt < 1 || occ[i]) return false;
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
let jobCursor = 0;
function findJob(u) {
  let best = -1,
    bd = 1e9;
  const ux = u.x,
    uy = u.y;
  let seenN = 0;
  for (let n = 0; n < W * H && seenN < 60; n++) {
    jobCursor = (jobCursor + 1) % (W * H);
    const i = jobCursor;
    if (!(desig[i] || (room[i] && !built[i]))) continue;
    seenN++;
    if (!jobOK(u, i)) continue;
    const d = Math.abs((i % W) - ux) + Math.abs(((i / W) | 0) - uy);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}
// faster scan: jobs near the unit first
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

function dumpSpot() {
  for (let a = 0; a < 14; a++) {
    const dir = Math.random() < 0.5 ? -1 : 1,
      x = clamp(Math.round(nest.x + dir * (7 + Math.random() * 18)), 3, W - 4),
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
  switch (u.st) {
    case "idle": {
      if (u.t > 0) return;
      if (u.carry && u.carry.k === "dirt") {
        const sp = dumpSpot();
        if (!sp) {
          u.carry = null;
          C.dirt++;
          return;
        }
        const p = planTo(u, sp.x, sp.y, null, 7000);
        if (!p) {
          u.carry = null;
          C.dirt++;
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
      // idle: tend the brood or wander the tunnels
      u.t = 1.5 + Math.random() * 3;
      if (C.brood.length && Math.random() < 0.6) {
        const b = C.brood[Math.floor(Math.random() * C.brood.length)];
        const p = planTo(u, b.x, b.y, adjGoal(b.x, b.y), 800);
        if (p) {
          setPath(u, p);
          u.st = "tend";
          u.tb = b;
          say(u, "Tending brood");
          return;
        }
      }
      const r = randRoomTile(Math.random() < 0.5 ? 2 : 4);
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
      u.t -= 0;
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
        if (tiles[j] === AIR && C.dirt >= 1 && !occ[j]) {
          C.dirt--;
          desig[j] = 0;
          dug[j] = 1;
          setTile(x, y, DIRT);
        } else {
          u.t = 0.6;
          if (C.dirt < 1) {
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
        C.dirt++;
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
        C.dirt++;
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
  switch (u.st) {
    case "idle":
    case "search": {
      if (u.t > 0) return;
      if (u.carry) {
        const hi = nearestRoomTile(2, u.x, u.y),
          home = hi >= 0 ? hi : nearestRoomTile(4, u.x, u.y);
        if (home < 0) return;
        const p = planTo(u, home % W, (home / W) | 0, null, 9000);
        if (!p) return;
        u.ph = 2.2;
        setPath(u, p);
        u.st = "return";
        say(u, "A* home, laying trail");
        return;
      }
      if (C.food >= C.cap - 4) {
        say(u, "Colony is full, waiting");
        u.t = 2;
        return;
      }
      const here = tileOf(u),
        underground = u.y > surf[clamp(Math.floor(u.x), 0, W - 1)] + 0.5;
      // 1. food in sensing range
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
      // 2. follow the pheromone gradient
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
      // 3. biased random walk on the surface
      let gx, gy;
      if (underground) {
        gx = nest.x;
        gy = nest.y;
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
          C.food += u.carry.n * 3;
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
  for (const e of enemies) {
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
function reach(u, e) {
  return u.rng + (e.role === "nest" ? 0.9 : 0);
}
function chase(u, e, dt) {
  u.rt -= dt;
  u.ctgt = e;
  const R = reach(u, e);
  if (u.rt <= 0 || !u.path) {
    u.rt = 0.45;
    const tx = Math.floor(e.x),
      ty = Math.floor(e.y);
    if (dist2(u, e) > R * R) {
      const p = planTo(u, tx, ty, adjGoal(tx, ty), 3500);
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
      const p = planTo(u, g % W, (g / W) | 0, null, 9000);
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
    say(u, "Hunting " + ETYPES[e.role].name + ": chase with A*");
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
      say(u, "Attack-move: engaging " + ETYPES[e.role].name);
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
        const p = planTo(u, g % W, (g / W) | 0, null, 9000);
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
  const e =
    nearestEnemy(u, 14, true) ||
    (C.food < C.cap * 0.8 ? nearestEnemy(u, 9, false) : null);
  if (e) {
    say(u, "Guarding: chasing " + ETYPES[e.role].name + " with A*");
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
    const home = C.rt[3].length
      ? randRoomTile(3)
      : nearestRoomTile(4, nest.x, nest.y);
    const t = home >= 0 ? home : nest.y * W + nest.x;
    const p = planTo(u, t % W, (t / W) | 0, null, 9000);
    if (p && p.length) {
      setPath(u, p);
      u.st = "patrol";
      say(u, C.rt[3].length ? "A* to the barracks" : "A* to guard post");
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
      if (!C.rt[3].length && Math.random() < 0.5) {
        u.t = 0.3;
      }
    }
  }
}
function queenAI(u, dt) {
  say(u, "Laying eggs (" + C.brood.length + " brood)");
  if (u.st === "idle" && u.t <= 0) {
    const r = randRoomTile(4);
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
function kill(b, by) {
  b.dead = true;
  spawnPart(b.x, b.y, 10, b.team ? "#3a2a20" : "#2a1a10", 3);
  if (b.team === 1) {
    C.kills++;
    if (b.role === "nest") {
      logEv("Raider colony destroyed! Its survivors scatter.");
      for (const e of enemies)
        if (e.home === b) {
          e.home = null;
          e.raid = true;
        }
      const g = nearPassable(b.x, b.y, false, 4);
      if (g >= 0) addSource(g % W, (g / W) | 0, "crumb", 34, 0);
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
    let tgt = e && !e.dead && dist2(a, e) <= reach(a, e) ** 2 ? e : null;
    if (!tgt) {
      let bd = 1e9;
      for (const x of enemies) {
        if (x.dead) continue;
        if (x.role === "prey" && !(a.role === "soldier")) continue;
        const d = dist2(a, x),
          R = reach(a, x);
        if (d < R * R && d < bd) {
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
// ---- rival raider colonies: they breed raiders, guard their mound, and launch attacks on your nest
function nestSpawn(n) {
  const k = G.species === "bee" ? "wasp" : "raider",
    fl = k === "wasp",
    g = nearPassable(n.x, n.y - (fl ? 2 : 0), fl, 3);
  if (g < 0) return null;
  const r = mkUnit(1, k, g % W, (g / W) | 0);
  r.home = n;
  return r;
}
function nestAI(u, dt) {
  u.age = (u.age || 0) + dt;
  const lvl = Math.min(5, 1 + Math.floor(u.age / 90));
  if (lvl !== u.lvl) {
    if (u.lvl) {
      u.maxhp += 40;
      u.hp += 40;
    }
    u.lvl = lvl;
  }
  u.spT = (u.spT === undefined ? 5 : u.spT) - dt;
  if (u.spT <= 0) {
    u.spT = (16 - lvl * 1.6) * (0.8 + Math.random() * 0.4);
    let kids = 0;
    for (const e of enemies) if (e.home === u && !e.dead) kids++;
    if (kids < 3 + lvl * 2) nestSpawn(u);
  }
}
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
function placeNest() {
  for (let a = 0; a < 80; a++) {
    const x = 8 + Math.floor(Math.random() * (W - 16));
    if (Math.abs(x - nest.x) < 60) continue;
    if (enemies.some((e) => e.role === "nest" && Math.abs(e.x - x) < 45))
      continue;
    const y = surf[x] - 1,
      i = y * W + x;
    if (
      tiles[i] !== AIR ||
      !walk[i] ||
      Math.abs(surf[x] - surf[x + 1]) > 1 ||
      Math.abs(surf[x] - surf[x - 1]) > 1
    )
      continue;
    const t = tiles[i + W];
    if (t !== DIRT && t !== SAND && t !== CLAY) continue;
    return { x, y };
  }
  return null;
}
function spawnNest() {
  const p = placeNest();
  if (!p) return false;
  const n = mkUnit(1, "nest", p.x, p.y);
  n.x = p.x + 0.5;
  n.y = p.y + 0.5;
  logEv(
    "Scouts found a raider colony to the " +
      (p.x < nest.x ? "west" : "east") +
      ". Destroy it before it grows.",
    true,
  );
  return true;
}

function enemyAI(u, dt) {
  if (u.role === "nest") return nestAI(u, dt);
  const E = ETYPES[u.role];
  u.rt -= dt;
  u.atkcd -= 0;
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
    if (
      b &&
      u.home &&
      !u.raid &&
      Math.hypot(b.x - u.home.x, b.y - u.home.y) > 16
    )
      b = null;
    if (b) u.tgt = b;
    else if (rw && (u.raid || !u.home)) u.tgt = C.queen || null;
    else if (u.home) u.tgt = null;
    if (u.tgt) {
      const tx = Math.floor(u.tgt.x),
        ty = Math.floor(u.tgt.y);
      if (dist2(u, u.tgt) > u.rng * u.rng) {
        const p = planTo(u, tx, ty, adjGoal(tx, ty), 6000);
        if (p) setPath(u, p);
        else if (u.role !== "raider" && u.role !== "wasp") u.tgt = null;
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
      gx =
        u.home && !u.raid
          ? clamp(Math.round(u.home.x + (Math.random() - 0.5) * 18), 3, W - 4)
          : clamp(
              Math.floor(u.x) + dir * (6 + Math.floor(Math.random() * 14)),
              3,
              W - 4,
            );
    if (!u.fly && !u.home && Math.random() < 0.4) {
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

// ---- director: wild bugs and raids
function spawnEnemy(type, x) {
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
    G.preyT = 35 + Math.random() * 30;
    if (enemies.filter((e) => e.role === "prey").length < 4)
      spawnEnemy(
        "prey",
        clamp(Math.round(nest.x + (Math.random() - 0.5) * 120), 4, W - 5),
      );
  }
  if (G.peaceful) return;
  G.nestT -= dt;
  {
    const want = Math.min(3, 1 + Math.floor(G.time / 420));
    if (G.nestT <= 0 && enemies.filter((e) => e.role === "nest").length < want)
      G.nestT = spawnNest() ? 60 + Math.random() * 30 : 10;
  }
  G.spiderT -= dt;
  if (G.spiderT <= 0) {
    G.spiderT = 75 + Math.random() * 60;
    if (G.time > 100 && enemies.filter((e) => e.role === "spider").length < 2) {
      const side = Math.random() < 0.5 ? 3 : W - 4;
      if (spawnEnemy("spider", side))
        logEv("A spider is stalking the surface", true);
    }
  }
  G.raidT -= dt;
  if (G.raidT <= 0) {
    G.wave++;
    G.raidT = 95 + Math.random() * 45;
    const side = Math.random() < 0.5 ? 3 : W - 4,
      n = Math.min(16, 3 + Math.round(G.wave * 1.6)),
      bee = G.species === "bee";
    if (G.wave % 3 === 0) {
      const m = spawnEnemy("beetle", side);
      if (spawnEnemy("beetle", side + (side < 10 ? 3 : -3)) && G.wave > 3)
        spawnEnemy("beetle", side);
      logEv(
        "Stag beetles lumber in from the " + (side < 10 ? "west" : "east"),
        true,
      );
    } else if (enemies.some((e) => e.role === "nest")) {
      for (const nn of enemies.filter((e) => e.role === "nest")) {
        let k = 0;
        for (const e of enemies)
          if (e.home === nn && !e.dead) {
            e.raid = true;
            e.tgt = null;
            e.rt = 0;
            k++;
          }
        for (let i = 0, ex = 1 + Math.floor(G.wave / 2); i < ex; i++) {
          const r = nestSpawn(nn);
          if (r) {
            r.raid = true;
            k++;
          }
        }
        logEv(
          "The " +
            (nn.x < nest.x ? "western" : "eastern") +
            " raider colony sends " +
            k +
            (bee ? " wasps" : " raiders") +
            " to attack",
          true,
        );
      }
    } else {
      let k = 0;
      for (let i = 0; i < n; i++)
        if (
          spawnEnemy(
            bee ? "wasp" : "raider",
            clamp(side + (side < 10 ? i % 4 : -(i % 4)), 2, W - 3),
          )
        )
          k++;
      logEv(
        (bee ? "Wasp raid" : "Red raiders") +
          " (" +
          k +
          ") attacking from the " +
          (side < 10 ? "west" : "east"),
        true,
      );
    }
  }
}
