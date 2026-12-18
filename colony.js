// ====================== COLONY ======================
// Room bookkeeping, role ratios, brood life cycle, queen, food use and pheromone decay.
// ---------- colony bookkeeping
function recount(){
  for(let r=1;r<=4;r++)C.rt[r].length=0;
  for(let i=0;i<W*H;i++){const r=room[i];if(r&&built[i]&&tiles[i]===AIR)C.rt[r].push(i)}
  C.cap=40+25*C.rt[2].length;C.bedCap=C.rt[1].length;C.bedUsed=C.brood.length;
  let n=0;for(let i=0;i<W*H;i++)if(desig[i]||(room[i]&&!built[i]&&tiles[i]===AIR))n++;C.jobs=n;
}
function roleCounts(){const o={worker:0,forager:0,soldier:0};for(const a of ants)if(a.role!=='queen')o[a.role]++;return o}
function pickRole(){const rc=roleCounts(),tot=rc.worker+rc.forager+rc.soldier+1,r=C.ratio,sum=r.w+r.f+r.s||1;
  const def={worker:r.w/sum-rc.worker/tot,forager:r.f/sum-rc.forager/tot,soldier:r.s/sum-rc.soldier/tot};
  return Object.keys(def).sort((a,b)=>def[b]-def[a])[0]}
function randRoomTile(r){const L=C.rt[r];return L.length?L[Math.floor(Math.random()*L.length)]:-1}
function nearestRoomTile(r,x,y){const L=C.rt[r];let b=-1,bd=1e9;for(let k=0;k<L.length;k++){const i=L[k],d=Math.abs((i%W)-x)+Math.abs(((i/W)|0)-y);if(d<bd){bd=d;b=i}}return b}

function colonyTick(dt){
  // brood life cycle
  for(let k=C.brood.length-1;k>=0;k--){const b=C.brood[k];b.t+=dt*(b.tend>0?1.35:1);b.tend-=dt;
    if(b.stage===0&&b.t>8){b.stage=1;b.t=0}
    else if(b.stage===1){if(C.food>0){const eat=.5*dt;C.food-=eat}else b.t-=dt;if(b.t>14){b.stage=2;b.t=0}}
    else if(b.stage===2&&b.t>9){C.brood.splice(k,1);const role=pickRole(),u=mkUnit(0,role,b.x,b.y);C.born++;u.txt='Hatched'}}
  // queen
  const q=C.queen;
  if(q&&!q.dead){C.layT-=dt;
    if(C.layT<=0){C.layT=5.5;const used=new Set(C.brood.map(b=>b.y*W+b.x));const L=C.rt[1].filter(i=>!used.has(i));
      if(L.length&&C.food>=14&&ants.length<420){const i=L[Math.floor(Math.random()*L.length)];C.brood.push({x:i%W,y:(i/W)|0,stage:0,t:0,tend:0})}}}
  // eating
  const eat=ants.length*.011*dt;C.food=Math.max(0,C.food-eat);
  if(C.food<=0){for(const a of ants)if(a.role!=='queen'&&Math.random()<dt*.05)a.hp-=1}
  C.food=Math.min(C.food,C.cap);
  // pheromone + source regrowth
  G.phT=(G.phT||0)+dt;if(G.phT>.5){G.phT=0;for(let i=0;i<W*H;i++){const v=foodPh[i];if(v>0)foodPh[i]=v<.03?0:v*.992}
    for(const s of sources){if(s.regen&&s.amt<s.max){s.rt+=.5;if(s.rt>=1/s.regen){s.rt=0;s.amt=Math.min(s.max,s.amt+1)}}}}
}
