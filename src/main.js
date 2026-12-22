import * as THREE from 'three';
import { SECTORS, TUTORIAL_SECTOR, ENDLESS_SECTOR } from './levels.js';
import { SoundEngine } from './audio.js';

// ---- Constants ----
const ROAD_W = 16.5;
const ROAD_HALF = ROAD_W / 2;
const LIMIT_X = ROAD_HALF - 1.3;
const GRAVITY = 44;
const JUMP_V = 16.8;
const SAVE_KEY = 'redline_canyon_save_v1';

// ---- Save State ----
function loadSave() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
  } catch {
    return {};
  }
}
const save = loadSave();
if (typeof save.unlocked !== 'number') save.unlocked = 0;
if (!save.best) save.best = {};
function persistSave() {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
}

// ---- DOM ----
const canvas = document.getElementById('game-canvas');
const hud = document.getElementById('hud');
const menuOverlay = document.getElementById('menu-overlay');
const menuDesc = document.getElementById('menu-desc');
const sectorList = document.getElementById('sector-list');
const resultBox = document.getElementById('result-box');
const resVerdict = document.getElementById('res-verdict');
const resMedal = document.getElementById('res-medal');
const resTime = document.getElementById('res-time');
const resScore = document.getElementById('res-score');
const resMisses = document.getElementById('res-misses');
const nextSectorBtn = document.getElementById('next-sector-btn');
const retryBtn = document.getElementById('retry-btn');
const hudSector = document.getElementById('hud-sector');
const hudTime = document.getElementById('hud-time');
const progressFill = document.getElementById('progress-fill');
const hudScore = document.getElementById('hud-score');
const hudHeat = document.getElementById('hud-heat');
const hudHull = document.getElementById('hud-hull');
const hudSpeed = document.getElementById('hud-speed');
const boostFill = document.getElementById('boost-fill');
const calloutEl = document.getElementById('callout');
const tutBanner = document.getElementById('tut-banner');
const tutTitle = document.getElementById('tut-title');
const tutSub = document.getElementById('tut-sub');
const muteBtn = document.getElementById('mute-btn');
const restartBtn = document.getElementById('restart-btn');
const menuBtn = document.getElementById('menu-btn');

// ---- Renderer / Scene / Camera ----
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc96444);
scene.fog = new THREE.FogExp2(0xc96444, 0.0062);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.2, 420);

// ---- Lighting ----
const hemi = new THREE.HemisphereLight(0xffd2a6, 0x3b261c, 1.0);
scene.add(hemi);

const sunLight = new THREE.DirectionalLight(0xffe0b2, 2.0);
sunLight.position.set(18, 28, -90);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.left = -20;
sunLight.shadow.camera.right = 20;
sunLight.shadow.camera.top = 20;
sunLight.shadow.camera.bottom = -20;
scene.add(sunLight);

// ---- Sky Dome ----
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    uTop: { value: new THREE.Color(0x3b4d6b) },
    uHorizon: { value: new THREE.Color(0xf4a261) },
  },
  vertexShader: `
    varying vec3 vPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    uniform vec3 uTop;
    uniform vec3 uHorizon;
    varying vec3 vPos;
    void main() {
      float h = clamp(normalize(vPos).y, 0.0, 1.0);
      gl_FragColor = vec4(mix(uHorizon, uTop, pow(h, 0.58)), 1.0);
    }
  `,
});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(340, 28, 18), skyMat));

// Low blazing solar disk (natural hazy sun, no synthwave stripes)
const sunDisc = new THREE.Mesh(
  new THREE.CircleGeometry(30, 32),
  new THREE.MeshBasicMaterial({ color: 0xffe8c2, fog: false })
);
sunDisc.position.set(22, 26, -240);
scene.add(sunDisc);

// ---- Procedural Industrial Asphalt Texture ----
function makeConcreteRoadTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#36322f';
  ctx.fillRect(0, 0, 512, 512);

  // Gritty aggregate & wear
  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 36 + Math.random() * 34;
    ctx.fillStyle = `rgb(${v + 4}, ${v}, ${v - 2})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Tire/thruster scorch tracks in 3 lanes
  ctx.fillStyle = 'rgba(20, 16, 14, 0.25)';
  [85, 256, 427].forEach((cx) => ctx.fillRect(cx - 42, 0, 84, 512));

  // Concrete slab expansion joints
  ctx.fillStyle = 'rgba(18, 14, 12, 0.65)';
  for (let y = 0; y < 512; y += 128) ctx.fillRect(0, y, 512, 4);

  // Safety yellow/black hazard edge curbing
  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? '#e08b22' : '#1b1614';
    ctx.fillRect(0, y, 18, 64);
    ctx.fillRect(494, y, 18, 64);
  }
  // Dashed lane lines
  ctx.fillStyle = 'rgba(243, 237, 228, 0.68)';
  for (let y = 20; y < 512; y += 128) {
    ctx.fillRect(168, y, 6, 56);
    ctx.fillRect(338, y, 6, 56);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 20);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeHazardTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e89d24';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#211c19';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i - 112, 128);
    ctx.lineTo(i - 128, 128);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const roadTex = makeConcreteRoadTex();
const hazardTex = makeHazardTex();
const concreteMat = new THREE.MeshStandardMaterial({ color: 0x6f6861, roughness: 0.88, metalness: 0.08 });
const hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.65, metalness: 0.15 });
const steelMat = new THREE.MeshStandardMaterial({ color: 0x2f2d2c, roughness: 0.45, metalness: 0.72 });
const orangeEmMat = new THREE.MeshStandardMaterial({ color: 0xf26419, emissive: 0xf26419, emissiveIntensity: 1.4, roughness: 0.3 });

const road = new THREE.Mesh(
  new THREE.PlaneGeometry(ROAD_W, 340),
  new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.78, metalness: 0.12 })
);
road.rotation.x = -Math.PI / 2;
road.position.set(0, 0, -145);
road.receiveShadow = true;
scene.add(road);

// Concrete jersey barriers flanking road
[-ROAD_HALF - 0.55, ROAD_HALF + 0.55].forEach((x) => {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.35, 340), concreteMat);
  wall.position.set(x, 0.55, -145);
  wall.receiveShadow = true;
  scene.add(wall);
});

// Desert canyon floor
const desertFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(380, 380),
  new THREE.MeshStandardMaterial({ color: 0x7d452d, roughness: 0.96 })
);
desertFloor.rotation.x = -Math.PI / 2;
desertFloor.position.set(0, -1.5, -145);
scene.add(desertFloor);

// Overhead steel gantry trusses
const gantries = [];
for (let i = 0; i < 8; i++) {
  const g = new THREE.Group();
  const lp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 11.5, 0.9), steelMat);
  lp.position.set(-ROAD_HALF - 1.1, 5.5, 0);
  const rp = lp.clone();
  rp.position.x = ROAD_HALF + 1.1;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W + 3.2, 0.85, 0.85), steelMat);
  beam.position.set(0, 11.0, 0);
  const warn = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.32, 0.92), hazardMat);
  warn.position.set(0, 10.6, 0);
  const lampL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.28, 0.5), orangeEmMat);
  lampL.position.set(-ROAD_HALF + 0.6, 10.45, 0);
  const lampR = lampL.clone();
  lampR.position.x = ROAD_HALF - 0.6;
  g.add(lp, rp, beam, warn, lampL, lampR);
  g.position.z = -i * 44 - 22;
  scene.add(g);
  gantries.push(g);
}

// Stepped sandstone canyon mesas
const mesas = [];
const mesaMat = new THREE.MeshStandardMaterial({ color: 0x9c4a32, roughness: 0.94, flatShading: true });
for (const side of [-1, 1]) {
  for (let i = 0; i < 12; i++) {
    const h = 14 + Math.random() * 28;
    const rTop = 5 + Math.random() * 6;
    const rBot = rTop + 6 + Math.random() * 8;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 7), mesaMat);
    mesh.position.set(side * (ROAD_HALF + 20 + Math.random() * 24), h / 2 - 2, -i * 30 - 12);
    mesh.rotation.y = Math.random() * Math.PI;
    scene.add(mesh);
    mesas.push(mesh);
  }
}

// ---- Player Industrial Hover-Interceptor ----
const craft = new THREE.Group();
const hullMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c7, roughness: 0.38, metalness: 0.45 });
const trimDark = new THREE.MeshStandardMaterial({ color: 0x262321, roughness: 0.55, metalness: 0.68 });
const stripeOrange = new THREE.MeshStandardMaterial({ color: 0xf26419, roughness: 0.32, metalness: 0.2 });

const mainBody = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.52, 3.2), hullMat);
mainBody.position.y = 0.72;
mainBody.castShadow = true;
craft.add(mainBody);

const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.38, 1.5), trimDark);
cockpit.position.set(0, 1.08, -0.2);
craft.add(cockpit);

const noseForkL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 1.75), stripeOrange);
noseForkL.position.set(-0.56, 0.66, -2.0);
const noseForkR = noseForkL.clone();
noseForkR.position.x = 0.56;
craft.add(noseForkL, noseForkR);

// Twin rear turbine nacelles
const exhausts = [];
[-0.86, 0.86].forEach((x) => {
  const pod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 2.2), trimDark);
  pod.position.set(x, 0.72, 0.75);
  craft.add(pod);
  const flare = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 1.35, 10),
    new THREE.MeshBasicMaterial({ color: 0xffa834, transparent: true, opacity: 0.88 })
  );
  flare.rotation.x = Math.PI / 2;
  flare.position.set(x, 0.72, 2.4);
  craft.add(flare);
  exhausts.push(flare);
});

const blobShadow = new THREE.Mesh(
  new THREE.CircleGeometry(1.85, 18),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.46 })
);
blobShadow.rotation.x = -Math.PI / 2;
blobShadow.position.y = 0.03;
scene.add(blobShadow);
scene.add(craft);

// Dust motes for crisp sense of speed
const dustCount = 120;
const dustPos = new Float32Array(dustCount * 3);
for (let i = 0; i < dustCount; i++) {
  dustPos[i * 3] = (Math.random() - 0.5) * 34;
  dustPos[i * 3 + 1] = Math.random() * 8;
  dustPos[i * 3 + 2] = -Math.random() * 140;
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dustPoints = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xf4c89b, size: 0.32, transparent: true, opacity: 0.6 }));
scene.add(dustPoints);

// ---- Dynamic Objects ----
const sound = new SoundEngine();
let obstacles = [];
let pickups = [];
let particles = [];
let finishGate = null;

let mode = 'menu'; // menu | playing | result
let activeSectorIdx = 0;
let currentSector = SECTORS[0];
let endlessMode = false;
let tutorialMode = false;
let tutPromptIdx = 0;
let eventCursor = 0;
let nextEndlessZ = 120;

let px = 0;
let vx = 0;
let py = 0;
let vy = 0;
let speed = 54;
let distance = 0;
let runTime = 0;
let score = 0;
let hull = 100;
let heat = 1;
let heatTimer = 0;
let nearMisses = 0;
let boost = 45;
let boostTimer = 0;
let invuln = 0;
let shake = 0;
let calloutTimer = 0;
let elapsed = 0;

const keys = { left: false, right: false, brake: false };

function showCallout(text, color = '#f6ae2d') {
  calloutEl.textContent = text;
  calloutEl.style.color = color;
  calloutEl.classList.add('show');
  calloutTimer = 0.85;
}

function spawnSparks(pos, color, count = 16, power = 14) {
  const geo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    const vel = new THREE.Vector3(
      (Math.random() - 0.5) * power * 1.4,
      Math.random() * power + 2,
      (Math.random() - 0.5) * power
    );
    scene.add(mesh);
    particles.push({ mesh, vel, life: 0.4 + Math.random() * 0.3, max: 0.65 });
  }
}

function clearDynamic() {
  for (const o of obstacles) scene.remove(o.mesh);
  for (const p of pickups) scene.remove(p.mesh);
  for (const pt of particles) scene.remove(pt.mesh);
  if (finishGate) {
    scene.remove(finishGate);
    finishGate = null;
  }
  obstacles = [];
  pickups = [];
  particles = [];
}

function applyPalette(sector) {
  skyMat.uniforms.uTop.value.setHex(sector.skyTop);
  skyMat.uniforms.uHorizon.value.setHex(sector.skyHorizon);
  scene.background.setHex(sector.fogColor);
  scene.fog.color.setHex(sector.fogColor);
  mesaMat.color.setHex(sector.rockColor);
}

function spawnEvent(ev, worldZ) {
  if (ev.type === 'cell') {
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({ color: 0xf6ae2d, emissive: 0xf26419, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.2 })
    );
    mesh.position.set(ev.x, ev.y, worldZ);
    scene.add(mesh);
    pickups.push({ mesh, kind: 'cell' });
    return;
  }
  if (ev.type === 'pad') {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 6.2),
      new THREE.MeshBasicMaterial({ color: 0xf6ae2d, transparent: true, opacity: 0.8 })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(ev.x, 0.05, worldZ);
    scene.add(mesh);
    pickups.push({ mesh, kind: 'pad' });
    return;
  }
  if (ev.type === 'ramp') {
    const g = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.35, 6.8), hazardMat);
    deck.rotation.x = 0.24;
    deck.position.y = 0.85;
    g.add(deck);
    g.position.set(ev.x, 0, worldZ);
    scene.add(g);
    obstacles.push({ mesh: g, type: 'ramp', halfW: 2.0, halfD: 3.4, height: 1.4, used: false });
    return;
  }
  if (ev.type === 'low') {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.BoxGeometry(ev.w, 1.05, 0.9), hazardMat);
    beam.position.y = 0.72;
    beam.castShadow = true;
    g.add(beam);
    g.position.set(ev.x, 0, worldZ);
    scene.add(g);
    obstacles.push({ mesh: g, type: 'low', halfW: ev.w / 2, halfD: 0.6, height: 1.35, nearDone: false });
    return;
  }
  if (ev.type === 'block') {
    const g = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ev.w, 3.6, 1.5), concreteMat);
    wall.position.y = 1.8;
    wall.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(ev.w + 0.14, 0.45, 1.62), hazardMat);
    cap.position.y = 3.2;
    g.add(wall, cap);
    g.position.set(ev.x, 0, worldZ);
    scene.add(g);
    obstacles.push({ mesh: g, type: 'block', halfW: ev.w / 2, halfD: 0.85, height: 3.6, nearDone: false });
    return;
  }
  if (ev.type === 'piston') {
    const g = new THREE.Group();
    const col = new THREE.Mesh(new THREE.BoxGeometry(ev.w, 7.2, 1.8), steelMat);
    col.position.y = 3.6;
    const band = new THREE.Mesh(new THREE.BoxGeometry(ev.w + 0.18, 0.7, 1.9), orangeEmMat);
    band.position.y = 1.1;
    g.add(col, band);
    g.position.set(ev.x, 0, worldZ);
    scene.add(g);
    obstacles.push({ mesh: g, type: 'piston', halfW: ev.w / 2, halfD: 0.95, height: 6.5, phase: ev.phase || 0, nearDone: false });
    return;
  }
  if (ev.type === 'sweeper') {
    const g = new THREE.Group();
    const door = new THREE.Mesh(new THREE.BoxGeometry(ev.w, 3.3, 1.25), steelMat);
    door.position.y = 1.65;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(ev.w + 0.1, 0.4, 1.35), orangeEmMat);
    stripe.position.y = 1.65;
    g.add(door, stripe);
    g.position.set(0, 0, worldZ);
    scene.add(g);
    obstacles.push({ mesh: g, type: 'sweeper', halfW: ev.w / 2, halfD: 0.75, height: 3.3, speed: ev.speed, phase: ev.phase, nearDone: false });
    return;
  }
  if (ev.type === 'spinner') {
    const g = new THREE.Group();
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 3.2, 10), steelMat);
    hub.position.y = 1.6;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.65, 0.65), hazardMat);
    bar.position.y = 1.5;
    g.add(hub, bar);
    g.position.set(0, 0, worldZ);
    scene.add(g);
    obstacles.push({ mesh: g, type: 'spinner', halfW: 1.0, halfD: 0.9, height: 2.2, spinSpeed: ev.speed, angle: 0, nearDone: false });
  }
}

function buildSectorMenu() {
  sectorList.innerHTML = '';

  // Dedicated 00 // TUTORIAL button right at top!
  const tutBtn = document.createElement('button');
  tutBtn.className = 'sector-item';
  tutBtn.style.borderLeftColor = '#f6ae2d';
  tutBtn.innerHTML = `
    <div>
      <span class="name">${TUTORIAL_SECTOR.id} // ${TUTORIAL_SECTOR.name}</span>
      <span class="sub">${TUTORIAL_SECTOR.subtitle}</span>
    </div>
    <span class="badge">${save.best['00'] ? 'DONE' : 'START'}</span>
  `;
  tutBtn.addEventListener('click', () => startRun(0, false, true));
  sectorList.appendChild(tutBtn);

  SECTORS.forEach((sec, idx) => {
    const unlocked = idx <= save.unlocked;
    const best = save.best[sec.id];
    const btn = document.createElement('button');
    btn.className = 'sector-item';
    btn.disabled = !unlocked;
    btn.innerHTML = `
      <div>
        <span class="name">${sec.id} // ${sec.name}</span>
        <span class="sub">${sec.subtitle}</span>
      </div>
      <span class="badge">${unlocked ? (best ? `${best.medal} · ${best.time.toFixed(1)}s` : 'OPEN') : 'LOCKED'}</span>
    `;
    btn.addEventListener('click', () => startRun(idx, false, false));
    sectorList.appendChild(btn);
  });

  // Endless proving loop always available
  const endBtn = document.createElement('button');
  endBtn.className = 'sector-item';
  endBtn.style.borderLeftColor = '#f26419';
  const eBest = save.best.endless;
  endBtn.innerHTML = `
    <div>
      <span class="name">∞ // ${ENDLESS_SECTOR.name}</span>
      <span class="sub">${ENDLESS_SECTOR.subtitle}</span>
    </div>
    <span class="badge">${eBest ? `BEST ${eBest.score.toLocaleString()}` : 'PLAY'}</span>
  `;
  endBtn.addEventListener('click', () => startRun(0, true, false));
  sectorList.appendChild(endBtn);
}

function startRun(idx, isEndless, isTutorial = false) {
  sound.ensure();
  sound.startEngine();
  clearDynamic();
  endlessMode = isEndless;
  tutorialMode = isTutorial;
  tutPromptIdx = 0;
  activeSectorIdx = idx;
  currentSector = isTutorial ? TUTORIAL_SECTOR : isEndless ? ENDLESS_SECTOR : SECTORS[idx];
  applyPalette(currentSector);

  eventCursor = 0;
  nextEndlessZ = 95;
  px = 0;
  vx = 0;
  py = 0;
  vy = 0;
  speed = currentSector.baseSpeed;
  distance = 0;
  runTime = 0;
  score = 0;
  hull = 100;
  heat = 1;
  heatTimer = 0;
  nearMisses = 0;
  boost = isTutorial ? 20 : 25;
  boostTimer = 0;
  invuln = 0;
  shake = 0;
  mode = 'playing';

  tutBanner.classList.toggle('hidden', !isTutorial);
  hudSector.textContent = isTutorial ? '00 · TUTORIAL' : isEndless ? '∞ · PROVING LOOP' : `SEC ${currentSector.id} · ${currentSector.name}`;
  menuOverlay.classList.add('hidden');
  resultBox.classList.add('hidden');
  hud.classList.remove('hidden');
  showCallout(isTutorial ? 'TUTORIAL ACTIVE' : isEndless ? 'ENDLESS NIGHTMARE' : `SECTOR ${currentSector.id}`);
}

function finishRun(cleared) {
  mode = 'result';
  tutBanner.classList.add('hidden');
  hud.classList.add('hidden');
  menuOverlay.classList.remove('hidden');
  resultBox.classList.remove('hidden');

  if (tutorialMode) {
    sound.finish();
    resVerdict.textContent = 'TUTORIAL COMPLETE';
    resMedal.textContent = 'READY';
    save.best['00'] = { time: runTime, medal: 'DONE' };
    persistSave();
    nextSectorBtn.classList.remove('hidden');
  } else if (endlessMode) {
    resVerdict.textContent = 'HULL DESTROYED';
    resMedal.textContent = `${Math.floor(distance)}M`;
    if (!save.best.endless || Math.floor(score) > save.best.endless.score) {
      save.best.endless = { score: Math.floor(score) };
      persistSave();
    }
    nextSectorBtn.classList.add('hidden');
  } else if (cleared) {
    sound.finish();
    const medal = score >= currentSector.goldScore ? 'GOLD' : score >= currentSector.goldScore * 0.68 ? 'SILVER' : 'BRONZE';
    resVerdict.textContent = 'SECTOR CLEARED';
    resMedal.textContent = medal;
    if (activeSectorIdx + 1 > save.unlocked && activeSectorIdx + 1 < SECTORS.length) {
      save.unlocked = activeSectorIdx + 1;
    }
    const prev = save.best[currentSector.id];
    if (!prev || runTime < prev.time) {
      save.best[currentSector.id] = { time: runTime, medal };
    }
    persistSave();
    nextSectorBtn.classList.toggle('hidden', activeSectorIdx >= SECTORS.length - 1);
  } else {
    resVerdict.textContent = 'HULL DESTROYED';
    resMedal.textContent = 'DNF';
    nextSectorBtn.classList.add('hidden');
  }

  resTime.textContent = `${runTime.toFixed(2)}s`;
  resScore.textContent = Math.floor(score).toLocaleString();
  resMisses.textContent = nearMisses;
  buildSectorMenu();
}

function spawnFinishGate(worldZ) {
  const g = new THREE.Group();
  const l = new THREE.Mesh(new THREE.BoxGeometry(1.4, 12, 1.4), orangeEmMat);
  l.position.set(-ROAD_HALF + 0.2, 6, 0);
  const r = l.clone();
  r.position.x = ROAD_HALF - 0.2;
  const top = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W + 1, 2.2, 1.6), hazardMat);
  top.position.set(0, 11.2, 0);
  g.add(l, r, top);
  g.position.z = worldZ;
  scene.add(g);
  finishGate = g;
}

// ---- Actions & Input ----
function doJump() {
  if (mode === 'playing' && py <= 0.08) {
    vy = JUMP_V;
    sound.jump();
  }
}
function doBoost() {
  if (mode === 'playing' && boostTimer <= 0 && boost >= 30) {
    boostTimer = 1.9 + (boost / 100) * 1.3;
    boost = 0;
    sound.boost();
    showCallout('OVERDRIVE', '#f26419');
  }
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.left = true;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.right = true;
  if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.brake = true;
  if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') {
    e.preventDefault();
    doJump();
  }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') doBoost();
  if (e.code === 'KeyR' && (mode === 'playing' || mode === 'result')) startRun(activeSectorIdx, endlessMode, tutorialMode);
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.left = false;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.right = false;
  if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.brake = false;
});

const bindT = (id, down, up) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    down();
  });
  if (up) {
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
  }
};
bindT('t-left', () => (keys.left = true), () => (keys.left = false));
bindT('t-right', () => (keys.right = true), () => (keys.right = false));
bindT('t-brake', () => (keys.brake = true), () => (keys.brake = false));
bindT('t-jump', doJump);
bindT('t-boost', doBoost);

muteBtn.addEventListener('click', () => {
  const m = !sound.muted;
  sound.setMuted(m);
  muteBtn.textContent = m ? 'SFX OFF' : 'SFX ON';
});
restartBtn.addEventListener('click', () => startRun(activeSectorIdx, endlessMode, tutorialMode));
retryBtn.addEventListener('click', () => startRun(activeSectorIdx, endlessMode, tutorialMode));
nextSectorBtn.addEventListener('click', () => {
  if (tutorialMode) startRun(0, false, false);
  else startRun(Math.min(SECTORS.length - 1, activeSectorIdx + 1), false, false);
});
menuBtn.addEventListener('click', () => {
  mode = 'menu';
  tutBanner.classList.add('hidden');
  hud.classList.add('hidden');
  resultBox.classList.add('hidden');
  menuOverlay.classList.remove('hidden');
  buildSectorMenu();
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

buildSectorMenu();
applyPalette(SECTORS[0]);

// ---- Main Loop ----
let last = performance.now();
function step(dt) {
  elapsed += dt;
  const playing = mode === 'playing';
  const boosting = playing && boostTimer > 0;
  const curSpeed = playing ? speed * (boosting ? 1.42 : keys.brake ? 0.62 : 1.0) : 34;

  // Environment scroll
  roadTex.offset.y -= curSpeed * dt * 0.059;
  for (const g of gantries) {
    g.position.z += curSpeed * dt;
    if (g.position.z > 18) g.position.z -= 8 * 44;
  }
  for (const m of mesas) {
    m.position.z += curSpeed * dt * 0.72;
    if (m.position.z > 28) m.position.z -= 12 * 30;
  }
  const dArr = dustGeo.attributes.position.array;
  for (let i = 0; i < dustCount; i++) {
    dArr[i * 3 + 2] += curSpeed * dt * 1.15;
    if (dArr[i * 3 + 2] > 14) dArr[i * 3 + 2] -= 154;
  }
  dustGeo.attributes.position.needsUpdate = true;

  // Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life -= dt;
    pt.vel.y -= 26 * dt;
    pt.mesh.position.addScaledVector(pt.vel, dt);
    pt.mesh.material.opacity = Math.max(0, pt.life / pt.max);
    if (pt.life <= 0) {
      scene.remove(pt.mesh);
      particles.splice(i, 1);
    }
  }

  if (!playing) {
    const sway = Math.sin(elapsed * 0.7) * 2.8;
    craft.position.set(sway, 0.14 + Math.sin(elapsed * 4) * 0.08, 0);
    craft.rotation.z = -Math.cos(elapsed * 0.7) * 0.14;
    blobShadow.position.x = sway;
    camera.position.lerp(new THREE.Vector3(sway * 0.4 + 2.2, 4.9, 10.6), dt * 3);
    camera.lookAt(sway * 0.2, 1.5, -26);
    sound.updateEngine(0.2, false, false);
    return;
  }

  // ---- Playing ----
  runTime += dt;
  distance += curSpeed * dt;
  const targetSpd = endlessMode
    ? Math.min(currentSector.maxSpeed, currentSector.baseSpeed + distance * 0.015)
    : Math.min(currentSector.maxSpeed, currentSector.baseSpeed + (distance / currentSector.length) * (currentSector.maxSpeed - currentSector.baseSpeed));
  speed += (targetSpd - speed) * Math.min(1, dt * 3);
  score += curSpeed * dt * 0.85 * heat;

  if (boostTimer > 0) boostTimer = Math.max(0, boostTimer - dt);
  else boost = Math.min(100, boost + dt * 0.9);

  // Tutorial live prompt progression
  if (tutorialMode && currentSector.prompts) {
    while (tutPromptIdx < currentSector.prompts.length && distance >= currentSector.prompts[tutPromptIdx].z) {
      const pr = currentSector.prompts[tutPromptIdx++];
      tutTitle.textContent = pr.title;
      tutSub.textContent = pr.sub;
    }
  }

  if (heatTimer > 0) {
    heatTimer -= dt;
    if (heatTimer <= 0) heat = 1;
  }
  if (invuln > 0) {
    invuln = Math.max(0, invuln - dt);
    craft.visible = Math.floor(invuln * 18) % 2 === 0;
  } else craft.visible = true;

  if (calloutTimer > 0) {
    calloutTimer -= dt;
    if (calloutTimer <= 0) calloutEl.classList.remove('show');
  }

  // Steering + wall skim spark heat
  const steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  vx += (steer * 22 - vx) * Math.min(1, dt * 13);
  px += vx * dt;
  if (Math.abs(px) > LIMIT_X) {
    px = Math.sign(px) * LIMIT_X;
    vx = 0;
    if (Math.random() < 0.35) spawnSparks(new THREE.Vector3(px + Math.sign(px) * 1.1, 0.7, 0), 0xffae42, 2, 7);
    boost = Math.min(100, boost + dt * 5);
  }

  if (py > 0 || vy > 0) {
    vy -= GRAVITY * dt;
    py += vy * dt;
    if (py <= 0) {
      py = 0;
      vy = 0;
    }
  }
  const bob = py === 0 ? Math.sin(elapsed * 10) * 0.08 + 0.1 : 0;
  craft.position.set(px, py + bob, 0);
  craft.rotation.z += (-vx * 0.024 - craft.rotation.z) * Math.min(1, dt * 12);
  craft.rotation.x += (vy * 0.015 - craft.rotation.x) * Math.min(1, dt * 10);
  blobShadow.position.x = px;
  blobShadow.scale.setScalar(Math.max(0.4, 1 - py * 0.1));

  for (const fl of exhausts) {
    fl.scale.set(1, (boosting ? 1.85 : keys.brake ? 0.45 : 1.0) + Math.random() * 0.25, 1);
    fl.material.color.setHex(boosting ? 0xff451a : 0xffaa33);
  }

  // Spawn sector events ahead
  const lookAhead = 210;
  if (endlessMode) {
    while (nextEndlessZ < distance + lookAhead) {
      const lanes = [-5.2, 0, 5.2];
      const r = Math.random();
      if (r < 0.22) spawnEvent({ type: 'spinner', x: 0, speed: (2.2 + Math.min(2.4, distance / 1200)) * (Math.random() < 0.5 ? 1 : -1) }, -(nextEndlessZ - distance));
      else if (r < 0.42) spawnEvent({ type: 'sweeper', x: 0, speed: 2.6 + Math.min(2.0, distance / 1500), phase: Math.random() * 6, w: 5.4 }, -(nextEndlessZ - distance));
      else if (r < 0.56) spawnEvent({ type: 'low', x: 0, w: 15.2 }, -(nextEndlessZ - distance));
      else {
        const order = [0, 1, 2].sort(() => Math.random() - 0.5);
        spawnEvent({ type: Math.random() < 0.4 ? 'piston' : 'block', x: lanes[order[0]], w: 4.35, phase: Math.random() * 6 }, -(nextEndlessZ - distance));
        spawnEvent({ type: 'block', x: lanes[order[1]], w: 4.35 }, -(nextEndlessZ - distance));
        spawnEvent({ type: 'cell', x: lanes[order[2]], y: 1.2 }, -(nextEndlessZ - distance));
      }
      nextEndlessZ += Math.max(26, 36 - distance * 0.004);
    }
  } else {
    while (eventCursor < currentSector.events.length && currentSector.events[eventCursor].z <= distance + lookAhead) {
      const ev = currentSector.events[eventCursor++];
      spawnEvent(ev, -(ev.z - distance));
    }
    if (!finishGate && distance + lookAhead >= currentSector.length) {
      spawnFinishGate(-(currentSector.length - distance));
    }
  }

  // Finish gate
  if (finishGate) {
    finishGate.position.z += curSpeed * dt;
    if (finishGate.position.z >= 0) {
      finishRun(true);
      return;
    }
  }

  // Obstacles
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    o.mesh.position.z += curSpeed * dt;

    if (o.type === 'sweeper') {
      o.mesh.position.x = Math.sin(elapsed * o.speed + o.phase) * (ROAD_HALF - o.halfW - 0.5);
  // Fast aggressive piston slam cycle
    } else if (o.type === 'piston') {
      const cyc = (Math.sin(elapsed * 3.8 + o.phase) + 1) * 0.5;
      const lift = cyc > 0.72 ? (cyc - 0.72) * 14 : 0;
      o.mesh.position.y = lift;
    } else if (o.type === 'spinner') {
      o.angle += dt * o.spinSpeed;
      o.mesh.rotation.y = o.angle;
    }

    let hit = false;
    const dz = Math.abs(o.mesh.position.z);
    if (o.type === 'ramp') {
      if (!o.used && dz < o.halfD && Math.abs(o.mesh.position.x - px) < o.halfW + 0.6 && py < 1.2) {
        o.used = true;
        vy = JUMP_V * 1.28;
        boost = Math.min(100, boost + 22);
        score += 300 * heat;
        sound.jump();
        showCallout('LAUNCH +300', '#f6ae2d');
      }
    } else if (o.type === 'spinner') {
      // Check rotating bar in XZ
      if (py < 2.2 && dz < 5.9) {
        const rx = px * Math.cos(-o.angle) - o.mesh.position.z * Math.sin(-o.angle);
        const rz = px * Math.sin(-o.angle) + o.mesh.position.z * Math.cos(-o.angle);
        if (Math.abs(rx) < 5.8 && Math.abs(rz) < 0.95) hit = true;
        if (Math.hypot(px, o.mesh.position.z) < 1.7) hit = true;
      }
    } else {
      const bottomY = o.mesh.position.y;
      const dx = Math.abs(o.mesh.position.x - px);
      if (dz < o.halfD + 0.9 && dx < o.halfW + 0.72 && py + 1.0 > bottomY && py < bottomY + o.height - 0.2) {
        hit = true;
      }
      // Near miss bonus!
      if (!hit && !o.nearDone && o.mesh.position.z > 1.8 && dx < o.halfW + 2.35 && o.type !== 'low') {
        o.nearDone = true;
        nearMisses += 1;
        heat = Math.min(10, heat + 1);
        heatTimer = 4.2;
        boost = Math.min(100, boost + 18);
        score += 220 * heat;
        sound.nearMiss();
        showCallout(`NEAR MISS x${heat}`);
      }
    }

    if (hit) {
      if (boosting) {
        spawnSparks(new THREE.Vector3(o.mesh.position.x, 1.5, o.mesh.position.z), 0xf26419, 24, 18);
        scene.remove(o.mesh);
        obstacles.splice(i, 1);
        score += 400 * heat;
        shake = 0.4;
        sound.hit(false);
        showCallout('SMASHED +400', '#f26419');
        continue;
      } else if (invuln <= 0) {
        if (tutorialMode) {
          hull = Math.max(25, hull - 15);
          invuln = 0.8;
          shake = 0.5;
          sound.hit(false);
          spawnSparks(new THREE.Vector3(px, 0.9, 0), 0xffae42, 16, 12);
          showCallout('WATCH THE PROMPT!', '#f6ae2d');
        } else {
          // Punishing real runs: 2 solid hits (or 3 low rail hits) = WRECKED!
          hull = Math.max(0, hull - (o.type === 'low' ? 35 : 50));
          heat = 1;
          invuln = 0.55;
          shake = 0.9;
          sound.hit(true);
          spawnSparks(new THREE.Vector3(px, 0.9, 0), 0xff5a26, 28, 17);
          showCallout(`HULL ${hull}%`, '#ff5a26');
          if (hull <= 0) {
            finishRun(false);
            return;
          }
        }
      }
    }

    if (o.mesh.position.z > 20) {
      scene.remove(o.mesh);
      obstacles.splice(i, 1);
    }
  }

  // Pickups
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.mesh.position.z += curSpeed * dt;
    if (p.kind === 'cell') p.mesh.rotation.y += dt * 3;
    const dx = Math.abs(p.mesh.position.x - px);
    const dz = Math.abs(p.mesh.position.z);
    if (p.kind === 'cell' && dx < 1.9 && dz < 1.8 && Math.abs(p.mesh.position.y - (py + 0.8)) < 1.7) {
      heat = Math.min(10, heat + 1);
      heatTimer = 4.2;
      boost = Math.min(100, boost + 14);
      score += 180 * heat;
      sound.pickup();
      spawnSparks(p.mesh.position, 0xf6ae2d, 8, 8);
      scene.remove(p.mesh);
      pickups.splice(i, 1);
      continue;
    }
    if (p.kind === 'pad' && dx < 2.2 && dz < 3.1 && py < 0.6) {
      boost = Math.min(100, boost + 48);
      score += 200 * heat;
      sound.boost();
      showCallout('CHARGE +', '#f6ae2d');
      scene.remove(p.mesh);
      pickups.splice(i, 1);
      continue;
    }
    if (p.mesh.position.z > 18) {
      scene.remove(p.mesh);
      pickups.splice(i, 1);
    }
  }

  // Camera
  const fov = boosting ? 86 : 68 + ((speed - 54) / 70) * 12;
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 6);
  camera.updateProjectionMatrix();
  shake = Math.max(0, shake - dt * 2.6);
  camera.position.lerp(new THREE.Vector3(px * 0.56, 4.9 + py * 0.42, boosting ? 9.4 : 10.9), Math.min(1, dt * 9));
  camera.position.x += (Math.random() - 0.5) * shake;
  camera.position.y += (Math.random() - 0.5) * shake;
  camera.lookAt(px * 0.35, 1.4 + py * 0.2, -26);

  sound.updateEngine((speed - 54) / 70, boosting, true);

  // HUD
  hudTime.textContent = `${runTime.toFixed(2)}s`;
  hudScore.textContent = Math.floor(score).toLocaleString();
  hudHeat.textContent = `x${heat}`;
  hudHull.textContent = `${hull}%`;
  hudSpeed.textContent = String(Math.round(curSpeed * 5.8)).padStart(3, '0');
  boostFill.style.width = `${boostTimer > 0 ? Math.min(100, (boostTimer / 3.2) * 100) : boost}%`;
  progressFill.style.width = endlessMode ? '100%' : `${Math.min(100, (distance / currentSector.length) * 100)}%`;
}

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);
