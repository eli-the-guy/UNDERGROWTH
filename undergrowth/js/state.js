// ====================== SHARED GAME STATE ======================
// G = global game settings and clock, C = the colony (stores, brood, room lists), ants/enemies = live units.
const G={species:'ant',time:0,speed:1,paused:false,peaceful:false,seed:1,over:false,nextId:1,wave:0,raidT:150,preyT:20,spiderT:80,pathBudget:0,tool:'select',ph:false,paths:true,rooms:true};
const C={food:70,dirt:0,brood:[],ratio:{w:35,f:45,s:20},layT:4,queen:null,log:[],cap:40,bedCap:0,bedUsed:0,jobs:0,rt:{1:[],2:[],3:[],4:[]},kills:0,born:0};
const ants=[],enemies=[];
const NAMES={ant:{forager:'Forager',pantry:'Pantry',food:'Food',unit:'Ant'},bee:{forager:'Forager bee',pantry:'Honey pots',food:'Nectar',unit:'Bee'}};

