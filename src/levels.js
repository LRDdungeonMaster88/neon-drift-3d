// 00 TUTORIAL + 5 brutal handcrafted desert/industrial sectors + Endless Proving Run

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildSectorEvents(def) {
  const rng = seededRandom(def.seed);
  const events = [];
  const laneX = [-5.2, 0, 5.2];

  for (let d = 95; d < def.length - 65; d += def.step) {
    const t = d / def.length;
    const roll = rng();

    if (roll < def.rampChance) {
      const lx = laneX[Math.floor(rng() * 3)];
      events.push({ z: d, type: 'ramp', x: lx });
      events.push({ z: d + 11, type: 'cell', x: lx, y: 3.1 });
      events.push({ z: d + 19, type: 'low', x: 0, w: 15.2 });
      continue;
    }

    if (def.hasSpinner && roll < def.rampChance + 0.18 + t * 0.08) {
      events.push({ z: d, type: 'spinner', x: 0, speed: (2.2 + def.speedBias * 0.45 + t * 1.3) * (rng() < 0.5 ? 1 : -1) });
      events.push({ z: d, type: 'cell', x: laneX[Math.floor(rng() * 3)], y: 1.3 });
      continue;
    }

    if (def.hasSweeper && roll < def.rampChance + 0.36 + t * 0.12) {
      events.push({ z: d, type: 'sweeper', x: 0, speed: 2.3 + def.speedBias * 0.55 + t * 1.1, phase: rng() * Math.PI * 2, w: 5.0 + rng() * 1.8 });
      // Pair sweepers with a side block on harder sectors!
      if (def.speedBias >= 1.5 && rng() < 0.45) {
        events.push({ z: d + 13, type: 'low', x: 0, w: 15.2 });
      }
      continue;
    }

    if (roll < 0.52) {
      events.push({ z: d, type: 'low', x: 0, w: 15.2 });
      if (rng() < 0.6) {
        events.push({ z: d + 2, type: 'cell', x: laneX[Math.floor(rng() * 3)], y: 3.2 });
      }
      continue;
    }

    // Tight concrete double-block walls!
    const blockCount = rng() < def.doubleChance + t * 0.18 ? 2 : 1;
    const order = [0, 1, 2].sort(() => rng() - 0.5);
    for (let i = 0; i < blockCount; i++) {
      events.push({
        z: d,
        type: def.hasPiston && rng() < 0.45 ? 'piston' : 'block',
        x: laneX[order[i]],
        w: 4.35,
        phase: rng() * Math.PI * 2,
      });
    }
    const openX = laneX[order[blockCount]];
    if (rng() < 0.72) {
      events.push({ z: d, type: 'cell', x: openX, y: 1.2 });
      events.push({ z: d + 6, type: 'cell', x: openX, y: 1.2 });
    }
    if (rng() < 0.16) {
      events.push({ z: d + 10, type: 'pad', x: openX });
    }
  }
  return events;
}

export const TUTORIAL_SECTOR = {
  id: '00',
  name: 'TUTORIAL',
  subtitle: 'Learn steer, hop, ramp, air-brake & Overdrive smash',
  length: 760,
  baseSpeed: 42,
  maxSpeed: 50,
  isTutorial: true,
  goldScore: 4000,
  skyTop: 0x365878,
  skyHorizon: 0xf4b276,
  fogColor: 0xd49668,
  rockColor: 0x9c553b,
  prompts: [
    { z: 10, title: 'STEER · [A] / [D]', sub: 'Dodge around the concrete barrier ahead.' },
    { z: 115, title: 'HOP · [SPACE]', sub: 'Jump cleanly over the yellow hazard rail.' },
    { z: 220, title: 'LAUNCH RAMP', sub: 'Line up with the ramp to fly over the rail and grab the cell.' },
    { z: 330, title: 'NEAR MISS = HEAT', sub: 'Skim close past barriers to multiply score and charge Overdrive.' },
    { z: 440, title: 'AIR-BRAKE · HOLD [S]', sub: 'Slow down briefly to time the moving blast gate.' },
    { z: 540, title: 'OVERDRIVE · [SHIFT]', sub: 'Hit the pad, press [SHIFT], and smash straight through the wall!' },
  ],
  events: [
    // Lesson 1: Steer
    { z: 95, type: 'block', x: 0, w: 4.4 },
    { z: 95, type: 'cell', x: 5.2, y: 1.2 },
    // Lesson 2: Hop
    { z: 200, type: 'low', x: 0, w: 15.2 },
    { z: 200, type: 'cell', x: 0, y: 3.1 },
    // Lesson 3: Ramp
    { z: 300, type: 'ramp', x: 0 },
    { z: 312, type: 'cell', x: 0, y: 3.2 },
    { z: 322, type: 'low', x: 0, w: 15.2 },
    // Lesson 4: Near miss
    { z: 415, type: 'block', x: -5.2, w: 4.4 },
    { z: 415, type: 'block', x: 5.2, w: 4.4 },
    { z: 415, type: 'cell', x: 0, y: 1.2 },
    // Lesson 5: Air-brake + Moving sweeper
    { z: 515, type: 'sweeper', x: 0, speed: 1.9, phase: 0, w: 5.2 },
    // Lesson 6: Boost pad + Overdrive smash
    { z: 595, type: 'pad', x: 0 },
    { z: 655, type: 'block', x: -5.2, w: 4.4 },
    { z: 655, type: 'block', x: 0, w: 4.4 },
    { z: 655, type: 'block', x: 5.2, w: 4.4 },
  ],
};

const SECTOR_DEFS = [
  {
    id: '01',
    name: 'SALT FLATS',
    subtitle: 'Fast opener · sweepers & tight double chicanes',
    length: 1650,
    baseSpeed: 68,
    maxSpeed: 102,
    step: 38,
    seed: 101,
    doubleChance: 0.65,
    rampChance: 0.12,
    hasSweeper: true,
    hasSpinner: false,
    hasPiston: false,
    speedBias: 0.6,
    goldScore: 22000,
    skyTop: 0x3b4d6b,
    skyHorizon: 0xf4a261,
    fogColor: 0xd98a5f,
    rockColor: 0x9c4a32,
  },
  {
    id: '02',
    name: 'RED CANYON',
    subtitle: 'Rotating blade bars · relentless speed & gaps',
    length: 2000,
    baseSpeed: 74,
    maxSpeed: 112,
    step: 35,
    seed: 202,
    doubleChance: 0.72,
    rampChance: 0.11,
    hasSweeper: true,
    hasSpinner: true,
    hasPiston: false,
    speedBias: 1.3,
    goldScore: 30000,
    skyTop: 0x2f2d47,
    skyHorizon: 0xe76f51,
    fogColor: 0xc96444,
    rockColor: 0x7d3626,
  },
  {
    id: '03',
    name: 'TURBINE TRENCH',
    subtitle: 'Slamming pistons · brutal spin gates',
    length: 2300,
    baseSpeed: 79,
    maxSpeed: 120,
    step: 32,
    seed: 303,
    doubleChance: 0.78,
    rampChance: 0.11,
    hasSweeper: true,
    hasSpinner: true,
    hasPiston: true,
    speedBias: 1.9,
    goldScore: 40000,
    skyTop: 0x1d2633,
    skyHorizon: 0xd48b48,
    fogColor: 0x945d36,
    rockColor: 0x5c3c2e,
  },
  {
    id: '04',
    name: 'SLAG FOUNDRY',
    subtitle: 'Two-hit death · dense industrial gauntlet',
    length: 2600,
    baseSpeed: 84,
    maxSpeed: 128,
    step: 30,
    seed: 404,
    doubleChance: 0.84,
    rampChance: 0.1,
    hasSweeper: true,
    hasSpinner: true,
    hasPiston: true,
    speedBias: 2.5,
    goldScore: 52000,
    skyTop: 0x1c1718,
    skyHorizon: 0xc84b24,
    fogColor: 0x6e2d1e,
    rockColor: 0x3b2622,
  },
  {
    id: '05',
    name: 'CORE RUN',
    subtitle: 'Hyper-velocity nightmare · razor thin margins',
    length: 3000,
    baseSpeed: 90,
    maxSpeed: 138,
    step: 27,
    seed: 505,
    doubleChance: 0.88,
    rampChance: 0.1,
    hasSweeper: true,
    hasSpinner: true,
    hasPiston: true,
    speedBias: 3.1,
    goldScore: 68000,
    skyTop: 0x120e10,
    skyHorizon: 0xe63919,
    fogColor: 0x541d15,
    rockColor: 0x2b1918,
  },
];

export const SECTORS = SECTOR_DEFS.map((d) => ({
  ...d,
  events: buildSectorEvents(d),
}));

export const ENDLESS_SECTOR = {
  id: '∞',
  name: 'PROVING LOOP',
  subtitle: 'Endless nightmare run · escalating speed',
  length: Infinity,
  baseSpeed: 74,
  maxSpeed: 144,
  skyTop: 0x242636,
  skyHorizon: 0xe87a42,
  fogColor: 0x9e5332,
  rockColor: 0x693424,
  events: [],
};
