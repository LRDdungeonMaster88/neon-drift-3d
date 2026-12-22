// 5 handcrafted desert/industrial sprint sectors + Endless Proving Run
// Obstacle types: 'block' (lane concrete barrier), 'low' (jumpable steel rail),
//                 'sweeper' (moving blast door), 'piston' (tall slamming pillar),
//                 'spinner' (horizontal rotating turbine bar), 'ramp' (boost launch ramp)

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
  const laneX = [-5.1, 0, 5.1];

  for (let d = 95; d < def.length - 70; d += def.step) {
    const t = d / def.length;
    const roll = rng();

    if (roll < def.rampChance) {
      const lx = laneX[Math.floor(rng() * 3)];
      events.push({ z: d, type: 'ramp', x: lx });
      events.push({ z: d + 12, type: 'cell', x: lx, y: 3.1 });
      events.push({ z: d + 20, type: 'low', x: 0, w: 14.5 });
      continue;
    }

    if (def.hasSpinner && roll < def.rampChance + 0.14) {
      events.push({ z: d, type: 'spinner', x: 0, speed: (1.4 + t * 1.1) * (rng() < 0.5 ? 1 : -1) });
      events.push({ z: d, type: 'cell', x: laneX[Math.floor(rng() * 3)], y: 1.3 });
      continue;
    }

    if (def.hasSweeper && roll < def.rampChance + 0.28 + t * 0.12) {
      events.push({ z: d, type: 'sweeper', x: 0, speed: 1.7 + def.speedBias * 0.4 + t * 0.8, phase: rng() * Math.PI * 2, w: 4.4 + rng() * 1.4 });
      continue;
    }

    if (roll < 0.46) {
      events.push({ z: d, type: 'low', x: 0, w: 14.8 });
      if (rng() < 0.55) {
        events.push({ z: d + 2, type: 'cell', x: laneX[Math.floor(rng() * 3)], y: 3.2 });
      }
      continue;
    }

    // Concrete block formation (1 or 2 lanes, harder sectors force tighter double blocks)
    const blockCount = rng() < def.doubleChance + t * 0.18 ? 2 : 1;
    const order = [0, 1, 2].sort(() => rng() - 0.5);
    for (let i = 0; i < blockCount; i++) {
      events.push({
        z: d,
        type: def.hasPiston && rng() < 0.35 ? 'piston' : 'block',
        x: laneX[order[i]],
        w: 3.9,
        phase: rng() * Math.PI * 2,
      });
    }
    // Cell in open lane
    const openX = laneX[order[blockCount]];
    if (rng() < 0.72) {
      events.push({ z: d, type: 'cell', x: openX, y: 1.2 });
      events.push({ z: d + 7, type: 'cell', x: openX, y: 1.2 });
    }
    if (rng() < 0.22) {
      events.push({ z: d + 12, type: 'pad', x: openX });
    }
  }
  return events;
}

const SECTOR_DEFS = [
  {
    id: '01',
    name: 'SALT FLATS',
    subtitle: 'Wide solar deck · intro chicanes & low rails',
    length: 1400,
    baseSpeed: 54,
    maxSpeed: 84,
    step: 56,
    seed: 101,
    doubleChance: 0.42,
    rampChance: 0.14,
    hasSweeper: false,
    hasSpinner: false,
    hasPiston: false,
    speedBias: 0,
    goldScore: 14000,
    skyTop: 0x3b4d6b,
    skyHorizon: 0xf4a261,
    fogColor: 0xd98a5f,
    rockColor: 0x9c4a32,
  },
  {
    id: '02',
    name: 'RED CANYON',
    subtitle: 'Moving blast gates · tighter double barricades',
    length: 1800,
    baseSpeed: 60,
    maxSpeed: 94,
    step: 48,
    seed: 202,
    doubleChance: 0.56,
    rampChance: 0.14,
    hasSweeper: true,
    hasSpinner: false,
    hasPiston: false,
    speedBias: 1,
    goldScore: 22000,
    skyTop: 0x2f2d47,
    skyHorizon: 0xe76f51,
    fogColor: 0xc96444,
    rockColor: 0x7d3626,
  },
  {
    id: '03',
    name: 'TURBINE TRENCH',
    subtitle: 'Rotating blade bars · aerial shortcut ramps',
    length: 2100,
    baseSpeed: 64,
    maxSpeed: 102,
    step: 45,
    seed: 303,
    doubleChance: 0.62,
    rampChance: 0.16,
    hasSweeper: true,
    hasSpinner: true,
    hasPiston: false,
    speedBias: 1.5,
    goldScore: 30000,
    skyTop: 0x1d2633,
    skyHorizon: 0xd48b48,
    fogColor: 0x945d36,
    rockColor: 0x5c3c2e,
  },
  {
    id: '04',
    name: 'SLAG FOUNDRY',
    subtitle: 'Slamming pistons · industrial dusk hazard run',
    length: 2400,
    baseSpeed: 68,
    maxSpeed: 108,
    step: 42,
    seed: 404,
    doubleChance: 0.72,
    rampChance: 0.13,
    hasSweeper: true,
    hasSpinner: true,
    hasPiston: true,
    speedBias: 2,
    goldScore: 38000,
    skyTop: 0x1c1718,
    skyHorizon: 0xc84b24,
    fogColor: 0x6e2d1e,
    rockColor: 0x3b2622,
  },
  {
    id: '05',
    name: 'CORE RUN',
    subtitle: 'Final gauntlet · brutal velocity & every hazard',
    length: 2800,
    baseSpeed: 74,
    maxSpeed: 118,
    step: 39,
    seed: 505,
    doubleChance: 0.8,
    rampChance: 0.15,
    hasSweeper: true,
    hasSpinner: true,
    hasPiston: true,
    speedBias: 2.6,
    goldScore: 48000,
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
  subtitle: 'Endless hardcore run · escalating speed',
  length: Infinity,
  baseSpeed: 62,
  maxSpeed: 124,
  skyTop: 0x242636,
  skyHorizon: 0xe87a42,
  fogColor: 0x9e5332,
  rockColor: 0x693424,
  events: [],
};
