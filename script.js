import * as THREE import * as THREE from "three";

// Startup diagnostics: surface JavaScript/module errors in the main menu.
window.addEventListener("error", (event) => {
  const status = document.getElementById("menu-status");
  if (status) status.textContent = "Startup error: " + (event.message || "Unknown error");
});
window.addEventListener("unhandledrejection", (event) => {
  const status = document.getElementById("menu-status");
  if (status) {
    const reason = event.reason && event.reason.message ? event.reason.message : String(event.reason || "Unknown error");
    status.textContent = "Startup error: " + reason;
  }
});

const DB_NAME = "voxel_worlds_db";
const DB_VERSION = 1;
const STORE_NAME = "worlds";

const RENDER_RADIUS = 14;
const STREAM_STEP = 8;
const WORLD_MIN_Y = 0;
const WORLD_MAX_Y = 24;
const WATER_LEVEL = 4;
const DAY_LENGTH_SECONDS = 240;

const BLOCK_DEFS = {
  0: { name: "Air", color: 0x000000, solid: false },
  1: { name: "Grass", color: 0x56a64b, solid: true },
  2: { name: "Dirt", color: 0x855834, solid: true },
  3: { name: "Stone", color: 0x7d848c, solid: true },
  4: { name: "Sand", color: 0xdcc682, solid: true },
  5: { name: "Wood", color: 0x6f4a2a, solid: true },
  6: { name: "Leaves", color: 0x3b7d36, solid: true },
  7: { name: "Water", color: 0x3478c6, solid: false, transparent: true },
  8: { name: "Gravel", color: 0x898783, solid: true, falling: true },
  9: { name: "Lava", color: 0xf06418, solid: false, transparent: true, liquid: true },
  10: { name: "Coal Ore", color: 0x34383b, solid: true, ore: true },
  11: { name: "Copper Ore", color: 0xb66b42, solid: true, ore: true },
  12: { name: "Iron Ore", color: 0xb7a99b, solid: true, ore: true },
  13: { name: "Gold Ore", color: 0xe4bd42, solid: true, ore: true },
  14: { name: "Crystal Ore", color: 0x56d5d0, solid: true, ore: true },
  15: { name: "Deepstone", color: 0x41414f, solid: true },
  16: { name: "Taiga Grass", color: 0x527b48, solid: true },
  17: { name: "Savannah Grass", color: 0xb0a34a, solid: true },
  18: { name: "Jungle Grass", color: 0x31964c, solid: true },
  19: { name: "Forest Grass", color: 0x4d9a45, solid: true }
};

const HOTBAR_BLOCKS = [1, 2, 3, 4, 5, 6, 8, 9];
const CAMERA_MODES = ["1st", "2nd", "3rd"];

const el = {
  canvas: document.getElementById("game-canvas"),
  menuScreen: document.getElementById("menu-screen"),
  worldNameInput: document.getElementById("world-name-input"),
  worldModeSelect: document.getElementById("world-mode-select"),
  worldSeedInput: document.getElementById("world-seed-input"),
  createWorldBtn: document.getElementById("create-world-btn"),
  worldList: document.getElementById("world-list"),
  worldCount: document.getElementById("world-count"),
  renameModal: document.getElementById("rename-modal"),
  renameInput: document.getElementById("rename-input"),
  renameConfirmBtn: document.getElementById("rename-confirm-btn"),
  renameCancelBtn: document.getElementById("rename-cancel-btn"),
  deleteModal: document.getElementById("delete-modal"),
  deletePrompt: document.getElementById("delete-prompt"),
  deleteConfirmBtn: document.getElementById("delete-confirm-btn"),
  deleteCancelBtn: document.getElementById("delete-cancel-btn"),
  menuStatus: document.getElementById("menu-status"),
  hud: document.getElementById("hud"),
  hudWorldName: document.getElementById("hud-world-name"),
  hudMode: document.getElementById("hud-mode"),
  hudTime: document.getElementById("hud-time"),
  survivalBars: document.getElementById("survival-bars"),
  heartRow: document.getElementById("heart-row"), foodRow: document.getElementById("food-row"),
  btnCamera: document.getElementById("btn-camera"),
  btnSave: document.getElementById("btn-save"),
  btnWorlds: document.getElementById("btn-worlds"),
  btnPause: document.getElementById("btn-pause"),
  pauseMenu: document.getElementById("pause-menu"),
  btnResume: document.getElementById("btn-resume"),
  btnPauseSave: document.getElementById("btn-pause-save"),
  btnPauseMenu: document.getElementById("btn-pause-menu"),
  btnBreak: document.getElementById("btn-break"),
  btnPlace: document.getElementById("btn-place"),
  btnJump: document.getElementById("btn-jump"),
  btnFly: document.getElementById("btn-fly"),
  btnInventory: document.getElementById("btn-inventory"),
  btnCloseInv: document.getElementById("btn-close-inv"),
  hotbar: document.getElementById("hotbar"),
  inventoryModal: document.getElementById("inventory-modal"),
  inventoryGrid: document.getElementById("inventory-grid"),
  lookZone: document.getElementById("look-zone"),
  joystickZone: document.getElementById("joystick-zone"),
  joystickStick: document.getElementById("joystick-stick"),
  toast: document.getElementById("toast"),
  breakProgress: document.getElementById("break-progress"),
  btnCraft: document.getElementById("btn-craft"),
  craftingModal: document.getElementById("crafting-modal"),
  btnCloseCraft: document.getElementById("btn-close-craft"),
  craftGrid: document.getElementById("craft-grid"),
  craftResult: document.getElementById("craft-result"),
  btnCraftResult: document.getElementById("btn-craft-result"),
  craftRecipes: document.getElementById("craft-recipes"),
  craftTitle: document.getElementById("craft-title"),
  btnEmotes: document.getElementById("btn-emotes"),
  emotePanel: document.getElementById("emote-panel"),
  skinModal: document.getElementById("skin-modal"),
  btnSkinMenu: document.getElementById("btn-skin-menu"),
  btnSaveSkin: document.getElementById("btn-save-skin"),
  btnCloseSkin: document.getElementById("btn-close-skin"),
  skinTone: document.getElementById("skin-tone"), skinShirt: document.getElementById("skin-shirt"),
  skinTrousers: document.getElementById("skin-trousers"), skinHair: document.getElementById("skin-hair"),
  skinGender: document.getElementById("skin-gender"), skinHairstyle: document.getElementById("skin-hairstyle")
};

function openWorldsDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbGetAllWorlds() {
  const db = await openWorldsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

async function dbPutWorld(worldData) {
  const db = await openWorldsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const req = tx.objectStore(STORE_NAME).put(worldData);
    req.onsuccess = () => resolve(worldData);
    req.onerror = () => reject(req.error);
  });
}

async function dbDeleteWorld(id) {
  const db = await openWorldsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const req = tx.objectStore(STORE_NAME).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function noise2D(x, z, seedNum) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seedNum, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, z, seedNum) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = noise2D(ix, iz, seedNum);
  const b = noise2D(ix + 1, iz, seedNum);
  const c = noise2D(ix, iz + 1, seedNum);
  const d = noise2D(ix + 1, iz + 1, seedNum);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function keyOf(x, y, z) {
  return `${x},${y},${z}`;
}

function makeDefaultInventory(mode) {
  if (mode === "creative") return Object.fromEntries(HOTBAR_BLOCKS.map(id => [id, 99]));
  return {};
}

function createWorldRecord(name, gameMode, seedText) {
  const cleanName = (name || "").trim() || "New World";
  const seed = (seedText || "").trim() || String(Math.floor(Math.random() * 900000) + 100000);
  const seedNum = hashSeed(seed);
  const spawnY = getColumnHeight(0, 0, seedNum) + 2.2;
  const now = Date.now();
  return {
    id: `w_${now}_${Math.random().toString(36).slice(2, 8)}`,
    name: cleanName,
    seed,
    gameMode: gameMode === "creative" ? "creative" : "survival",
    createdAt: now,
    updatedAt: now,
    worldTime: 80,
    health: 20,
    hunger: 20,
    selectedSlot: 0,
    inventory: makeDefaultInventory(gameMode),
    skin: JSON.parse(localStorage.getItem("voxelCraftSkin")||"null") || { tone: "#d9a879", shirt: "#2e7890", trousers: "#35466f", hair: "#49301f", gender:"boy", hairstyle:"short" },
    player: { x: 0.5, y: spawnY, z: 0.5, yaw: 0, pitch: -0.1 },
    modifications: {}
  };
}

function getColumnHeight(x, z, seedNum) {
  const n1 = smoothNoise(x * 0.08, z * 0.08, seedNum);
  const n2 = smoothNoise(x * 0.2, z * 0.2, seedNum + 17) * 0.4;
  return Math.max(2, Math.min(12, Math.floor(3 + (n1 + n2) * 5.2)));
}

let activeWorld = null;
let seedNumber = 0;
let baseBlocks = new Map();
let streamCenterX = 0, streamCenterZ = 0, physicsAccumulator = 0, playerWalkTime = 0, isPaused = false;
let worldMeshGroup = new THREE.Group();
let cameraModeIndex = 0;
let isFlying = false;
let velocity = new THREE.Vector3();
let onGround = false;
let saveTimer = null;
let autoSaveInterval = null;
let hungerAccumulator = 0;
let pendingRenameId = null;
let pendingDeleteId = null;

const keys = new Set();
const moveVec = { x: 0, y: 0 };
let joystickPointerId = null;
let joystickOrigin = { x: 0, y: 0 };
let lookPointerId = null;
let lastLook = { x: 0, y: 0 };

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: el.canvas, antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
} catch (error) {
  console.error("WebGL renderer unavailable:", error);
  if (el.menuStatus) el.menuStatus.textContent = "3D graphics could not start on this browser. Menu controls may still work.";
  renderer = { setPixelRatio() {}, setSize() {}, render() {} };
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 18, 44);
scene.add(worldMeshGroup);

const ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
scene.add(ambientLight);
const sunLight = new THREE.DirectionalLight(0xfff4d6, 0.85);
sunLight.position.set(16, 28, 14);
scene.add(sunLight);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 90);

const playerMesh = new THREE.Group();
const skinMat = new THREE.MeshLambertMaterial({ color: 0xd9a879 });
const tunicMat = new THREE.MeshLambertMaterial({ color: 0x2e7890 });
const trouserMat = new THREE.MeshLambertMaterial({ color: 0x35466f });
const bootMat = new THREE.MeshLambertMaterial({ color: 0x49352c });
const hairMat = new THREE.MeshLambertMaterial({ color: 0x49301f });
const eyeMat = new THREE.MeshBasicMaterial({ color: 0x17202a });
function voxelPart(w,h,d,mat,x,y,z,parent=playerMesh) { const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat); m.position.set(x,y,z); parent.add(m); return m; }
voxelPart(.58,.76,.34,tunicMat,0,1.02,0);
const headGroup=new THREE.Group(); headGroup.position.y=1.62; playerMesh.add(headGroup);
voxelPart(.5,.5,.5,skinMat,0,0,0,headGroup);
const hairCap=voxelPart(.52,.18,.52,hairMat,0,.2,-.015,headGroup);
const hairFringe=voxelPart(.54,.13,.16,hairMat,0,.105,-.245,headGroup);
const hairLeft=voxelPart(.13,.43,.2,hairMat,-.235,-.13,-.015,headGroup);
const hairRight=voxelPart(.13,.43,.2,hairMat,.235,-.13,-.015,headGroup);
const hairPony=voxelPart(.2,.42,.2,hairMat,0,-.18,.29,headGroup);
const hairSpikes=voxelPart(.54,.16,.5,hairMat,0,.32,-.015,headGroup);
voxelPart(.12,.08,.035,eyeMat,-.12,.02,-.258,headGroup); voxelPart(.12,.08,.035,eyeMat,.12,.02,-.258,headGroup);
const leftArm=new THREE.Group(), rightArm=new THREE.Group(); leftArm.position.set(-.39,1.31,0); rightArm.position.set(.39,1.31,0); playerMesh.add(leftArm,rightArm);
for(const arm of [leftArm,rightArm]) { voxelPart(.2,.68,.24,tunicMat,0,-.27,0,arm); voxelPart(.2,.2,.24,skinMat,0,-.64,0,arm); }
const leftLeg=new THREE.Group(), rightLeg=new THREE.Group(); leftLeg.position.set(-.16,.62,0); rightLeg.position.set(.16,.62,0); playerMesh.add(leftLeg,rightLeg);
for(const leg of [leftLeg,rightLeg]) { voxelPart(.24,.58,.27,trouserMat,0,-.29,0,leg); voxelPart(.26,.18,.32,bootMat,0,-.61,-.025,leg); }
scene.add(playerMesh);

function makeBlockTexture(base, accent, seed, type=0) {
 const c=document.createElement("canvas"); c.width=c.height=64; const x=c.getContext("2d");
 x.fillStyle=base; x.fillRect(0,0,64,64); let n=seed>>>0;
 const rnd=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
 // layered pixel clusters, mineral flecks, seams and directional highlights
 for(let i=0;i<230;i++){const xx=Math.floor(rnd()*64),yy=Math.floor(rnd()*64),s=1+Math.floor(rnd()*4);x.globalAlpha=.16+rnd()*.42;x.fillStyle=rnd()>.48?accent:(rnd()>.5?"#ffffff":"#101820");x.fillRect(xx,yy,s,s);}
 x.globalAlpha=.28;x.strokeStyle=accent;x.lineWidth=1;
 for(let y=0;y<64;y+=16){x.beginPath();x.moveTo(0,y+.5);x.lineTo(64,y+.5);x.stroke();}
 for(let i=0;i<22;i++){const xx=Math.floor(rnd()*60),yy=Math.floor(rnd()*60);x.globalAlpha=.35+rnd()*.4;x.fillStyle=accent;x.fillRect(xx,yy,2+Math.floor(rnd()*5),1+Math.floor(rnd()*3));}
 // Material-specific pixel-art detailing so each block reads differently.
 if([1,16,17,18,19].includes(type)){for(let i=0;i<34;i++){const xx=Math.floor(rnd()*64),yy=38+Math.floor(rnd()*25);x.globalAlpha=.45;x.strokeStyle=type===17?"#d8c36a":"#c3e88a";x.beginPath();x.moveTo(xx,yy);x.lineTo(xx+(rnd()-.5)*5,yy-2-rnd()*7);x.stroke();}}
 if(type===2||type===5){x.globalAlpha=.4;x.strokeStyle=type===2?"#d9a06a":"#d29a59";for(let i=0;i<7;i++){const xx=5+i*9;x.beginPath();x.moveTo(xx,0);x.bezierCurveTo(xx-4,18,xx+4,42,xx,64);x.stroke();}x.globalAlpha=.5;x.strokeStyle="#4b2d1c";x.strokeRect(3,3,58,58);}
 if([3,8,15].includes(type)){x.globalAlpha=.55;x.strokeStyle=type===15?"#9294ad":"#353b43";x.lineWidth=2;for(let i=0;i<7;i++){const xx=Math.floor(rnd()*55),yy=Math.floor(rnd()*55);x.beginPath();x.moveTo(xx,yy);x.lineTo(xx+4+rnd()*8,yy+3+rnd()*7);x.lineTo(xx+7+rnd()*9,yy+10+rnd()*7);x.stroke();}}
 if([10,11,12,13,14].includes(type)){const glow=type===14?"#a9ffff":type===13?"#ffe477":type===12?"#e6d9ce":"#d9a27b";for(let i=0;i<12;i++){const xx=3+Math.floor(rnd()*56),yy=3+Math.floor(rnd()*56);x.globalAlpha=.9;x.fillStyle=glow;x.fillRect(xx,yy,3+Math.floor(rnd()*3),3+Math.floor(rnd()*3));x.globalAlpha=.5;x.fillStyle="#ffffff";x.fillRect(xx,yy,2,1);}}
 if(type===6){x.globalAlpha=.35;for(let i=0;i<18;i++){const xx=Math.floor(rnd()*64),yy=Math.floor(rnd()*64);x.fillStyle=i%2?"#b6f27c":"#174c2b";x.fillRect(xx,yy,4,4);}}
 x.globalAlpha=.22;x.fillStyle="#ffffff";x.fillRect(0,0,64,2);x.fillRect(0,0,2,64);x.globalAlpha=.2;x.fillStyle="#000000";x.fillRect(0,62,64,2);x.fillRect(62,0,2,64);x.globalAlpha=1;
 const t=new THREE.CanvasTexture(c); t.magFilter=THREE.NearestFilter; t.minFilter=THREE.NearestMipmapNearestFilter; t.colorSpace=THREE.SRGBColorSpace; return t;
}
const palettes={1:["#57994b","#b1d46a"],16:["#527b48","#9ab76a"],17:["#a99a42","#d5c66a"],18:["#25864a","#6acb68"],19:["#438b40","#9bcf62"],2:["#805331","#b17b49"],3:["#777f87","#c0c4c8"],4:["#d8c17e","#f4e2a6"],5:["#704728","#b17b43"],6:["#397a3c","#8ebc55"],7:["#3478c6","#a1d8ed"],8:["#85827c","#c5c0b5"],9:["#ef5b13","#ffd447"],10:["#303238","#101114"],11:["#a75c38","#e19b64"],12:["#8f8276","#d2c5b5"],13:["#c49a27","#ffe16a"],14:["#268e9a","#a3ffff"],15:["#30303b","#686879"]};
const blockMaterials={};
for(const [key,def] of Object.entries(BLOCK_DEFS)){const id=Number(key);if(!id)continue;blockMaterials[id]=new THREE.MeshLambertMaterial({map:makeBlockTexture(...palettes[id],id*173+41,id),transparent:!!def.transparent,opacity:id===7?.72:1,emissive:id===9?0x7b2400:0x000000,emissiveIntensity:id===9?.75:0});}

const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.toast.classList.add("hidden"), 1500);
}

function getBiome(x,z) {
  const n=smoothNoise(x*0.0105,z*0.0105,seedNumber+1301);
  const detail=smoothNoise(x*0.025,z*0.025,seedNumber+1302)*0.18;
  const v=n+detail;
  if(v<.19)return "taiga";
  if(v<.37)return "coniferous";
  if(v<.55)return "forest";
  if(v<.72)return "plains";
  if(v<.86)return "savannah";
  return "jungle";
}
function biomeSurface(b){return ({taiga:16,coniferous:16,forest:19,plains:1,savannah:17,jungle:18})[b]||1;}
function villageData(cellX,cellZ){
 const r=noise2D(cellX,cellZ,seedNumber+2201);
 if(r<.28)return null;
 const x=cellX*96+Math.floor(noise2D(cellX,cellZ,seedNumber+2202)*38)-19;
 const z=cellZ*96+Math.floor(noise2D(cellX,cellZ,seedNumber+2203)*38)-19;
 const biome=getBiome(x,z);
 if(!["plains","taiga","savannah"].includes(biome))return null;
 return {x,z,biome};
}
function villageBlock(x,y,z){
 const cx=Math.floor(x/96),cz=Math.floor(z/96);
 for(let gx=cx-1;gx<=cx+1;gx++)for(let gz=cz-1;gz<=cz+1;gz++){
  const v=villageData(gx,gz);if(!v)continue;
  const ground=getColumnHeight(v.x,v.z,seedNumber);
  // A compact central lane and three little houses around a shared well.
  const dx=x-v.x,dz=z-v.z;
  if(Math.abs(dx)<=1&&Math.abs(dz)<=13&&y===ground+1)return 8;
  const houses=[[-7,-5],[7,-5],[0,9]];
  for(let hi=0;hi<houses.length;hi++){
   const [ox,oz]=houses[hi],hx=v.x+ox,hz=v.z+oz;
   const lx=x-hx,lz=z-hz,base=getColumnHeight(hx,hz,seedNumber);
   if(Math.abs(lx)>2||Math.abs(lz)>2)continue;
   if(y===base+1)return hi===2?4:5;
   if(y>=base+2&&y<=base+3&&(Math.abs(lx)===2||Math.abs(lz)===2)){
    if(lx===0&&lz===-2&&y===base+2)return 0;
    return hi===2?5:2;
   }
   if(y===base+4&&Math.abs(lx)+Math.abs(lz)<=4)return hi===2?4:5;
  }
  if(Math.abs(dx)<=1&&Math.abs(dz)<=1&&y===ground+1)return 3;
 }
 return 0;
}
function treeBlock(x,y,z,biome){
 // Minecraft-style trees: tall exposed trunks with stepped, blocky crowns.
 const spacing = biome === "jungle" ? 17 : biome === "taiga" || biome === "coniferous" ? 15 : biome === "savannah" ? 19 : 16;
 const gx=Math.floor(x/spacing),gz=Math.floor(z/spacing);
 for(let ax=gx-1;ax<=gx+1;ax++)for(let az=gz-1;az<=gz+1;az++){
  const tx=ax*spacing+Math.floor(noise2D(ax,az,seedNumber+3301)*spacing);
  const tz=az*spacing+Math.floor(noise2D(ax,az,seedNumber+3302)*spacing);
  // Sparse placement leaves open clearings and prevents hedge-like walls.
  const density=noise2D(ax,az,seedNumber+3303);
  if(density>(biome==="jungle"?.48:biome==="forest"?.34:biome==="taiga"||biome==="coniferous"?.32:biome==="savannah"?.18:.22))continue;
  if(Math.abs(tx-x)>5||Math.abs(tz-z)>5)continue;
  const h=getColumnHeight(tx,tz,seedNumber);
  const jungle=biome==="jungle",pine=biome==="taiga"||biome==="coniferous",savanna=biome==="savannah";
  const trunk=jungle?12+Math.floor(noise2D(ax,az,seedNumber+3310)*3):pine?9+Math.floor(noise2D(ax,az,seedNumber+3310)*3):savanna?7+Math.floor(noise2D(ax,az,seedNumber+3310)*2):8+Math.floor(noise2D(ax,az,seedNumber+3310)*3);
  const top=h+trunk,dx=x-tx,dz=z-tz,dist=Math.max(Math.abs(dx),Math.abs(dz));
  if(dx===0&&dz===0&&y>h&&y<=top)return 5;
  // Acacia crowns are broad and flat, with a short visible branch.
  if(savanna){
   if(y===top-2&&((Math.abs(dx)<=2&&dz===0)||(Math.abs(dz)<=2&&dx===0)))return 5;
   if(y>=top-1&&y<=top+1&&dist<=3&&!(dist===3&&((dx+dz)%2!==0)))return 6;
   continue;
  }
  if(pine){
   const layer=top-y;
   if(layer>=0&&layer<=7){
    const radius=layer<=1?2:layer<=3?3:layer<=5?2:1;
    if(dist<=radius && !(dist===radius&&((dx*7+dz*11+y)%4===0)))return 6;
   }
   continue;
  }
  // Oak/jungle crowns use stepped layers, leaving a clear trunk below.
  const crownBase=top-(jungle?4:3);
  if(y>=crownBase&&y<=top+2){
   const layer=top-y;
   const radius=jungle?(layer>=0&&layer<=1?4:layer<=3?3:2):(layer>=0&&layer<=1?2:layer===2?3:2);
   if(dist<=radius && !(dist===radius&&((dx*3+dz*5+y)%5===0)))return 6;
  }
  if(jungle&&y===top-5&&dist<=1)return 6;
 }
 return 0;
}
function getProceduralBlock(x,y,z) {
 if(y<0||y>WORLD_MAX_Y)return 0;
 const h=getColumnHeight(x,z,seedNumber),biome=getBiome(x,z);
 const village=villageBlock(x,y,z);if(village)return village;
 if(y<=h){
  if(y===h)return h<=WATER_LEVEL?4:biomeSurface(biome);
  if(y>=h-2)return h<=WATER_LEVEL?4:2;
  if(y<h-3){
   const cave=noise2D(x*1.7+y*5,z*1.7-y*3,seedNumber+220);
   if(cave>.972)return 0;
   if(y<4&&noise2D(Math.floor(x/2),Math.floor(z/2),seedNumber+455)>.925)return 9;
   const vein=noise2D(Math.floor(x/3),Math.floor(y/2)*31+Math.floor(z/3),seedNumber+Math.floor(y/4)*97);
   if(y<5&&vein>.965)return 14;
   if(vein>.955)return y<8?13:(y<12?12:11);
   if(vein>.925)return 10;
   if(y<3&&noise2D(x+91,z-37,seedNumber+701)>.89)return 15;
  }
  return 3;
 }
 if(h<WATER_LEVEL&&y<=WATER_LEVEL)return 7;
 if(y===h+1&&h<5&&noise2D(Math.floor(x/5),Math.floor(z/5),seedNumber+808)>.982)return 9;
 const tree=treeBlock(x,y,z,biome);if(tree)return tree;
 if(y<4&&noise2D(Math.floor(x/2),Math.floor(z/2),seedNumber+455)>.91)return 9;
 if(y<h-3&&noise2D(x*1.7+y*5,z*1.7-y*3,seedNumber+220)>.965)return 0;
 return 0;
}
function generateBaseWorld(seedNum,cx=0,cz=0){seedNumber=seedNum;baseBlocks=new Map();streamCenterX=Math.floor(cx);streamCenterZ=Math.floor(cz);
 for(let x=streamCenterX-RENDER_RADIUS;x<=streamCenterX+RENDER_RADIUS;x++)for(let z=streamCenterZ-RENDER_RADIUS;z<=streamCenterZ+RENDER_RADIUS;z++)for(let y=0;y<=WORLD_MAX_Y;y++){const b=getProceduralBlock(x,y,z);if(b)baseBlocks.set(keyOf(x,y,z),b);}}
function getBaseBlockAt(x,y,z){const k=keyOf(x,y,z);return baseBlocks.has(k)?baseBlocks.get(k):getProceduralBlock(x,y,z);}
function getBlockAt(x,y,z){const k=keyOf(x,y,z);if(activeWorld&&Object.prototype.hasOwnProperty.call(activeWorld.modifications,k))return activeWorld.modifications[k];return getBaseBlockAt(x,y,z);}
function setBlockAt(x,y,z,id,rebuild=true){if(!activeWorld||y<0||y>WORLD_MAX_Y)return;const k=keyOf(x,y,z),base=getBaseBlockAt(x,y,z);if(id===base)delete activeWorld.modifications[k];else activeWorld.modifications[k]=id;if(rebuild)rebuildWorldMeshes();scheduleSave();}
function streamWorldIfNeeded(){if(!activeWorld)return;const p=activeWorld.player;if(Math.abs(p.x-streamCenterX)>STREAM_STEP||Math.abs(p.z-streamCenterZ)>STREAM_STEP){generateBaseWorld(seedNumber,Math.floor(p.x),Math.floor(p.z));rebuildWorldMeshes();}}

function isOpaque(id) {
  return id !== 0 && id !== 7;
}

function isExposed(x, y, z, id) {
  const dirs = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1]
  ];
  for (const [dx, dy, dz] of dirs) {
    const n = getBlockAt(x + dx, y + dy, z + dz);
    if (id === 7) {
      if (n === 0) return true;
    } else if (!isOpaque(n)) {
      return true;
    }
  }
  return false;
}

function rebuildWorldMeshes() {
  while (worldMeshGroup.children.length > 0) {
    worldMeshGroup.remove(worldMeshGroup.children[0]);
  }
  const buckets = new Map();
  for (let x = streamCenterX - RENDER_RADIUS; x <= streamCenterX + RENDER_RADIUS; x++) {
    for (let z = streamCenterZ - RENDER_RADIUS; z <= streamCenterZ + RENDER_RADIUS; z++) {
      for (let y = WORLD_MIN_Y; y <= WORLD_MAX_Y; y++) {
        const id = getBlockAt(x, y, z);
        if (id === 0 || !isExposed(x, y, z, id)) continue;
        if (!buckets.has(id)) buckets.set(id, []);
        buckets.get(id).push([x, y, z]);
      }
    }
  }
  const dummy = new THREE.Object3D();
  for (const [id, coords] of buckets.entries()) {
    const inst = new THREE.InstancedMesh(unitBoxGeo, blockMaterials[id], coords.length);
    for (let i = 0; i < coords.length; i++) {
      dummy.position.set(coords[i][0] + 0.5, coords[i][1] + 0.5, coords[i][2] + 0.5);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    worldMeshGroup.add(inst);
  }
}

function isSolidAt(x, y, z) {
  const b = getBlockAt(Math.floor(x), Math.floor(y), Math.floor(z));
  return Boolean(BLOCK_DEFS[b] && BLOCK_DEFS[b].solid);
}

function collidesAt(px, py, pz) {
  const r = 0.28;
  const xs = [px - r, px + r];
  const zs = [pz - r, pz + r];
  const ys = [py + 0.05, py + 0.9, py + 1.65];
  for (const x of xs) {
    for (const y of ys) {
      for (const z of zs) {
        if (isSolidAt(x, y, z)) return true;
      }
    }
  }
  return false;
}

function getLookVector() {
  const { yaw, pitch } = activeWorld.player;
  const cp = Math.cos(pitch);
  return new THREE.Vector3(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp).normalize();
}

function raycastVoxel(maxDist = 5.5) {
  const eye = new THREE.Vector3(activeWorld.player.x, activeWorld.player.y + 1.58, activeWorld.player.z);
  const dir = getLookVector();
  const step = 0.05;
  let prev = null;
  for (let d = 0.1; d <= maxDist; d += step) {
    const px = eye.x + dir.x * d;
    const py = eye.y + dir.y * d;
    const pz = eye.z + dir.z * d;
    const bx = Math.floor(px);
    const by = Math.floor(py);
    const bz = Math.floor(pz);
    const b = getBlockAt(bx, by, bz);
    if (b !== 0 && b !== 7) {
      return { hit: [bx, by, bz], place: prev, blockId: b };
    }
    prev = [bx, by, bz];
  }
  return null;
}

const BLOCK_HARDNESS = {16:0.7,17:0.7,18:0.7,19:0.7,1:0.7,2:0.6,3:7.5,4:0.5,5:2.0,6:0.45,8:0.6,9:0.5,10:3.2,11:3.5,12:4.0,13:4.8,14:5.2,15:5.5};
let mining = { active:false, target:"", progress:0, lastTime:0 };
function selectedTool(){const inv=activeWorld?.inventory||{};return ["crystal_pickaxe","iron_pickaxe","stone_pickaxe","wood_pickaxe"].find(k=>(inv[k]||0)>0)||"fist";}
function miningRate(id){const tool=selectedTool();let mult=1;if(tool.endsWith("pickaxe")&&[3,10,11,12,13,14,15].includes(id))mult=tool.startsWith("crystal")?5:tool.startsWith("iron")?3.5:tool.startsWith("stone")?2.4:1.5;if(tool==="fist"&&[10,11,12,13,14,15].includes(id))mult=.42;return mult;}
function stopMining(){mining.active=false;mining.progress=0;mining.target="";if(el.breakProgress)el.breakProgress.style.transform="scaleX(0)";rightArm.rotation.x=0;}
function startMining(){if(!activeWorld||isPaused)return;const res=raycastVoxel();if(!res)return;const target=res.hit.join(",");if(mining.active&&mining.target===target)return;mining.active=true;mining.target=target;mining.progress=0;mining.lastTime=performance.now();}
function updateMining(now){if(!mining.active||!activeWorld)return;const res=raycastVoxel();if(!res||res.hit.join(",")!==mining.target){stopMining();return;}const id=res.blockId;const hardness=BLOCK_HARDNESS[id]||1.2;const dt=Math.min(.06,(now-mining.lastTime)/1000);mining.lastTime=now;rightArm.rotation.x=-0.95+Math.sin(now*.035)*.22;mining.progress+=dt*miningRate(id)/hardness;const pct=Math.min(1,mining.progress);if(el.breakProgress)el.breakProgress.style.transform=`scaleX(${pct})`;if(pct>=1){const [x,y,z]=res.hit;setBlockAt(x,y,z,0);if(activeWorld.gameMode==="survival"){const drop=id===10?"coal":id===11?"copper_ore":id===12?"iron_ore":id===13?"gold_ore":id===14?"crystal_shard":id===15?"deepstone":String(id);activeWorld.inventory[drop]=(activeWorld.inventory[drop]||0)+1;if(BLOCK_DEFS[id]&&!BLOCK_DEFS[id].ore)activeWorld.inventory[id]=(activeWorld.inventory[id]||0)+1;}renderHotbar();renderInventory();scheduleSave();}stopMining();}
function breakTargetedBlock(){startMining();}

function placeSelectedBlock() {
  if (!activeWorld) return;
  const res = raycastVoxel();
  if (!res || !res.place) return;
  const [px, py, pz] = res.place;
  const blockId = HOTBAR_BLOCKS[activeWorld.selectedSlot];
  if (!blockId) return;
  if (activeWorld.gameMode === "survival" && (activeWorld.inventory[blockId] || 0) <= 0) {
    showToast("No blocks left");
    return;
  }
  const p = activeWorld.player;
  const overlapsPlayer =
    Math.abs(px + 0.5 - p.x) < 0.72 &&
    Math.abs(pz + 0.5 - p.z) < 0.72 &&
    py + 1 > p.y &&
    py < p.y + 1.72;
  if (overlapsPlayer) return;
  setBlockAt(px, py, pz, blockId);
  if (activeWorld.gameMode === "survival") {
    activeWorld.inventory[blockId] = Math.max(0, (activeWorld.inventory[blockId] || 0) - 1);
    renderHotbar();
    renderInventory();
    scheduleSave();
  }
}


const craftSelection=[null,null,null,null,null,null,null,null,null];
const CRAFT_RECIPES=[
 {name:"Planks × 4",needs:{"5":1},out:{item:"plank",qty:4}},
 {name:"Crafting Table",needs:{plank:4},out:{item:"crafting_table",qty:1}},
 {name:"Wood Pickaxe",needs:{plank:3,stick:2},out:{item:"wood_pickaxe",qty:1},station:true},
 {name:"Stone Pickaxe",needs:{plank:3,stick:2,"3":3},out:{item:"stone_pickaxe",qty:1},station:true},
 {name:"Iron Pickaxe",needs:{plank:3,stick:2,iron_ore:3},out:{item:"iron_pickaxe",qty:1},station:true},
 {name:"Crystal Pickaxe",needs:{plank:3,stick:2,crystal_shard:3},out:{item:"crystal_pickaxe",qty:1},station:true},
 {name:"Sticks × 4",needs:{plank:2},out:{item:"stick",qty:4}}
];
function hasCraftingTable(){return (activeWorld?.inventory?.crafting_table||0)>0;}
function recipeForSelection(){const chosen=craftSelection.filter(Boolean);if(chosen.length===0)return null;const counts={};chosen.forEach(v=>counts[v]=(counts[v]||0)+1);return CRAFT_RECIPES.find(r=>Object.keys(counts).length===Object.keys(r.needs).length&&Object.entries(r.needs).every(([k,n])=>counts[k]===n&&(activeWorld.inventory[k]||0)>=n)&&(!r.station||hasCraftingTable()))||null;}
function renderCrafting(){if(!activeWorld)return;el.craftTitle.textContent=hasCraftingTable()?"Crafting Table · 3×3 recipes":"Pocket Crafting · 2×2";el.craftGrid.innerHTML="";const slotCount=hasCraftingTable()?9:4;el.craftGrid.style.gridTemplateColumns=hasCraftingTable()?"repeat(3,minmax(0,1fr))":"repeat(2,minmax(0,1fr))";for(let i=0;i<slotCount;i++){const b=document.createElement("button");b.className="craft-slot";b.type="button";const v=craftSelection[i];b.innerHTML=v?`${itemLabel(v)}<small>Tap to clear</small>`:"+ Add item";b.addEventListener("click",()=>{const choices=["5","plank","stick","3","iron_ore","crystal_shard"];const available=choices.filter(k=>(activeWorld.inventory[k]||0)>0);if(!available.length){showToast("You need ingredients first");return;}const cur=craftSelection[i];craftSelection[i]=cur?available[(available.indexOf(cur)+1)%available.length]:available[0];renderCrafting();});el.craftGrid.appendChild(b);}const recipe=recipeForSelection();el.craftResult.textContent=recipe?`${recipe.out.qty} × ${itemLabel(recipe.out.item)}`:"No matching recipe";el.btnCraftResult.disabled=!recipe;el.craftRecipes.innerHTML="";CRAFT_RECIPES.filter(r=>!r.station||hasCraftingTable()).forEach(r=>{const b=document.createElement("button");b.type="button";b.textContent=`${r.name} — ${Object.entries(r.needs).map(([k,n])=>`${n} ${itemLabel(k)}`).join(" + ")}`;b.addEventListener("click",()=>{const keys=Object.keys(r.needs);craftSelection.fill(null);let i=0;keys.forEach(k=>{for(let n=0;n<r.needs[k]&&i<9;n++)craftSelection[i++]=k;});renderCrafting();});el.craftRecipes.appendChild(b);});}
function itemLabel(k){return BLOCK_DEFS[Number(k)]?.name||({plank:"Plank",stick:"Stick",crafting_table:"Crafting Table",wood_pickaxe:"Wood Pickaxe",stone_pickaxe:"Stone Pickaxe",iron_pickaxe:"Iron Pickaxe",crystal_pickaxe:"Crystal Pickaxe",coal:"Coal",copper_ore:"Copper Ore",iron_ore:"Iron Ore",gold_ore:"Gold Ore",crystal_shard:"Crystal Shard",deepstone:"Deepstone"}[k]||String(k));}
function craftSelected(){const r=recipeForSelection();if(!r)return;for(const [k,n] of Object.entries(r.needs)){activeWorld.inventory[k]-=n;if(activeWorld.inventory[k]<=0)delete activeWorld.inventory[k];}activeWorld.inventory[r.out.item]=(activeWorld.inventory[r.out.item]||0)+r.out.qty;craftSelection.fill(null);renderCrafting();renderInventory();renderHotbar();scheduleSave();showToast(`Crafted ${itemLabel(r.out.item)}`);}
function applySkin(skin){if(!skin)return;skinMat.color.set(skin.tone||"#d9a879");tunicMat.color.set(skin.shirt||"#2e7890");trouserMat.color.set(skin.trousers||"#35466f");hairMat.color.set(skin.hair||"#49301f");
 const style=skin.hairstyle||"short";hairFringe.visible=style==="fringe"||style==="long";hairLeft.visible=style==="long";hairRight.visible=style==="long";hairPony.visible=style==="ponytail";hairSpikes.visible=style==="spiky";hairCap.scale.y=style==="spiky"?.75:1;
 playerMesh.userData.gender=skin.gender||"boy";
}
let activeEmote="";let emoteTimer=0;
function playEmote(name){if(!activeWorld)return;activeEmote=name;emoteTimer=2.4;el.emotePanel.classList.add("hidden");showToast(`Emote: ${name}`);}

function pauseGame(){if(!activeWorld||isPaused)return;stopMining();isPaused=true;keys.clear();moveVec.x=moveVec.y=0;if(document.pointerLockElement)document.exitPointerLock();el.pauseMenu.classList.remove("hidden");}
function resumeGame(){isPaused=false;el.pauseMenu.classList.add("hidden");}
async function returnToMainMenu(){el.pauseMenu.classList.add("hidden");isPaused=false;await exitToWorldMenu();}
function updateBlockPhysics(dt){physicsAccumulator+=dt;if(physicsAccumulator<.42)return;physicsAccumulator=0;const p=activeWorld.player,cx=Math.floor(p.x),cz=Math.floor(p.z);let changed=false;
 for(let x=cx-6;x<=cx+6;x++)for(let z=cz-6;z<=cz+6;z++)for(let y=WORLD_MAX_Y-1;y>0;y--){const id=getBlockAt(x,y,z);if((id===4||id===8)&&(getBlockAt(x,y-1,z)===0||getBlockAt(x,y-1,z)===7)){setBlockAt(x,y, z,0,false);setBlockAt(x,y-1,z,id,false);changed=true;}}
 let lavaNear=false;for(let x=cx-5;x<=cx+5;x++)for(let z=cz-5;z<=cz+5;z++)for(let y=Math.max(1,Math.floor(p.y)-2);y<=Math.floor(p.y)+4;y++)if(getBlockAt(x,y,z)===9){
  if(Math.abs(x+.5-p.x)<1.25&&Math.abs(z+.5-p.z)<1.25&&Math.abs(y+.5-(p.y+.8))<1.5)lavaNear=true;
  // A small, controlled spread keeps lava moving without flooding the whole world.
  if(getBlockAt(x,y-1,z)===0&&Math.random()<.22){setBlockAt(x,y-1,z,9,false);changed=true;}
  else if(Math.random()<.10){const dirs=[[1,0],[-1,0],[0,1],[0,-1]],d=dirs[Math.floor(Math.random()*dirs.length)];if(getBlockAt(x+d[0],y,z+d[1])===0){setBlockAt(x+d[0],y,z+d[1],9,false);changed=true;}}
 }
 if(lavaNear&&activeWorld.gameMode==="survival"){activeWorld.health=Math.max(0,activeWorld.health-1);if(activeWorld.health===0){activeWorld.health=20;p.x=streamCenterX+.5;p.z=streamCenterZ+.5;p.y=getColumnHeight(streamCenterX,streamCenterZ,seedNumber)+2.5;showToast("You respawned");}}
 if(changed){rebuildWorldMeshes();scheduleSave();}}

function renderHotbar() {
  if (!activeWorld) return;
  el.hotbar.innerHTML = "";
  HOTBAR_BLOCKS.forEach((blockId, idx) => {
    const def = BLOCK_DEFS[blockId];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `slot-btn${activeWorld.selectedSlot === idx ? " active" : ""}`;
    const count = activeWorld.inventory[blockId] || 0;
    const hasItem = activeWorld.gameMode === "creative" || count > 0;
    if (!hasItem) {
      btn.classList.add("empty");
      btn.innerHTML = '<span class="slot-empty"></span>';
    } else {
      const countText = activeWorld.gameMode === "creative" ? "∞" : String(count);
      btn.innerHTML = `<span class="swatch" style="background:#${def.color.toString(16).padStart(6, "0")}"></span><span>${def.name.slice(0, 4)}</span><span class="slot-count">${countText}</span>`;
    }
    btn.addEventListener("click", () => {
      activeWorld.selectedSlot = idx;
      renderHotbar();
      scheduleSave();
    });
    el.hotbar.appendChild(btn);
  });
}

function renderInventory() {
  if (!activeWorld) return;
  el.inventoryGrid.innerHTML = "";
  HOTBAR_BLOCKS.forEach((blockId, idx) => {
    const def = BLOCK_DEFS[blockId];
    const item = document.createElement("button");
    item.type = "button";
    item.className = "inv-item";
    const countText = activeWorld.gameMode === "creative" ? "Unlimited" : `Qty: ${activeWorld.inventory[blockId] || 0}`;
    item.innerHTML = `<span class="swatch" style="background:#${def.color.toString(16).padStart(6, "0")}"></span><strong>${def.name}</strong><span>${countText}</span>`;
    item.addEventListener("click", () => {
      activeWorld.selectedSlot = idx;
      renderHotbar();
      el.inventoryModal.classList.add("hidden");
      scheduleSave();
    });
    el.inventoryGrid.appendChild(item);
  });
  for(const key of ["plank","stick","crafting_table","wood_pickaxe","stone_pickaxe","iron_pickaxe","crystal_pickaxe","coal","copper_ore","iron_ore","gold_ore","crystal_shard","deepstone"]){const qty=activeWorld.inventory[key]||0;if(!qty)continue;const item=document.createElement("div");item.className="inv-item";item.innerHTML=`<strong>${itemLabel(key)}</strong><span>Qty: ${qty}</span>`;el.inventoryGrid.appendChild(item);}
}

function positionSurvivalBars() {
  if (!el.survivalBars || !el.hotbar || !el.hotbar.parentElement) return;
  const parent = el.hotbar.parentElement;
  if (el.survivalBars.parentElement !== parent || el.survivalBars.nextElementSibling !== el.hotbar) {
    parent.insertBefore(el.survivalBars, el.hotbar);
  }
  Object.assign(el.survivalBars.style, {
    position: "relative",
    inset: "auto",
    display: "flex",
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    justifyContent: "center",
    gap: "14px",
    width: "100%",
    margin: "0 auto 7px",
    padding: "0",
    zIndex: "20"
  });
  for (const row of [el.heartRow, el.foodRow]) {
    if (!row) continue;
    Object.assign(row.style, {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: "2px",
      margin: "0",
      whiteSpace: "nowrap"
    });
  }
}

function updateHUD() {
  if (!activeWorld) return;
  el.hudWorldName.textContent = activeWorld.name;
  el.hudMode.textContent = activeWorld.gameMode === "creative" ? "Creative" : "Survival";
  const day = Math.floor(activeWorld.worldTime / DAY_LENGTH_SECONDS) + 1;
  const fraction = (activeWorld.worldTime % DAY_LENGTH_SECONDS) / DAY_LENGTH_SECONDS;
  const totalMinutes = Math.floor(fraction * 1440);
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const mm = String(totalMinutes % 60).padStart(2, "0");
  el.hudTime.textContent = `Day ${day} · ${hh}:${mm}`;

  const isSurvival = activeWorld.gameMode === "survival";
  positionSurvivalBars();
  el.survivalBars.classList.toggle("hidden", !isSurvival);
  el.btnFly.classList.toggle("hidden", isSurvival);
  const hearts=Math.max(0,Math.min(20,Math.round(activeWorld.health)));
  const food=Math.max(0,Math.min(20,Math.round(activeWorld.hunger)));
  el.heartRow.innerHTML=Array.from({length:10},(_,i)=>`<span class="heart-icon ${hearts<i*2+1?"empty":""}">${hearts>=i*2+2?"♥":hearts===i*2+1?"♥":"♥"}</span>`).join("");
  el.heartRow.querySelectorAll(".heart-icon").forEach((node,i)=>{node.style.opacity=hearts>=i*2+1?"1":".25";node.textContent=hearts>=i*2+2?"♥":hearts===i*2+1?"♥":"♥";});
  el.foodRow.innerHTML=Array.from({length:10},(_,i)=>`<span class="food-icon ${food<i*2+1?"empty":""}">🍗</span>`).join("");
  el.foodRow.querySelectorAll(".food-icon").forEach((node,i)=>node.style.opacity=food>=i*2+1?"1":".25");
  el.btnCamera.textContent = `Cam: ${CAMERA_MODES[cameraModeIndex]}`;
}

async function saveActiveWorldNow(notify = false) {
  if (!activeWorld) return;
  activeWorld.updatedAt = Date.now();
  try {
    await dbPutWorld(activeWorld);
    if (notify) showToast("World saved");
  } catch {
    showToast("Save failed");
  }
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveActiveWorldNow(false);
  }, 450);
}

async function refreshWorldList() {
  try {
    const worlds = await dbGetAllWorlds();
    el.worldCount.textContent = String(worlds.length);
    el.worldList.innerHTML = "";
    if (worlds.length === 0) {
      const empty = document.createElement("p");
      empty.className = "subtitle";
      empty.textContent = "No saved worlds yet. Create one above.";
      el.worldList.appendChild(empty);
      return;
    }
    for (const w of worlds) {
      const card = document.createElement("div");
      card.className = "world-card";
      const modCount = Object.keys(w.modifications || {}).length;
      const modeLabel = w.gameMode === "creative" ? "Creative" : "Survival";
      const info = document.createElement("div");
      info.innerHTML = `<div class="world-card-title"></div><div class="world-card-meta">${modeLabel} · Seed ${w.seed} · Edits ${modCount}</div>`;
      info.querySelector(".world-card-title").textContent = w.name;

      const actions = document.createElement("div");
      actions.className = "world-card-actions";

      const playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "btn btn-primary";
      playBtn.textContent = "Play";
      playBtn.addEventListener("click", () => loadWorld(w));

      const renameBtn = document.createElement("button");
      renameBtn.type = "button";
      renameBtn.className = "btn";
      renameBtn.textContent = "Rename";
      renameBtn.addEventListener("click", () => {
        pendingRenameId = w.id;
        el.renameInput.value = w.name;
        el.deleteModal.classList.add("hidden");
        el.renameModal.classList.remove("hidden");
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-danger";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => {
        pendingDeleteId = w.id;
        el.deletePrompt.textContent = `Delete "${w.name}" permanently?`;
        el.renameModal.classList.add("hidden");
        el.deleteModal.classList.remove("hidden");
      });

      actions.append(playBtn, renameBtn, delBtn);
      card.append(info, actions);
      el.worldList.appendChild(card);
    }
  } catch {
    el.menuStatus.textContent = "IndexedDB unavailable in this browser context.";
  }
}

function loadWorld(worldRecord) {
  activeWorld = structuredClone(worldRecord);
  seedNumber = hashSeed(activeWorld.seed);
  velocity.set(0, 0, 0);
  isFlying = false;
  activeWorld.inventory = activeWorld.gameMode === "creative" ? { ...makeDefaultInventory("creative"), ...(activeWorld.inventory || {}) } : { ...(activeWorld.inventory || {}) };
  activeWorld.skin = activeWorld.skin || JSON.parse(localStorage.getItem("voxelCraftSkin")||"null") || {tone:"#d9a879",shirt:"#2e7890",trousers:"#35466f",hair:"#49301f"};
  applySkin(activeWorld.skin);
  isPaused = false; el.pauseMenu.classList.add("hidden");
  generateBaseWorld(seedNumber, Math.floor(activeWorld.player.x), Math.floor(activeWorld.player.z));
  rebuildWorldMeshes();
  renderHotbar();
  renderInventory();
  updateHUD();
  el.menuScreen.classList.add("hidden");
  el.hud.classList.remove("hidden");
  clearInterval(autoSaveInterval);
  autoSaveInterval = setInterval(() => saveActiveWorldNow(false), 15000);
}

async function exitToWorldMenu() {
  stopMining();
  await saveActiveWorldNow(false);
  clearInterval(autoSaveInterval);
  if (document.pointerLockElement === el.canvas) {
    document.exitPointerLock();
  }
  activeWorld = null;
  el.hud.classList.add("hidden");
  el.inventoryModal.classList.add("hidden");
  el.menuScreen.classList.remove("hidden");
  await refreshWorldList();
}

el.btnSkinMenu.addEventListener("click",()=>{el.skinModal.classList.remove("hidden");const s=activeWorld?.skin||JSON.parse(localStorage.getItem("voxelCraftSkin")||"null")||{tone:"#d9a879",shirt:"#2e7890",trousers:"#35466f",hair:"#49301f",gender:"boy",hairstyle:"short"};el.skinTone.value=s.tone;el.skinShirt.value=s.shirt;el.skinTrousers.value=s.trousers;el.skinHair.value=s.hair;el.skinGender.value=s.gender||"boy";el.skinHairstyle.value=s.hairstyle||"short";});
el.btnCloseSkin.addEventListener("click",()=>el.skinModal.classList.add("hidden"));
el.btnSaveSkin.addEventListener("click",()=>{const s={tone:el.skinTone.value,shirt:el.skinShirt.value,trousers:el.skinTrousers.value,hair:el.skinHair.value,gender:el.skinGender.value,hairstyle:el.skinHairstyle.value};try{localStorage.setItem("voxelCraftSkin",JSON.stringify(s));if(activeWorld){activeWorld.skin=s;scheduleSave();}applySkin(s);el.skinModal.classList.add("hidden");showToast("Skin saved");}catch(err){showToast("Could not save skin on this device");console.error(err);}});
el.btnCraft.addEventListener("click",()=>{if(!activeWorld)return;craftSelection.fill(null);renderCrafting();el.craftingModal.classList.remove("hidden");});
el.btnCloseCraft.addEventListener("click",()=>el.craftingModal.classList.add("hidden"));
el.btnCraftResult.addEventListener("click",craftSelected);
el.btnEmotes.addEventListener("click",()=>el.emotePanel.classList.toggle("hidden"));
el.emotePanel.querySelectorAll("[data-emote]").forEach(b=>b.addEventListener("click",()=>playEmote(b.dataset.emote)));
el.btnBreak.addEventListener("click",e=>{e.preventDefault();startMining();});

el.createWorldBtn.addEventListener("click", async () => {
  try {
    const world = createWorldRecord(
      el.worldNameInput.value,
      el.worldModeSelect.value,
      el.worldSeedInput.value
    );
    await dbPutWorld(world);
    el.worldNameInput.value = "";
    el.worldSeedInput.value = "";
    await refreshWorldList();
    loadWorld(world);
  } catch (error) {
    console.error("Could not create world:", error);
    if (el.menuStatus) el.menuStatus.textContent = "Could not create world: " + (error.message || error);
  }
});

el.renameConfirmBtn.addEventListener("click", async () => {
  if (!pendingRenameId) return;
  const newName = el.renameInput.value.trim();
  if (!newName) return;
  const worlds = await dbGetAllWorlds();
  const target = worlds.find((w) => w.id === pendingRenameId);
  if (target) {
    target.name = newName;
    target.updatedAt = Date.now();
    await dbPutWorld(target);
  }
  pendingRenameId = null;
  el.renameModal.classList.add("hidden");
  await refreshWorldList();
});

el.renameCancelBtn.addEventListener("click", () => {
  pendingRenameId = null;
  el.renameModal.classList.add("hidden");
});

el.deleteConfirmBtn.addEventListener("click", async () => {
  if (!pendingDeleteId) return;
  await dbDeleteWorld(pendingDeleteId);
  pendingDeleteId = null;
  el.deleteModal.classList.add("hidden");
  await refreshWorldList();
});

el.deleteCancelBtn.addEventListener("click", () => {
  pendingDeleteId = null;
  el.deleteModal.classList.add("hidden");
});

el.btnCamera.addEventListener("click", () => {
  cameraModeIndex = (cameraModeIndex + 1) % CAMERA_MODES.length;
  updateHUD();
});

el.btnSave.addEventListener("click", () => saveActiveWorldNow(true));
el.btnWorlds.addEventListener("click", pauseGame);
el.btnPause.addEventListener("click", pauseGame);
el.btnResume.addEventListener("click", resumeGame);
el.btnPauseSave.addEventListener("click", () => saveActiveWorldNow(true));
el.btnPauseMenu.addEventListener("click", returnToMainMenu);

el.btnPlace.addEventListener("click", placeSelectedBlock);
el.btnInventory.addEventListener("click", () => {
  renderInventory();
  el.inventoryModal.classList.remove("hidden");
});
el.btnCloseInv.addEventListener("click", () => el.inventoryModal.classList.add("hidden"));

el.btnJump.addEventListener("click", () => {
  if (!activeWorld) return;
  if (isFlying) {
    velocity.y = 5.5;
  } else if (onGround) {
    velocity.y = 7.4;
    onGround = false;
  }
});

el.btnFly.addEventListener("click", () => {
  if (!activeWorld || activeWorld.gameMode !== "creative") return;
  isFlying = !isFlying;
  velocity.y = 0;
  showToast(isFlying ? "Flight ON" : "Flight OFF");
});

el.joystickZone.addEventListener("pointerdown", (e) => {
  if (joystickPointerId !== null) return;
  joystickPointerId = e.pointerId;
  el.joystickZone.setPointerCapture(e.pointerId);
  const rect = el.joystickZone.getBoundingClientRect();
  joystickOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
});

el.joystickZone.addEventListener("pointermove", (e) => {
  if (e.pointerId !== joystickPointerId) return;
  const maxR = 36;
  const dx = e.clientX - joystickOrigin.x;
  const dy = e.clientY - joystickOrigin.y;
  const dist = Math.hypot(dx, dy);
  const clamped = Math.min(dist, maxR);
  const angle = Math.atan2(dy, dx);
  const sx = Math.cos(angle) * clamped;
  const sy = Math.sin(angle) * clamped;
  el.joystickStick.style.transform = `translate(calc(-50% + ${sx}px), calc(-50% + ${sy}px))`;
  moveVec.x = sx / maxR;
  moveVec.y = sy / maxR;
});

function releaseJoystick(e) {
  if (e.pointerId !== joystickPointerId) return;
  joystickPointerId = null;
  moveVec.x = 0;
  moveVec.y = 0;
  el.joystickStick.style.transform = "translate(-50%, -50%)";
}
el.joystickZone.addEventListener("pointerup", releaseJoystick);
el.joystickZone.addEventListener("pointercancel", releaseJoystick);

el.lookZone.addEventListener("pointerdown", (e) => {
  if (lookPointerId !== null) return;
  lookPointerId = e.pointerId;
  lastLook = { x: e.clientX, y: e.clientY };
  el.lookZone.setPointerCapture(e.pointerId);
});

el.lookZone.addEventListener("pointermove", (e) => {
  if (e.pointerId !== lookPointerId || !activeWorld) return;
  const dx = e.clientX - lastLook.x;
  const dy = e.clientY - lastLook.y;
  lastLook = { x: e.clientX, y: e.clientY };
  activeWorld.player.yaw -= dx * 0.0055;
  activeWorld.player.pitch = Math.max(-1.45, Math.min(1.45, activeWorld.player.pitch - dy * 0.0055));
});

function releaseLook(e) {
  if (e.pointerId !== lookPointerId) return;
  lookPointerId = null;
}
el.lookZone.addEventListener("pointerup", releaseLook);
el.lookZone.addEventListener("pointercancel", releaseLook);

window.addEventListener("keydown", (e) => {
  if (isPaused) return;
  keys.add(e.code);
  if (!activeWorld) return;
  if (e.code === "KeyC") {
    cameraModeIndex = (cameraModeIndex + 1) % CAMERA_MODES.length;
    updateHUD();
  } else if (e.code === "KeyE") {
    const isHidden = el.inventoryModal.classList.contains("hidden");
    if (isHidden) renderInventory();
    el.inventoryModal.classList.toggle("hidden", !isHidden);
  } else if (e.code.startsWith("Digit")) {
    const idx = Number(e.code.replace("Digit", "")) - 1;
    if (idx >= 0 && idx < HOTBAR_BLOCKS.length) {
      activeWorld.selectedSlot = idx;
      renderHotbar();
    }
  }
});

window.addEventListener("keyup", (e) => keys.delete(e.code));

el.canvas.addEventListener("mousedown", (e) => {
  if (!activeWorld || !el.inventoryModal.classList.contains("hidden")) return;
  if (document.pointerLockElement !== el.canvas && el.canvas.requestPointerLock) {
    el.canvas.requestPointerLock();
  }
  if (e.button === 0) startMining();
  if (e.button === 2) placeSelectedBlock();
});
el.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
// Mining continues after the initial press and stops when the targeted block breaks or the target changes.

window.addEventListener("mousemove", (e) => {
  if (!activeWorld || document.pointerLockElement !== el.canvas) return;
  activeWorld.player.yaw -= e.movementX * 0.0025;
  activeWorld.player.pitch = Math.max(-1.45, Math.min(1.45, activeWorld.player.pitch - e.movementY * 0.0025));
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") saveActiveWorldNow(false);
});
window.addEventListener("pagehide", () => saveActiveWorldNow(false));

function updateLighting() {
  const frac = (activeWorld.worldTime % DAY_LENGTH_SECONDS) / DAY_LENGTH_SECONDS;
  const sunAngle = (frac - 0.25) * Math.PI * 2;
  const daylight = Math.max(0.18, Math.min(1, Math.sin(sunAngle) * 0.65 + 0.55));
  ambientLight.intensity = 0.25 + daylight * 0.55;
  sunLight.intensity = daylight * 0.9;
  sunLight.position.set(Math.cos(sunAngle) * 24, Math.max(4, Math.sin(sunAngle) * 28), 12);
  const sky = new THREE.Color().setRGB(0.08 + 0.45 * daylight, 0.12 + 0.68 * daylight, 0.22 + 0.7 * daylight);
  scene.background = sky;
  scene.fog.color.copy(sky);
}

function updateCamera() {
  const p = activeWorld.player;
  const mode = CAMERA_MODES[cameraModeIndex];
  const eye = new THREE.Vector3(p.x, p.y + 1.58, p.z);
  const lookDir = getLookVector();

  playerMesh.position.set(p.x, p.y, p.z);
  playerMesh.rotation.y = p.yaw;
  const moving=Math.hypot(moveVec.x,moveVec.y)>.12||keys.has("KeyW")||keys.has("KeyA")||keys.has("KeyS")||keys.has("KeyD");
  if(moving&&onGround){playerWalkTime+=.18;leftLeg.rotation.x=Math.sin(playerWalkTime)*.62;rightLeg.rotation.x=-Math.sin(playerWalkTime)*.62;leftArm.rotation.x=-Math.sin(playerWalkTime)*.48;rightArm.rotation.x=Math.sin(playerWalkTime)*.48;}else{leftLeg.rotation.x*=.75;rightLeg.rotation.x*=.75;leftArm.rotation.x*=.75;rightArm.rotation.x*=.75;}
  playerMesh.visible = mode !== "1st";

  if (mode === "1st") {
    camera.position.copy(eye);
    camera.lookAt(eye.clone().add(lookDir));
  } else if (mode === "3rd") {
    const camPos = eye.clone().addScaledVector(lookDir, -3.4);
    camPos.y += 0.45;
    camera.position.copy(camPos);
    camera.lookAt(eye.clone().addScaledVector(lookDir, 4));
  } else {
    const right = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
    const camPos = eye.clone().addScaledVector(lookDir, 2.8).addScaledVector(right, 0.65);
    camPos.y += 0.2;
    camera.position.copy(camPos);
    camera.lookAt(eye);
  }
}

let lastFrame = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  if (!activeWorld || isPaused) return;

  activeWorld.worldTime += dt;
  updateMining(now);
  if(emoteTimer>0){emoteTimer-=dt;const t=emoteTimer; if(activeEmote==="wave"){rightArm.rotation.x=-1.2;rightArm.rotation.z=Math.sin(now*.012)*.45;}else if(activeEmote==="cheer"){leftArm.rotation.x=-2.5;rightArm.rotation.x=-2.5;}else if(activeEmote==="dance"){leftArm.rotation.z=Math.sin(now*.012)*.8;rightArm.rotation.z=-Math.sin(now*.012)*.8;playerMesh.rotation.y=activeWorld.player.yaw+Math.sin(now*.004)*.35;}else if(activeEmote==="sit"){leftLeg.rotation.x=-1;rightLeg.rotation.x=-1;} }else if(activeEmote){activeEmote="";leftArm.rotation.set(0,0,0);rightArm.rotation.set(0,0,0);leftLeg.rotation.set(0,0,0);rightLeg.rotation.set(0,0,0);}
  if (activeWorld.gameMode === "survival") {
    hungerAccumulator += dt;
    if (hungerAccumulator >= 30) {
      hungerAccumulator = 0;
      if (activeWorld.hunger > 0) activeWorld.hunger = Math.max(0, activeWorld.hunger - 1);
      else if (activeWorld.health > 1) activeWorld.health = Math.max(1, activeWorld.health - 1);
    }
  }

  let inputX = moveVec.x;
  let inputZ = moveVec.y;
  if (keys.has("KeyA")) inputX -= 1;
  if (keys.has("KeyD")) inputX += 1;
  if (keys.has("KeyW")) inputZ -= 1;
  if (keys.has("KeyS")) inputZ += 1;
  const len = Math.hypot(inputX, inputZ);
  if (len > 1) {
    inputX /= len;
    inputZ /= len;
  }

  const speed = isFlying ? 7.5 : 4.8;
  const yaw = activeWorld.player.yaw;
  const forwardX = -Math.sin(yaw);
  const forwardZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  const dx = (forwardX * -inputZ + rightX * inputX) * speed * dt;
  const dz = (forwardZ * -inputZ + rightZ * inputX) * speed * dt;

  const p = activeWorld.player;
  const nx = p.x + dx;
  if (!collidesAt(nx, p.y, p.z)) p.x = nx;
  const nz = p.z + dz;
  if (!collidesAt(p.x, p.y, nz)) p.z = nz;

  if (keys.has("Space")) {
    if (isFlying) velocity.y = 5.5;
    else if (onGround) {
      velocity.y = 7.4;
      onGround = false;
    }
  }

  if (isFlying) {
    velocity.y *= 0.85;
} else {
velocity.y -= 18 * dt;
}
const ny = p.y + velocity.y * dt;
if (collidesAt(p.x, ny, p.z)) {
if (velocity.y < 0) onGround = true;
velocity.y = 0;
} else {
p.y = ny;
onGround = false;
}
if (p.y < -4) {
p.x = streamCenterX + 0.5;
p.z = streamCenterZ + 0.5;
p.y = getColumnHeight(streamCenterX, streamCenterZ, seedNumber) + 2.5;
velocity.y = 0;
}
streamWorldIfNeeded();
updateBlockPhysics(dt);
updateLighting();
updateCamera();
updateHUD();
renderer.render(scene, camera);
}
const savedSkin=JSON.parse(localStorage.getItem("voxelCraftSkin")||"null");if(savedSkin)applySkin(savedSkin);
refreshWorldList();
requestAnimationFrame(animate);
 "three";

// Startup diagnostics: surface JavaScript/module errors in the main menu.
window.addEventListener("error", (event) => {
  const status = document.getElementById("menu-status");
  if (status) status.textContent = "Startup error: " + (event.message || "Unknown error");
});
window.addEventListener("unhandledrejection", (event) => {
  const status = document.getElementById("menu-status");
  if (status) {
    const reason = event.reason && event.reason.message ? event.reason.message : String(event.reason || "Unknown error");
    status.textContent = "Startup error: " + reason;
  }
});

const DB_NAME = "voxel_worlds_db";
const DB_VERSION = 1;
const STORE_NAME = "worlds";

const RENDER_RADIUS = 14;
const STREAM_STEP = 8;
const WORLD_MIN_Y = 0;
const WORLD_MAX_Y = 24;
const WATER_LEVEL = 4;
const DAY_LENGTH_SECONDS = 240;

const BLOCK_DEFS = {
  0: { name: "Air", color: 0x000000, solid: false },
  1: { name: "Grass", color: 0x56a64b, solid: true },
  2: { name: "Dirt", color: 0x855834, solid: true },
  3: { name: "Stone", color: 0x7d848c, solid: true },
  4: { name: "Sand", color: 0xdcc682, solid: true },
  5: { name: "Wood", color: 0x6f4a2a, solid: true },
  6: { name: "Leaves", color: 0x3b7d36, solid: true },
  7: { name: "Water", color: 0x3478c6, solid: false, transparent: true },
  8: { name: "Gravel", color: 0x898783, solid: true, falling: true },
  9: { name: "Lava", color: 0xf06418, solid: false, transparent: true, liquid: true },
  10: { name: "Coal Ore", color: 0x34383b, solid: true, ore: true },
  11: { name: "Copper Ore", color: 0xb66b42, solid: true, ore: true },
  12: { name: "Iron Ore", color: 0xb7a99b, solid: true, ore: true },
  13: { name: "Gold Ore", color: 0xe4bd42, solid: true, ore: true },
  14: { name: "Crystal Ore", color: 0x56d5d0, solid: true, ore: true },
  15: { name: "Deepstone", color: 0x41414f, solid: true },
  16: { name: "Taiga Grass", color: 0x527b48, solid: true },
  17: { name: "Savannah Grass", color: 0xb0a34a, solid: true },
  18: { name: "Jungle Grass", color: 0x31964c, solid: true },
  19: { name: "Forest Grass", color: 0x4d9a45, solid: true }
};

const HOTBAR_BLOCKS = [1, 2, 3, 4, 5, 6, 8, 9];
const CAMERA_MODES = ["1st", "2nd", "3rd"];

const el = {
  canvas: document.getElementById("game-canvas"),
  menuScreen: document.getElementById("menu-screen"),
  worldNameInput: document.getElementById("world-name-input"),
  worldModeSelect: document.getElementById("world-mode-select"),
  worldSeedInput: document.getElementById("world-seed-input"),
  createWorldBtn: document.getElementById("create-world-btn"),
  worldList: document.getElementById("world-list"),
  worldCount: document.getElementById("world-count"),
  renameModal: document.getElementById("rename-modal"),
  renameInput: document.getElementById("rename-input"),
  renameConfirmBtn: document.getElementById("rename-confirm-btn"),
  renameCancelBtn: document.getElementById("rename-cancel-btn"),
  deleteModal: document.getElementById("delete-modal"),
  deletePrompt: document.getElementById("delete-prompt"),
  deleteConfirmBtn: document.getElementById("delete-confirm-btn"),
  deleteCancelBtn: document.getElementById("delete-cancel-btn"),
  menuStatus: document.getElementById("menu-status"),
  hud: document.getElementById("hud"),
  hudWorldName: document.getElementById("hud-world-name"),
  hudMode: document.getElementById("hud-mode"),
  hudTime: document.getElementById("hud-time"),
  survivalBars: document.getElementById("survival-bars"),
  heartRow: document.getElementById("heart-row"), foodRow: document.getElementById("food-row"),
  btnCamera: document.getElementById("btn-camera"),
  btnSave: document.getElementById("btn-save"),
  btnWorlds: document.getElementById("btn-worlds"),
  btnPause: document.getElementById("btn-pause"),
  pauseMenu: document.getElementById("pause-menu"),
  btnResume: document.getElementById("btn-resume"),
  btnPauseSave: document.getElementById("btn-pause-save"),
  btnPauseMenu: document.getElementById("btn-pause-menu"),
  btnBreak: document.getElementById("btn-break"),
  btnPlace: document.getElementById("btn-place"),
  btnJump: document.getElementById("btn-jump"),
  btnFly: document.getElementById("btn-fly"),
  btnInventory: document.getElementById("btn-inventory"),
  btnCloseInv: document.getElementById("btn-close-inv"),
  hotbar: document.getElementById("hotbar"),
  inventoryModal: document.getElementById("inventory-modal"),
  inventoryGrid: document.getElementById("inventory-grid"),
  lookZone: document.getElementById("look-zone"),
  joystickZone: document.getElementById("joystick-zone"),
  joystickStick: document.getElementById("joystick-stick"),
  toast: document.getElementById("toast"),
  breakProgress: document.getElementById("break-progress"),
  btnCraft: document.getElementById("btn-craft"),
  craftingModal: document.getElementById("crafting-modal"),
  btnCloseCraft: document.getElementById("btn-close-craft"),
  craftGrid: document.getElementById("craft-grid"),
  craftResult: document.getElementById("craft-result"),
  btnCraftResult: document.getElementById("btn-craft-result"),
  craftRecipes: document.getElementById("craft-recipes"),
  craftTitle: document.getElementById("craft-title"),
  btnEmotes: document.getElementById("btn-emotes"),
  emotePanel: document.getElementById("emote-panel"),
  skinModal: document.getElementById("skin-modal"),
  btnSkinMenu: document.getElementById("btn-skin-menu"),
  btnSaveSkin: document.getElementById("btn-save-skin"),
  btnCloseSkin: document.getElementById("btn-close-skin"),
  skinTone: document.getElementById("skin-tone"), skinShirt: document.getElementById("skin-shirt"),
  skinTrousers: document.getElementById("skin-trousers"), skinHair: document.getElementById("skin-hair"),
  skinGender: document.getElementById("skin-gender"), skinHairstyle: document.getElementById("skin-hairstyle")
};

function openWorldsDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbGetAllWorlds() {
  const db = await openWorldsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

async function dbPutWorld(worldData) {
  const db = await openWorldsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const req = tx.objectStore(STORE_NAME).put(worldData);
    req.onsuccess = () => resolve(worldData);
    req.onerror = () => reject(req.error);
  });
}

async function dbDeleteWorld(id) {
  const db = await openWorldsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const req = tx.objectStore(STORE_NAME).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function noise2D(x, z, seedNum) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seedNum, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, z, seedNum) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = noise2D(ix, iz, seedNum);
  const b = noise2D(ix + 1, iz, seedNum);
  const c = noise2D(ix, iz + 1, seedNum);
  const d = noise2D(ix + 1, iz + 1, seedNum);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function keyOf(x, y, z) {
  return `${x},${y},${z}`;
}

function makeDefaultInventory(mode) {
  if (mode === "creative") return Object.fromEntries(HOTBAR_BLOCKS.map(id => [id, 99]));
  return {};
}

function createWorldRecord(name, gameMode, seedText) {
  const cleanName = (name || "").trim() || "New World";
  const seed = (seedText || "").trim() || String(Math.floor(Math.random() * 900000) + 100000);
  const seedNum = hashSeed(seed);
  const spawnY = getColumnHeight(0, 0, seedNum) + 2.2;
  const now = Date.now();
  return {
    id: `w_${now}_${Math.random().toString(36).slice(2, 8)}`,
    name: cleanName,
    seed,
    gameMode: gameMode === "creative" ? "creative" : "survival",
    createdAt: now,
    updatedAt: now,
    worldTime: 80,
    health: 20,
    hunger: 20,
    selectedSlot: 0,
    inventory: makeDefaultInventory(gameMode),
    skin: JSON.parse(localStorage.getItem("voxelCraftSkin")||"null") || { tone: "#d9a879", shirt: "#2e7890", trousers: "#35466f", hair: "#49301f", gender:"boy", hairstyle:"short" },
    player: { x: 0.5, y: spawnY, z: 0.5, yaw: 0, pitch: -0.1 },
    modifications: {}
  };
}

function getColumnHeight(x, z, seedNum) {
  const n1 = smoothNoise(x * 0.08, z * 0.08, seedNum);
  const n2 = smoothNoise(x * 0.2, z * 0.2, seedNum + 17) * 0.4;
  return Math.max(2, Math.min(12, Math.floor(3 + (n1 + n2) * 5.2)));
}

let activeWorld = null;
let seedNumber = 0;
let baseBlocks = new Map();
let streamCenterX = 0, streamCenterZ = 0, physicsAccumulator = 0, playerWalkTime = 0, isPaused = false;
let worldMeshGroup = new THREE.Group();
let cameraModeIndex = 0;
let isFlying = false;
let velocity = new THREE.Vector3();
let onGround = false;
let saveTimer = null;
let autoSaveInterval = null;
let hungerAccumulator = 0;
let pendingRenameId = null;
let pendingDeleteId = null;

const keys = new Set();
const moveVec = { x: 0, y: 0 };
let joystickPointerId = null;
let joystickOrigin = { x: 0, y: 0 };
let lookPointerId = null;
let lastLook = { x: 0, y: 0 };

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: el.canvas, antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
} catch (error) {
  console.error("WebGL renderer unavailable:", error);
  if (el.menuStatus) el.menuStatus.textContent = "3D graphics could not start on this browser. Menu controls may still work.";
  renderer = { setPixelRatio() {}, setSize() {}, render() {} };
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 18, 44);
scene.add(worldMeshGroup);

const ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
scene.add(ambientLight);
const sunLight = new THREE.DirectionalLight(0xfff4d6, 0.85);
sunLight.position.set(16, 28, 14);
scene.add(sunLight);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 90);

const playerMesh = new THREE.Group();
const skinMat = new THREE.MeshLambertMaterial({ color: 0xd9a879 });
const tunicMat = new THREE.MeshLambertMaterial({ color: 0x2e7890 });
const trouserMat = new THREE.MeshLambertMaterial({ color: 0x35466f });
const bootMat = new THREE.MeshLambertMaterial({ color: 0x49352c });
const hairMat = new THREE.MeshLambertMaterial({ color: 0x49301f });
const eyeMat = new THREE.MeshBasicMaterial({ color: 0x17202a });
function voxelPart(w,h,d,mat,x,y,z,parent=playerMesh) { const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat); m.position.set(x,y,z); parent.add(m); return m; }
voxelPart(.58,.76,.34,tunicMat,0,1.02,0);
const headGroup=new THREE.Group(); headGroup.position.y=1.62; playerMesh.add(headGroup);
voxelPart(.5,.5,.5,skinMat,0,0,0,headGroup);
const hairCap=voxelPart(.52,.18,.52,hairMat,0,.2,-.015,headGroup);
const hairFringe=voxelPart(.54,.13,.16,hairMat,0,.105,-.245,headGroup);
const hairLeft=voxelPart(.13,.43,.2,hairMat,-.235,-.13,-.015,headGroup);
const hairRight=voxelPart(.13,.43,.2,hairMat,.235,-.13,-.015,headGroup);
const hairPony=voxelPart(.2,.42,.2,hairMat,0,-.18,.29,headGroup);
const hairSpikes=voxelPart(.54,.16,.5,hairMat,0,.32,-.015,headGroup);
voxelPart(.12,.08,.035,eyeMat,-.12,.02,-.258,headGroup); voxelPart(.12,.08,.035,eyeMat,.12,.02,-.258,headGroup);
const leftArm=new THREE.Group(), rightArm=new THREE.Group(); leftArm.position.set(-.39,1.31,0); rightArm.position.set(.39,1.31,0); playerMesh.add(leftArm,rightArm);
for(const arm of [leftArm,rightArm]) { voxelPart(.2,.68,.24,tunicMat,0,-.27,0,arm); voxelPart(.2,.2,.24,skinMat,0,-.64,0,arm); }
const leftLeg=new THREE.Group(), rightLeg=new THREE.Group(); leftLeg.position.set(-.16,.62,0); rightLeg.position.set(.16,.62,0); playerMesh.add(leftLeg,rightLeg);
for(const leg of [leftLeg,rightLeg]) { voxelPart(.24,.58,.27,trouserMat,0,-.29,0,leg); voxelPart(.26,.18,.32,bootMat,0,-.61,-.025,leg); }
scene.add(playerMesh);

function makeBlockTexture(base, accent, seed, type=0) {
 const c=document.createElement("canvas"); c.width=c.height=64; const x=c.getContext("2d");
 x.fillStyle=base; x.fillRect(0,0,64,64); let n=seed>>>0;
 const rnd=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
 // layered pixel clusters, mineral flecks, seams and directional highlights
 for(let i=0;i<230;i++){const xx=Math.floor(rnd()*64),yy=Math.floor(rnd()*64),s=1+Math.floor(rnd()*4);x.globalAlpha=.16+rnd()*.42;x.fillStyle=rnd()>.48?accent:(rnd()>.5?"#ffffff":"#101820");x.fillRect(xx,yy,s,s);}
 x.globalAlpha=.28;x.strokeStyle=accent;x.lineWidth=1;
 for(let y=0;y<64;y+=16){x.beginPath();x.moveTo(0,y+.5);x.lineTo(64,y+.5);x.stroke();}
 for(let i=0;i<22;i++){const xx=Math.floor(rnd()*60),yy=Math.floor(rnd()*60);x.globalAlpha=.35+rnd()*.4;x.fillStyle=accent;x.fillRect(xx,yy,2+Math.floor(rnd()*5),1+Math.floor(rnd()*3));}
 // Material-specific pixel-art detailing so each block reads differently.
 if([1,16,17,18,19].includes(type)){for(let i=0;i<34;i++){const xx=Math.floor(rnd()*64),yy=38+Math.floor(rnd()*25);x.globalAlpha=.45;x.strokeStyle=type===17?"#d8c36a":"#c3e88a";x.beginPath();x.moveTo(xx,yy);x.lineTo(xx+(rnd()-.5)*5,yy-2-rnd()*7);x.stroke();}}
 if(type===2||type===5){x.globalAlpha=.4;x.strokeStyle=type===2?"#d9a06a":"#d29a59";for(let i=0;i<7;i++){const xx=5+i*9;x.beginPath();x.moveTo(xx,0);x.bezierCurveTo(xx-4,18,xx+4,42,xx,64);x.stroke();}x.globalAlpha=.5;x.strokeStyle="#4b2d1c";x.strokeRect(3,3,58,58);}
 if([3,8,15].includes(type)){x.globalAlpha=.55;x.strokeStyle=type===15?"#9294ad":"#353b43";x.lineWidth=2;for(let i=0;i<7;i++){const xx=Math.floor(rnd()*55),yy=Math.floor(rnd()*55);x.beginPath();x.moveTo(xx,yy);x.lineTo(xx+4+rnd()*8,yy+3+rnd()*7);x.lineTo(xx+7+rnd()*9,yy+10+rnd()*7);x.stroke();}}
 if([10,11,12,13,14].includes(type)){const glow=type===14?"#a9ffff":type===13?"#ffe477":type===12?"#e6d9ce":"#d9a27b";for(let i=0;i<12;i++){const xx=3+Math.floor(rnd()*56),yy=3+Math.floor(rnd()*56);x.globalAlpha=.9;x.fillStyle=glow;x.fillRect(xx,yy,3+Math.floor(rnd()*3),3+Math.floor(rnd()*3));x.globalAlpha=.5;x.fillStyle="#ffffff";x.fillRect(xx,yy,2,1);}}
 if(type===6){x.globalAlpha=.35;for(let i=0;i<18;i++){const xx=Math.floor(rnd()*64),yy=Math.floor(rnd()*64);x.fillStyle=i%2?"#b6f27c":"#174c2b";x.fillRect(xx,yy,4,4);}}
 x.globalAlpha=.22;x.fillStyle="#ffffff";x.fillRect(0,0,64,2);x.fillRect(0,0,2,64);x.globalAlpha=.2;x.fillStyle="#000000";x.fillRect(0,62,64,2);x.fillRect(62,0,2,64);x.globalAlpha=1;
 const t=new THREE.CanvasTexture(c); t.magFilter=THREE.NearestFilter; t.minFilter=THREE.NearestMipmapNearestFilter; t.colorSpace=THREE.SRGBColorSpace; return t;
}
const palettes={1:["#57994b","#b1d46a"],16:["#527b48","#9ab76a"],17:["#a99a42","#d5c66a"],18:["#25864a","#6acb68"],19:["#438b40","#9bcf62"],2:["#805331","#b17b49"],3:["#777f87","#c0c4c8"],4:["#d8c17e","#f4e2a6"],5:["#704728","#b17b43"],6:["#397a3c","#8ebc55"],7:["#3478c6","#a1d8ed"],8:["#85827c","#c5c0b5"],9:["#ef5b13","#ffd447"],10:["#303238","#101114"],11:["#a75c38","#e19b64"],12:["#8f8276","#d2c5b5"],13:["#c49a27","#ffe16a"],14:["#268e9a","#a3ffff"],15:["#30303b","#686879"]};
const blockMaterials={};
for(const [key,def] of Object.entries(BLOCK_DEFS)){const id=Number(key);if(!id)continue;blockMaterials[id]=new THREE.MeshLambertMaterial({map:makeBlockTexture(...palettes[id],id*173+41,id),transparent:!!def.transparent,opacity:id===7?.72:1,emissive:id===9?0x7b2400:0x000000,emissiveIntensity:id===9?.75:0});}

const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.toast.classList.add("hidden"), 1500);
}

function getBiome(x,z) {
  const n=smoothNoise(x*0.0105,z*0.0105,seedNumber+1301);
  const detail=smoothNoise(x*0.025,z*0.025,seedNumber+1302)*0.18;
  const v=n+detail;
  if(v<.19)return "taiga";
  if(v<.37)return "coniferous";
  if(v<.55)return "forest";
  if(v<.72)return "plains";
  if(v<.86)return "savannah";
  return "jungle";
}
function biomeSurface(b){return ({taiga:16,coniferous:16,forest:19,plains:1,savannah:17,jungle:18})[b]||1;}
function villageData(cellX,cellZ){
 const r=noise2D(cellX,cellZ,seedNumber+2201);
 if(r<.28)return null;
 const x=cellX*96+Math.floor(noise2D(cellX,cellZ,seedNumber+2202)*38)-19;
 const z=cellZ*96+Math.floor(noise2D(cellX,cellZ,seedNumber+2203)*38)-19;
 const biome=getBiome(x,z);
 if(!["plains","taiga","savannah"].includes(biome))return null;
 return {x,z,biome};
}
function villageBlock(x,y,z){
 const cx=Math.floor(x/96),cz=Math.floor(z/96);
 for(let gx=cx-1;gx<=cx+1;gx++)for(let gz=cz-1;gz<=cz+1;gz++){
  const v=villageData(gx,gz);if(!v)continue;
  const ground=getColumnHeight(v.x,v.z,seedNumber);
  // A compact central lane and three little houses around a shared well.
  const dx=x-v.x,dz=z-v.z;
  if(Math.abs(dx)<=1&&Math.abs(dz)<=13&&y===ground+1)return 8;
  const houses=[[-7,-5],[7,-5],[0,9]];
  for(let hi=0;hi<houses.length;hi++){
   const [ox,oz]=houses[hi],hx=v.x+ox,hz=v.z+oz;
   const lx=x-hx,lz=z-hz,base=getColumnHeight(hx,hz,seedNumber);
   if(Math.abs(lx)>2||Math.abs(lz)>2)continue;
   if(y===base+1)return hi===2?4:5;
   if(y>=base+2&&y<=base+3&&(Math.abs(lx)===2||Math.abs(lz)===2)){
    if(lx===0&&lz===-2&&y===base+2)return 0;
    return hi===2?5:2;
   }
   if(y===base+4&&Math.abs(lx)+Math.abs(lz)<=4)return hi===2?4:5;
  }
  if(Math.abs(dx)<=1&&Math.abs(dz)<=1&&y===ground+1)return 3;
 }
 return 0;
}
function treeBlock(x,y,z,biome){
 // Minecraft-style trees: tall exposed trunks with stepped, blocky crowns.
 const spacing = biome === "jungle" ? 17 : biome === "taiga" || biome === "coniferous" ? 15 : biome === "savannah" ? 19 : 16;
 const gx=Math.floor(x/spacing),gz=Math.floor(z/spacing);
 for(let ax=gx-1;ax<=gx+1;ax++)for(let az=gz-1;az<=gz+1;az++){
  const tx=ax*spacing+Math.floor(noise2D(ax,az,seedNumber+3301)*spacing);
  const tz=az*spacing+Math.floor(noise2D(ax,az,seedNumber+3302)*spacing);
  // Sparse placement leaves open clearings and prevents hedge-like walls.
  const density=noise2D(ax,az,seedNumber+3303);
  if(density>(biome==="jungle"?.48:biome==="forest"?.34:biome==="taiga"||biome==="coniferous"?.32:biome==="savannah"?.18:.22))continue;
  if(Math.abs(tx-x)>5||Math.abs(tz-z)>5)continue;
  const h=getColumnHeight(tx,tz,seedNumber);
  const jungle=biome==="jungle",pine=biome==="taiga"||biome==="coniferous",savanna=biome==="savannah";
  const trunk=jungle?12+Math.floor(noise2D(ax,az,seedNumber+3310)*3):pine?9+Math.floor(noise2D(ax,az,seedNumber+3310)*3):savanna?7+Math.floor(noise2D(ax,az,seedNumber+3310)*2):8+Math.floor(noise2D(ax,az,seedNumber+3310)*3);
  const top=h+trunk,dx=x-tx,dz=z-tz,dist=Math.max(Math.abs(dx),Math.abs(dz));
  if(dx===0&&dz===0&&y>h&&y<=top)return 5;
  // Acacia crowns are broad and flat, with a short visible branch.
  if(savanna){
   if(y===top-2&&((Math.abs(dx)<=2&&dz===0)||(Math.abs(dz)<=2&&dx===0)))return 5;
   if(y>=top-1&&y<=top+1&&dist<=3&&!(dist===3&&((dx+dz)%2!==0)))return 6;
   continue;
  }
  if(pine){
   const layer=top-y;
   if(layer>=0&&layer<=7){
    const radius=layer<=1?2:layer<=3?3:layer<=5?2:1;
    if(dist<=radius && !(dist===radius&&((dx*7+dz*11+y)%4===0)))return 6;
   }
   continue;
  }
  // Oak/jungle crowns use stepped layers, leaving a clear trunk below.
  const crownBase=top-(jungle?4:3);
  if(y>=crownBase&&y<=top+2){
   const layer=top-y;
   const radius=jungle?(layer>=0&&layer<=1?4:layer<=3?3:2):(layer>=0&&layer<=1?2:layer===2?3:2);
   if(dist<=radius && !(dist===radius&&((dx*3+dz*5+y)%5===0)))return 6;
  }
  if(jungle&&y===top-5&&dist<=1)return 6;
 }
 return 0;
}
function getProceduralBlock(x,y,z) {
 if(y<0||y>WORLD_MAX_Y)return 0;
 const h=getColumnHeight(x,z,seedNumber),biome=getBiome(x,z);
 const village=villageBlock(x,y,z);if(village)return village;
 if(y<=h){
  if(y===h)return h<=WATER_LEVEL?4:biomeSurface(biome);
  if(y>=h-2)return h<=WATER_LEVEL?4:2;
  if(y<h-3){
   const cave=noise2D(x*1.7+y*5,z*1.7-y*3,seedNumber+220);
   if(cave>.972)return 0;
   if(y<4&&noise2D(Math.floor(x/2),Math.floor(z/2),seedNumber+455)>.925)return 9;
   const vein=noise2D(Math.floor(x/3),Math.floor(y/2)*31+Math.floor(z/3),seedNumber+Math.floor(y/4)*97);
   if(y<5&&vein>.965)return 14;
   if(vein>.955)return y<8?13:(y<12?12:11);
   if(vein>.925)return 10;
   if(y<3&&noise2D(x+91,z-37,seedNumber+701)>.89)return 15;
  }
  return 3;
 }
 if(h<WATER_LEVEL&&y<=WATER_LEVEL)return 7;
 if(y===h+1&&h<5&&noise2D(Math.floor(x/5),Math.floor(z/5),seedNumber+808)>.982)return 9;
 const tree=treeBlock(x,y,z,biome);if(tree)return tree;
 if(y<4&&noise2D(Math.floor(x/2),Math.floor(z/2),seedNumber+455)>.91)return 9;
 if(y<h-3&&noise2D(x*1.7+y*5,z*1.7-y*3,seedNumber+220)>.965)return 0;
 return 0;
}
function generateBaseWorld(seedNum,cx=0,cz=0){seedNumber=seedNum;baseBlocks=new Map();streamCenterX=Math.floor(cx);streamCenterZ=Math.floor(cz);
 for(let x=streamCenterX-RENDER_RADIUS;x<=streamCenterX+RENDER_RADIUS;x++)for(let z=streamCenterZ-RENDER_RADIUS;z<=streamCenterZ+RENDER_RADIUS;z++)for(let y=0;y<=WORLD_MAX_Y;y++){const b=getProceduralBlock(x,y,z);if(b)baseBlocks.set(keyOf(x,y,z),b);}}
function getBaseBlockAt(x,y,z){const k=keyOf(x,y,z);return baseBlocks.has(k)?baseBlocks.get(k):getProceduralBlock(x,y,z);}
function getBlockAt(x,y,z){const k=keyOf(x,y,z);if(activeWorld&&Object.prototype.hasOwnProperty.call(activeWorld.modifications,k))return activeWorld.modifications[k];return getBaseBlockAt(x,y,z);}
function setBlockAt(x,y,z,id,rebuild=true){if(!activeWorld||y<0||y>WORLD_MAX_Y)return;const k=keyOf(x,y,z),base=getBaseBlockAt(x,y,z);if(id===base)delete activeWorld.modifications[k];else activeWorld.modifications[k]=id;if(rebuild)rebuildWorldMeshes();scheduleSave();}
function streamWorldIfNeeded(){if(!activeWorld)return;const p=activeWorld.player;if(Math.abs(p.x-streamCenterX)>STREAM_STEP||Math.abs(p.z-streamCenterZ)>STREAM_STEP){generateBaseWorld(seedNumber,Math.floor(p.x),Math.floor(p.z));rebuildWorldMeshes();}}

function isOpaque(id) {
  return id !== 0 && id !== 7;
}

function isExposed(x, y, z, id) {
  const dirs = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1]
  ];
  for (const [dx, dy, dz] of dirs) {
    const n = getBlockAt(x + dx, y + dy, z + dz);
    if (id === 7) {
      if (n === 0) return true;
    } else if (!isOpaque(n)) {
      return true;
    }
  }
  return false;
}

function rebuildWorldMeshes() {
  while (worldMeshGroup.children.length > 0) {
    worldMeshGroup.remove(worldMeshGroup.children[0]);
  }
  const buckets = new Map();
  for (let x = streamCenterX - RENDER_RADIUS; x <= streamCenterX + RENDER_RADIUS; x++) {
    for (let z = streamCenterZ - RENDER_RADIUS; z <= streamCenterZ + RENDER_RADIUS; z++) {
      for (let y = WORLD_MIN_Y; y <= WORLD_MAX_Y; y++) {
        const id = getBlockAt(x, y, z);
        if (id === 0 || !isExposed(x, y, z, id)) continue;
        if (!buckets.has(id)) buckets.set(id, []);
        buckets.get(id).push([x, y, z]);
      }
    }
  }
  const dummy = new THREE.Object3D();
  for (const [id, coords] of buckets.entries()) {
    const inst = new THREE.InstancedMesh(unitBoxGeo, blockMaterials[id], coords.length);
    for (let i = 0; i < coords.length; i++) {
      dummy.position.set(coords[i][0] + 0.5, coords[i][1] + 0.5, coords[i][2] + 0.5);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    worldMeshGroup.add(inst);
  }
}

function isSolidAt(x, y, z) {
  const b = getBlockAt(Math.floor(x), Math.floor(y), Math.floor(z));
  return Boolean(BLOCK_DEFS[b] && BLOCK_DEFS[b].solid);
}

function collidesAt(px, py, pz) {
  const r = 0.28;
  const xs = [px - r, px + r];
  const zs = [pz - r, pz + r];
  const ys = [py + 0.05, py + 0.9, py + 1.65];
  for (const x of xs) {
    for (const y of ys) {
      for (const z of zs) {
        if (isSolidAt(x, y, z)) return true;
      }
    }
  }
  return false;
}

function getLookVector() {
  const { yaw, pitch } = activeWorld.player;
  const cp = Math.cos(pitch);
  return new THREE.Vector3(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp).normalize();
}

function raycastVoxel(maxDist = 5.5) {
  const eye = new THREE.Vector3(activeWorld.player.x, activeWorld.player.y + 1.58, activeWorld.player.z);
  const dir = getLookVector();
  const step = 0.05;
  let prev = null;
  for (let d = 0.1; d <= maxDist; d += step) {
    const px = eye.x + dir.x * d;
    const py = eye.y + dir.y * d;
    const pz = eye.z + dir.z * d;
    const bx = Math.floor(px);
    const by = Math.floor(py);
    const bz = Math.floor(pz);
    const b = getBlockAt(bx, by, bz);
    if (b !== 0 && b !== 7) {
      return { hit: [bx, by, bz], place: prev, blockId: b };
    }
    prev = [bx, by, bz];
  }
  return null;
}

const BLOCK_HARDNESS = {16:0.7,17:0.7,18:0.7,19:0.7,1:0.7,2:0.6,3:7.5,4:0.5,5:2.0,6:0.45,8:0.6,9:0.5,10:3.2,11:3.5,12:4.0,13:4.8,14:5.2,15:5.5};
let mining = { active:false, target:"", progress:0, lastTime:0 };
function selectedTool(){const inv=activeWorld?.inventory||{};return ["crystal_pickaxe","iron_pickaxe","stone_pickaxe","wood_pickaxe"].find(k=>(inv[k]||0)>0)||"fist";}
function miningRate(id){const tool=selectedTool();let mult=1;if(tool.endsWith("pickaxe")&&[3,10,11,12,13,14,15].includes(id))mult=tool.startsWith("crystal")?5:tool.startsWith("iron")?3.5:tool.startsWith("stone")?2.4:1.5;if(tool==="fist"&&[10,11,12,13,14,15].includes(id))mult=.42;return mult;}
function stopMining(){mining.active=false;mining.progress=0;mining.target="";if(el.breakProgress)el.breakProgress.style.transform="scaleX(0)";rightArm.rotation.x=0;}
function startMining(){if(!activeWorld||isPaused)return;const res=raycastVoxel();if(!res)return;const target=res.hit.join(",");if(mining.active&&mining.target===target)return;mining.active=true;mining.target=target;mining.progress=0;mining.lastTime=performance.now();}
function updateMining(now){if(!mining.active||!activeWorld)return;const res=raycastVoxel();if(!res||res.hit.join(",")!==mining.target){stopMining();return;}const id=res.blockId;const hardness=BLOCK_HARDNESS[id]||1.2;const dt=Math.min(.06,(now-mining.lastTime)/1000);mining.lastTime=now;rightArm.rotation.x=-0.95+Math.sin(now*.035)*.22;mining.progress+=dt*miningRate(id)/hardness;const pct=Math.min(1,mining.progress);if(el.breakProgress)el.breakProgress.style.transform=`scaleX(${pct})`;if(pct>=1){const [x,y,z]=res.hit;setBlockAt(x,y,z,0);if(activeWorld.gameMode==="survival"){const drop=id===10?"coal":id===11?"copper_ore":id===12?"iron_ore":id===13?"gold_ore":id===14?"crystal_shard":id===15?"deepstone":String(id);activeWorld.inventory[drop]=(activeWorld.inventory[drop]||0)+1;if(BLOCK_DEFS[id]&&!BLOCK_DEFS[id].ore)activeWorld.inventory[id]=(activeWorld.inventory[id]||0)+1;}renderHotbar();renderInventory();scheduleSave();}stopMining();}
function breakTargetedBlock(){startMining();}

function placeSelectedBlock() {
  if (!activeWorld) return;
  const res = raycastVoxel();
  if (!res || !res.place) return;
  const [px, py, pz] = res.place;
  const blockId = HOTBAR_BLOCKS[activeWorld.selectedSlot];
  if (!blockId) return;
  if (activeWorld.gameMode === "survival" && (activeWorld.inventory[blockId] || 0) <= 0) {
    showToast("No blocks left");
    return;
  }
  const p = activeWorld.player;
  const overlapsPlayer =
    Math.abs(px + 0.5 - p.x) < 0.72 &&
    Math.abs(pz + 0.5 - p.z) < 0.72 &&
    py + 1 > p.y &&
    py < p.y + 1.72;
  if (overlapsPlayer) return;
  setBlockAt(px, py, pz, blockId);
  if (activeWorld.gameMode === "survival") {
    activeWorld.inventory[blockId] = Math.max(0, (activeWorld.inventory[blockId] || 0) - 1);
    renderHotbar();
    renderInventory();
    scheduleSave();
  }
}


const craftSelection=[null,null,null,null,null,null,null,null,null];
const CRAFT_RECIPES=[
 {name:"Planks × 4",needs:{"5":1},out:{item:"plank",qty:4}},
 {name:"Crafting Table",needs:{plank:4},out:{item:"crafting_table",qty:1}},
 {name:"Wood Pickaxe",needs:{plank:3,stick:2},out:{item:"wood_pickaxe",qty:1},station:true},
 {name:"Stone Pickaxe",needs:{plank:3,stick:2,"3":3},out:{item:"stone_pickaxe",qty:1},station:true},
 {name:"Iron Pickaxe",needs:{plank:3,stick:2,iron_ore:3},out:{item:"iron_pickaxe",qty:1},station:true},
 {name:"Crystal Pickaxe",needs:{plank:3,stick:2,crystal_shard:3},out:{item:"crystal_pickaxe",qty:1},station:true},
 {name:"Sticks × 4",needs:{plank:2},out:{item:"stick",qty:4}}
];
function hasCraftingTable(){return (activeWorld?.inventory?.crafting_table||0)>0;}
function recipeForSelection(){const chosen=craftSelection.filter(Boolean);if(chosen.length===0)return null;const counts={};chosen.forEach(v=>counts[v]=(counts[v]||0)+1);return CRAFT_RECIPES.find(r=>Object.keys(counts).length===Object.keys(r.needs).length&&Object.entries(r.needs).every(([k,n])=>counts[k]===n&&(activeWorld.inventory[k]||0)>=n)&&(!r.station||hasCraftingTable()))||null;}
function renderCrafting(){if(!activeWorld)return;el.craftTitle.textContent=hasCraftingTable()?"Crafting Table · 3×3 recipes":"Pocket Crafting · 2×2";el.craftGrid.innerHTML="";const slotCount=hasCraftingTable()?9:4;el.craftGrid.style.gridTemplateColumns=hasCraftingTable()?"repeat(3,minmax(0,1fr))":"repeat(2,minmax(0,1fr))";for(let i=0;i<slotCount;i++){const b=document.createElement("button");b.className="craft-slot";b.type="button";const v=craftSelection[i];b.innerHTML=v?`${itemLabel(v)}<small>Tap to clear</small>`:"+ Add item";b.addEventListener("click",()=>{const choices=["5","plank","stick","3","iron_ore","crystal_shard"];const available=choices.filter(k=>(activeWorld.inventory[k]||0)>0);if(!available.length){showToast("You need ingredients first");return;}const cur=craftSelection[i];craftSelection[i]=cur?available[(available.indexOf(cur)+1)%available.length]:available[0];renderCrafting();});el.craftGrid.appendChild(b);}const recipe=recipeForSelection();el.craftResult.textContent=recipe?`${recipe.out.qty} × ${itemLabel(recipe.out.item)}`:"No matching recipe";el.btnCraftResult.disabled=!recipe;el.craftRecipes.innerHTML="";CRAFT_RECIPES.filter(r=>!r.station||hasCraftingTable()).forEach(r=>{const b=document.createElement("button");b.type="button";b.textContent=`${r.name} — ${Object.entries(r.needs).map(([k,n])=>`${n} ${itemLabel(k)}`).join(" + ")}`;b.addEventListener("click",()=>{const keys=Object.keys(r.needs);craftSelection.fill(null);let i=0;keys.forEach(k=>{for(let n=0;n<r.needs[k]&&i<9;n++)craftSelection[i++]=k;});renderCrafting();});el.craftRecipes.appendChild(b);});}
function itemLabel(k){return BLOCK_DEFS[Number(k)]?.name||({plank:"Plank",stick:"Stick",crafting_table:"Crafting Table",wood_pickaxe:"Wood Pickaxe",stone_pickaxe:"Stone Pickaxe",iron_pickaxe:"Iron Pickaxe",crystal_pickaxe:"Crystal Pickaxe",coal:"Coal",copper_ore:"Copper Ore",iron_ore:"Iron Ore",gold_ore:"Gold Ore",crystal_shard:"Crystal Shard",deepstone:"Deepstone"}[k]||String(k));}
function craftSelected(){const r=recipeForSelection();if(!r)return;for(const [k,n] of Object.entries(r.needs)){activeWorld.inventory[k]-=n;if(activeWorld.inventory[k]<=0)delete activeWorld.inventory[k];}activeWorld.inventory[r.out.item]=(activeWorld.inventory[r.out.item]||0)+r.out.qty;craftSelection.fill(null);renderCrafting();renderInventory();renderHotbar();scheduleSave();showToast(`Crafted ${itemLabel(r.out.item)}`);}
function applySkin(skin){if(!skin)return;skinMat.color.set(skin.tone||"#d9a879");tunicMat.color.set(skin.shirt||"#2e7890");trouserMat.color.set(skin.trousers||"#35466f");hairMat.color.set(skin.hair||"#49301f");
 const style=skin.hairstyle||"short";hairFringe.visible=style==="fringe"||style==="long";hairLeft.visible=style==="long";hairRight.visible=style==="long";hairPony.visible=style==="ponytail";hairSpikes.visible=style==="spiky";hairCap.scale.y=style==="spiky"?.75:1;
 playerMesh.userData.gender=skin.gender||"boy";
}
let activeEmote="";let emoteTimer=0;
function playEmote(name){if(!activeWorld)return;activeEmote=name;emoteTimer=2.4;el.emotePanel.classList.add("hidden");showToast(`Emote: ${name}`);}

function pauseGame(){if(!activeWorld||isPaused)return;stopMining();isPaused=true;keys.clear();moveVec.x=moveVec.y=0;if(document.pointerLockElement)document.exitPointerLock();el.pauseMenu.classList.remove("hidden");}
function resumeGame(){isPaused=false;el.pauseMenu.classList.add("hidden");}
async function returnToMainMenu(){el.pauseMenu.classList.add("hidden");isPaused=false;await exitToWorldMenu();}
function updateBlockPhysics(dt){physicsAccumulator+=dt;if(physicsAccumulator<.42)return;physicsAccumulator=0;const p=activeWorld.player,cx=Math.floor(p.x),cz=Math.floor(p.z);let changed=false;
 for(let x=cx-6;x<=cx+6;x++)for(let z=cz-6;z<=cz+6;z++)for(let y=WORLD_MAX_Y-1;y>0;y--){const id=getBlockAt(x,y,z);if((id===4||id===8)&&(getBlockAt(x,y-1,z)===0||getBlockAt(x,y-1,z)===7)){setBlockAt(x,y, z,0,false);setBlockAt(x,y-1,z,id,false);changed=true;}}
 let lavaNear=false;for(let x=cx-5;x<=cx+5;x++)for(let z=cz-5;z<=cz+5;z++)for(let y=Math.max(1,Math.floor(p.y)-2);y<=Math.floor(p.y)+4;y++)if(getBlockAt(x,y,z)===9){
  if(Math.abs(x+.5-p.x)<1.25&&Math.abs(z+.5-p.z)<1.25&&Math.abs(y+.5-(p.y+.8))<1.5)lavaNear=true;
  // A small, controlled spread keeps lava moving without flooding the whole world.
  if(getBlockAt(x,y-1,z)===0&&Math.random()<.22){setBlockAt(x,y-1,z,9,false);changed=true;}
  else if(Math.random()<.10){const dirs=[[1,0],[-1,0],[0,1],[0,-1]],d=dirs[Math.floor(Math.random()*dirs.length)];if(getBlockAt(x+d[0],y,z+d[1])===0){setBlockAt(x+d[0],y,z+d[1],9,false);changed=true;}}
 }
 if(lavaNear&&activeWorld.gameMode==="survival"){activeWorld.health=Math.max(0,activeWorld.health-1);if(activeWorld.health===0){activeWorld.health=20;p.x=streamCenterX+.5;p.z=streamCenterZ+.5;p.y=getColumnHeight(streamCenterX,streamCenterZ,seedNumber)+2.5;showToast("You respawned");}}
 if(changed){rebuildWorldMeshes();scheduleSave();}}

function renderHotbar() {
  if (!activeWorld) return;
  el.hotbar.innerHTML = "";
  HOTBAR_BLOCKS.forEach((blockId, idx) => {
    const def = BLOCK_DEFS[blockId];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `slot-btn${activeWorld.selectedSlot === idx ? " active" : ""}`;
    const count = activeWorld.inventory[blockId] || 0;
    const hasItem = activeWorld.gameMode === "creative" || count > 0;
    if (!hasItem) {
      btn.classList.add("empty");
      btn.innerHTML = '<span class="slot-empty"></span>';
    } else {
      const countText = activeWorld.gameMode === "creative" ? "∞" : String(count);
      btn.innerHTML = `<span class="swatch" style="background:#${def.color.toString(16).padStart(6, "0")}"></span><span>${def.name.slice(0, 4)}</span><span class="slot-count">${countText}</span>`;
    }
    btn.addEventListener("click", () => {
      activeWorld.selectedSlot = idx;
      renderHotbar();
      scheduleSave();
    });
    el.hotbar.appendChild(btn);
  });
}

function renderInventory() {
  if (!activeWorld) return;
  el.inventoryGrid.innerHTML = "";
  HOTBAR_BLOCKS.forEach((blockId, idx) => {
    const def = BLOCK_DEFS[blockId];
    const item = document.createElement("button");
    item.type = "button";
    item.className = "inv-item";
    const countText = activeWorld.gameMode === "creative" ? "Unlimited" : `Qty: ${activeWorld.inventory[blockId] || 0}`;
    item.innerHTML = `<span class="swatch" style="background:#${def.color.toString(16).padStart(6, "0")}"></span><strong>${def.name}</strong><span>${countText}</span>`;
    item.addEventListener("click", () => {
      activeWorld.selectedSlot = idx;
      renderHotbar();
      el.inventoryModal.classList.add("hidden");
      scheduleSave();
    });
    el.inventoryGrid.appendChild(item);
  });
  for(const key of ["plank","stick","crafting_table","wood_pickaxe","stone_pickaxe","iron_pickaxe","crystal_pickaxe","coal","copper_ore","iron_ore","gold_ore","crystal_shard","deepstone"]){const qty=activeWorld.inventory[key]||0;if(!qty)continue;const item=document.createElement("div");item.className="inv-item";item.innerHTML=`<strong>${itemLabel(key)}</strong><span>Qty: ${qty}</span>`;el.inventoryGrid.appendChild(item);}
}

function positionSurvivalBars() {
  if (!el.survivalBars || !el.hotbar || !el.hotbar.parentElement) return;
  const parent = el.hotbar.parentElement;
  if (el.survivalBars.parentElement !== parent || el.survivalBars.nextElementSibling !== el.hotbar) {
    parent.insertBefore(el.survivalBars, el.hotbar);
  }
  Object.assign(el.survivalBars.style, {
    position: "relative",
    inset: "auto",
    display: "flex",
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    justifyContent: "center",
    gap: "14px",
    width: "100%",
    margin: "0 auto 7px",
    padding: "0",
    zIndex: "20"
  });
  for (const row of [el.heartRow, el.foodRow]) {
    if (!row) continue;
    Object.assign(row.style, {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: "2px",
      margin: "0",
      whiteSpace: "nowrap"
    });
  }
}

function updateHUD() {
  if (!activeWorld) return;
  el.hudWorldName.textContent = activeWorld.name;
  el.hudMode.textContent = activeWorld.gameMode === "creative" ? "Creative" : "Survival";
  const day = Math.floor(activeWorld.worldTime / DAY_LENGTH_SECONDS) + 1;
  const fraction = (activeWorld.worldTime % DAY_LENGTH_SECONDS) / DAY_LENGTH_SECONDS;
  const totalMinutes = Math.floor(fraction * 1440);
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const mm = String(totalMinutes % 60).padStart(2, "0");
  el.hudTime.textContent = `Day ${day} · ${hh}:${mm}`;

  const isSurvival = activeWorld.gameMode === "survival";
  positionSurvivalBars();
  el.survivalBars.classList.toggle("hidden", !isSurvival);
  el.btnFly.classList.toggle("hidden", isSurvival);
  const hearts=Math.max(0,Math.min(20,Math.round(activeWorld.health)));
  const food=Math.max(0,Math.min(20,Math.round(activeWorld.hunger)));
  el.heartRow.innerHTML=Array.from({length:10},(_,i)=>`<span class="heart-icon ${hearts<i*2+1?"empty":""}">${hearts>=i*2+2?"♥":hearts===i*2+1?"♥":"♥"}</span>`).join("");
  el.heartRow.querySelectorAll(".heart-icon").forEach((node,i)=>{node.style.opacity=hearts>=i*2+1?"1":".25";node.textContent=hearts>=i*2+2?"♥":hearts===i*2+1?"♥":"♥";});
  el.foodRow.innerHTML=Array.from({length:10},(_,i)=>`<span class="food-icon ${food<i*2+1?"empty":""}">🍗</span>`).join("");
  el.foodRow.querySelectorAll(".food-icon").forEach((node,i)=>node.style.opacity=food>=i*2+1?"1":".25");
  el.btnCamera.textContent = `Cam: ${CAMERA_MODES[cameraModeIndex]}`;
}

async function saveActiveWorldNow(notify = false) {
  if (!activeWorld) return;
  activeWorld.updatedAt = Date.now();
  try {
    await dbPutWorld(activeWorld);
    if (notify) showToast("World saved");
  } catch {
    showToast("Save failed");
  }
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveActiveWorldNow(false);
  }, 450);
}

async function refreshWorldList() {
  try {
    const worlds = await dbGetAllWorlds();
    el.worldCount.textContent = String(worlds.length);
    el.worldList.innerHTML = "";
    if (worlds.length === 0) {
      const empty = document.createElement("p");
      empty.className = "subtitle";
      empty.textContent = "No saved worlds yet. Create one above.";
      el.worldList.appendChild(empty);
      return;
    }
    for (const w of worlds) {
      const card = document.createElement("div");
      card.className = "world-card";
      const modCount = Object.keys(w.modifications || {}).length;
      const modeLabel = w.gameMode === "creative" ? "Creative" : "Survival";
      const info = document.createElement("div");
      info.innerHTML = `<div class="world-card-title"></div><div class="world-card-meta">${modeLabel} · Seed ${w.seed} · Edits ${modCount}</div>`;
      info.querySelector(".world-card-title").textContent = w.name;

      const actions = document.createElement("div");
      actions.className = "world-card-actions";

      const playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "btn btn-primary";
      playBtn.textContent = "Play";
      playBtn.addEventListener("click", () => loadWorld(w));

      const renameBtn = document.createElement("button");
      renameBtn.type = "button";
      renameBtn.className = "btn";
      renameBtn.textContent = "Rename";
      renameBtn.addEventListener("click", () => {
        pendingRenameId = w.id;
        el.renameInput.value = w.name;
        el.deleteModal.classList.add("hidden");
        el.renameModal.classList.remove("hidden");
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-danger";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => {
        pendingDeleteId = w.id;
        el.deletePrompt.textContent = `Delete "${w.name}" permanently?`;
        el.renameModal.classList.add("hidden");
        el.deleteModal.classList.remove("hidden");
      });

      actions.append(playBtn, renameBtn, delBtn);
      card.append(info, actions);
      el.worldList.appendChild(card);
    }
  } catch {
    el.menuStatus.textContent = "IndexedDB unavailable in this browser context.";
  }
}

function loadWorld(worldRecord) {
  activeWorld = structuredClone(worldRecord);
  seedNumber = hashSeed(activeWorld.seed);
  velocity.set(0, 0, 0);
  isFlying = false;
  activeWorld.inventory = activeWorld.gameMode === "creative" ? { ...makeDefaultInventory("creative"), ...(activeWorld.inventory || {}) } : { ...(activeWorld.inventory || {}) };
  activeWorld.skin = activeWorld.skin || JSON.parse(localStorage.getItem("voxelCraftSkin")||"null") || {tone:"#d9a879",shirt:"#2e7890",trousers:"#35466f",hair:"#49301f"};
  applySkin(activeWorld.skin);
  isPaused = false; el.pauseMenu.classList.add("hidden");
  generateBaseWorld(seedNumber, Math.floor(activeWorld.player.x), Math.floor(activeWorld.player.z));
  rebuildWorldMeshes();
  renderHotbar();
  renderInventory();
  updateHUD();
  el.menuScreen.classList.add("hidden");
  el.hud.classList.remove("hidden");
  clearInterval(autoSaveInterval);
  autoSaveInterval = setInterval(() => saveActiveWorldNow(false), 15000);
}

async function exitToWorldMenu() {
  stopMining();
  await saveActiveWorldNow(false);
  clearInterval(autoSaveInterval);
  if (document.pointerLockElement === el.canvas) {
    document.exitPointerLock();
  }
  activeWorld = null;
  el.hud.classList.add("hidden");
  el.inventoryModal.classList.add("hidden");
  el.menuScreen.classList.remove("hidden");
  await refreshWorldList();
}

el.btnSkinMenu.addEventListener("click",()=>{el.skinModal.classList.remove("hidden");const s=activeWorld?.skin||JSON.parse(localStorage.getItem("voxelCraftSkin")||"null")||{tone:"#d9a879",shirt:"#2e7890",trousers:"#35466f",hair:"#49301f",gender:"boy",hairstyle:"short"};el.skinTone.value=s.tone;el.skinShirt.value=s.shirt;el.skinTrousers.value=s.trousers;el.skinHair.value=s.hair;el.skinGender.value=s.gender||"boy";el.skinHairstyle.value=s.hairstyle||"short";});
el.btnCloseSkin.addEventListener("click",()=>el.skinModal.classList.add("hidden"));
el.btnSaveSkin.addEventListener("click",()=>{const s={tone:el.skinTone.value,shirt:el.skinShirt.value,trousers:el.skinTrousers.value,hair:el.skinHair.value,gender:el.skinGender.value,hairstyle:el.skinHairstyle.value};try{localStorage.setItem("voxelCraftSkin",JSON.stringify(s));if(activeWorld){activeWorld.skin=s;scheduleSave();}applySkin(s);el.skinModal.classList.add("hidden");showToast("Skin saved");}catch(err){showToast("Could not save skin on this device");console.error(err);}});
el.btnCraft.addEventListener("click",()=>{if(!activeWorld)return;craftSelection.fill(null);renderCrafting();el.craftingModal.classList.remove("hidden");});
el.btnCloseCraft.addEventListener("click",()=>el.craftingModal.classList.add("hidden"));
el.btnCraftResult.addEventListener("click",craftSelected);
el.btnEmotes.addEventListener("click",()=>el.emotePanel.classList.toggle("hidden"));
el.emotePanel.querySelectorAll("[data-emote]").forEach(b=>b.addEventListener("click",()=>playEmote(b.dataset.emote)));
el.btnBreak.addEventListener("click",e=>{e.preventDefault();startMining();});

el.createWorldBtn.addEventListener("click", async () => {
  try {
    const world = createWorldRecord(
      el.worldNameInput.value,
      el.worldModeSelect.value,
      el.worldSeedInput.value
    );
    await dbPutWorld(world);
    el.worldNameInput.value = "";
    el.worldSeedInput.value = "";
    await refreshWorldList();
    loadWorld(world);
  } catch (error) {
    console.error("Could not create world:", error);
    if (el.menuStatus) el.menuStatus.textContent = "Could not create world: " + (error.message || error);
  }
});

el.renameConfirmBtn.addEventListener("click", async () => {
  if (!pendingRenameId) return;
  const newName = el.renameInput.value.trim();
  if (!newName) return;
  const worlds = await dbGetAllWorlds();
  const target = worlds.find((w) => w.id === pendingRenameId);
  if (target) {
    target.name = newName;
    target.updatedAt = Date.now();
    await dbPutWorld(target);
  }
  pendingRenameId = null;
  el.renameModal.classList.add("hidden");
  await refreshWorldList();
});

el.renameCancelBtn.addEventListener("click", () => {
  pendingRenameId = null;
  el.renameModal.classList.add("hidden");
});

el.deleteConfirmBtn.addEventListener("click", async () => {
  if (!pendingDeleteId) return;
  await dbDeleteWorld(pendingDeleteId);
  pendingDeleteId = null;
  el.deleteModal.classList.add("hidden");
  await refreshWorldList();
});

el.deleteCancelBtn.addEventListener("click", () => {
  pendingDeleteId = null;
  el.deleteModal.classList.add("hidden");
});

el.btnCamera.addEventListener("click", () => {
  cameraModeIndex = (cameraModeIndex + 1) % CAMERA_MODES.length;
  updateHUD();
});

el.btnSave.addEventListener("click", () => saveActiveWorldNow(true));
el.btnWorlds.addEventListener("click", pauseGame);
el.btnPause.addEventListener("click", pauseGame);
el.btnResume.addEventListener("click", resumeGame);
el.btnPauseSave.addEventListener("click", () => saveActiveWorldNow(true));
el.btnPauseMenu.addEventListener("click", returnToMainMenu);

el.btnPlace.addEventListener("click", placeSelectedBlock);
el.btnInventory.addEventListener("click", () => {
  renderInventory();
  el.inventoryModal.classList.remove("hidden");
});
el.btnCloseInv.addEventListener("click", () => el.inventoryModal.classList.add("hidden"));

el.btnJump.addEventListener("click", () => {
  if (!activeWorld) return;
  if (isFlying) {
    velocity.y = 5.5;
  } else if (onGround) {
    velocity.y = 7.4;
    onGround = false;
  }
});

el.btnFly.addEventListener("click", () => {
  if (!activeWorld || activeWorld.gameMode !== "creative") return;
  isFlying = !isFlying;
  velocity.y = 0;
  showToast(isFlying ? "Flight ON" : "Flight OFF");
});

el.joystickZone.addEventListener("pointerdown", (e) => {
  if (joystickPointerId !== null) return;
  joystickPointerId = e.pointerId;
  el.joystickZone.setPointerCapture(e.pointerId);
  const rect = el.joystickZone.getBoundingClientRect();
  joystickOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
});

el.joystickZone.addEventListener("pointermove", (e) => {
  if (e.pointerId !== joystickPointerId) return;
  const maxR = 36;
  const dx = e.clientX - joystickOrigin.x;
  const dy = e.clientY - joystickOrigin.y;
  const dist = Math.hypot(dx, dy);
  const clamped = Math.min(dist, maxR);
  const angle = Math.atan2(dy, dx);
  const sx = Math.cos(angle) * clamped;
  const sy = Math.sin(angle) * clamped;
  el.joystickStick.style.transform = `translate(calc(-50% + ${sx}px), calc(-50% + ${sy}px))`;
  moveVec.x = sx / maxR;
  moveVec.y = sy / maxR;
});

function releaseJoystick(e) {
  if (e.pointerId !== joystickPointerId) return;
  joystickPointerId = null;
  moveVec.x = 0;
  moveVec.y = 0;
  el.joystickStick.style.transform = "translate(-50%, -50%)";
}
el.joystickZone.addEventListener("pointerup", releaseJoystick);
el.joystickZone.addEventListener("pointercancel", releaseJoystick);

el.lookZone.addEventListener("pointerdown", (e) => {
  if (lookPointerId !== null) return;
  lookPointerId = e.pointerId;
  lastLook = { x: e.clientX, y: e.clientY };
  el.lookZone.setPointerCapture(e.pointerId);
});

el.lookZone.addEventListener("pointermove", (e) => {
  if (e.pointerId !== lookPointerId || !activeWorld) return;
  const dx = e.clientX - lastLook.x;
  const dy = e.clientY - lastLook.y;
  lastLook = { x: e.clientX, y: e.clientY };
  activeWorld.player.yaw -= dx * 0.0055;
  activeWorld.player.pitch = Math.max(-1.45, Math.min(1.45, activeWorld.player.pitch - dy * 0.0055));
});

function releaseLook(e) {
  if (e.pointerId !== lookPointerId) return;
  lookPointerId = null;
}
el.lookZone.addEventListener("pointerup", releaseLook);
el.lookZone.addEventListener("pointercancel", releaseLook);

window.addEventListener("keydown", (e) => {
  if (isPaused) return;
  keys.add(e.code);
  if (!activeWorld) return;
  if (e.code === "KeyC") {
    cameraModeIndex = (cameraModeIndex + 1) % CAMERA_MODES.length;
    updateHUD();
  } else if (e.code === "KeyE") {
    const isHidden = el.inventoryModal.classList.contains("hidden");
    if (isHidden) renderInventory();
    el.inventoryModal.classList.toggle("hidden", !isHidden);
  } else if (e.code.startsWith("Digit")) {
    const idx = Number(e.code.replace("Digit", "")) - 1;
    if (idx >= 0 && idx < HOTBAR_BLOCKS.length) {
      activeWorld.selectedSlot = idx;
      renderHotbar();
    }
  }
});

window.addEventListener("keyup", (e) => keys.delete(e.code));

el.canvas.addEventListener("mousedown", (e) => {
  if (!activeWorld || !el.inventoryModal.classList.contains("hidden")) return;
  if (document.pointerLockElement !== el.canvas && el.canvas.requestPointerLock) {
    el.canvas.requestPointerLock();
  }
  if (e.button === 0) startMining();
  if (e.button === 2) placeSelectedBlock();
});
el.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
// Mining continues after the initial press and stops when the targeted block breaks or the target changes.

window.addEventListener("mousemove", (e) => {
  if (!activeWorld || document.pointerLockElement !== el.canvas) return;
  activeWorld.player.yaw -= e.movementX * 0.0025;
  activeWorld.player.pitch = Math.max(-1.45, Math.min(1.45, activeWorld.player.pitch - e.movementY * 0.0025));
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") saveActiveWorldNow(false);
});
window.addEventListener("pagehide", () => saveActiveWorldNow(false));

function updateLighting() {
  const frac = (activeWorld.worldTime % DAY_LENGTH_SECONDS) / DAY_LENGTH_SECONDS;
  const sunAngle = (frac - 0.25) * Math.PI * 2;
  const daylight = Math.max(0.18, Math.min(1, Math.sin(sunAngle) * 0.65 + 0.55));
  ambientLight.intensity = 0.25 + daylight * 0.55;
  sunLight.intensity = daylight * 0.9;
  sunLight.position.set(Math.cos(sunAngle) * 24, Math.max(4, Math.sin(sunAngle) * 28), 12);
  const sky = new THREE.Color().setRGB(0.08 + 0.45 * daylight, 0.12 + 0.68 * daylight, 0.22 + 0.7 * daylight);
  scene.background = sky;
  scene.fog.color.copy(sky);
}

function updateCamera() {
  const p = activeWorld.player;
  const mode = CAMERA_MODES[cameraModeIndex];
  const eye = new THREE.Vector3(p.x, p.y + 1.58, p.z);
  const lookDir = getLookVector();

  playerMesh.position.set(p.x, p.y, p.z);
  playerMesh.rotation.y = p.yaw;
  const moving=Math.hypot(moveVec.x,moveVec.y)>.12||keys.has("KeyW")||keys.has("KeyA")||keys.has("KeyS")||keys.has("KeyD");
  if(moving&&onGround){playerWalkTime+=.18;leftLeg.rotation.x=Math.sin(playerWalkTime)*.62;rightLeg.rotation.x=-Math.sin(playerWalkTime)*.62;leftArm.rotation.x=-Math.sin(playerWalkTime)*.48;rightArm.rotation.x=Math.sin(playerWalkTime)*.48;}else{leftLeg.rotation.x*=.75;rightLeg.rotation.x*=.75;leftArm.rotation.x*=.75;rightArm.rotation.x*=.75;}
  playerMesh.visible = mode !== "1st";

  if (mode === "1st") {
    camera.position.copy(eye);
    camera.lookAt(eye.clone().add(lookDir));
  } else if (mode === "3rd") {
    const camPos = eye.clone().addScaledVector(lookDir, -3.4);
    camPos.y += 0.45;
    camera.position.copy(camPos);
    camera.lookAt(eye.clone().addScaledVector(lookDir, 4));
  } else {
    const right = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
    const camPos = eye.clone().addScaledVector(lookDir, 2.8).addScaledVector(right, 0.65);
    camPos.y += 0.2;
    camera.position.copy(camPos);
    camera.lookAt(eye);
  }
}

let lastFrame = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  if (!activeWorld || isPaused) return;

  activeWorld.worldTime += dt;
  updateMining(now);
  if(emoteTimer>0){emoteTimer-=dt;const t=emoteTimer; if(activeEmote==="wave"){rightArm.rotation.x=-1.2;rightArm.rotation.z=Math.sin(now*.012)*.45;}else if(activeEmote==="cheer"){leftArm.rotation.x=-2.5;rightArm.rotation.x=-2.5;}else if(activeEmote==="dance"){leftArm.rotation.z=Math.sin(now*.012)*.8;rightArm.rotation.z=-Math.sin(now*.012)*.8;playerMesh.rotation.y=activeWorld.player.yaw+Math.sin(now*.004)*.35;}else if(activeEmote==="sit"){leftLeg.rotation.x=-1;rightLeg.rotation.x=-1;} }else if(activeEmote){activeEmote="";leftArm.rotation.set(0,0,0);rightArm.rotation.set(0,0,0);leftLeg.rotation.set(0,0,0);rightLeg.rotation.set(0,0,0);}
  if (activeWorld.gameMode === "survival") {
    hungerAccumulator += dt;
    if (hungerAccumulator >= 30) {
      hungerAccumulator = 0;
      if (activeWorld.hunger > 0) activeWorld.hunger = Math.max(0, activeWorld.hunger - 1);
      else if (activeWorld.health > 1) activeWorld.health = Math.max(1, activeWorld.health - 1);
    }
  }

  let inputX = moveVec.x;
  let inputZ = moveVec.y;
  if (keys.has("KeyA")) inputX -= 1;
  if (keys.has("KeyD")) inputX += 1;
  if (keys.has("KeyW")) inputZ -= 1;
  if (keys.has("KeyS")) inputZ += 1;
  const len = Math.hypot(inputX, inputZ);
  if (len > 1) {
    inputX /= len;
    inputZ /= len;
  }

  const speed = isFlying ? 7.5 : 4.8;
  const yaw = activeWorld.player.yaw;
  const forwardX = -Math.sin(yaw);
  const forwardZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  const dx = (forwardX * -inputZ + rightX * inputX) * speed * dt;
  const dz = (forwardZ * -inputZ + rightZ * inputX) * speed * dt;

  const p = activeWorld.player;
  const nx = p.x + dx;
  if (!collidesAt(nx, p.y, p.z)) p.x = nx;
  const nz = p.z + dz;
  if (!collidesAt(p.x, p.y, nz)) p.z = nz;

  if (keys.has("Space")) {
    if (isFlying) velocity.y = 5.5;
    else if (onGround) {
      velocity.y = 7.4;
      onGround = false;
    }
  }

  if (isFlying) {
    velocity.y *= 0.85;
} else {
velocity.y -= 18 * dt;
}
const ny = p.y + velocity.y * dt;
if (collidesAt(p.x, ny, p.z)) {
if (velocity.y < 0) onGround = true;
velocity.y = 0;
} else {
p.y = ny;
onGround = false;
}
if (p.y < -4) {
p.x = streamCenterX + 0.5;
p.z = streamCenterZ + 0.5;
p.y = getColumnHeight(streamCenterX, streamCenterZ, seedNumber) + 2.5;
velocity.y = 0;
}
streamWorldIfNeeded();
updateBlockPhysics(dt);
updateLighting();
updateCamera();
updateHUD();
renderer.render(scene, camera);
}
const savedSkin=JSON.parse(localStorage.getItem("voxelCraftSkin")||"null");if(savedSkin)applySkin(savedSkin);
refreshWorldList();
requestAnimationFrame(animate);
