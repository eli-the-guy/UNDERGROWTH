// ====================== SHARED GAME STATE ======================
// G = global settings and clock. A colony object holds stores, brood and room lists.
// colonies[0] (C) is yours, the rest are rival colonies. ants = your units, enemies = everything hostile (wild bugs and rival colonies).
const G = {
  species: "ant",
  time: 0,
  speed: 1,
  paused: false,
  peaceful: false,
  seed: 1,
  over: false,
  nextId: 1,
  wave: 0,
  raidT: 170,
  preyT: 20,
  spiderT: 80,
  nestT: 20,
  pathBudget: 0,
  tool: "select",
  ph: false,
  paths: true,
  rooms: true,
};
function mkColony(id, team) {
  return {
    id,
    team,
    food: 70,
    dirt: 0,
    brood: [],
    ratio: { w: 35, f: 45, s: 20 },
    layT: 4,
    queen: null,
    cap: 40,
    bedCap: 0,
    bedUsed: 0,
    jobs: 0,
    rt: { 1: [], 2: [], 3: [], 4: [] },
    nest: { x: 0, y: 0 },
    n: 0,
    maxPop: 420,
    dead: false,
    raidT: 0,
    born: 0,
  };
}
const C = mkColony(0, 0);
C.log = [];
C.kills = 0;
const colonies = [C];
const ants = [],
  enemies = [];
const NAMES = {
  ant: { forager: "Forager", pantry: "Pantry", food: "Food", unit: "Ant" },
  bee: {
    forager: "Forager bee",
    pantry: "Honey pots",
    food: "Nectar",
    unit: "Bee",
  },
};
