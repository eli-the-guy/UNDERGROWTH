// ====================== RENDERING ======================
let dpr = 1,
  cw = 0,
  ch = 0;
const cam = { x: (W * T) / 2, y: (H * T) / 2, z: 0.8 },
  camGoal = { x: cam.x, y: cam.y, z: cam.z, on: false };
const view = { mode: "colony" };
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  cw = innerWidth;
  ch = innerHeight;
  cv.width = Math.round(cw * dpr);
  cv.height = Math.round(ch * dpr);
}
function drawRoomTile() {}
const lerp = (a, b, t) => a + (b - a) * t;
function mix(a, b, t) {
  return `rgb(${lerp(a[0], b[0], t) | 0},${lerp(a[1], b[1], t) | 0},${lerp(a[2], b[2], t) | 0})`;
}
const clouds = [];
for (let i = 0; i < Math.round(W / 27); i++)
  clouds.push({
    x: Math.random() * W * T,
    y: (8 + Math.random() * 26) * T,
    s: 0.6 + Math.random() * 1.1,
    v: 2 + Math.random() * 4,
  });
const stars = [];
for (let i = 0; i < Math.round(W * 0.4); i++)
  stars.push({
    x: Math.random() * W * T,
    y: Math.random() * 40 * T,
    r: Math.random() * 1.2 + 0.3,
  });
const FLC = ["#f6d24a", "#f08cc0", "#f5f2ea", "#b08cf0", "#f58a4a"];

function skyState() {
  const t = ((G.time / 320) % 1) + 0.28,
    sunH = Math.sin((t - 0.25) * Math.PI * 2),
    day = clamp(0.5 + sunH * 1.3, 0, 1);
  return { t: t % 1, sunH, day };
}
function drawSky(sk) {
  const topN = [10, 14, 38],
    topD = [84, 156, 214],
    horN = [30, 34, 66],
    horD = [188, 224, 240],
    dusk = [238, 150, 90];
  const dk = 1 - Math.abs(sk.day - 0.5) * 2;
  const g = ctx.createLinearGradient(0, -1400, 0, (surf0[nest.x] + 2) * T);
  const top = [
    lerp(topN[0], topD[0], sk.day),
    lerp(topN[1], topD[1], sk.day),
    lerp(topN[2], topD[2], sk.day),
  ];
  let hor = [
    lerp(horN[0], horD[0], sk.day),
    lerp(horN[1], horD[1], sk.day),
    lerp(horN[2], horD[2], sk.day),
  ];
  const dd = clamp(dk * 1.1 - 0.2, 0, 0.6);
  hor = [
    lerp(hor[0], dusk[0], dd),
    lerp(hor[1], dusk[1], dd),
    lerp(hor[2], dusk[2], dd),
  ];
  g.addColorStop(0, mix(top, top, 0));
  g.addColorStop(1, mix(hor, hor, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-W * T, -1400, W * T * 3, 1400 + H * T + W * T);
  if (sk.day < 0.5) {
    ctx.fillStyle = "#fff";
    ctx.globalAlpha = (0.5 - sk.day) * 2;
    for (const s of stars) {
      ctx.fillRect(s.x, s.y - 300, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }
  // sun and moon on an arc
  const gy = (surf0[nest.x] + 2) * T,
    u = (sk.t % 0.5) / 0.5,
    ax = u * W * T,
    ay = gy - Math.sin(u * Math.PI) * 36 * T;
  if (sk.t < 0.5) {
    ctx.fillStyle = "rgba(255,230,150,.25)";
    ctx.beginPath();
    ctx.arc(ax, ay, 34, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#fff3b0";
    ctx.beginPath();
    ctx.arc(ax, ay, 16, 0, 7);
    ctx.fill();
  } else {
    ctx.fillStyle = "#e8ecf5";
    ctx.beginPath();
    ctx.arc(ax, ay, 12, 0, 7);
    ctx.fill();
    ctx.fillStyle = "rgba(20,24,50,.5)";
    ctx.beginPath();
    ctx.arc(ax + 4, ay - 2, 10, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = `rgba(255,255,255,${0.35 + sk.day * 0.5})`;
  for (const c of clouds) {
    const x = ((c.x + G.time * c.v) % (W * T + 400)) - 200;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.ellipse(
        x + k * 14 * c.s,
        c.y + (k % 2) * -4,
        16 * c.s,
        8 * c.s,
        0,
        0,
        7,
      );
      ctx.fill();
    }
  }
}
function visTiles() {
  const x0 = clamp(Math.floor((cam.x - cw / 2 / cam.z) / T) - 1, 0, W - 1),
    x1 = clamp(Math.ceil((cam.x + cw / 2 / cam.z) / T) + 1, 0, W - 1),
    y0 = clamp(Math.floor((cam.y - ch / 2 / cam.z) / T) - 1, 0, H - 1),
    y1 = clamp(Math.ceil((cam.y + ch / 2 / cam.z) / T) + 1, 0, H - 1);
  return { x0, x1, y0, y1 };
}
function supportNormal(x, y) {
  let nx = 0,
    ny = 0;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++)
      if ((dx || dy) && solidAt(x + dx, y + dy)) {
        const w = dx && dy ? 0.7 : 1;
        nx -= dx * w;
        ny -= dy * w;
      }
  const l = Math.hypot(nx, ny);
  return l < 0.01 ? null : [nx / l, ny / l];
}

function unitTarget(u) {
  if (u.ctgt && !u.ctgt.dead)
    return { x: u.ctgt.x, y: u.ctgt.y, c: "#ff5a40", ring: true };
  if (u.job !== null && u.job >= 0 && (u.st === "goJob" || u.st === "work")) {
    const j = u.job,
      d = desig[j],
      c =
        d === 1
          ? "#f4ab3a"
          : d === 2
            ? "#9fb4d0"
            : room[j]
              ? ROOMS[room[j]].c
              : "#f4ab3a";
    return {
      x: (j % W) + 0.5,
      y: ((j / W) | 0) + 0.5,
      c,
      prog:
        u.st === "work" && u.tmax ? clamp(1 - u.t / u.tmax, 0, 1) : undefined,
    };
  }
  if ((u.st === "goFood" || u.st === "harvest") && u.src && u.src.amt >= 1)
    return {
      x: u.src.x + 0.5,
      y: u.src.y + 0.5,
      c: "#8ee05a",
      prog:
        u.st === "harvest" && u.tmax
          ? clamp(1 - u.t / u.tmax, 0, 1)
          : undefined,
    };
  if (u.st === "tend" && u.tb)
    return { x: u.tb.x + 0.5, y: u.tb.y + 0.5, c: "#e8c76a" };
  if (u.st === "dump" && u.spot)
    return { x: u.spot.dx + 0.5, y: u.spot.dy + 0.5, c: "#b08050" };
  if (u.st === "return" && u.path && u.path.length) {
    const i = u.path[u.path.length - 1];
    return { x: (i % W) + 0.5, y: ((i / W) | 0) + 0.5, c: "#86b85a" };
  }
  if (u.cmd && u.cmd.type !== "attack" && u.cmd.x !== undefined && u.path)
    return { x: u.cmd.x, y: u.cmd.y, c: "#b6f04a" };
  return null;
}
function drawAnt(u, s) {
  const wt = u.anim,
    mv = u.path && u.pi < u.path.length;
  const rv = u.team === 1;
  const base = rv
    ? {
        worker: "#7a2a1a",
        forager: "#8a3320",
        soldier: "#54100a",
        queen: "#7a2038",
        raider: "#b3331f",
      }[u.role] || "#7a2a1a"
    : {
        worker: "#33241a",
        forager: "#5a2a1e",
        soldier: "#2b1414",
        queen: "#4a2a4a",
        raider: "#b3331f",
      }[u.role] || "#33241a";
  const hi = rv
    ? {
        worker: "#b4503a",
        forager: "#c4604a",
        soldier: "#a02a24",
        queen: "#c0607a",
        raider: "#e0604a",
      }[u.role] || "#b4503a"
    : {
        worker: "#5c4332",
        forager: "#8a4a34",
        soldier: "#7a2a24",
        queen: "#8c5a8c",
        raider: "#e0604a",
      }[u.role] || "#5c4332";
  const k =
    u.role === "soldier"
      ? 1.25
      : u.role === "queen"
        ? 1.9
        : u.role === "raider"
          ? 0.9
          : 1;
  ctx.scale(k, k);
  ctx.strokeStyle = base;
  ctx.lineWidth = 0.7;
  ctx.lineCap = "round";
  for (let l = 0; l < 3; l++) {
    const ph = wt * (mv ? 9 : 0) + l * 2.1,
      sw = Math.sin(ph) * (mv ? 1.1 : 0),
      x = -0.2 + l * 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + sw - 0.5 + (l - 1) * 0.8, -2.3);
    ctx.moveTo(x, 0);
    ctx.lineTo(x - sw + (l - 1) * 0.8, 2.4);
    ctx.stroke();
  }
  ctx.fillStyle = base;
  const ab = u.role === "queen" ? 3.4 : 2.2;
  ctx.beginPath();
  ctx.ellipse(-3.1, 0, ab, u.role === "queen" ? 2.3 : 1.6, 0, 0, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-0.2, 0, 1.5, 1.2, 0, 0, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(
    2.3,
    0,
    u.role === "soldier" ? 1.9 : 1.4,
    u.role === "soldier" ? 1.7 : 1.2,
    0,
    0,
    7,
  );
  ctx.fill();
  ctx.fillStyle = hi;
  ctx.fillRect(-3.8, -1, 1.6, 0.5);
  ctx.strokeStyle = base;
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  ctx.moveTo(3.3, -0.5);
  ctx.quadraticCurveTo(4.6, -2.4, 5.6, -2);
  ctx.moveTo(3.3, 0.5);
  ctx.quadraticCurveTo(4.6, 2, 5.6, 1.6);
  ctx.stroke();
  if (u.role === "soldier") {
    ctx.strokeStyle = "#a02a22";
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(4, -0.6);
    ctx.lineTo(5.6, -0.2);
    ctx.moveTo(4, 0.6);
    ctx.lineTo(5.6, 0.2);
    ctx.stroke();
  }
  if (u.role === "queen") {
    ctx.fillStyle = "rgba(235,230,255,.55)";
    ctx.beginPath();
    ctx.ellipse(-0.6, -1.5, 2.8, 1, -0.3, 0, 7);
    ctx.fill();
  }
}
function drawBee(u) {
  const fl = Math.sin(u.anim * 34) * 0.5 + 0.5,
    sold = u.role === "soldier",
    k = sold ? 1.2 : u.role === "queen" ? 1.9 : 1;
  ctx.scale(k, k);
  ctx.fillStyle = "rgba(225,240,255,.75)";
  ctx.beginPath();
  ctx.ellipse(-0.5, -2.6 - fl, 2.4, 1.1 + fl * 0.4, -0.4, 0, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0.6, -2.4 - fl * 0.7, 2, 0.9, 0.3, 0, 7);
  ctx.fill();
  ctx.fillStyle =
    u.role === "forager"
      ? "#f2b92a"
      : sold
        ? "#e8a020"
        : u.role === "queen"
          ? "#f6c84a"
          : "#efc23a";
  ctx.beginPath();
  ctx.ellipse(0, 0, 3.6, 2.5, 0, 0, 7);
  ctx.fill();
  ctx.fillStyle = "#2a1c10";
  ctx.fillRect(-1.6, -2.4, 1.1, 4.8);
  ctx.fillRect(0.7, -2.2, 1, 4.4);
  ctx.beginPath();
  ctx.arc(3.4, 0, 1.5, 0, 7);
  ctx.fill();
  if (sold) {
    ctx.fillStyle = "#d6402a";
    ctx.fillRect(-3.6, -0.4, 1.2, 0.8);
  }
  ctx.fillStyle = "rgba(255,255,255,.35)";
  ctx.fillRect(-1, -2, 2.2, 0.6);
}
function drawEnemy(u) {
  const rl = u.col && u.fly ? "wasp" : u.role;
  const mv = u.path && u.pi < u.path.length,
    wt = u.anim;
  ctx.lineCap = "round";
  if (rl === "spider") {
    ctx.strokeStyle = "#241833";
    ctx.lineWidth = 0.7;
    for (let l = 0; l < 4; l++) {
      const sw = Math.sin(wt * (mv ? 12 : 0) + l * 1.6) * 0.9;
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-0.5 + l * 0.9, 0);
        ctx.lineTo(-1.5 + l * 1.6 + sw, sd * 3.4 - sd * 0.4);
        ctx.lineTo(-2 + l * 2.1 + sw, sd * 5);
        ctx.stroke();
      }
    }
    ctx.fillStyle = "#32204a";
    ctx.beginPath();
    ctx.ellipse(-2, 0, 3.3, 2.7, 0, 0, 7);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(2, 0, 1.9, 1.6, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#d6402a";
    ctx.fillRect(3, -0.8, 0.7, 0.7);
    ctx.fillRect(3, 0.2, 0.7, 0.7);
    ctx.fillStyle = "#e8d070";
    ctx.fillRect(-3.2, -0.6, 1, 1.2);
  } else if (rl === "beetle") {
    ctx.strokeStyle = "#1c120c";
    ctx.lineWidth = 1;
    for (let l = 0; l < 3; l++) {
      const sw = Math.sin(wt * (mv ? 6 : 0) + l * 2) * 1.1;
      ctx.beginPath();
      ctx.moveTo(-1 + l * 2.2, 0);
      ctx.lineTo(-1.5 + l * 2.2 + sw, -4.4);
      ctx.moveTo(-1 + l * 2.2, 0);
      ctx.lineTo(-1.5 + l * 2.2 - sw, 4.4);
      ctx.stroke();
    }
    ctx.fillStyle = "#3a2416";
    ctx.beginPath();
    ctx.ellipse(-1, 0, 6.6, 4.1, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#5a3a24";
    ctx.beginPath();
    ctx.ellipse(-1.8, -1.2, 4.6, 1.4, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#24160c";
    ctx.beginPath();
    ctx.ellipse(6, 0, 2.6, 2.2, 0, 0, 7);
    ctx.fill();
    ctx.strokeStyle = "#24160c";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(7.5, -1);
    ctx.quadraticCurveTo(10.8, -3, 10.4, -0.2);
    ctx.moveTo(7.5, 1);
    ctx.quadraticCurveTo(10.8, 3, 10.4, 0.2);
    ctx.stroke();
  } else if (rl === "prey") {
    const wig = Math.sin(wt * 6) * 0.5;
    ctx.fillStyle = "#7fc44a";
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.arc(
        -4 + k * 2,
        Math.sin(wt * 5 + k) * 0.5 * (mv ? 1 : 0.3) + wig * 0,
        1.5,
        0,
        7,
      );
      ctx.fill();
    }
    ctx.fillStyle = "#4a8a2a";
    for (let k = 0; k < 5; k += 2) {
      ctx.fillRect(-4.4 + k * 2, -0.4, 0.8, 0.8);
    }
    ctx.fillStyle = "#3a2a1a";
    ctx.fillRect(5.3, -0.5, 0.8, 0.4);
    ctx.fillRect(5.3, 0.2, 0.8, 0.4);
  } else if (rl === "wasp") {
    const fl = Math.sin(wt * 38) * 0.5 + 0.5;
    ctx.fillStyle = "rgba(230,240,255,.7)";
    ctx.beginPath();
    ctx.ellipse(-0.4, -2.8 - fl, 3, 1, -0.4, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#f0d020";
    ctx.beginPath();
    ctx.ellipse(-0.5, 0, 4.4, 1.8, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#1a1408";
    for (let k = 0; k < 3; k++) ctx.fillRect(-3.2 + k * 1.9, -1.7, 0.9, 3.4);
    ctx.beginPath();
    ctx.arc(4, 0, 1.4, 0, 7);
    ctx.fill();
    ctx.fillRect(-5.8, -0.3, 1.8, 0.6);
  } else drawAnt(u, 1);
}
function drawNest(u) {
  const bee = G.species === "bee",
    x = u.x * T,
    g = (Math.floor(u.y) + 1) * T,
    s = 0.9 + (u.lvl || 1) * 0.14;
  ctx.save();
  ctx.translate(x, g);
  ctx.scale(s, s);
  if (!bee) {
    ctx.fillStyle = "#8a361f";
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.quadraticCurveTo(-12, -18, 0, -18);
    ctx.quadraticCurveTo(12, -18, 16, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#b4502e";
    ctx.beginPath();
    ctx.ellipse(-4, -10, 6.5, 4, -0.4, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#6a2614";
    for (let k = 0; k < 9; k++)
      ctx.fillRect(-12 + k * 3, -2 - ((k * 7) % 9), 1.4, 1.4);
    ctx.fillStyle = "#1c0e08";
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.8, 3.4, 0, Math.PI, 0);
    ctx.fill();
  } else {
    ctx.fillStyle = "#d9c99c";
    ctx.beginPath();
    ctx.ellipse(0, -12, 11, 12, 0, 0, 7);
    ctx.fill();
    ctx.strokeStyle = "#b8a574";
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.ellipse(0, -12, 11 - k * 2.5, 12, 0, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
    ctx.fillStyle = "#2a1c10";
    ctx.beginPath();
    ctx.ellipse(0, -1.5, 3.4, 2.4, 0, 0, 7);
    ctx.fill();
  }
  ctx.restore();
}
function drawUnit(u) {
  u.anim +=
    0.016 * (u.path && u.pi < u.path.length ? 1 : 0.2) * (u.fly ? 1.6 : 1);
  const mv = u.path && u.pi < u.path.length;
  if (mv || u.fx === undefined) {
    u.fx += (u.hx - u.fx) * 0.35;
    u.fy += (u.hy - u.fy) * 0.35;
    const l = Math.hypot(u.fx, u.fy) || 1;
    u.fx /= l;
    u.fy /= l;
  }
  let px = u.x * T,
    py = u.y * T;
  ctx.save();
  if (u.fly) {
    py += Math.sin(G.time * 5 + u.id) * 0.9 - 3 * 0;
    const flip = u.fx < 0 ? -1 : 1;
    ctx.translate(px, py);
    ctx.rotate(clamp(u.fy * flip * 0.5, -0.6, 0.6));
    ctx.scale(flip, 1);
  } else {
    const n = supportNormal(Math.floor(u.x), Math.floor(u.y)) || [0, -1];
    u.ux += (n[0] - u.ux) * 0.3;
    u.uy += (n[1] - u.uy) * 0.3;
    let ul = Math.hypot(u.ux, u.uy) || 1;
    let ux = u.ux / ul,
      uy = u.uy / ul;
    const dp = ux * u.fx + uy * u.fy;
    let ox = ux - dp * u.fx,
      oy = uy - dp * u.fy;
    const ol = Math.hypot(ox, oy);
    if (ol < 0.2) {
      ox = -u.fy;
      oy = u.fx;
    } else {
      ox /= ol;
      oy /= ol;
    }
    ctx.translate(px - ox * 2.1, py - oy * 2.1);
    ctx.transform(u.fx, u.fy, -ox, -oy, 0, 0);
    if (u.lunge > 0) ctx.translate((2 * u.lunge) / 0.12, 0);
  }
  const us = clamp(0.95 / cam.z, 1, 5);
  if (us > 1) ctx.scale(us, us);
  if (u.team === 0) {
    u.fly ? drawBee(u) : drawAnt(u);
  } else drawEnemy(u);
  if (u.flash > 0) {
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, 7);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (u.carry) {
    ctx.fillStyle =
      u.carry.k === "dirt"
        ? "#8a633f"
        : G.species === "bee"
          ? "#ffd34a"
          : "#e8b4a0";
    ctx.beginPath();
    ctx.arc(u.fly ? 4.4 : 5.4, u.fly ? 2.6 : -0.2, 1.5, 0, 7);
    ctx.fill();
  }
  ctx.restore();
}
function render() {
  const sk = skyState();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#150f0b";
  ctx.fillRect(0, 0, cw, ch);
  ctx.setTransform(
    dpr * cam.z,
    0,
    0,
    dpr * cam.z,
    dpr * (cw / 2 - cam.x * cam.z),
    dpr * (ch / 2 - cam.y * cam.z),
  );
  ctx.imageSmoothingEnabled = cam.z < 1;
  drawSky(sk);
  ctx.drawImage(terr, 0, 0);
  const V = visTiles(),
    colony = view.mode === "colony" || cam.z > 1.6;
  // decor
  for (const d of decor) {
    if (d.x < V.x0 || d.x > V.x1 || d.y < V.y0 - 8 || d.y > V.y1) continue;
    const px = d.x * T,
      gy = (d.y + 1) * T,
      sw = Math.sin(G.time * 1.7 + d.ph) * 1.3;
    if (d.k === "tuft") {
      ctx.strokeStyle = ["#5c9a34", "#78b244", "#4a8228"][d.c];
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(px + 1, gy);
      ctx.lineTo(px + sw * 0.6, gy - 4);
      ctx.moveTo(px + 3.5, gy);
      ctx.lineTo(px + 3.5 + sw, gy - 6);
      ctx.moveTo(px + 6, gy);
      ctx.lineTo(px + 6 + sw * 0.6, gy - 3.5);
      ctx.stroke();
    } else if (d.k === "flower") {
      const s = sourceAt.get(d.y * W + d.x),
        open = !s || s.amt >= 1;
      ctx.strokeStyle = "#4a8228";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(px + 4, gy);
      ctx.lineTo(px + 4 + sw, gy - 7);
      ctx.stroke();
      ctx.fillStyle = open ? FLC[d.c] : "#8a9a60";
      ctx.beginPath();
      ctx.arc(px + 4 + sw, gy - 8, open ? 2.6 : 1.5, 0, 7);
      ctx.fill();
      if (open) {
        ctx.fillStyle = "#e8a020";
        ctx.beginPath();
        ctx.arc(px + 4 + sw, gy - 8, 1, 0, 7);
        ctx.fill();
      }
    } else if (d.k === "mush") {
      const s = sourceAt.get(d.y * W + d.x),
        open = !s || s.amt >= 1;
      ctx.fillStyle = "#e8dcc0";
      ctx.fillRect(px + 3, gy - 3, 2, 3);
      ctx.fillStyle = open ? ["#c0503a", "#7a6ad0", "#d0a040"][d.c] : "#6a5a50";
      ctx.beginPath();
      ctx.ellipse(px + 4, gy - 3.5, 3.4, 2.2, 0, Math.PI, 0);
      ctx.fill();
      if (open) {
        ctx.fillStyle = "rgba(180,255,200,.18)";
        ctx.beginPath();
        ctx.arc(px + 4, gy - 3, 7, 0, 7);
        ctx.fill();
      }
    }
  }
  // food sources
  for (const s of sources) {
    if (
      s.x < V.x0 ||
      s.x > V.x1 ||
      s.y < V.y0 ||
      s.y > V.y1 ||
      s.amt < 1 ||
      s.kind === "flower" ||
      s.kind === "mushroom"
    )
      continue;
    const cx = s.x * T + 4,
      cy = s.y * T + 4,
      f = Math.min(1, 0.4 + (s.amt / s.max) * 0.6);
    if (s.kind === "berry") {
      ctx.fillStyle = "#c8283a";
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.arc(cx - 2 + k * 2, cy + 1.5 - (k % 2) * 1.5, 1.5 * f + 0.3, 0, 7);
        ctx.fill();
      }
    } else if (s.kind === "fruit") {
      ctx.fillStyle = "#e8782a";
      ctx.beginPath();
      ctx.arc(cx, cy, 3.2 * f, 0, 7);
      ctx.fill();
      ctx.fillStyle = "#4a8a2a";
      ctx.fillRect(cx - 0.5, cy - 4, 1, 2);
    } else if (s.kind === "crumb") {
      ctx.fillStyle = "#e0c890";
      for (let k = 0; k < 4; k++)
        ctx.fillRect(cx - 3 + k * 1.8, cy + 2 - (k % 2) * 1.6, 2 * f, 2 * f);
    } else {
      ctx.fillStyle = "#4a3a2e";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 1.5, 3.6, 2, 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = "#e8c070";
      ctx.fillRect(cx - 1, cy, 2, 1);
    }
  }
  // zones and designations
  const showRooms = G.rooms || colony;
  if (cam.z >= 0.45)
    for (let y = V.y0; y <= V.y1; y++)
      for (let x = V.x0; x <= V.x1; x++) {
        const i = y * W + x,
          r = room[i],
          d = desig[i];
        if (r && showRooms) {
          ctx.fillStyle = ROOMS[r].c;
          ctx.globalAlpha = built[i] ? (colony ? 0.2 : 0.16) : 0.1;
          ctx.fillRect(x * T, y * T, T, T);
          ctx.globalAlpha = 1;
          if (!built[i] && tiles[i] === AIR) {
            ctx.strokeStyle = ROOMS[r].c;
            ctx.lineWidth = 0.6;
            ctx.strokeRect(x * T + 0.5, y * T + 0.5, T - 1, T - 1);
          } else if (built[i] && colony) {
            ctx.fillStyle = ROOMS[r].c;
            ctx.globalAlpha = 0.55;
            if (r === 1) {
              ctx.fillRect(x * T + 1, y * T + T - 2, T - 2, 1);
            } else if (r === 2) {
              const fill = C.food / Math.max(1, C.cap),
                h = hash2(x, y, 13);
              if (h < fill * 1.1) {
                ctx.globalAlpha = 0.9;
                ctx.fillStyle = G.species === "bee" ? "#f2b92a" : "#c8b070";
                ctx.beginPath();
                ctx.arc(x * T + 4, y * T + 5.3, 2.4, 0, 7);
                ctx.fill();
              }
            } else if (r === 3) {
              ctx.fillRect(x * T + 3, y * T + T - 2, 2, 1);
            }
            ctx.globalAlpha = 1;
          }
        }
        if (d === 1) {
          ctx.fillStyle = "rgba(244,171,58,.32)";
          ctx.fillRect(x * T, y * T, T, T);
          ctx.strokeStyle = "#f4ab3a";
          ctx.lineWidth = 0.7;
          ctx.strokeRect(x * T + 0.5, y * T + 0.5, T - 1, T - 1);
          ctx.beginPath();
          ctx.moveTo(x * T, y * T + T);
          ctx.lineTo(x * T + T, y * T);
          ctx.stroke();
        } else if (d === 2) {
          ctx.fillStyle = "rgba(150,170,200,.35)";
          ctx.fillRect(x * T, y * T, T, T);
          ctx.strokeStyle = "#9fb4d0";
          ctx.lineWidth = 0.7;
          ctx.strokeRect(x * T + 0.5, y * T + 0.5, T - 1, T - 1);
        }
        if (G.ph && foodPh[i] > 0.06) {
          ctx.fillStyle = `rgba(255,190,60,${Math.min(0.7, foodPh[i] / 3)})`;
          ctx.fillRect(x * T + 1, y * T + 1, T - 2, T - 2);
        }
      }
  // what units are working on: pulsing highlight until the task is done
  for (const u of ants) {
    if (
      u.dead ||
      u.x < V.x0 - 30 ||
      u.x > V.x1 + 30 ||
      u.y < V.y0 - 30 ||
      u.y > V.y1 + 30
    )
      continue;
    const g = unitTarget(u);
    if (!g) continue;
    const p = 0.65 + 0.35 * Math.sin(G.time * 7 + u.id),
      sl = u.sel;
    ctx.lineWidth = (sl ? 1.7 : 1.1) / Math.max(cam.z, 0.7) + 0.5;
    ctx.strokeStyle = g.c;
    ctx.fillStyle = g.c;
    if (g.ring) {
      ctx.globalAlpha = sl ? 1 : 0.8 * p;
      ctx.beginPath();
      ctx.ellipse(g.x * T, g.y * T, 6.5, 5, 0, 0, 7);
      ctx.stroke();
    } else {
      const tx = Math.floor(g.x) * T,
        ty = Math.floor(g.y) * T;
      ctx.globalAlpha = 0.2 * p + (sl ? 0.1 : 0);
      ctx.fillRect(tx, ty, T, T);
      ctx.globalAlpha = sl ? 1 : 0.8 * p;
      ctx.strokeRect(tx - 0.5, ty - 0.5, T + 1, T + 1);
    }
    if (g.prog !== undefined) {
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(
        g.x * T,
        g.y * T,
        T * 0.9,
        -Math.PI / 2,
        -Math.PI / 2 + g.prog * 6.283,
      );
      ctx.stroke();
    }
    if (sl) {
      ctx.globalAlpha = 0.7;
      ctx.setLineDash([2, 2]);
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(u.x * T, u.y * T);
      ctx.lineTo(g.x * T, g.y * T);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1;
  }
  // brood
  const bs = colony ? 1 : 0.7;
  for (const b of C.brood) {
    const cx = b.x * T + 4,
      cy = b.y * T + 5;
    if (b.stage === 0) {
      ctx.fillStyle = "#f6efd8";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 1, 1.6 * bs + 0.4, 2.1 * bs + 0.4, 0, 0, 7);
      ctx.fill();
    } else if (b.stage === 1) {
      ctx.strokeStyle = "#f0e8cf";
      ctx.lineWidth = 1.8 * bs + 0.3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, 2 * bs + 0.5, 0.6, 5.4);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#d6b27a";
      ctx.beginPath();
      ctx.ellipse(cx, cy, 1.5 * bs + 0.5, 3 * bs + 0.5, 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = "#b58f58";
      ctx.fillRect(cx - 1, cy - 1, 2, 0.6);
    }
  }
  // rival colony mounds
  for (const K of colonies) {
    if (K === C || K.dead || K.nest.x < V.x0 - 6 || K.nest.x > V.x1 + 6)
      continue;
    drawNest({
      x: K.nest.x + 0.5,
      y: K.nest.y + 0.5,
      lvl: 1 + Math.min(4, K.n / 18),
    });
    ctx.fillStyle = "#ff6a50";
    ctx.font =
      "bold " + Math.max(8, 11 / cam.z) + "px Barlow Condensed,sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      "RIVAL COLONY",
      K.nest.x * T + 4,
      (K.nest.y + 1) * T - 26 - (cam.z < 0.8 ? 10 / cam.z : 0),
    );
    ctx.textAlign = "left";
  }
  // units
  const order = [...enemies, ...ants];
  for (const u of order) {
    if (u.x < V.x0 - 2 || u.x > V.x1 + 2 || u.y < V.y0 - 2 || u.y > V.y1 + 2)
      continue;
    if (u.sel) {
      ctx.strokeStyle = "#b6f04a";
      ctx.lineWidth = (1 / cam.z) * 1.4 + 0.4;
      ctx.beginPath();
      ctx.ellipse(u.x * T, u.y * T + 1, 5.5, 4, 0, 0, 7);
      ctx.stroke();
    }
    drawUnit(u);
    if (u.hp < u.maxhp - 0.01 || u.sel) {
      const w = u.role === "queen" ? 14 : u.role === "nest" ? 20 : 9,
        bx = u.x * T - w / 2,
        by = u.y * T - 7 - (u.fly ? 2 : 0);
      ctx.fillStyle = "rgba(0,0,0,.6)";
      ctx.fillRect(bx, by, w, 1.8);
      ctx.fillStyle = u.team
        ? "#e0583f"
        : u.hp / u.maxhp > 0.4
          ? "#9dc13d"
          : "#f4ab3a";
      ctx.fillRect(bx, by, w * clamp(u.hp / u.maxhp, 0, 1), 1.8);
    }
  }
  // selected paths
  if (G.paths) {
    ctx.lineWidth = 0.8;
    for (const u of ants) {
      if (!u.sel || !u.path) continue;
      ctx.strokeStyle = "rgba(182,240,74,.85)";
      ctx.beginPath();
      ctx.moveTo(u.x * T, u.y * T);
      for (let k = u.pi; k < u.path.length; k++) {
        const i = u.path[k];
        ctx.lineTo((i % W) * T + 4, ((i / W) | 0) * T + 4);
      }
      ctx.stroke();
      if (u.path.length) {
        const i = u.path[u.path.length - 1];
        ctx.fillStyle = "#b6f04a";
        ctx.beginPath();
        ctx.arc((i % W) * T + 4, ((i / W) | 0) * T + 4, 2, 0, 7);
        ctx.fill();
      }
    }
  }
  // particles
  for (const p of parts) {
    ctx.globalAlpha = clamp(p.l * 2, 0, 1);
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x * T, p.y * T, p.s, p.s);
  }
  ctx.globalAlpha = 1;
  // tool preview
  if (input.drag && G.tool !== "select" && G.tool !== "attack") {
    const r = dragRect();
    ctx.fillStyle = "rgba(244,171,58,.18)";
    ctx.strokeStyle = "#f4ab3a";
    ctx.lineWidth = 1 / cam.z + 0.4;
    ctx.fillRect(
      r.x0 * T,
      r.y0 * T,
      (r.x1 - r.x0 + 1) * T,
      (r.y1 - r.y0 + 1) * T,
    );
    ctx.strokeRect(
      r.x0 * T,
      r.y0 * T,
      (r.x1 - r.x0 + 1) * T,
      (r.y1 - r.y0 + 1) * T,
    );
  }
  if (input.hover && G.tool !== "select" && !input.drag) {
    ctx.strokeStyle = "rgba(244,171,58,.7)";
    ctx.lineWidth = 1 / cam.z + 0.3;
    ctx.strokeRect(input.hover.x * T, input.hover.y * T, T, T);
  }
  // screen-space overlays
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const night = clamp(0.6 - sk.day, 0, 0.6) / 0.6;
  if (night > 0) {
    ctx.fillStyle = `rgba(8,12,40,${0.34 * night})`;
    ctx.fillRect(0, 0, cw, ch);
  }
  if (view.mode === "colony") {
    const g = ctx.createRadialGradient(
      cw / 2,
      ch / 2,
      Math.min(cw, ch) * 0.35,
      cw / 2,
      ch / 2,
      Math.max(cw, ch) * 0.75,
    );
    g.addColorStop(0, "rgba(10,6,4,0)");
    g.addColorStop(1, "rgba(10,6,4,.55)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
  }
  if (input.box) {
    const b = input.box;
    ctx.fillStyle = "rgba(182,240,74,.12)";
    ctx.strokeStyle = "#b6f04a";
    ctx.lineWidth = 1;
    ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    ctx.strokeRect(b.x0 + 0.5, b.y0 + 0.5, b.x1 - b.x0, b.y1 - b.y0);
  }
  drawMini(sk);
}
const mini = document.getElementById("miniC"),
  mctx = mini.getContext("2d");
mini.height = Math.round((mini.width * H) / W);
document.getElementById("mini").style.height = (214 * H) / W + "px";
function drawMini(sk) {
  const w = mini.width,
    h = mini.height,
    s = w / (W * T);
  mctx.clearRect(0, 0, w, h);
  mctx.fillStyle = sk.day > 0.4 ? "#8fc7e4" : "#1a2040";
  mctx.fillRect(0, 0, w, h);
  mctx.imageSmoothingEnabled = true;
  mctx.drawImage(terr, 0, 0, w, h);
  for (const a of ants) {
    mctx.fillStyle = a.role === "queen" ? "#d6a0f0" : "#b6f04a";
    mctx.fillRect((a.x / W) * w - 1, (a.y / H) * h - 1, 2.4, 2.4);
  }
  for (const e of enemies) {
    mctx.fillStyle = e.role === "prey" ? "#9fd070" : "#ff5a40";
    mctx.fillRect((e.x / W) * w - 1.5, (e.y / H) * h - 1.5, 3.4, 3.4);
  }
  for (const K of colonies) {
    if (K === C || K.dead) continue;
    mctx.fillStyle = "#ff2a20";
    mctx.fillRect((K.nest.x / W) * w - 4, (K.nest.y / H) * h - 4, 8, 8);
    mctx.strokeStyle = "#fff";
    mctx.lineWidth = 1;
    mctx.strokeRect((K.nest.x / W) * w - 4, (K.nest.y / H) * h - 4, 8, 8);
  }
  mctx.strokeStyle = "#fff";
  mctx.lineWidth = 1.6;
  const vw = (cw / cam.z) * s,
    vh = (ch / cam.z) * s;
  mctx.strokeRect(cam.x * s - vw / 2, cam.y * s - vh / 2, vw, vh);
}
