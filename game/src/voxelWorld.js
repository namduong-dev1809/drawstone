// The block grid of DRAWSTONE: a sparse map of cells, few enough to store one by one, with the
// reads and writes the tower, the mesher and the player share. Plain data only, no three.js: it
// is the one place that knows how a cell is addressed and what a block kind is.

export const AIR = 0;
export const STONE = 1;
export const DARK_STONE = 2;
export const MOSS_STONE = 3;
export const RUNE_ORE = 4;
export const ALTAR = 5;
// Blocks only a card can call into the tower; each carries its card's colour.
export const BEAM = 6;
export const SPRING = 7;
export const GRIP = 8;
export const BLAST = 9;
export const ANCHOR = 10;

/** Every block kind: its name, whether it stops the player, and whether it glows in the dark. */
export const BLOCKS = [
  { id: AIR, name: 'Air', solid: false, glow: false },
  { id: STONE, name: 'Tower Stone', solid: true, glow: false },
  { id: DARK_STONE, name: 'Floor Slate', solid: true, glow: false },
  { id: MOSS_STONE, name: 'Moss Stone', solid: true, glow: false },
  { id: RUNE_ORE, name: 'Rune Ore', solid: true, glow: true },
  { id: ALTAR, name: 'Altar Stone', solid: true, glow: true },
  { id: BEAM, name: 'Beam Plank', solid: true, glow: true },
  { id: SPRING, name: 'Spring Pad', solid: true, glow: true },
  { id: GRIP, name: 'Grip Hold', solid: true, glow: true },
  { id: BLAST, name: 'Blast Charge', solid: true, glow: true },
  { id: ANCHOR, name: 'Anchor Crystal', solid: true, glow: true },
];

const GLOWING = new Set([RUNE_ORE, ALTAR, BEAM, SPRING, GRIP, BLAST, ANCHOR]);

export function isSolid(id) {
  return id !== AIR;
}

export function isGlowing(id) {
  return GLOWING.has(id);
}

const ORIGIN = 512;
const SPAN = 1024;
const MAX_Y = 255;

/** A cell's address: x and z in [-512, 511], y in [0, 255], packed into one integer key. */
function cellKey(x, y, z) {
  return ((x + ORIGIN) * SPAN + (z + ORIGIN)) * (MAX_Y + 1) + y;
}

function chunkKeyOf(cx, cy, cz) {
  return `${cx},${cy},${cz}`;
}

export class VoxelWorld {
  constructor() {
    this.cells = new Map();
    this.chunks = new Set();
  }

  clear() {
    this.cells.clear();
    this.chunks.clear();
  }

  get(x, y, z) {
    return this.cells.get(cellKey(x, y, z)) ?? AIR;
  }

  isSolid(x, y, z) {
    return this.get(x, y, z) !== AIR;
  }

  /** Set one cell, ignoring positions the tower can never occupy. Air erases. */
  set(x, y, z, id) {
    x = Math.round(x);
    y = Math.round(y);
    z = Math.round(z);
    if (y < 0 || y > MAX_Y || x < -ORIGIN || x >= ORIGIN || z < -ORIGIN || z >= ORIGIN) return;
    const key = cellKey(x, y, z);
    if (id === AIR) {
      this.cells.delete(key);
      return;
    }
    if (this.cells.get(key) === id) return;
    this.cells.set(key, id);
    this.chunks.add(chunkKeyOf(Math.floor(x / 16), Math.floor(y / 16), Math.floor(z / 16)));
  }

  /** Erase one cell; returns the block that stood there. */
  mine(x, y, z) {
    const id = this.get(x, y, z);
    if (id === AIR) return AIR;
    this.set(x, y, z, AIR);
    return id;
  }

  /** The chunk addresses that hold at least one block; the mesher walks these. */
  occupiedChunks() {
    return this.chunks;
  }
}

/**
 * Walk a ray cell by cell (Amanatides and Woo) and return the first solid block it enters, with
 * the face it entered through, or null within `maxDistance` blocks.
 */
export function raycastVoxels(world, origin, direction, maxDistance) {
  const length = Math.hypot(direction.x, direction.y, direction.z);
  if (length === 0) return null;
  const dx = direction.x / length;
  const dy = direction.y / length;
  const dz = direction.z / length;

  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

  const deltaX = stepX === 0 ? Infinity : Math.abs(1 / dx);
  const deltaY = stepY === 0 ? Infinity : Math.abs(1 / dy);
  const deltaZ = stepZ === 0 ? Infinity : Math.abs(1 / dz);

  let nextX = stepX === 0 ? Infinity : (stepX > 0 ? x + 1 - origin.x : origin.x - x) / Math.abs(dx);
  let nextY = stepY === 0 ? Infinity : (stepY > 0 ? y + 1 - origin.y : origin.y - y) / Math.abs(dy);
  let nextZ = stepZ === 0 ? Infinity : (stepZ > 0 ? z + 1 - origin.z : origin.z - z) / Math.abs(dz);

  let normal = { x: 0, y: 0, z: 0 };
  let distance = 0;

  for (let guard = 0; guard < 256; guard += 1) {
    const id = world.get(x, y, z);
    if (id !== AIR) return { x, y, z, id, normal, distance };

    if (nextX < nextY && nextX < nextZ) {
      distance = nextX;
      if (distance > maxDistance) return null;
      x += stepX;
      nextX += deltaX;
      normal = { x: -stepX, y: 0, z: 0 };
    } else if (nextY < nextZ) {
      distance = nextY;
      if (distance > maxDistance) return null;
      y += stepY;
      nextY += deltaY;
      normal = { x: 0, y: -stepY, z: 0 };
    } else {
      distance = nextZ;
      if (distance > maxDistance) return null;
      z += stepZ;
      nextZ += deltaZ;
      normal = { x: 0, y: 0, z: -stepZ };
    }
  }
  return null;
}
