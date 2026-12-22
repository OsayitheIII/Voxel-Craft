import * as THREE from "three";

const DB_NAME = "voxel_worlds_db";
const DB_VERSION = 1;
const STORE_NAME = "worlds";

const WORLD_RADIUS = 14;
const WORLD_MIN_Y = 0;
const WORLD_MAX_Y = 18;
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
  7: { name: "Water", color: 0x3478c6, solid: false }
};

const HOTBAR_BLOCKS = [1, 2, 3, 4, 5, 6];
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
  hpFill: document.getElementById("hp-fill"),
  hpText: document.getElementById("hp-text"),
  hungerFill: document.getElementById("hunger-fill"),
  hungerText: document.getElementById("hunger-text"),
  btnCamera: document.getElementById("btn-camera"),
  btnSave: document.getElementById("btn-save"),
  btnWorlds: document.getElementById("btn-worlds"),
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
  toast: document.getElementById("toast")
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
  if (mode === "creative") {
    return { 1: 99, 2: 99, 3: 99, 4: 99, 5: 99, 6: 99 };
  }
  return { 1: 8, 2: 8, 3: 4, 4: 4, 5: 6, 6: 4 };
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

const renderer = new THREE.WebGLRenderer({ canvas: el.canvas, antialias: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);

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
const bodyMesh = new THREE.Mesh(
  new THREE.BoxGeometry(0.56, 0.9, 0.32),
  new THREE.MeshLambertMaterial({ color: 0x3b82f6 })
);
bodyMesh.position.y = 0.85;
const headMesh = new THREE.Mesh(
  new THREE.BoxGeometry(0.46, 0.46, 0.46),
  new THREE.MeshLambertMaterial({ color: 0xf1c27d })
);
headMesh.position.y = 1.54;
const legsMesh = new THREE.Mesh(
  new THREE.BoxGeometry(0.5, 0.4, 0.28),
  new THREE.MeshLambertMaterial({ color: 0x1e3a8a })
);
legsMesh.position.y = 0.2;
playerMesh.add(bodyMesh, headMesh, legsMesh);
scene.add(playerMesh);

const blockMaterials = {};
for (const [idStr, def] of Object.entries(BLOCK_DEFS)) {
  const id = Number(idStr);
  if (id === 0) continue;
  blockMaterials[id] = new THREE.MeshLambertMaterial({
    color: def.color,
    transparent: id === 7,
    opacity: id === 7 ? 0.68 : 1
  });
}
const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.toast.classList.add("hidden"), 1500);
}

function generateBaseWorld(seedNum) {
  baseBlocks = new Map();
  for (let x = -WORLD_RADIUS; x <= WORLD_RADIUS; x++) {
    for (let z = -WORLD_RADIUS; z <= WORLD_RADIUS; z++) {
      const h = getColumnHeight(x, z, seedNum);
      for (let y = WORLD_MIN_Y; y <= h; y++) {
        let b = 3;
        if (y === h) {
          b = h <= WATER_LEVEL ? 4 : 1;
        } else if (y >= h - 2) {
          b = h <= WATER_LEVEL ? 4 : 2;
        }
        baseBlocks.set(keyOf(x, y, z), b);
      }
      if (h < WATER_LEVEL) {
        for (let y = h + 1; y <= WATER_LEVEL; y++) {
          baseBlocks.set(keyOf(x, y, z), 7);
        }
      } else if (Math.abs(x) > 2 || Math.abs(z) > 2) {
        const treeRoll = noise2D(x * 3, z * 3, seedNum + 99);
        if (treeRoll > 0.965 && Math.abs(x) < WORLD_RADIUS - 1 && Math.abs(z) < WORLD_RADIUS - 1) {
          for (let ty = 1; ty <= 3; ty++) {
            baseBlocks.set(keyOf(x, h + ty, z), 5);
          }
          for (let lx = -1; lx <= 1; lx++) {
            for (let lz = -1; lz <= 1; lz++) {
              baseBlocks.set(keyOf(x + lx, h + 4, z + lz), 6);
            }
          }
          baseBlocks.set(keyOf(x, h + 5, z), 6);
        }
      }
    }
  }
}

function getBlockAt(x, y, z) {
  const k = keyOf(x, y, z);
  if (activeWorld && Object.prototype.hasOwnProperty.call(activeWorld.modifications, k)) {
    return activeWorld.modifications[k];
  }
  return baseBlocks.get(k) || 0;
}

function setBlockAt(x, y, z, id) {
  if (!activeWorld) return;
  if (x < -WORLD_RADIUS || x > WORLD_RADIUS || z < -WORLD_RADIUS || z > WORLD_RADIUS || y < WORLD_MIN_Y || y > WORLD_MAX_Y) {
    return;
  }
  const k = keyOf(x, y, z);
  const baseVal = baseBlocks.get(k) || 0;
  if (id === baseVal) {
    delete activeWorld.modifications[k];
  } else {
    activeWorld.modifications[k] = id;
  }
  rebuildWorldMeshes();
  scheduleSave();
}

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
  for (let x = -WORLD_RADIUS; x <= WORLD_RADIUS; x++) {
    for (let z = -WORLD_RADIUS; z <= WORLD_RADIUS; z++) {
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

function breakTargetedBlock() {
  if (!activeWorld) return;
  const res = raycastVoxel();
  if (!res) return;
  const [x, y, z] = res.hit;
  const brokenId = res.blockId;
  setBlockAt(x, y, z, 0);
  if (activeWorld.gameMode === "survival" && brokenId > 0 && brokenId !== 7) {
    activeWorld.inventory[brokenId] = (activeWorld.inventory[brokenId] || 0) + 1;
    renderHotbar();
    renderInventory();
    scheduleSave();
  }
}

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

function renderHotbar() {
  if (!activeWorld) return;
  el.hotbar.innerHTML = "";
  HOTBAR_BLOCKS.forEach((blockId, idx) => {
    const def = BLOCK_DEFS[blockId];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `slot-btn${activeWorld.selectedSlot === idx ? " active" : ""}`;
    const countText = activeWorld.gameMode === "creative" ? "∞" : String(activeWorld.inventory[blockId] || 0);
    btn.innerHTML = `<span class="swatch" style="background:#${def.color.toString(16).padStart(6, "0")}"></span><span>${def.name.slice(0, 4)}</span><span class="slot-count">${countText}</span>`;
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
  el.survivalBars.classList.toggle("hidden", !isSurvival);
  el.btnFly.classList.toggle("hidden", isSurvival);
  el.hpFill.style.width = `${(activeWorld.health / 20) * 100}%`;
  el.hpText.textContent = String(Math.round(activeWorld.health));
  el.hungerFill.style.width = `${(activeWorld.hunger / 20) * 100}%`;
  el.hungerText.textContent = String(Math.round(activeWorld.hunger));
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
  generateBaseWorld(seedNumber);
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

el.createWorldBtn.addEventListener("click", async () => {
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
el.btnWorlds.addEventListener("click", exitToWorldMenu);
el.btnBreak.addEventListener("click", breakTargetedBlock);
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
  if (e.button === 0) breakTargetedBlock();
  if (e.button === 2) placeSelectedBlock();
});
el.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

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

  if (!activeWorld) return;

  activeWorld.worldTime += dt;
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
  const limit = WORLD_RADIUS + 0.6;
  const nx = Math.max(-limit, Math.min(limit, p.x + dx));
  if (!collidesAt(nx, p.y, p.z)) p.x = nx;
  const nz = Math.max(-limit, Math.min(limit, p.z + dz));
  if (!collidesAt(p.x, p.y, nz)) p.z = nz;

  if (keys.has("Space")) {
    if (isFlying) velocity.y = 5.5;
    else if (onGround) {
      velocity.y = 7.4;
      onGround = false;
    }
  }

  if (isFlying) {
    velocity.y *= 0.8
5;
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
p.x = 0.5;
p.z = 0.5;
p.y = getColumnHeight(0, 0, seedNumber) + 2.5;
velocity.y = 0;
}
updateLighting();
updateCamera();
updateHUD();
renderer.render(scene, camera);
}
refreshWorldList();
requestAnimationFrame(animate);
