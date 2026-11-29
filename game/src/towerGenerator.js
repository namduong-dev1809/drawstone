// Builds DRAWSTONE's one world: a seeded, hollow stone tower about 120 blocks tall. It is generated
// layer by layer around a slow helix: a shell that tapers as it rises, a spiral ledge you climb,
// a slate landing and altar every 15 blocks, vertical light shafts through the landings, arches
// broken open in the shell, and veins of glowing rune ore wandering the inner wall. Same seed, same
// tower, every time.
import { AIR, ALTAR, DARK_STONE, MOSS_STONE, RUNE_ORE, STONE } from './voxelWorld.js';

export const TOWER_HEIGHT = 120;
export const FLOOR_STEP = 15;
/** The landings that carry an altar. The base (floor 0) has none: the climb starts at floor 1. */
export const ALTAR_FLOORS = [];
for (let floorY = FLOOR_STEP; floorY <= TOWER_HEIGHT; floorY += FLOOR_STEP) ALTAR_FLOORS.push(floorY);
const TAU = Math.PI * 2;
const HELIX_TURNS = 7.4;
const SHELL_THICKNESS = 2.4;
const LEDGE_WIDTH = 1.9;

/** A small seeded generator, so a seed always draws the same tower. */
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrapAngle(angle) {
  let a = angle % TAU;
  if (a < 0) a += TAU;
  return a;
}

export function generateTower(world, seed) {
  world.clear();
  const random = mulberry32(seed);
  const helixRate = (HELIX_TURNS * TAU) / TOWER_HEIGHT;

  // The tower is narrow at the summit and swells a little in the middle.
  const radiusAt = (y) => {
    const t = y / TOWER_HEIGHT;
    return 12 - 3.4 * t + Math.sin(y * 0.085 + 1.3) * 0.75;
  };
  const innerAt = (y) => radiusAt(y) - SHELL_THICKNESS;

  // The slab island the tower is raised on, wider than the shell so its edge is a fall.
  for (let x = -15; x <= 15; x += 1) {
    for (let z = -15; z <= 15; z += 1) {
      const d = Math.hypot(x + 0.5, z + 0.5);
      if (d <= 15) world.set(x, 0, z, d < 13 ? STONE : DARK_STONE);
    }
  }

  // The shell: a ring two blocks thick, with moss spattered at the damp base.
  for (let y = 1; y <= TOWER_HEIGHT; y += 1) {
    const outer = radiusAt(y);
    const inner = outer - SHELL_THICKNESS;
    const limit = Math.ceil(outer) + 1;
    for (let x = -limit; x <= limit; x += 1) {
      for (let z = -limit; z <= limit; z += 1) {
        const d = Math.hypot(x + 0.5, z + 0.5);
        if (d > outer || d < inner) continue;
        const mossy = y < 48 && d > outer - 0.8 && random() < 0.12;
        world.set(x, y, z, mossy ? MOSS_STONE : STONE);
      }
    }
  }

  // A slate landing every 15 blocks, and the disk that closes the top of the tower.
  for (let floorY = FLOOR_STEP; floorY <= TOWER_HEIGHT; floorY += FLOOR_STEP) {
    const r = innerAt(floorY) + 0.2;
    const limit = Math.ceil(r) + 1;
    for (let x = -limit; x <= limit; x += 1) {
      for (let z = -limit; z <= limit; z += 1) {
        if (Math.hypot(x + 0.5, z + 0.5) <= r) world.set(x, floorY, z, DARK_STONE);
      }
    }
  }

  // Two vertical shafts punched through every landing: a long way down, and a way for the light in.
  const shafts = [
    { x: 3, z: 1 },
    { x: -5, z: 1 },
  ];
  for (const shaft of shafts) {
    for (let y = 1; y <= TOWER_HEIGHT; y += 1) {
      for (let dx = 0; dx <= 1; dx += 1) {
        for (let dz = 0; dz <= 1; dz += 1) world.set(shaft.x + dx, y, shaft.z + dz, AIR);
      }
    }
  }

  /** Cells of the spiral ledge at height y: a band of the inner wall between two angles. */
  const ledgeCells = (y, from, to) => {
    const outer = radiusAt(y) - SHELL_THICKNESS - 0.35;
    const inner = outer - LEDGE_WIDTH;
    const start = wrapAngle(y * helixRate + from);
    const width = to;
    const limit = Math.ceil(outer) + 1;
    const cells = [];
    for (let x = -limit; x <= limit; x += 1) {
      for (let z = -limit; z <= limit; z += 1) {
        const d = Math.hypot(x + 0.5, z + 0.5);
        if (d > outer || d < inner) continue;
        const angle = wrapAngle(Math.atan2(z + 0.5, x + 0.5));
        const offset = wrapAngle(angle - start);
        if (offset <= width) cells.push([x, z]);
      }
    }
    return cells;
  };

  // Levels whose tread crumbles along its inner edge: the walkway narrows to the wall lane,
  // which looks broken from below but still carries the climb.
  const erodedLevels = new Set();
  for (let i = 0; i < 9; i += 1) erodedLevels.add(12 + Math.floor(random() * 100));

  // Clear headroom above the whole helix first, so the stair is not walled in and its cut shows
  // through the landings; the treads themselves are laid afterwards.
  for (let y = 1; y < TOWER_HEIGHT; y += 1) {
    for (const [x, z] of ledgeCells(y, 0, helixRate)) {
      for (let lift = 1; lift <= 4; lift += 1) world.set(x, y + lift, z, AIR);
    }
  }

  for (let y = 1; y < TOWER_HEIGHT; y += 1) {
    const lane = radiusAt(y) - SHELL_THICKNESS - 0.35 - LEDGE_WIDTH;
    for (const [x, z] of ledgeCells(y, 0, helixRate)) {
      const mossy = random() < 0.08;
      world.set(x, y, z, mossy ? MOSS_STONE : STONE);
      if (erodedLevels.has(y) && Math.hypot(x + 0.5, z + 0.5) < lane + 0.9) {
        world.set(x, y, z, AIR);
      }
    }
  }

  // Broken arches: round-topped openings carved clean through the shell.
  const archHeights = [23, 44, 68, 92, 112];
  for (const archY of archHeights) {
    const archAngle = random() * TAU;
    const outer = radiusAt(archY);
    const inner = outer - SHELL_THICKNESS;
    const limit = Math.ceil(outer) + 1;
    for (let dy = 0; dy <= 6; dy += 1) {
      const halfWidth = dy < 4 ? 1.7 : dy === 4 ? 1.25 : dy === 5 ? 0.7 : 0.25;
      const halfAngle = halfWidth / Math.max(1, outer - 1);
      const y = archY + dy;
      for (let x = -limit; x <= limit; x += 1) {
        for (let z = -limit; z <= limit; z += 1) {
          const d = Math.hypot(x + 0.5, z + 0.5);
          if (d < inner - 0.6 || d > outer + 0.2) continue;
          const angle = Math.atan2(z + 0.5, x + 0.5);
          let difference = Math.abs(wrapAngle(angle - archAngle));
          if (difference > Math.PI) difference = TAU - difference;
          if (difference <= halfAngle) world.set(x, y, z, AIR);
        }
      }
    }
  }

  // Rune-ore veins: a wandering line of glowing stone set into the inner wall.
  const veins = [];
  for (let vein = 0; vein < 30; vein += 1) {
    let y = 8 + Math.floor(random() * (TOWER_HEIGHT - 18));
    let angle = random() * TAU;
    const length = 3 + Math.floor(random() * 7);
    let first = null;
    for (let step = 0; step < length; step += 1) {
      const reach = radiusAt(y) - SHELL_THICKNESS + 0.45;
      const x = Math.floor(Math.cos(angle) * reach);
      const z = Math.floor(Math.sin(angle) * reach);
      if (world.isSolid(x, y, z)) {
        world.set(x, y, z, RUNE_ORE);
        if (!first) first = { x, y, z };
      }
      // Some veins push a block or two into the open air, so they can be reached and mined.
      if (random() < 0.4 && !world.isSolid(x, y + 1, z)) {
        world.set(x, y + 1, z, RUNE_ORE);
        if (!first) first = { x, y: y + 1, z };
      }
      angle += (random() - 0.5) * 0.42;
      y += random() < 0.7 ? 1 : 0;
    }
    if (first) veins.push(first);
  }

  // A handful of the veins spread up the tower get a real light of their own, so the ore is a
  // source in the dark rather than only a bright texture.
  veins.sort((a, b) => a.y - b.y);
  const runeLights = [];
  const stride = Math.max(1, Math.floor(veins.length / 6));
  for (let i = 0; i < veins.length && runeLights.length < 6; i += stride) runeLights.push(veins[i]);

  // A few loose rune shards lying on the stair, each a small reward on the climb.
  for (let shard = 0; shard < 12; shard += 1) {
    const y = 6 + Math.floor(random() * (TOWER_HEIGHT - 12));
    const cells = ledgeCells(y, 0, helixRate);
    if (cells.length === 0) continue;
    const [x, z] = cells[Math.floor(random() * cells.length)];
    if (world.isSolid(x, y, z)) world.set(x, y, z, RUNE_ORE);
  }

  // An altar on every 15th landing above the base: a slate plinth, a short pillar and a rune on
  // top, the only fixed light inside the tower. Floor 0 stays clear so the climb begins on the
  // spiral rather than at a card choice.
  for (let floorY = FLOOR_STEP; floorY <= TOWER_HEIGHT; floorY += FLOOR_STEP) {
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dz = -1; dz <= 1; dz += 1) world.set(dx, floorY + 1, dz, ALTAR);
    }
    world.set(0, floorY + 2, 0, ALTAR);
    world.set(0, floorY + 3, 0, ALTAR);
    world.set(0, floorY + 4, 0, RUNE_ORE);
  }

  // Crenellations around the summit, so the top reads as a place reached from far away.
  for (let x = -14; x <= 14; x += 1) {
    for (let z = -14; z <= 14; z += 1) {
      const d = Math.hypot(x + 0.5, z + 0.5);
      const outer = radiusAt(TOWER_HEIGHT);
      if (d <= outer && d >= outer - SHELL_THICKNESS && (x + z) % 2 === 0) {
        world.set(x, TOWER_HEIGHT + 1, z, random() < 0.25 ? MOSS_STONE : STONE);
      }
    }
  }

  const spawn = findSpawn(world, radiusAt, helixRate);
  return {
    spawn: { x: spawn.x, y: 2.02, z: spawn.z },
    spawnYaw: spawn.yaw,
    summitY: TOWER_HEIGHT + 1,
    height: TOWER_HEIGHT,
    runeLights,
  };
}

/**
 * The first tread of the spiral, and the direction up it. The player starts standing on the
 * helix and facing along it, so the way up is the way the camera already points. A few spots
 * inside the first tread are tried in case one is crowded by a moss or ore block.
 */
function findSpawn(world, radiusAt, helixRate) {
  const y = 1;
  const outer = radiusAt(y) - SHELL_THICKNESS - 0.35;
  const start = wrapAngle(y * helixRate);
  for (let step = 0; step < 3; step += 1) {
    const angle = wrapAngle(start + helixRate * (0.25 + step * 0.25));
    for (let across = 0; across < 3; across += 1) {
      const radius = outer - LEDGE_WIDTH * (0.3 + across * 0.2);
      const x = Math.floor(Math.cos(angle) * radius) + 0.5;
      const z = Math.floor(Math.sin(angle) * radius) + 0.5;
      const bx = Math.floor(x);
      const bz = Math.floor(z);
      if (!world.isSolid(bx, y, bz)) continue;
      if (world.isSolid(bx, y + 1, bz) || world.isSolid(bx, y + 2, bz)) continue;
      const yaw = Math.atan2(Math.sin(angle), -Math.cos(angle));
      return { x, z, yaw };
    }
  }
  return { x: 7.5, z: 4.5, yaw: 2.56 };
}
