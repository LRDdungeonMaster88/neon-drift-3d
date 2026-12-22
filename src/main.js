import * as THREE from 'three';
import { SoundEngine } from './audio.js';

// ---- Constants ----
const ROAD_WIDTH = 16;
const ROAD_HALF = ROAD_WIDTH / 2;
const PLAYER_LIMIT_X = ROAD_HALF - 1.45;
const ARCH_SPACING = 34;
const ARCH_COUNT = 10;
const MOUNTAIN_SEGMENTS = 12;
const BASE_SPEED = 42;
const MAX_SPEED = 98;
const GRAVITY = 42;
const JUMP_VELOCITY = 15.6;
const BEST_KEY = 'neon_drift_3d_best_v1';

// ---- DOM ----
const canvas = document.getElementById('game-canvas');
const hud = document.getElementById('hud');
const overlay = document.getElementById('overlay');
const overlaySub = document.getElementById('overlay-sub');
const startBtn = document.getElementById('start-btn');
const finalStats = document.getElementById('final-stats');
const scoreEl = document.getElementById('score');
const distanceEl = document.getElementById('distance');
const comboEl = document.getElementById('combo');
const comboChip = document.getElementById('combo-chip');
const bestEl = document.getElementById('best');
const speedEl = document.getElementById('speed');
const boostFill = document.getElementById('boost-fill');
const shieldsEl = document.getElementById('shields');
const toastEl = document.getElementById('toast');
const finalScoreEl = document.getElementById('final-score');
const finalDistEl = document.getElementById('final-dist');
const finalBestEl = document.getElementById('final-best');
const muteBtn = document.getElementById('mute-btn');
const pauseBtn = document.getElementById('pause-btn');

// ---- Renderer / Scene / Camera ----
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0520);
scene.fog = new THREE.FogExp2(0x16072f, 0.0068);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.2, 420);
camera.position.set(0, 5.2, 11.2);
camera.lookAt(0, 1.5, -24);

// ---- Lighting ----
const hemiLight = new THREE.HemisphereLight(0xff72c6, 0x1a266e, 1.0);
scene.add(hemiLight);

const sunDirLight = new THREE.DirectionalLight(0xff9a62, 1.6);
sunDirLight.position.set(0, 26, -80);
scene.add(sunDirLight);

const rimLight = new THREE.DirectionalLight(0x22f3ff, 1.1);
rimLight.position.set(-14, 10, 18);
scene.add(rimLight);

// ---- Sky Dome + Retro Sun ----
function createSky() {
  const skyGeo = new THREE.SphereGeometry(360, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x050214) },
      midColor: { value: new THREE.Color(0x21084a) },
      horizonColor: { value: new THREE.Color(0xff2e88) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = mix(horizonColor, midColor, smoothstep(-0.02, 0.24, h));
        col = mix(col, topColor, smoothstep(0.18, 0.72, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Giant synthwave sun
  const sunGeo = new THREE.CircleGeometry(46, 48);
  const sunMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0xffe15a) },
      uBottom: { value: new THREE.Color(0xff2486) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uBottom;
      varying vec2 vUv;
      void main() {
        vec3 col = mix(uBottom, uTop, vUv.y);
        float cut = 1.0;
        if (vUv.y < 0.52) {
          float stripes = sin((vUv.y - 0.52) * 85.0);
          float gap = mix(0.1, 0.75, (0.52 - vUv.y) * 2.0);
          if (stripes > (1.0 - gap)) discard;
        }
        gl_FragColor = vec4(col * 1.15, cut);
      }
    `,
  });
  const sun = new THREE.Mesh(sunGeo, sunMat);
  sun.position.set(0, 22, -250);
  scene.add(sun);

  // Stars
  const starCount = 700;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.42;
    const r = 290;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = Math.abs(r * Math.cos(phi)) + 26;
    starPos[i * 3 + 2] = -Math.abs(r * Math.sin(phi) * Math.sin(theta)) - 40;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xe6f0ff, size: 1.4, sizeAttenuation: true, fog: false });
  scene.add(new THREE.Points(starGeo, starMat));
}
createSky();

// ---- Procedural Road Texture ----
function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0e0b24';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 18 + Math.random() * 24;
    ctx.fillStyle = `rgb(${v}, ${v - 2}, ${v + 18})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Horizontal grid sheen lines
  ctx.strokeStyle = 'rgba(130, 62, 255, 0.24)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Side neon strips
  ctx.fillStyle = '#22f3ff';
  ctx.fillRect(6, 0, 10, 512);
  ctx.fillRect(496, 0, 10, 512);

  // Dashed lane dividers (3 lanes)
  ctx.fillStyle = 'rgba(255, 46, 166, 0.72)';
  for (let y = 16; y < 512; y += 128) {
    ctx.fillRect(168, y, 7, 64);
    ctx.fillRect(337, y, 7, 64);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 20);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const roadTex = makeRoadTexture();
const road = new THREE.Mesh(
  new THREE.PlaneGeometry(ROAD_WIDTH, 340),
  new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.35,
    metalness: 0.55,
    emissive: new THREE.Color(0x160c38),
    emissiveIntensity: 0.5,
  })
);
road.rotation.x = -Math.PI / 2;
road.position.set(0, 0, -145);
scene.add(road);

// Emissive guard rails
const railMat = new THREE.MeshStandardMaterial({
  color: 0x22f3ff,
  emissive: 0x22f3ff,
  emissiveIntensity: 1.5,
  roughness: 0.2,
});
[-ROAD_HALF - 0.18, ROAD_HALF + 0.18].forEach((x) => {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.45, 340), railMat);
  rail.position.set(x, 0.22, -145);
  scene.add(rail);
});

// Outer synthwave wireframe floor
function makeGridTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#090319';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#ff2ea6';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(130, 50, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(36, 36);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const gridTex = makeGridTexture();
const outerGround = new THREE.Mesh(
  new THREE.PlaneGeometry(360, 360),
  new THREE.MeshBasicMaterial({ map: gridTex })
);
outerGround.rotation.x = -Math.PI / 2;
outerGround.position.set(0, -0.45, -145);
scene.add(outerGround);

// ---- Light Arches ----
const arches = [];
const archMatCyan = new THREE.MeshStandardMaterial({
  color: 0x22f3ff,
  emissive: 0x22f3ff,
  emissiveIntensity: 1.4,
});
const archMatMag = new THREE.MeshStandardMaterial({
  color: 0xff2ea6,
  emissive: 0xff2ea6,
  emissiveIntensity: 1.4,
});
for (let i = 0; i < ARCH_COUNT; i++) {
  const g = new THREE.Group();
  const mat = i % 2 === 0 ? archMatCyan : archMatMag;
  const pillarGeo = new THREE.BoxGeometry(0.38, 10, 0.38);
  const topGeo = new THREE.BoxGeometry(ROAD_WIDTH + 2.4, 0.38, 0.38);
  const lp = new THREE.Mesh(pillarGeo, mat);
  lp.position.set(-ROAD_HALF - 1.0, 5, 0);
  const rp = new THREE.Mesh(pillarGeo, mat);
  rp.position.set(ROAD_HALF + 1.0, 5, 0);
  const top = new THREE.Mesh(topGeo, mat);
  top.position.set(0, 10, 0);
  g.add(lp, rp, top);
  g.position.z = -i * ARCH_SPACING - 16;
  scene.add(g);
  arches.push(g);
}

// ---- Flanking Low-Poly Mountains ----
const mountains = [];
const mtnFillMat = new THREE.MeshStandardMaterial({
  color: 0x160a3a,
  roughness: 0.9,
  metalness: 0.1,
  flatShading: true,
});
const mtnWireMat = new THREE.MeshBasicMaterial({
  color: 0xff2ea6,
  wireframe: true,
  transparent: true,
  opacity: 0.42,
});
for (let side of [-1, 1]) {
  for (let i = 0; i < MOUNTAIN_SEGMENTS; i++) {
    const r = 11 + Math.random() * 14;
    const h = 14 + Math.random() * 26;
    const geo = new THREE.ConeGeometry(r, h, 5);
    const group = new THREE.Group();
    group.add(new THREE.Mesh(geo, mtnFillMat));
    group.add(new THREE.Mesh(geo, mtnWireMat));
    group.position.set(side * (ROAD_HALF + 18 + Math.random() * 24), h * 0.4 - 0.5, -i * 28 - 10);
    group.rotation.y = Math.random() * Math.PI;
    scene.add(group);
    mountains.push(group);
  }
}

// ---- Player Hovercraft ----
const player = new THREE.Group();
const bodyMat = new THREE.MeshStandardMaterial({
  color: 0x1a2346,
  metalness: 0.78,
  roughness: 0.24,
});
const accentMat = new THREE.MeshStandardMaterial({
  color: 0x22f3ff,
  emissive: 0x22f3ff,
  emissiveIntensity: 1.8,
  roughness: 0.2,
});
const canopyMat = new THREE.MeshStandardMaterial({
  color: 0x0d0b24,
  metalness: 0.95,
  roughness: 0.1,
  emissive: 0x3b126e,
  emissiveIntensity: 0.5,
});

// Nose / Hull
const hull = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.5, 3.0), bodyMat);
hull.position.y = 0.7;
player.add(hull);

const nose = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.85, 4), bodyMat);
nose.rotation.x = -Math.PI / 2;
nose.rotation.y = Math.PI / 4;
nose.scale.set(1.05, 1, 0.4);
nose.position.set(0, 0.65, -2.2);
player.add(nose);

const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.36, 1.45), canopyMat);
canopy.position.set(0, 1.05, -0.35);
player.add(canopy);

// Swept wings
[-1, 1].forEach((side) => {
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.16, 1.55), bodyMat);
  wing.position.set(side * 1.18, 0.6, 0.45);
  wing.rotation.z = side * -0.18;
  wing.rotation.y = side * -0.25;
  player.add(wing);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, 0.95), accentMat);
  fin.position.set(side * 1.92, 0.78, 0.75);
  player.add(fin);

  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 2.5), accentMat);
  strip.position.set(side * 0.72, 0.96, -0.1);
  player.add(strip);
});

// Twin thrusters
const thrusterFlames = [];
[-0.45, 0.45].forEach((x) => {
  const nozzle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.3, 0.45, 12),
    new THREE.MeshStandardMaterial({ color: 0x0e1022, metalness: 0.9, roughness: 0.25 })
  );
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.set(x, 0.68, 1.62);
  player.add(nozzle);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 1.35, 10),
    new THREE.MeshBasicMaterial({ color: 0x22f3ff, transparent: true, opacity: 0.9 })
  );
  flame.rotation.x = Math.PI / 2;
  flame.position.set(x, 0.68, 2.35);
  player.add(flame);
  thrusterFlames.push(flame);
});

// Ground shadow blob
const shadowBlob = new THREE.Mesh(
  new THREE.CircleGeometry(1.75, 20),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.48 })
);
shadowBlob.rotation.x = -Math.PI / 2;
shadowBlob.position.y = 0.04;
scene.add(shadowBlob);

// Underglow light
const shipLight = new THREE.PointLight(0x22f3ff, 12, 14);
shipLight.position.set(0, 0.4, 0.5);
player.add(shipLight);

// Boost shield aura
const aura = new THREE.Mesh(
  new THREE.SphereGeometry(2.35, 20, 14),
  new THREE.MeshBasicMaterial({
    color: 0xff2ea6,
    transparent: true,
    opacity: 0,
    wireframe: true,
  })
);
aura.position.y = 0.72;
player.add(aura);

scene.add(player);

// ---- Dynamic Entities ----
const obstacles = [];
const pickups = [];
const pads = [];
const particles = [];

const particleGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);

function spawnBurst(pos, color, count = 16, power = 14) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(particleGeo, mat);
    mesh.position.copy(pos);
    const vel = new THREE.Vector3(
      (Math.random() - 0.5) * power * 1.4,
      Math.random() * power * 0.9 + 2,
      (Math.random() - 0.5) * power * 1.1
    );
    scene.add(mesh);
    particles.push({ mesh, vel, life: 0.45 + Math.random() * 0.35, maxLife: 0.7 });
  }
}

const laneX = [-ROAD_WIDTH / 3, 0, ROAD_WIDTH / 3];

function spawnBarrierWave(z) {
  const roll = Math.random();
  const speedScale = Math.min(1, distance / 1800);

  if (roll < 0.24) {
    // Low jumpable laser barrier spanning full road
    const group = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(ROAD_WIDTH - 1.4, 1.1, 0.55),
      new THREE.MeshStandardMaterial({
        color: 0xff5a26,
        emissive: 0xff3b0d,
        emissiveIntensity: 1.9,
        roughness: 0.2,
      })
    );
    beam.position.y = 0.7;
    group.add(beam);
    group.position.set(0, 0, z);
    scene.add(group);
    obstacles.push({
      mesh: group,
      halfW: ROAD_HALF - 0.9,
      height: 1.4,
      halfD: 0.65,
      moving: false,
      low: true,
      passed: false,
    });
    // Place shard arc above it
    for (let lx of [-3.2, 0, 3.2]) {
      spawnShard(lx, 3.1, z);
    }
    return;
  }

  // Tall lane barriers (1 or 2 lanes)
  const blockedCount = Math.random() < 0.45 + speedScale * 0.35 ? 2 : 1;
  const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
  const blocked = lanes.slice(0, blockedCount);
  const open = lanes.slice(blockedCount);

  for (const li of blocked) {
    const moving = blockedCount === 1 && Math.random() < 0.28 + speedScale * 0.25;
    const mat = new THREE.MeshStandardMaterial({
      color: moving ? 0xff2ea6 : 0xff2a55,
      emissive: moving ? 0xff2ea6 : 0xff1144,
      emissiveIntensity: 1.4,
      metalness: 0.5,
      roughness: 0.25,
    });
    const w = 3.6;
    const h = 3.4;
    const group = new THREE.Group();
    const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1.15), mat);
    block.position.y = h / 2;
    group.add(block);
    // Hazard top trim
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.16, 0.22, 1.3),
      new THREE.MeshBasicMaterial({ color: 0xffd24d })
    );
    trim.position.y = h - 0.25;
    group.add(trim);
    group.position.set(laneX[li], 0, z);
    scene.add(group);
    obstacles.push({
      mesh: group,
      halfW: w * 0.5,
      height: h,
      halfD: 0.72,
      moving,
      baseX: laneX[li],
      phase: Math.random() * Math.PI * 2,
      low: false,
      passed: false,
    });
  }

  // Put shards or shield in open lane
  if (open.length > 0) {
    const targetX = laneX[open[0]];
    if (shields < 3 && Math.random() < 0.08) {
      spawnShield(targetX, 1.4, z);
    } else if (Math.random() < 0.22) {
      spawnBoostPad(targetX, z);
    } else {
      for (let s = 0; s < 3; s++) {
        spawnShard(targetX, 1.35, z - s * 4.5);
      }
    }
  }
}

function spawnShard(x, y, z) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x22f3ff,
    emissive: 0x22f3ff,
    emissiveIntensity: 1.8,
    metalness: 0.4,
    roughness: 0.15,
  });
  const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), mat);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  pickups.push({ mesh, type: 'shard', phase: Math.random() * Math.PI * 2 });
}

function spawnShield(x, y, z) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x5eff9a,
    emissive: 0x28ff77,
    emissiveIntensity: 1.7,
    metalness: 0.3,
    roughness: 0.2,
  });
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, 0), mat);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  pickups.push({ mesh, type: 'shield', phase: Math.random() * Math.PI * 2 });
}

function spawnBoostPad(x, z) {
  const group = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 5.2),
    new THREE.MeshBasicMaterial({
      color: 0xffb830,
      transparent: true,
      opacity: 0.72,
    })
  );
  base.rotation.x = -Math.PI / 2;
  base.position.y = 0.05;
  group.add(base);
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 3.8),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.5,
    })
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.y = 0.07;
  group.add(strip);
  group.position.set(x, 0, z);
  scene.add(group);
  pads.push({ mesh: group, used: false });
}

// ---- Game State ----
const sound = new SoundEngine();
let mode = 'title'; // title | playing | paused | gameover
let bestScore = Number(localStorage.getItem(BEST_KEY) || 0);
let score = 0;
let distance = 0;
let speed = BASE_SPEED;
let combo = 1;
let comboTimer = 0;
let shields = 3;
let boostMeter = 40;
let boostTimer = 0;
let invulnTimer = 0;
let shake = 0;
let playerX = 0;
let playerVX = 0;
let playerY = 0;
let playerVY = 0;
let spawnTimer = 0.8;
let toastTimer = 0;
let elapsed = 0;

bestEl.textContent = bestScore.toLocaleString();

const keys = { left: false, right: false, jump: false, boost: false };

function showToast(text, color = '#ffb830') {
  toastEl.textContent = text;
  toastEl.style.color = color;
  toastEl.classList.add('show');
  toastTimer = 0.9;
}

function renderShields() {
  const pips = shieldsEl.querySelectorAll('.pip');
  pips.forEach((pip, i) => pip.classList.toggle('active', i < shields));
}

function clearEntities() {
  for (const o of obstacles) scene.remove(o.mesh);
  for (const p of pickups) scene.remove(p.mesh);
  for (const b of pads) scene.remove(b.mesh);
  for (const pt of particles) scene.remove(pt.mesh);
  obstacles.length = 0;
  pickups.length = 0;
  pads.length = 0;
  particles.length = 0;
}

function startGame() {
  sound.startEngine();
  sound.ensureContext();
  clearEntities();
  score = 0;
  distance = 0;
  speed = BASE_SPEED;
  combo = 1;
  comboTimer = 0;
  shields = 3;
  boostMeter = 50;
  boostTimer = 0;
  invulnTimer = 0;
  shake = 0;
  playerX = 0;
  playerVX = 0;
  playerY = 0;
  playerVY = 0;
  spawnTimer = 0.7;
  mode = 'playing';

  renderShields();
  updateHUD();
  overlay.classList.add('hidden');
  hud.classList.remove('hidden');
  finalStats.classList.add('hidden');
  pauseBtn.textContent = '⏸';

  // Seed opening waves
  spawnShard(0, 1.35, -38);
  spawnShard(0, 1.35, -45);
  spawnShard(0, 1.35, -52);
  spawnBarrierWave(-85);
  spawnBarrierWave(-130);
}

function togglePause() {
  if (mode === 'playing') {
    mode = 'paused';
    pauseBtn.textContent = '▶';
    overlaySub.textContent = 'Run paused. Catch your breath and jump back in.';
    startBtn.textContent = 'RESUME';
    finalStats.classList.add('hidden');
    overlay.classList.remove('hidden');
  } else if (mode === 'paused') {
    mode = 'playing';
    pauseBtn.textContent = '⏸';
    overlay.classList.add('hidden');
  }
}

function gameOver() {
  mode = 'gameover';
  if (Math.floor(score) > bestScore) {
    bestScore = Math.floor(score);
    localStorage.setItem(BEST_KEY, String(bestScore));
  }
  finalScoreEl.textContent = Math.floor(score).toLocaleString();
  finalDistEl.textContent = `${Math.floor(distance)}m`;
  finalBestEl.textContent = bestScore.toLocaleString();
  bestEl.textContent = bestScore.toLocaleString();
  overlaySub.textContent = 'Hull integrity depleted on the Neon Run.';
  startBtn.textContent = 'RUN AGAIN';
  finalStats.classList.remove('hidden');
  overlay.classList.remove('hidden');
}

function activateBoost() {
  if (mode !== 'playing') return;
  if (boostTimer > 0.1 || boostMeter < 30) return;
  boostTimer = 2.0 + (boostMeter / 100) * 1.4;
  boostMeter = 0;
  sound.playBoost();
  showToast('HYPER BOOST!', '#22f3ff');
}

function tryJump() {
  if (mode !== 'playing') return;
  if (playerY <= 0.05) {
    playerVY = JUMP_VELOCITY;
    sound.playJump();
  }
}

function updateHUD() {
  scoreEl.textContent = Math.floor(score).toLocaleString();
  distanceEl.textContent = `${Math.floor(distance)}m`;
  comboEl.textContent = `x${combo}`;
  speedEl.textContent = Math.round(speed * 6.4);
  boostFill.style.width = `${boostTimer > 0 ? Math.min(100, (boostTimer / 3.4) * 100) : boostMeter}%`;
}

// ---- Input ----
window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    e.preventDefault();
    if (mode === 'title' || mode === 'gameover') {
      startGame();
      return;
    }
    tryJump();
  }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    activateBoost();
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (mode === 'playing' || mode === 'paused') togglePause();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
});

function bindTouch(id, downFn, upFn) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    downFn();
  });
  if (upFn) {
    el.addEventListener('pointerup', upFn);
    el.addEventListener('pointercancel', upFn);
    el.addEventListener('pointerleave', upFn);
  }
}
bindTouch('touch-left', () => (keys.left = true), () => (keys.left = false));
bindTouch('touch-right', () => (keys.right = true), () => (keys.right = false));
bindTouch('touch-jump', () => tryJump());
bindTouch('touch-boost', () => activateBoost());

startBtn.addEventListener('click', () => {
  if (mode === 'paused') togglePause();
  else startGame();
});
pauseBtn.addEventListener('click', togglePause);
muteBtn.addEventListener('click', () => {
  const next = !sound.muted;
  sound.setMuted(next);
  muteBtn.textContent = next ? '🔇' : '🔊';
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- Main Loop ----
let lastTime = performance.now();

function step(dt) {
  elapsed += dt;

  const isPlaying = mode === 'playing';
  const boosting = isPlaying && boostTimer > 0;
  const activeSpeed = isPlaying ? speed * (boosting ? 1.48 : 1.0) : 28;

  // Scroll textures & scenery
  if (mode !== 'paused') {
    roadTex.offset.y -= activeSpeed * dt * 0.059;
    gridTex.offset.y -= activeSpeed * dt * 0.1;

    for (const arch of arches) {
      arch.position.z += activeSpeed * dt;
      if (arch.position.z > 16) arch.position.z -= ARCH_COUNT * ARCH_SPACING;
    }

    for (const m of mountains) {
      m.position.z += activeSpeed * dt * 0.65;
      if (m.position.z > 24) m.position.z -= MOUNTAIN_SEGMENTS * 28;
    }
  }

  // Particles update even during pause fade
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life -= dt;
    pt.vel.y -= 20 * dt;
    pt.mesh.position.addScaledVector(pt.vel, dt);
    pt.mesh.rotation.x += dt * 7;
    pt.mesh.rotation.y += dt * 5;
    pt.mesh.material.opacity = Math.max(0, pt.life / pt.maxLife);
    if (pt.life <= 0) {
      scene.remove(pt.mesh);
      particles.splice(i, 1);
    }
  }

  if (mode === 'title' || mode === 'gameover') {
    // Smooth attract mode hover
    const sway = Math.sin(elapsed * 0.9) * 3.2;
    player.position.set(sway, Math.sin(elapsed * 3.2) * 0.18 + 0.15, 0);
    player.rotation.z = -Math.cos(elapsed * 0.9) * 0.16;
    player.rotation.x = 0;
    shadowBlob.position.x = sway;
    camera.position.lerp(new THREE.Vector3(sway * 0.35, 5.2, 11.4), dt * 3);
    camera.lookAt(sway * 0.2, 1.5, -24);
    sound.updateEngine(0.2, false, false);
    return;
  }

  if (mode === 'paused') {
    sound.updateEngine(0, false, false);
    return;
  }

  // ---- Playing update ----
  speed = Math.min(MAX_SPEED, BASE_SPEED + distance * 0.022);
  distance += activeSpeed * dt;
  score += activeSpeed * dt * 0.6 * combo;

  if (boostTimer > 0) {
    boostTimer = Math.max(0, boostTimer - dt);
  } else {
    boostMeter = Math.min(100, boostMeter + dt * 3.2);
  }

  if (comboTimer > 0) {
    comboTimer -= dt;
    if (comboTimer <= 0) combo = 1;
  }

  if (invulnTimer > 0) {
    invulnTimer = Math.max(0, invulnTimer - dt);
    player.visible = Math.floor(invulnTimer * 18) % 2 === 0;
  } else {
    player.visible = true;
  }

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) toastEl.classList.remove('show');
  }

  // Steering physics
  const steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const targetVX = steer * 19.5;
  playerVX += (targetVX - playerVX) * Math.min(1, dt * 13);
  playerX += playerVX * dt;
  if (playerX < -PLAYER_LIMIT_X) {
    playerX = -PLAYER_LIMIT_X;
    playerVX = Math.max(0, playerVX);
  } else if (playerX > PLAYER_LIMIT_X) {
    playerX = PLAYER_LIMIT_X;
    playerVX = Math.min(0, playerVX);
  }

  // Vertical jump physics
  if (playerY > 0 || playerVY > 0) {
    playerVY -= GRAVITY * dt;
    playerY += playerVY * dt;
    if (playerY <= 0) {
      playerY = 0;
      playerVY = 0;
    }
  }

  const hoverBob = playerY === 0 ? Math.sin(elapsed * 9) * 0.1 + 0.1 : 0;
  player.position.set(playerX, playerY + hoverBob, 0);
  player.rotation.z += (-playerVX * 0.022 - player.rotation.z) * Math.min(1, dt * 12);
  player.rotation.x += ((playerVY * 0.015) - player.rotation.x) * Math.min(1, dt * 10);
  player.rotation.y += (-playerVX * 0.008 - player.rotation.y) * Math.min(1, dt * 10);

  shadowBlob.position.x = playerX;
  const sScale = Math.max(0.45, 1 - playerY * 0.11);
  shadowBlob.scale.set(sScale, sScale, 1);

  // Thrusters + boost aura
  const fScale = 0.85 + (boosting ? 1.0 : (speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED) * 0.45) + Math.random() * 0.25;
  for (const fl of thrusterFlames) {
    fl.scale.set(1, fScale, 1);
    fl.material.color.setHex(boosting ? 0xff2ea6 : 0x22f3ff);
  }
  aura.material.opacity = boosting ? 0.26 + Math.sin(elapsed * 22) * 0.08 : 0;
  aura.rotation.y += dt * 4;
  shipLight.color.setHex(boosting ? 0xff2ea6 : 0x22f3ff);

  // Spawn waves
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnBarrierWave(-168);
    const interval = Math.max(0.68, 1.48 - (speed - BASE_SPEED) / 88);
    spawnTimer = interval;
  }

  // Update & collide obstacles
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    o.mesh.position.z += activeSpeed * dt;
    if (o.moving) {
      o.mesh.position.x = Math.sin(elapsed * 2.2 + o.phase) * (ROAD_HALF - 2.3);
    }

    const dx = Math.abs(o.mesh.position.x - playerX);
    const dz = Math.abs(o.mesh.position.z);
    if (dz < o.halfD + 1.0 && dx < o.halfW + 0.82 && playerY < o.height - 0.15) {
      if (boosting) {
        // Shatter obstacle for bonus points!
        spawnBurst(new THREE.Vector3(o.mesh.position.x, 1.6, o.mesh.position.z), 0xff2ea6, 22, 18);
        scene.remove(o.mesh);
        obstacles.splice(i, 1);
        score += 250 * combo;
        shake = 0.45;
        sound.playCrash(false);
        showToast('SHATTERED +250', '#ff2ea6');
        continue;
      } else if (invulnTimer <= 0) {
        shields -= 1;
        combo = 1;
        invulnTimer = 1.6;
        shake = 0.85;
        renderShields();
        sound.playCrash(true);
        spawnBurst(new THREE.Vector3(playerX, 1.0, 0), 0xff5a26, 26, 16);
        scene.remove(o.mesh);
        obstacles.splice(i, 1);
        if (shields <= 0) {
          gameOver();
          return;
        }
        showToast('SHIELD HIT!', '#ff5a26');
        continue;
      }
    }

    if (!o.passed && o.mesh.position.z > 2.2) {
      o.passed = true;
      score += 40 * combo;
    }

    if (o.mesh.position.z > 20) {
      scene.remove(o.mesh);
      obstacles.splice(i, 1);
    }
  }

  // Update & collect pickups
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.mesh.position.z += activeSpeed * dt;
    p.mesh.rotation.y += dt * 3.2;
    p.mesh.rotation.x += dt * 1.6;

    const dx = Math.abs(p.mesh.position.x - playerX);
    const dy = Math.abs(p.mesh.position.y - (playerY + 0.85));
    const dz = Math.abs(p.mesh.position.z);
    if (dx < 1.85 && dy < 1.65 && dz < 1.9) {
      if (p.type === 'shard') {
        combo = Math.min(12, combo + 1);
        comboTimer = 4.2;
        score += 100 * combo;
        boostMeter = Math.min(100, boostMeter + 12);
        sound.playShard(combo - 1);
        spawnBurst(p.mesh.position, 0x22f3ff, 12, 10);
        comboChip.classList.add('pop');
        setTimeout(() => comboChip.classList.remove('pop'), 110);
      } else {
        shields = Math.min(3, shields + 1);
        renderShields();
        sound.playShieldPickup();
        spawnBurst(p.mesh.position, 0x5eff9a, 18, 12);
        showToast('SHIELD RESTORED', '#5eff9a');
      }
      scene.remove(p.mesh);
      pickups.splice(i, 1);
      continue;
    }

    if (p.mesh.position.z > 16) {
      scene.remove(p.mesh);
      pickups.splice(i, 1);
    }
  }

  // Boost pads
  for (let i = pads.length - 1; i >= 0; i--) {
    const b = pads[i];
    b.mesh.position.z += activeSpeed * dt;
    if (!b.used && Math.abs(b.mesh.position.z) < 2.2 && Math.abs(b.mesh.position.x - playerX) < 2.1 && playerY < 0.7) {
      b.used = true;
      boostMeter = Math.min(100, boostMeter + 38);
      score += 150 * combo;
      shake = 0.25;
      sound.playBoost();
      showToast('BOOST CHARGE +', '#ffb830');
    }
    if (b.mesh.position.z > 18) {
      scene.remove(b.mesh);
      pads.splice(i, 1);
    }
  }

  // Camera follow + FOV warp + shake
  const targetFov = boosting ? 86 : 68 + ((speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED)) * 10;
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
  camera.updateProjectionMatrix();

  shake = Math.max(0, shake - dt * 2.4);
  const sx = (Math.random() - 0.5) * shake;
  const sy = (Math.random() - 0.5) * shake;
  camera.position.lerp(new THREE.Vector3(playerX * 0.52, 5.0 + playerY * 0.45, boosting ? 9.8 : 11.2), Math.min(1, dt * 8));
  camera.position.x += sx;
  camera.position.y += sy;
  camera.lookAt(playerX * 0.35, 1.55 + playerY * 0.2, -26);

  sound.updateEngine((speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED), boosting, true);
  updateHUD();
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  step(dt);
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
