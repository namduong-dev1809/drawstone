// Turns the block grid into three.js meshes. Faces are culled against their neighbours, lit by a
// per-vertex ambient-occlusion shade, and textured from a small atlas this file draws itself on a
// canvas: no image files are loaded. Glowing rune ore is cut into a separate, unlit mesh so it
// reads as a light source in the dark tower.
import * as THREE from 'three';
import { ALTAR, AIR, ANCHOR, BEAM, BLAST, DARK_STONE, GRIP, MOSS_STONE, RUNE_ORE, SPRING, STONE, isGlowing } from './voxelWorld.js';

export const CHUNK_SIZE = 16;

const TILE_PIXELS = 32;
const ATLAS_COLUMNS = 4;
const ATLAS_SIZE = TILE_PIXELS * ATLAS_COLUMNS;
const TILE_OF = {
  [STONE]: 0,
  [DARK_STONE]: 1,
  [MOSS_STONE]: 2,
  [RUNE_ORE]: 3,
  [ALTAR]: 4,
  [BEAM]: 5,
  [SPRING]: 6,
  [GRIP]: 7,
  [BLAST]: 8,
  [ANCHOR]: 9,
};

// Glowing blocks are drawn unlit; a shade above one pushes them past their texture colour, so
// they read as lit from within even in the darkest stretch of the tower.
const GLOW_SHADE = { [RUNE_ORE]: 1.9, [ALTAR]: 1.4 };

const AO_SHADE = [0.42, 0.62, 0.8, 1];

// Each face: which way it looks, its four corners in winding order (bottom-left, bottom-right,
// top-right, top-left seen from outside), its normal, and how much light it takes.
const FACES = [
  { dir: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.78 },
  { dir: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.78 },
  { dir: [0, 1, 0], corners: [[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1]], shade: 1 },
  { dir: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.5 },
  { dir: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.88 },
  { dir: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.66 },
];

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function speckle(ctx, random, colors, count, maxSize = 3) {
  for (let i = 0; i < count; i += 1) {
    ctx.fillStyle = colors[Math.floor(random() * colors.length)];
    const size = 1 + Math.floor(random() * maxSize);
    ctx.fillRect(Math.floor(random() * TILE_PIXELS), Math.floor(random() * TILE_PIXELS), size, size);
  }
}

function crack(ctx, random) {
  ctx.strokeStyle = 'rgba(18, 20, 26, 0.55)';
  ctx.lineWidth = 1;
  let x = random() * TILE_PIXELS;
  let y = random() * TILE_PIXELS;
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 0; i < 5; i += 1) {
    x += (random() - 0.5) * 12;
    y += (random() - 0.5) * 12;
    ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/** The five block skins, drawn pixel by pixel on a canvas and packed into one atlas. */
function drawAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const tiles = [
    (c, random) => {
      c.fillStyle = '#767c88';
      c.fillRect(0, 0, TILE_PIXELS, TILE_PIXELS);
      speckle(c, random, ['#858b97', '#676c78', '#9298a4', '#6f747f'], 150);
      crack(c, random);
    },
    (c, random) => {
      c.fillStyle = '#3c414e';
      c.fillRect(0, 0, TILE_PIXELS, TILE_PIXELS);
      speckle(c, random, ['#474d5b', '#333845', '#4f5563'], 130);
      c.fillStyle = 'rgba(120, 130, 150, 0.25)';
      c.fillRect(0, 0, TILE_PIXELS, 2);
      crack(c, random);
    },
    (c, random) => {
      c.fillStyle = '#586063';
      c.fillRect(0, 0, TILE_PIXELS, TILE_PIXELS);
      speckle(c, random, ['#63706a', '#4b5352', '#6d7a72'], 110);
      for (let i = 0; i < 26; i += 1) {
        c.fillStyle = random() < 0.5 ? '#4d6b45' : '#5f7f50';
        c.fillRect(Math.floor(random() * TILE_PIXELS), Math.floor(random() * TILE_PIXELS * 0.75), 2, 2 + Math.floor(random() * 2));
      }
    },
    (c, random) => {
      c.fillStyle = '#16202c';
      c.fillRect(0, 0, TILE_PIXELS, TILE_PIXELS);
      speckle(c, random, ['#243244', '#111a24'], 90);
      c.shadowColor = '#6bffe9';
      c.shadowBlur = 10;
      for (let shard = 0; shard < 4; shard += 1) {
        const cx = 6 + random() * (TILE_PIXELS - 12);
        const cy = 6 + random() * (TILE_PIXELS - 12);
        const r = 2 + random() * 3;
        c.fillStyle = '#4bffe4';
        c.beginPath();
        c.moveTo(cx, cy - r);
        c.lineTo(cx + r * 0.7, cy);
        c.lineTo(cx, cy + r);
        c.lineTo(cx - r * 0.7, cy);
        c.closePath();
        c.fill();
        c.fillStyle = '#d8fff8';
        c.fillRect(cx - 1, cy - 2, 2, 2);
      }
      c.shadowBlur = 0;
    },
    (c, random) => {
      c.fillStyle = '#353b47';
      c.fillRect(0, 0, TILE_PIXELS, TILE_PIXELS);
      speckle(c, random, ['#444b58', '#2a303b'], 90);
      c.strokeStyle = '#ffe3a3';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(16, 16, 10, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = '#9dfff0';
      c.lineWidth = 1;
      c.beginPath();
      c.arc(16, 16, 5, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = '#ffe3a3';
      c.fillRect(15, 3, 2, 5);
      c.fillRect(15, 24, 2, 5);
      c.fillRect(3, 15, 5, 2);
      c.fillRect(24, 15, 5, 2);
    },
    // Beam: warm planks laid across an amber frame.
    (c, random) => {
      c.fillStyle = '#c98b3d';
      c.fillRect(0, 0, TILE_PIXELS, TILE_PIXELS);
      speckle(c, random, ['#d89b4a', '#b87b32', '#e7ad5e'], 130);
      c.strokeStyle = 'rgba(58, 32, 8, 0.6)';
      c.lineWidth = 1;
      for (let y = 7; y < TILE_PIXELS; y += 8) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(TILE_PIXELS, y);
        c.stroke();
      }
      c.strokeStyle = 'rgba(255, 226, 164, 0.45)';
      for (let x = 3; x < TILE_PIXELS; x += 11) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, TILE_PIXELS);
        c.stroke();
      }
      c.strokeStyle = '#ffe2a4';
      c.lineWidth = 2;
      c.strokeRect(1, 1, TILE_PIXELS - 2, TILE_PIXELS - 2);
    },
    // Spring: a green pad wound with a bright coil.
    (c, random) => {
      c.fillStyle = '#2f6b45';
      c.fillRect(0, 0, TILE_PIXELS, TILE_PIXELS);
      speckle(c, random, ['#3b7d52', '#265738', '#4a8f61'], 110);
      c.strokeStyle = '#8dffb9';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(16, 5);
      for (let i = 0; i < 4; i += 1) {
        c.lineTo(9, 8 + i * 6);
        c.lineTo(23, 11 + i * 6);
      }
      c.stroke();
      c.strokeStyle = '#d4ffe6';
      c.lineWidth = 1;
      c.strokeRect(2, 2, TILE_PIXELS - 4, TILE_PIXELS - 4);
    },
    // Grip: a blue face with claw holds cut into it.
    (c, random) => {
      c.fillStyle = '#1e4a78';
      c.fillRect(0, 0, TILE_PIXELS, TILE_PIXELS);
      speckle(c, random, ['#255989', '#173c62', '#2f6ba3'], 110);
      c.strokeStyle = '#7cc8ff';
      c.lineWidth = 2;
      for (let i = 0; i < 3; i += 1) {
        const x = 6 + i * 9;
        c.beginPath();
        c.moveTo(x, 5);
        c.lineTo(x + 4, 16);
        c.lineTo(x, 27);
        c.stroke();
      }
      c.strokeStyle = '#d6f0ff';
      c.lineWidth = 1;
      c.strokeRect(2, 2, TILE_PIXELS - 4, TILE_PIXELS - 4);
    },
    // Blast: a red charge with a white-hot core.
    (c, random) => {
      c.fillStyle = '#5c1a1a';
      c.fillRect(0, 0, TILE_PIXELS, TILE_PIXELS);
      speckle(c, random, ['#74231f', '#451213', '#8a2c22'], 110);
      const glow = c.createRadialGradient(16, 16, 1, 16, 16, 12);
      glow.addColorStop(0, '#fff2c0');
      glow.addColorStop(0.45, '#ff9a3c');
      glow.addColorStop(1, 'rgba(255, 80, 30, 0)');
      c.fillStyle = glow;
      c.beginPath();
      c.arc(16, 16, 12, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffe6a8';
      c.fillRect(15, 14, 2, 4);
      c.fillRect(14, 15, 4, 2);
    },
    // Anchor: a violet crystal in dark rock.
    (c, random) => {
      c.fillStyle = '#241236';
      c.fillRect(0, 0, TILE_PIXELS, TILE_PIXELS);
      speckle(c, random, ['#2f1846', '#1a0d29', '#3d2258'], 100);
      c.shadowColor = '#d18bff';
      c.shadowBlur = 8;
      c.fillStyle = '#a45cff';
      c.beginPath();
      c.moveTo(16, 3);
      c.lineTo(24, 15);
      c.lineTo(16, 29);
      c.lineTo(8, 15);
      c.closePath();
      c.fill();
      c.shadowBlur = 0;
      c.fillStyle = '#efd0ff';
      c.beginPath();
      c.moveTo(16, 8);
      c.lineTo(20, 15);
      c.lineTo(16, 24);
      c.lineTo(12, 15);
      c.closePath();
      c.fill();
    },
  ];

  tiles.forEach((paint, index) => {
    const x = (index % ATLAS_COLUMNS) * TILE_PIXELS;
    const y = Math.floor(index / ATLAS_COLUMNS) * TILE_PIXELS;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, TILE_PIXELS, TILE_PIXELS);
    ctx.clip();
    paint(ctx, mulberry32(9001 + index * 131));
    ctx.restore();
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

function tileUV(tileIndex, corner) {
  const column = tileIndex % ATLAS_COLUMNS;
  const row = Math.floor(tileIndex / ATLAS_COLUMNS);
  const u = (column + (corner === 1 || corner === 2 ? 1 : 0)) / ATLAS_COLUMNS;
  const v = 1 - (row + (corner >= 2 ? 0 : 1)) / ATLAS_COLUMNS;
  return [u, v];
}

function chunkName(cx, cy, cz) {
  return `${cx},${cy},${cz}`;
}

export class ChunkMesher {
  constructor(world, scene) {
    this.world = world;
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'tower';
    scene.add(this.group);
    this.meshes = new Map();
    this.dirty = new Set();
    this.texture = drawAtlas();
    this.solidMaterial = new THREE.MeshLambertMaterial({ map: this.texture, vertexColors: true });
    this.glowMaterial = new THREE.MeshBasicMaterial({ map: this.texture, vertexColors: true });
  }

  /** Build every chunk the world holds, then drop what was there before. */
  buildAll() {
    for (const mesh of this.meshes.values()) this.release(mesh);
    this.meshes.clear();
    this.group.clear();
    this.dirty.clear();
    for (const key of this.world.occupiedChunks()) {
      const [cx, cy, cz] = key.split(',').map(Number);
      this.buildChunk(cx, cy, cz);
    }
  }

  /** Rebuild the chunk a cell sits in, and the neighbour a face on its border leans against. */
  markDirty(x, y, z) {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cy = Math.floor(y / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const lx = x & 15;
    const ly = y & 15;
    const lz = z & 15;
    const xs = lx === 0 ? [-1, 0] : lx === 15 ? [0, 1] : [0];
    const ys = ly === 0 ? [-1, 0] : ly === 15 ? [0, 1] : [0];
    const zs = lz === 0 ? [-1, 0] : lz === 15 ? [0, 1] : [0];
    for (const ox of xs) for (const oy of ys) for (const oz of zs) this.dirty.add(chunkName(cx + ox, cy + oy, cz + oz));
  }

  /** Rebuild the chunks marked since the last call. */
  flush() {
    if (this.dirty.size === 0) return;
    for (const key of this.dirty) {
      const [cx, cy, cz] = key.split(',').map(Number);
      this.buildChunk(cx, cy, cz);
    }
    this.dirty.clear();
  }

  /** Detach a chunk group and free the geometry of every mesh inside it. */
  release(group) {
    this.group.remove(group);
    group.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
    });
  }

  buildChunk(cx, cy, cz) {
    const key = chunkName(cx, cy, cz);
    const previous = this.meshes.get(key);
    if (previous) {
      this.release(previous);
      this.meshes.delete(key);
    }

    const solid = { position: [], uv: [], color: [], index: [] };
    const glow = { position: [], uv: [], color: [], index: [] };
    const world = this.world;
    const ox = cx * CHUNK_SIZE;
    const oy = cy * CHUNK_SIZE;
    const oz = cz * CHUNK_SIZE;

    for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
      for (let ly = 0; ly < CHUNK_SIZE; ly += 1) {
        for (let lz = 0; lz < CHUNK_SIZE; lz += 1) {
          const x = ox + lx;
          const y = oy + ly;
          const z = oz + lz;
          const id = world.get(x, y, z);
          if (id === AIR) continue;
          const glowing = isGlowing(id);
          const target = glowing ? glow : solid;
          const tile = TILE_OF[id] ?? 0;

          for (const face of FACES) {
            const [nx, ny, nz] = face.dir;
            if (world.isSolid(x + nx, y + ny, z + nz)) continue;

            const axis = nx !== 0 ? 0 : ny !== 0 ? 1 : 2;
            const tangents = [0, 1, 2].filter((a) => a !== axis);
            const base = target.position.length / 3;

            for (let corner = 0; corner < 4; corner += 1) {
              const offset = face.corners[corner];
              target.position.push(x + offset[0], y + offset[1], z + offset[2]);
              const [u, v] = tileUV(tile, corner);
              target.uv.push(u, v);

              // Ambient occlusion: how many of the three cells around this corner, one step out
              // from the face, are solid. Corners in a crease take less light.
              const sign1 = offset[tangents[0]] === 1 ? 1 : -1;
              const sign2 = offset[tangents[1]] === 1 ? 1 : -1;
              const out = [x + nx, y + ny, z + nz];
              const side1 = out.slice();
              side1[tangents[0]] += sign1;
              const side2 = out.slice();
              side2[tangents[1]] += sign2;
              const crease = out.slice();
              crease[tangents[0]] += sign1;
              crease[tangents[1]] += sign2;
              const solid1 = world.isSolid(side1[0], side1[1], side1[2]);
              const solid2 = world.isSolid(side2[0], side2[1], side2[2]);
              const rooted = world.isSolid(crease[0], crease[1], crease[2]);
              const ao = solid1 && solid2 ? 0 : 3 - (Number(solid1) + Number(solid2) + Number(rooted));
              const shade = glowing
                ? GLOW_SHADE[id] ?? 1.2
                : face.shade * AO_SHADE[Math.max(0, Math.min(3, ao))];
              target.color.push(shade, shade, shade);
            }

            // Split the quad the way its lighting leans, so the shading has no seam.
            const first = target.color.length / 3 - 4;
            if (target.color[first * 3] + target.color[(first + 2) * 3] > target.color[(first + 1) * 3] + target.color[(first + 3) * 3]) {
              target.index.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
            } else {
              target.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
            }
          }
        }
      }
    }

    const meshes = [];
    if (solid.index.length > 0) meshes.push(this.makeMesh(solid, this.solidMaterial, 'solid'));
    if (glow.index.length > 0) meshes.push(this.makeMesh(glow, this.glowMaterial, 'rune'));
    if (meshes.length === 0) return;

    const group = new THREE.Group();
    group.name = `chunk ${key}`;
    for (const mesh of meshes) group.add(mesh);
    this.group.add(group);
    this.meshes.set(key, group);
  }

  makeMesh(buffers, material, name) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffers.position, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(buffers.uv, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(buffers.color, 3));
    geometry.setIndex(buffers.index);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.frustumCulled = true;
    // The sun's soft shadow falls across the tower; glowing ore is unlit and only receives it.
    mesh.castShadow = name === 'solid';
    mesh.receiveShadow = true;
    return mesh;
  }
}
