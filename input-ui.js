// ====================== INPUT, UI AND MAIN LOOP ======================
// Mouse and keyboard, selection and orders, HUD panels, new game setup and the frame loop.
const $ = (id) => document.getElementById(id);
const input = {
  drag: null,
  box: null,
  hover: null,
  keys: {},
  down: null,
  pan: null,
  mx: 0,
  my: 0,
};
let selected = [],
  selEnemy = null,
  groups = {},
  started = false,
  lastDigit = 0,
  lastDigitT = 0;
function toast(t, bad) {
  const box = $("toasts");
  const d = document.createElement("div");
  d.className = "toast" + (bad ? " bad" : "");
  d.textContent = t;
  box.appendChild(d);
  setTimeout(() => d.remove(), 4200);
  while (box.children.length > 3) box.firstChild.remove();
}
function s2w(sx, sy) {
  return { x: (sx - cw / 2) / cam.z + cam.x, y: (sy - ch / 2) / cam.z + cam.y };
}
function s2t(sx, sy) {
  const w = s2w(sx, sy);
  return {
    x: clamp(Math.floor(w.x / T), 0, W - 1),
    y: clamp(Math.floor(w.y / T), 0, H - 1),
    fx: w.x / T,
    fy: w.y / T,
  };
}
function dragRect() {
  const a = input.drag;
  return {
    x0: Math.min(a.sx, a.ex),
    x1: Math.max(a.sx, a.ex),
    y0: Math.min(a.sy, a.ey),
    y1: Math.max(a.sy, a.ey),
  };
}

// ---- selection
function setSel(list) {
  for (const a of ants) a.sel = false;
  selected = list;
  for (const u of list) u.sel = true;
  selEnemy = null;
  lastSelHtml = "";
}
function pickAnt(fx, fy, includeQueen) {
  const rad = Math.max(1.6, 10 / cam.z / T);
  let b = null,
    bd = rad * rad;
  for (const a of ants) {
    if (a.dead || (a.role === "queen" && !includeQueen)) continue;
    const d = (a.x - fx) ** 2 + (a.y - fy) ** 2;
    if (d < bd) {
      bd = d;
      b = a;
    }
  }
  return b;
}
function pickEnemy(fx, fy) {
  const rad = Math.max(1.8, 12 / cam.z / T);
  let b = null,
    bd = rad * rad;
  for (const e of enemies) {
    if (e.dead) continue;
    const d = (e.x - fx) ** 2 + (e.y - fy) ** 2;
    if (d < bd) {
      bd = d;
      b = e;
    }
  }
  return b;
}
function boxSelect(b) {
  const a = s2w(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1)),
    c = s2w(Math.max(b.x0, b.x1), Math.max(b.y0, b.y1));
  return ants.filter(
    (u) =>
      !u.dead &&
      u.role !== "queen" &&
      u.x * T >= a.x &&
      u.x * T <= c.x &&
      u.y * T >= a.y &&
      u.y * T <= c.y,
  );
}

// ---- orders
function clearUnitState(u) {
  releaseJob(u);
  u.path = null;
  u.st = "idle";
  u.t = 0;
}
function orderMove(fx, fy, amove) {
  const L = selected.filter((u) => !u.dead && u.role !== "queen"),
    n = L.length;
  if (!n) return;
  const spread = Math.min(5, 1 + n * 0.22);
  for (const u of L) {
    clearUnitState(u);
    u.cmd = {
      type: amove ? "amove" : "move",
      x: fx + (Math.random() - 0.5) * spread * 2,
      y: fy + (Math.random() - 0.5) * Math.min(2, spread),
    };
    u.amoveHit = false;
  }
  markFlash(fx, fy, amove ? "#e0583f" : "#b6f04a");
}
function orderAttack(e) {
  for (const u of selected) {
    if (u.dead || u.role === "queen") continue;
    clearUnitState(u);
    u.cmd = { type: "attack", target: e };
  }
  markFlash(e.x, e.y, "#e0583f");
}
function markFlash(x, y, c) {
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * 6.28;
    parts.push({
      x,
      y,
      vx: Math.cos(a) * 5,
      vy: Math.sin(a) * 5 - 1,
      l: 0.5,
      c,
      s: 1.8,
    });
  }
}
function changeRole(u, role) {
  const S = STATS[role],
    f = u.hp / u.maxhp;
  releaseJob(u);
  u.role = role;
  u.maxhp = S.hp;
  u.hp = S.hp * f;
  u.spd = S.spd * (u.fly ? 1.25 : 1);
  u.atk = S.atk;
  u.rng = S.rng;
  u.cd = S.cd;
  u.dig = role === "worker" ? 1 : 0.5;
  u.st = "idle";
  u.path = null;
  u.cmd = null;
  u.t = 0;
  u.carry = null;
  u.src = null;
}

// ---- designation tools
function applyTool(r, tool) {
  let n = 0,
    blocked = 0;
  const rt = tool.startsWith("room") ? +tool.slice(4) : 0;
  for (let y = r.y0; y <= r.y1; y++)
    for (let x = r.x0; x <= r.x1; x++) {
      const i = y * W + x,
        t = tiles[i];
      if (tool === "dig") {
        if (DIGSEC[t]) {
          if (!desig[i]) {
            desig[i] = 1;
            own[i] = 0;
            n++;
          }
        } else if (t === STONE || t === BED) blocked++;
      } else if (tool === "wall") {
        if (
          t === AIR &&
          (dug[i] || y > surf0[x]) &&
          !occ[i] &&
          !room[i] &&
          !desig[i]
        ) {
          desig[i] = 2;
          own[i] = 0;
          n++;
        }
      } else if (tool === "cancel") {
        if (desig[i] || (room[i] && room[i] !== 4)) {
          if (resv[i]) {
            const o = ants.find((a) => a.id === resv[i]);
            if (o) {
              clearUnitState(o);
            }
            resv[i] = 0;
          }
          desig[i] = 0;
          if (room[i] !== 4) {
            room[i] = 0;
            built[i] = 0;
          }
          n++;
        }
      } else if (rt) {
        if (room[i] === 4) continue;
        if (!((t === AIR && dug[i]) || DIGSEC[t])) {
          if (t === STONE || t === BED) blocked++;
          continue;
        }
        if (y <= surf0[x] + 1) continue;
        if (room[i] !== rt) {
          room[i] = rt;
          built[i] = 0;
        }
        own[i] = 0;
        if (DIGSEC[t] && !desig[i]) desig[i] = 1;
        n++;
      }
    }
  if (!n && blocked)
    toast("Stone and bedrock cannot be dug. Mark dirt, sand or clay.");
  else if (!n && rt)
    toast("Rooms go underground, inside tunnels or on diggable soil.");
  recount();
}
function planner(K) {
  if (G.over || K.dead) return;
  if (K.team === 0 && !$("auto").checked) return;
  if (K.jobs > 0) return;
  if (!unitsOf(K).some((a) => a.role === "worker" && !a.dead)) return;
  const free = K.bedCap - K.bedUsed;
  let type;
  if (K.bedCap < 12 || free < 2) type = 1;
  else if (K.food > K.cap * 0.8) type = 2;
  else if (!K.rt[3].length && roleCounts(K).soldier > 2) type = 3;
  else type = Math.random() < 0.5 ? 1 : 2;
  if (K.rt[1].length > 90 && type === 1) type = 2;
  if (K.rt[2].length > 70 && type === 2) return;
  const all = [].concat(K.rt[1], K.rt[2], K.rt[3], K.rt[4]);
  if (!all.length) return;
  const dirs = [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, 1],
  ];
  for (let att = 0; att < 40; att++) {
    const s = all[Math.floor(Math.random() * all.length)],
      sx = s % W,
      sy = (s / W) | 0,
      d = dirs[Math.floor(Math.random() * dirs.length)],
      len = 2 + Math.floor(Math.random() * 4),
      cells = [],
      ch = [];
    for (let k = 1; k <= len; k++) cells.push([sx + d[0] * k, sy + d[1] * k]);
    const ex = sx + d[0] * len,
      ey = sy + d[1] * len;
    if (d[1] === 1) {
      for (let yy = 1; yy <= 2; yy++)
        for (let xx = -2; xx <= 2; xx++) ch.push([ex + xx, ey + yy]);
    } else {
      for (let xx = 1; xx <= 5; xx++)
        for (let yy = 0; yy <= 1; yy++) ch.push([ex + d[0] * xx, ey + yy]);
    }
    let ok = true;
    for (const [x, y] of cells.concat(ch)) {
      if (!inb(x, y) || y <= surf0[x] + 7) {
        ok = false;
        break;
      }
      const i = y * W + x,
        t = tiles[i];
      if (room[i] || desig[i] || !(DIGSEC[t] || (t === AIR && dug[i]))) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    for (const [x, y] of cells) {
      const i = y * W + x;
      own[i] = K.id;
      if (DIGSEC[tiles[i]]) desig[i] = 1;
    }
    for (const [x, y] of ch) {
      const i = y * W + x;
      own[i] = K.id;
      room[i] = type;
      built[i] = 0;
      if (DIGSEC[tiles[i]]) desig[i] = 1;
    }
    recount();
    return;
  }
}

// ---- pointer input
cv.addEventListener("contextmenu", (e) => e.preventDefault());
cv.addEventListener("pointerdown", (e) => {
  if (!started || G.over) return;
  cv.setPointerCapture(e.pointerId);
  camGoal.on = false;
  const t = s2t(e.clientX, e.clientY);
  if (e.button === 1 || (e.button === 0 && input.keys[" "])) {
    input.pan = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y };
    return;
  }
  if (e.button === 2) {
    if (G.tool !== "select" && G.tool !== "attack") {
      setTool("select");
      return;
    }
    if (!selected.length) return;
    const en = pickEnemy(t.fx, t.fy);
    if (en) orderAttack(en);
    else orderMove(t.fx, t.fy, false);
    return;
  }
  if (e.button !== 0) return;
  if (G.tool === "select" || G.tool === "attack")
    input.down = { x: e.clientX, y: e.clientY, shift: e.shiftKey };
  else input.drag = { sx: t.x, sy: t.y, ex: t.x, ey: t.y };
});
cv.addEventListener("pointermove", (e) => {
  input.mx = e.clientX;
  input.my = e.clientY;
  const t = s2t(e.clientX, e.clientY);
  input.hover = t;
  if (input.pan) {
    cam.x = clamp(input.pan.cx - (e.clientX - input.pan.x) / cam.z, 0, W * T);
    cam.y = clamp(input.pan.cy - (e.clientY - input.pan.y) / cam.z, 0, H * T);
    return;
  }
  if (input.drag) {
    input.drag.ex = t.x;
    input.drag.ey = t.y;
  }
  if (
    input.down &&
    Math.hypot(e.clientX - input.down.x, e.clientY - input.down.y) > 6
  )
    input.box = {
      x0: input.down.x,
      y0: input.down.y,
      x1: e.clientX,
      y1: e.clientY,
    };
});
cv.addEventListener("pointerup", (e) => {
  if (input.pan) {
    input.pan = null;
    return;
  }
  if (input.drag) {
    const r = dragRect();
    applyTool(r, G.tool);
    input.drag = null;
    return;
  }
  if (input.down) {
    const t = s2t(e.clientX, e.clientY);
    if (G.tool === "attack") {
      const en = pickEnemy(t.fx, t.fy);
      if (selected.length) {
        if (en) orderAttack(en);
        else orderMove(t.fx, t.fy, true);
      }
      setTool("select");
    } else if (input.box) {
      const L = boxSelect(input.box);
      setSel(input.down.shift ? [...new Set(selected.concat(L))] : L);
      for (const u of selected) u.sel = true;
    } else {
      const a = pickAnt(t.fx, t.fy, true);
      if (a) {
        const now = performance.now();
        if (a.role !== "queen" && a._ct && now - a._ct < 350) {
          const vis = ants.filter(
            (u) =>
              u.role === a.role &&
              Math.abs(u.x * T - cam.x) < cw / 2 / cam.z &&
              Math.abs(u.y * T - cam.y) < ch / 2 / cam.z,
          );
          setSel(vis);
        } else
          setSel(input.down.shift ? [...new Set(selected.concat([a]))] : [a]);
        a._ct = now;
      } else {
        const en = pickEnemy(t.fx, t.fy);
        setSel([]);
        selEnemy = en || null;
      }
    }
    input.down = null;
    input.box = null;
  }
});
cv.addEventListener("pointerleave", () => {
  input.hover = null;
});
cv.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    camGoal.on = false;
    const b = s2w(e.clientX, e.clientY);
    cam.z = clamp(cam.z * Math.exp(-e.deltaY * 0.0013), 0.1, 6);
    cam.x = clamp(b.x - (e.clientX - cw / 2) / cam.z, 0, W * T);
    cam.y = clamp(b.y - (e.clientY - ch / 2) / cam.z, 0, H * T);
  },
  { passive: false },
);
mini.addEventListener("pointerdown", (e) => {
  const r = mini.getBoundingClientRect();
  camGoal.on = false;
  cam.x = ((e.clientX - r.left) / r.width) * W * T;
  cam.y = ((e.clientY - r.top) / r.height) * H * T;
  mini.setPointerCapture(e.pointerId);
  mini._d = true;
});
mini.addEventListener("pointermove", (e) => {
  if (!mini._d) return;
  const r = mini.getBoundingClientRect();
  cam.x = clamp(((e.clientX - r.left) / r.width) * W * T, 0, W * T);
  cam.y = clamp(((e.clientY - r.top) / r.height) * H * T, 0, H * T);
});
mini.addEventListener("pointerup", () => {
  mini._d = false;
});

// ---- tools, views, speed
function setTool(t) {
  G.tool = t;
  document
    .querySelectorAll("#tools button")
    .forEach((b) => b.classList.toggle("on", b.dataset.t === t));
  cv.style.cursor = t === "select" ? "default" : "crosshair";
}
document
  .querySelectorAll("#tools button")
  .forEach((b) => b.addEventListener("click", () => setTool(b.dataset.t)));
function setView(m) {
  view.mode = m;
  $("vWorld").classList.toggle("on", m === "world");
  $("vColony").classList.toggle("on", m === "colony");
  camGoal.on = true;
  if (m === "world") {
    camGoal.x = (W * T) / 2;
    camGoal.y = (H * T) / 2;
    camGoal.z = Math.min(cw / (W * T), ch / (H * T)) * 0.98;
  } else {
    camGoal.x = nest.x * T;
    camGoal.y = (nest.y + 8) * T;
    camGoal.z = clamp(ch / (34 * T), 1.6, 4.5);
  }
}
$("vWorld").onclick = () => setView("world");
$("vColony").onclick = () => setView("colony");
function setSpeed(s) {
  G.paused = s === 0;
  if (s) G.speed = s;
  document
    .querySelectorAll("#speedSeg button")
    .forEach((b) =>
      b.classList.toggle(
        "on",
        (+b.dataset.s === 0 && G.paused) ||
          (+b.dataset.s === G.speed && !G.paused && +b.dataset.s !== 0),
      ),
    );
}
document
  .querySelectorAll("#speedSeg button")
  .forEach((b) => b.addEventListener("click", () => setSpeed(+b.dataset.s)));
function toggleOv(o) {
  const k = { ph: "ph", path: "paths", room: "rooms" }[o];
  G[k] = !G[k];
  document.querySelector(`#ovSeg [data-o="${o}"]`).classList.toggle("on", G[k]);
}
document
  .querySelectorAll("#ovSeg button")
  .forEach((b) => b.addEventListener("click", () => toggleOv(b.dataset.o)));
$("btnSide").onclick = () => {
  const s = $("side");
  if (innerWidth > 820) s.hidden = !s.hidden;
  else s.classList.toggle("open");
};
["W", "F", "S"].forEach((k) =>
  $("r" + k).addEventListener("input", () => {
    C.ratio[k.toLowerCase()] = +$("r" + k).value;
    $("r" + k + "v").textContent = $("r" + k).value;
  }),
);
$("btnNew").onclick = () => {
  $("start").style.display = "flex";
  started = false;
  $("over").style.display = "none";
};
$("btnAgain").onclick = $("btnNew").onclick;
function randSeed() {
  $("seedIn").value = String(Math.floor(Math.random() * 90000) + 10000);
}
$("btnDice").onclick = randSeed;
randSeed();
$("btnStart").onclick = () => {
  const t = $("seedIn").value.trim() || "1";
  let s = /^\d+$/.test(t) ? parseInt(t, 10) : 0;
  if (!/^\d+$/.test(t)) for (const c of t) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  startGame(
    document.querySelector("input[name=sp]:checked").value,
    s,
    $("peace").checked,
  );
  $("start").style.display = "none";
};

addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" && e.target.type === "text") return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  input.keys[k] = true;
  if (!started) return;
  if (k === " ") {
    e.preventDefault();
    setSpeed(G.paused ? G.speed : 0);
  } else if (k === "Tab") {
    e.preventDefault();
    setView(view.mode === "world" ? "colony" : "world");
  } else if (k === "Escape") {
    setTool("select");
    setSel([]);
  } else if (/^[1-9]$/.test(k)) {
    const n = +k;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      groups[n] = selected.filter((u) => !u.dead);
      toast("Group " + n + " saved (" + groups[n].length + ")");
    } else if (groups[n]) {
      const L = groups[n].filter((u) => !u.dead);
      groups[n] = L;
      setSel(L);
      const now = performance.now();
      if (lastDigit === n && now - lastDigitT < 400 && L.length) {
        camGoal.on = true;
        camGoal.x = L[0].x * T;
        camGoal.y = L[0].y * T;
        camGoal.z = Math.max(cam.z, 2);
      }
      lastDigit = n;
      lastDigitT = now;
    }
  } else if (!e.ctrlKey && !e.metaKey) {
    const m = {
      v: "select",
      a: "attack",
      d: "dig",
      w: "wall",
      x: "cancel",
      n: "room1",
      p: "room2",
      b: "room3",
    };
    if (m[k] && !(k === "w" && false)) setTool(m[k]);
    else if (k === "q") {
      for (const u of selected) {
        u.cmd = null;
        clearUnitState(u);
      }
    } else if (k === "f") toggleOv("ph");
    else if (k === "h") toggleOv("path");
    else if (k === "r") toggleOv("room");
    else if (k === "+" || k === "=") {
      camGoal.on = false;
      cam.z = clamp(cam.z * 1.2, 0.1, 6);
    } else if (k === "-") {
      camGoal.on = false;
      cam.z = clamp(cam.z / 1.2, 0.1, 6);
    }
  }
});
addEventListener("keyup", (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  input.keys[k] = false;
});
addEventListener("blur", () => {
  input.keys = {};
});
addEventListener("resize", () => {
  resize();
  if (camGoal.on) setView(view.mode);
});

// ---- HUD
let lastSelHtml = "";
const roleName = (r) =>
  r === "forager"
    ? NAMES[G.species].forager
    : r === "worker"
      ? "Worker"
      : r === "soldier"
        ? "Soldier"
        : r === "queen"
          ? "Queen"
          : ETYPES[r]
            ? ETYPES[r].name
            : r;
function hud() {
  const rc = roleCounts(C),
    hostile = enemies.filter(
      (e) =>
        e.role !== "prey" &&
        Math.abs(e.x - nest.x) < 45 &&
        Math.abs(e.y - nest.y) < 60,
    ).length,
    day = Math.floor(G.time / 320) + 1,
    m = Math.floor((G.time % 320) / 5.33),
    tm =
      Math.floor(G.time / 60) +
      ":" +
      String(Math.floor(G.time % 60)).padStart(2, "0");
  $("rFood").textContent = Math.floor(C.food);
  $("rDirt").textContent = C.dirt;
  $("rPop").textContent = ants.length;
  $("rBrood").textContent = C.brood.length;
  $("rThreat").textContent = hostile;
  $("rThreatBox").classList.toggle("bad", hostile > 0);
  $("rTime").textContent = "D" + day + " " + tm;
  $("pW").textContent = rc.worker;
  $("pF").textContent = rc.forager;
  $("pS").textContent = rc.soldier;
  $("pB").textContent = C.brood.length;
  $("sFood").textContent = Math.floor(C.food) + "/" + C.cap;
  $("sFoodBar").style.width = clamp((C.food / C.cap) * 100, 0, 100) + "%";
  $("sBeds").textContent = C.bedUsed + "/" + C.bedCap;
  $("sBedBar").style.width = C.bedCap
    ? clamp((C.bedUsed / C.bedCap) * 100, 0, 100) + "%"
    : "0";
  $("sJobs").textContent = C.jobs;
  $("log").innerHTML = C.log
    .map((t) => "<div>" + t.replace(/</g, "&lt;") + "</div>")
    .join("");
  rivalPanel();
  selPanel();
}
function rivalPanel() {
  const R = colonies.filter((K) => K !== C),
    h = R.length
      ? R.map((K) =>
          K.dead
            ? `<div class="row" style="opacity:.5"><span>${K.nest.x < nest.x ? "West" : "East"} colony</span><b>fallen</b></div>`
            : `<button class="rv" data-k="${K.id}" style="width:100%;text-align:left;display:flex;justify-content:space-between;margin-bottom:4px"><span>${K.nest.x < nest.x ? "West" : "East"}, ${Math.abs(K.nest.x - nest.x)} tiles</span><b class="mono">${K.n} ${G.species === "bee" ? "wasps" : "ants"}</b></button>`,
        ).join("")
      : '<div class="legend">No rivals.</div>';
  if (h !== rivalPanel.last) {
    rivalPanel.last = h;
    $("rivals").innerHTML = h;
  }
}
$("rivals").addEventListener("click", (e) => {
  const b = e.target.closest("button.rv");
  if (!b) return;
  const K = colonies[+b.dataset.k];
  if (!K) return;
  camGoal.on = true;
  camGoal.x = K.nest.x * T;
  camGoal.y = (K.nest.y + 8) * T;
  camGoal.z = Math.max(cam.z, 1.8);
});
function selPanel() {
  selected = selected.filter((u) => !u.dead);
  let h;
  if (selEnemy && selEnemy.dead) selEnemy = null;
  if (selEnemy) {
    const e = selEnemy;
    h = `<div class="grow"><div class="big">${ename(e)}</div><div class="sub">${e.role === "prey" ? "Harmless prey. Soldiers can hunt it for food." : e.col ? (e.role === "queen" ? "Rival queen. Kill her and the whole colony falls." : "Member of a rival colony. Its queen is deep in the nest.") : "Hostile. Right click with soldiers selected to attack."}</div><div class="algo">HP ${Math.ceil(e.hp)}/${e.maxhp}${e.armor ? " · armor " + e.armor : ""}</div></div>`;
  } else if (!selected.length) {
    h = `<div class="grow"><div class="big">Nothing selected</div><div class="sub">Drag a box to select. Right click to move or attack. D, W, N, P, B paint tunnels, walls and rooms.</div></div>`;
  } else if (selected.length === 1) {
    const u = selected[0];
    h =
      `<div class="grow"><div class="big">${roleName(u.role)}</div><div class="sub">HP ${Math.ceil(u.hp)}/${u.maxhp}${u.carry ? " · carrying " + (u.carry.k === "dirt" ? "soil" : NAMES[G.species].food.toLowerCase()) : ""}</div><div class="algo">${u.txt}</div></div>` +
      btns(u.role !== "queen");
  } else {
    const c = {},
      st = {};
    for (const u of selected) {
      c[u.role] = (c[u.role] || 0) + 1;
      st[u.txt] = (st[u.txt] || 0) + 1;
    }
    const top = Object.entries(st)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k, v]) => v + "× " + k)
      .join("<br>");
    h =
      `<div class="grow"><div class="big">${selected.length} selected</div><div class="sub">${Object.entries(
        c,
      )
        .map(
          ([k, v]) => v + " " + roleName(k).toLowerCase() + (v > 1 ? "s" : ""),
        )
        .join(", ")}</div><div class="algo">${top}</div></div>` + btns(true);
  }
  if (h !== lastSelHtml) {
    $("sel").innerHTML = h;
    lastSelHtml = h;
  }
}
function btns(show) {
  if (!show) return "";
  return `<div class="btns" style="align-self:center"><button data-act="stop">Stop (Q)</button><button data-act="r-worker">Make workers</button><button data-act="r-forager">Make ${NAMES[G.species].forager.toLowerCase()}s</button><button data-act="r-soldier">Make soldiers</button></div>`;
}
$("sel").addEventListener("click", (e) => {
  const a = e.target.dataset && e.target.dataset.act;
  if (!a) return;
  if (a === "stop") {
    for (const u of selected) {
      u.cmd = null;
      clearUnitState(u);
    }
  } else if (a.startsWith("r-")) {
    for (const u of selected) if (u.role !== "queen") changeRole(u, a.slice(2));
  }
  lastSelHtml = "";
});

// ---- game lifecycle
function startGame(species, seed, peaceful) {
  G.species = species;
  G.seed = seed;
  G.peaceful = peaceful;
  G.time = 0;
  G.over = false;
  G.wave = 0;
  G.raidT = 170;
  G.preyT = 20;
  G.spiderT = 80;
  G.nestT = 20;
  G.nextId = 1;
  G.tickN = 0;
  ants.length = 0;
  enemies.length = 0;
  parts.length = 0;
  colonies.length = 1;
  C.brood.length = 0;
  C.food = 70;
  C.dirt = 0;
  C.layT = 3;
  C.queen = null;
  C.log = [];
  C.kills = 0;
  C.born = 0;
  C.n = 0;
  rivalPanel.last = "";
  selected = [];
  selEnemy = null;
  groups = {};
  lastSelHtml = "";
  const { sx, gy } = genWorld(seed);
  recount();
  const N = NAMES[species];
  $("pantryName").textContent = N.pantry;
  $("pFname").textContent = N.forager + "s";
  $("rFname").textContent = N.forager + "s";
  $("fLabel").textContent = N.food;
  const q = mkUnit(0, "queen", sx, gy + 10);
  q.st = "idle";
  const spots = C.rt[1].concat(C.rt[2], C.rt[4]);
  const put = (role, n) => {
    for (let k = 0; k < n; k++) {
      const t = spots[Math.floor(Math.random() * spots.length)];
      mkUnit(0, role, t % W, (t / W) | 0);
    }
  };
  put("worker", 8);
  put("forager", 6);
  put("soldier", 3);
  for (let k = 0; k < 2; k++) {
    const t = C.rt[1][k * 2];
    if (t !== undefined)
      C.brood.push({ x: t % W, y: (t / W) | 0, stage: 0, t: k * 3, tend: 0 });
  }
  if (!peaceful) {
    let k = 0;
    for (let i = 0; i < 2; i++) if (spawnRival(false)) k++;
    if (k)
      setTimeout(
        () =>
          toast(
            k +
              " rival " +
              (species === "bee" ? "wasp" : "ant") +
              " colonies share this world. Find them on the minimap (red squares).",
            true,
          ),
        2500,
      );
  }
  setTool("select");
  setView("colony");
  cam.x = camGoal.x;
  cam.y = camGoal.y;
  cam.z = camGoal.z;
  camGoal.on = false;
  started = true;
  setSpeed(1);
  toast(
    species === "bee"
      ? "Bumblebees nest underground. Press D and drag to mark tunnels."
      : "Press D and drag to mark tunnels. Workers will find their own way.",
  );
}
function simTick(dt) {
  G.time += dt;
  G.pathBudget = 8;
  G.tickN++;
  if (G.tickN % 3 === 0) {
    occ.fill(0);
    for (const a of ants) {
      const i = tileOf(a);
      if (i >= 0 && i < W * H && occ[i] < 250) occ[i]++;
    }
  }
  const n = ants.length,
    off = G.tickN % Math.max(1, n);
  for (let k = 0; k < n; k++) {
    const u = ants[(k + off) % n];
    if (!u || u.dead) continue;
    u.t -= dt;
    u.ctgt = null;
    unitAI(u, dt);
  }
  for (const e of enemies) {
    if (e.dead) continue;
    e.t -= dt;
    e.ctgt = null;
    if (e.col) unitAI(e, dt);
    else enemyAI(e, dt);
  }
  combatTick(dt);
  colonyTick(dt);
  director(dt);
  for (let k = parts.length - 1; k >= 0; k--) {
    const p = parts[k];
    p.x += p.vx * dt * 0.4;
    p.vy += 9 * dt;
    p.y += p.vy * dt * 0.4;
    p.l -= dt;
    if (p.l <= 0) parts.splice(k, 1);
  }
  if (G.tickN % 30 === 0) recount();
  if (G.tickN % 240 === 0) planner(C);
  for (const K of colonies)
    if (K !== C && !K.dead && (G.tickN + K.id * 53) % 300 === 0) planner(K);
  if (G.over && started) {
    $("over").style.display = "flex";
    $("overTxt").textContent =
      "The queen fell on day " +
      (Math.floor(G.time / 320) + 1) +
      ". Your colony raised " +
      C.born +
      " ants and defeated " +
      C.kills +
      " enemies.";
  }
}
let last = performance.now(),
  acc = 0,
  hudT = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (started) {
    const sp = (900 / cam.z) * dt;
    let mvx = 0,
      mvy = 0;
    const K = input.keys;
    if (K.a || K.ArrowLeft) mvx -= 1;
    if (K.d || K.ArrowRight) mvx += 1;
    if (K.w || K.ArrowUp) mvy -= 1;
    if (K.s || K.ArrowDown) mvy += 1;
    if (!K.Control && (mvx || mvy)) {
      camGoal.on = false;
      cam.x = clamp(cam.x + mvx * sp, 0, W * T);
      cam.y = clamp(cam.y + mvy * sp, 0, H * T);
    }
    if (!G.paused && !G.over) {
      acc += dt * G.speed;
      let n = 0;
      while (acc >= 1 / 30 && n < 8) {
        simTick(1 / 30);
        acc -= 1 / 30;
        n++;
      }
      if (n >= 8) acc = 0;
    }
    hudT += dt;
    if (hudT > 0.25) {
      hudT = 0;
      hud();
    }
  }
  if (camGoal.on) {
    const f = 1 - Math.pow(0.0004, dt);
    cam.x += (camGoal.x - cam.x) * f;
    cam.y += (camGoal.y - cam.y) * f;
    cam.z += (camGoal.z - cam.z) * f;
    if (
      Math.abs(camGoal.z - cam.z) < 0.002 &&
      Math.abs(camGoal.x - cam.x) < 0.5 &&
      Math.abs(camGoal.y - cam.y) < 0.5
    )
      camGoal.on = false;
  }
  render();
  requestAnimationFrame(frame);
}
// backdrop world behind the start screen
resize();
genWorld(12345);
G.species = "ant";
recount();
cam.z = Math.min(cw / (W * T), ch / (H * T)) * 0.98;
cam.x = (W * T) / 2;
cam.y = (H * T) / 2;
requestAnimationFrame(frame);
