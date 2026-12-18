// ====================== UNITS ======================
// Unit stats, creation and movement along planned paths.
// ---------- units
const STATS = {
  worker: { hp: 12, atk: 1.2, spd: 3.6, rng: 1.1, cd: 1 },
  forager: { hp: 10, atk: 1, spd: 4.6, rng: 1.1, cd: 1 },
  soldier: { hp: 34, atk: 4.5, spd: 4.2, rng: 1.25, cd: 0.8 },
  queen: { hp: 140, atk: 0, spd: 0, rng: 0, cd: 1 },
};
const ETYPES = {
  spider: {
    hp: 46,
    atk: 6,
    spd: 5.6,
    rng: 1.3,
    cd: 0.9,
    aggro: 13,
    armor: 0,
    fly: false,
    name: "Spider",
  },
  beetle: {
    hp: 150,
    atk: 11,
    spd: 2.1,
    rng: 1.5,
    cd: 1.3,
    aggro: 7,
    armor: 3,
    fly: false,
    name: "Stag beetle",
  },
  raider: {
    hp: 15,
    atk: 3.2,
    spd: 4.4,
    rng: 1.1,
    cd: 0.9,
    aggro: 9,
    armor: 0,
    fly: false,
    name: "Red raider",
  },
  wasp: {
    hp: 16,
    atk: 4,
    spd: 6,
    rng: 1.2,
    cd: 0.85,
    aggro: 12,
    armor: 0,
    fly: true,
    name: "Wasp",
  },
  prey: {
    hp: 26,
    atk: 0,
    spd: 1.3,
    rng: 0,
    cd: 1,
    aggro: 0,
    armor: 0,
    fly: false,
    name: "Caterpillar",
  },
};
function ename(e) {
  return e.col
    ? "Rival " +
        (e.role === "worker" ||
        e.role === "forager" ||
        e.role === "soldier" ||
        e.role === "queen"
          ? e.role
          : "raider")
    : ETYPES[e.role]
      ? ETYPES[e.role].name
      : e.role;
}
function mkUnit(team, role, x, y, K) {
  K = K || (team === 0 ? C : null);
  const E = team === 1 && !K ? ETYPES[role] : null,
    S = E || STATS[role] || ETYPES[role];
  const fly = team === 0 || K ? G.species === "bee" : ETYPES[role].fly;
  const u = {
    id: G.nextId++,
    team,
    role,
    col: K,
    x: x + 0.5,
    y: y + 0.5,
    hp: S.hp,
    maxhp: S.hp,
    spd: S.spd * ((team === 0 || K) && fly ? 1.25 : 1),
    atk: S.atk,
    rng: S.rng,
    cd: S.cd,
    armor: S.armor || 0,
    fly,
    path: null,
    pi: 0,
    st: "idle",
    t: Math.random(),
    carry: null,
    job: null,
    cmd: null,
    fx: 1,
    fy: 0,
    ux: 0,
    uy: -1,
    hx: 1,
    hy: 0,
    atkcd: 0,
    sel: false,
    ti: -1,
    txt: "Idle",
    tgt: null,
    rt: 0,
    ph: 0,
    wd: Math.random() < 0.5 ? -1 : 1,
    flash: 0,
    anim: Math.random() * 6,
    dead: false,
    last: -1,
  };
  u.dig = role === "worker" ? 1 : 0.5;
  if (team === 0) ants.push(u);
  else enemies.push(u);
  if (role === "queen" && K) K.queen = u;
  return u;
}
function logEv(t, bad) {
  C.log.unshift(t);
  if (C.log.length > 6) C.log.pop();
  toast(t, bad);
}

function follow(u, dt) {
  if (!u.path || u.pi >= u.path.length) return 1;
  let rem = u.spd * dt * (u.carry && !u.fly ? 0.85 : 1);
  while (rem > 0 && u.pi < u.path.length) {
    const i = u.path[u.pi];
    if (tiles[i] !== AIR || (!u.fly && !walk[i])) {
      u.path = null;
      return 2;
    }
    const tx = (i % W) + 0.5,
      ty = ((i / W) | 0) + 0.5,
      dx = tx - u.x,
      dy = ty - u.y,
      d = Math.hypot(dx, dy);
    if (d < 1e-4) {
      u.pi++;
      continue;
    }
    u.hx = dx / d;
    u.hy = dy / d;
    if (d <= rem) {
      u.x = tx;
      u.y = ty;
      rem -= d;
      u.pi++;
      onTile(u, i);
    } else {
      u.x += u.hx * rem;
      u.y += u.hy * rem;
      rem = 0;
    }
  }
  return u.pi >= u.path.length ? 1 : 0;
}
function onTile(u, i) {
  u.ti = i;
  if ((u.team === 0 || u.col) && u.carry && u.carry.k === "food" && u.ph > 0) {
    foodPh[i] = Math.min(6, foodPh[i] + u.ph);
    u.ph *= 0.988;
  }
}
function setPath(u, p) {
  u.path = p;
  u.pi = 0;
}
function tileOf(u) {
  return Math.floor(u.y) * W + Math.floor(u.x);
}
function planTo(u, gx, gy, goalFn, maxN) {
  if (G.pathBudget <= 0) return null;
  G.pathBudget--;
  let sx = Math.floor(u.x),
    sy = Math.floor(u.y);
  if (!passable(sy * W + sx, u.fly)) {
    const n = nearPassable(sx + 0.5, sy + 0.5, u.fly, 3);
    if (n < 0) return null;
    sx = n % W;
    sy = (n / W) | 0;
    u.x = sx + 0.5;
    u.y = sy + 0.5;
  }
  return astar(sx, sy, gx, gy, u.fly, goalFn, maxN);
}
const adjGoal = (tx, ty) => (c) => {
  const cx = c % W,
    cy = (c / W) | 0;
  return Math.abs(cx - tx) <= 1 && Math.abs(cy - ty) <= 1;
};
