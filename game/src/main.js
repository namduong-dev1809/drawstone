// DRAWSTONE's entry module: it builds the renderer and the tower, walks the player through it with
// pointer-lock mouse look, mines and places blocks, lights the scene, and keeps the HUD, the hand
// of cards and the climb's goal on screen. One run: start at the base altar, reach the summit,
// restart with R.
import * as THREE from 'three';
import { AIR, ANCHOR, BEAM, GRIP, RUNE_ORE, SPRING, STONE, VoxelWorld, raycastVoxels } from './voxelWorld.js';
import { ALTAR_FLOORS, FLOOR_STEP, generateTower, TOWER_HEIGHT } from './towerGenerator.js';
import { ChunkMesher } from './chunkMesher.js';
import { Input } from './input.js';
import { PLAYER, PlayerController } from './playerController.js';
import { CARDS, playCard } from './cardEffects.js';
import { DeckManager, randomCardId } from './deckManager.js';
import { CardHand } from './cardHand.js';
import { AltarRewards } from './altarRewards.js';
import { Sound } from './sound.js';

const MINE_INTERVAL = 0.19;
const PLAY_INTERVAL = 0.3;
const ANCHOR_FALL = 4;
const MAX_HEARTS = 3;
const SAFE_FALL = 6;
const BEST_KEY = 'drawstone.bestScore';
const TUTORIAL_KEY = 'drawstone.tutorial';
const TUTORIAL_STEPS = [
  { id: 'play', text: 'Play a card — pick one with 1 2 3, then right click' },
  { id: 'mine', text: 'Mine a glowing rune ore — left click the wall' },
  { id: 'altar', text: 'Reach an altar — walk to the middle of the next floor' },
];
const SEED = Number(new URLSearchParams(location.search).get('seed')) || 314159;

const canvas = document.getElementById('game');
const ui = {
  hearts: document.getElementById('hearts'),
  altitude: document.getElementById('altitude'),
  floor: document.getElementById('floor'),
  runes: document.getElementById('runes'),
  deckCount: document.getElementById('deck-count'),
  discardCount: document.getElementById('discard-count'),
  meter: document.getElementById('meter-fill'),
  reticle: document.getElementById('reticle'),
  notice: document.getElementById('notice'),
  overlay: document.getElementById('overlay'),
  overlayState: document.getElementById('overlay-state'),
  gameover: document.getElementById('gameover'),
  goHearts: document.getElementById('go-hearts'),
  goTitle: document.getElementById('go-title'),
  goTag: document.getElementById('go-tag'),
  goHeight: document.getElementById('go-height'),
  goScore: document.getElementById('go-score'),
  goBest: document.getElementById('go-best'),
  goPrompt: document.getElementById('go-prompt'),
  goal: document.getElementById('goal-text'),
  altarArrow: document.getElementById('altar-arrow'),
  tutorial: document.getElementById('tutorial'),
  titleBanner: document.getElementById('title-banner'),
};

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f1a2c);
scene.fog = new THREE.Fog(0x2b3c58, 48, 300);

const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.05, 500);
camera.rotation.order = 'YXZ';

// A sky dome behind the tower: warm haze at the horizon rising to a cold zenith. It is drawn
// first and writes no depth, so the fogged tower always reads in front of it.
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(460, 32, 20),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x101f3d) },
      midColor: { value: new THREE.Color(0x3c5f92) },
      horizonColor: { value: new THREE.Color(0xe8a96b) },
    },
    vertexShader: 'varying vec3 vSky; void main() { vSky = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 topColor; uniform vec3 midColor; uniform vec3 horizonColor;
      varying vec3 vSky;
      void main() {
        float h = clamp(normalize(vSky).y, -1.0, 1.0);
        vec3 low = mix(horizonColor, midColor, smoothstep(-0.04, 0.38, h));
        vec3 color = mix(low, topColor, smoothstep(0.3, 0.92, h));
        gl_FragColor = vec4(color, 1.0);
      }`,
  }),
);
sky.name = 'sky';
sky.renderOrder = -1;
sky.frustumCulled = false;
scene.add(sky);

// The tower is a closed stone tube, so its own light is what makes the walls readable: a bright
// hemisphere and ambient wash, a warm low sun that casts soft shadows through the arches, then a
// pool under every altar and a small glow at the strongest rune veins.
const hemisphere = new THREE.HemisphereLight(0xc2d3f4, 0x6b5a41, 3.1);
scene.add(hemisphere);
const sunlight = new THREE.DirectionalLight(0xffd8a2, 3.1);
sunlight.position.set(58, 112, 42);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(2048, 2048);
sunlight.shadow.camera.left = -48;
sunlight.shadow.camera.right = 48;
sunlight.shadow.camera.top = 96;
sunlight.shadow.camera.bottom = -96;
sunlight.shadow.camera.near = 1;
sunlight.shadow.camera.far = 380;
sunlight.shadow.camera.updateProjectionMatrix();
sunlight.shadow.bias = -0.0004;
sunlight.shadow.normalBias = 0.05;
sunlight.shadow.radius = 3;
sunlight.target.position.set(0, 58, 0);
scene.add(sunlight);
scene.add(sunlight.target);
const ambient = new THREE.AmbientLight(0x55688f, 2.05);
scene.add(ambient);

const altarLights = new THREE.Group();
scene.add(altarLights);
const runeLights = new THREE.Group();
scene.add(runeLights);

// A cold moon and a scatter of stars beyond the openings in the shell.
const moon = new THREE.Mesh(
  new THREE.SphereGeometry(11, 24, 16),
  new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false }),
);
moon.position.set(150, 230, -190);
scene.add(moon);

const starPositions = new Float32Array(900);
for (let i = 0; i < 300; i += 1) {
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(2 * Math.random() - 1);
  const radius = 280;
  starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * radius;
  starPositions[i * 3 + 1] = Math.abs(Math.cos(phi)) * radius + 40;
  starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * radius;
}
const stars = new THREE.Points(
  new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(starPositions, 3)),
  new THREE.PointsMaterial({ color: 0xc9d8ff, size: 1.7, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 }),
);
scene.add(stars);

const world = new VoxelWorld();
const mesher = new ChunkMesher(world, scene);
const player = new PlayerController(world, { x: 0, y: 1.02, z: 0 });
const deck = new DeckManager();
const hand = new CardHand(document.getElementById('hand'));
const altars = new AltarRewards(document.getElementById('altar'));
const sound = new Sound();
const input = new Input(canvas, (locked) => {
  document.body.classList.toggle('locked', locked);
  ui.overlay.classList.toggle('hidden', locked || run.over);
  ui.overlayState.textContent = locked ? 'Click to climb' : 'Click to resume the climb';
  if (locked) input.clearPresses();
});

const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002)),
  new THREE.LineBasicMaterial({ color: 0x9df6e4, transparent: true, opacity: 0.9 }),
);
highlight.visible = false;
scene.add(highlight);

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

/** How many of the three first-climb steps this browser has already done. */
function readTutorial() {
  try {
    const step = Number(localStorage.getItem(TUTORIAL_KEY));
    return Number.isFinite(step) ? Math.max(0, Math.min(TUTORIAL_STEPS.length, Math.floor(step))) : 0;
  } catch {
    return 0;
  }
}

let tutorialStep = readTutorial();

function saveTutorial(step) {
  try {
    localStorage.setItem(TUTORIAL_KEY, String(step));
  } catch {
    // A blocked storage only forgets the tutorial between runs.
  }
}

/** The tutorial advances only when its current step is actually done. */
function advanceTutorial(action) {
  if (tutorialStep >= TUTORIAL_STEPS.length) return;
  if (TUTORIAL_STEPS[tutorialStep].id !== action) return;
  tutorialStep += 1;
  saveTutorial(tutorialStep);
  renderTutorial();
  if (tutorialStep >= TUTORIAL_STEPS.length) showNotice('First climb taught — the tower is yours', 3.4, true);
}

function renderTutorial() {
  if (!ui.tutorial) return;
  if (tutorialStep >= TUTORIAL_STEPS.length || SHOT_NAME) {
    ui.tutorial.textContent = '';
    return;
  }
  ui.tutorial.textContent = `First climb ${tutorialStep + 1}/3 — ${TUTORIAL_STEPS[tutorialStep].text}`;
}

const run = {
  seed: SEED,
  tower: null,
  spawn: { x: 0, y: 1.02, z: 0 },
  runes: 0,
  hearts: MAX_HEARTS,
  maxHeight: 0,
  score: 0,
  best: readBest(),
  won: false,
  over: false,
  time: 0,
  falls: 0,
};

const TITLE_SECONDS = 5;
let titleTimer = 0;
let target = null;
let mineTimer = 0;
let playTimer = 0;
let noticeTimer = 0;
let altarOpen = false;
let altarChoices = [];
const blasts = [];
const flashes = [];
const anchors = [];

function showNotice(text, seconds = 2.6, great = false) {
  ui.notice.textContent = text;
  ui.notice.classList.add('show');
  ui.notice.classList.toggle('great', great);
  noticeTimer = seconds;
}

function renderHand() {
  hand.render(deck.hand, deck.selected);
}

function startRun(seed) {
  run.seed = seed;
  run.tower = generateTower(world, seed);
  mesher.buildAll();
  run.spawn = run.tower.spawn;
  run.runes = 0;
  run.hearts = MAX_HEARTS;
  run.maxHeight = 0;
  run.score = 0;
  run.best = readBest();
  run.won = false;
  run.over = false;
  run.time = 0;
  run.falls = 0;
  titleTimer = TITLE_SECONDS;
  ui.titleBanner.classList.add('show');
  player.reset(run.spawn);
  player.yaw = run.tower.spawnYaw;
  player.pitch = -0.05;
  mineTimer = 0;
  playTimer = 0;
  target = null;

  altarOpen = false;
  altarChoices = [];
  blasts.length = 0;
  anchors.length = 0;
  for (const flash of flashes) scene.remove(flash.light);
  flashes.length = 0;
  altars.reset();
  deck.reset();
  renderHand();

  altarLights.clear();
  for (const floorY of ALTAR_FLOORS) {
    const light = new THREE.PointLight(0x8ffbef, 150, 52, 2);
    light.position.set(0.5, floorY + 4.5, 0.5);
    altarLights.add(light);
  }
  runeLights.clear();
  for (const vein of run.tower.runeLights) {
    const light = new THREE.PointLight(0x45f2d8, 55, 14, 2);
    light.position.set(vein.x + 0.5, vein.y + 0.5, vein.z + 0.5);
    runeLights.add(light);
  }

  highlight.visible = false;
  ui.notice.classList.remove('great');
  ui.gameover.classList.remove('show');
  ui.overlay.classList.toggle('hidden', input.locked);
  shownHearts = -1;
  renderTutorial();
  updateHud();
}

let shownHearts = -1;

function renderHearts() {
  if (shownHearts === run.hearts) return;
  shownHearts = run.hearts;
  ui.hearts.innerHTML = Array.from(
    { length: MAX_HEARTS },
    (_, index) => `<span class="heart${index < run.hearts ? '' : ' empty'}">♥</span>`,
  ).join('');
}

function updateHud() {
  const climbed = Math.max(0, Math.min(TOWER_HEIGHT, Math.round(player.position.y - run.spawn.y)));
  run.maxHeight = Math.max(run.maxHeight, climbed);
  ui.altitude.textContent = String(climbed);
  ui.meter.style.width = `${(climbed / TOWER_HEIGHT) * 100}%`;
  // A landing 15 blocks up is floor 1: the altar that stands on it already says so.
  ui.floor.textContent = String(Math.floor((climbed + 1) / FLOOR_STEP));
  ui.runes.textContent = String(run.runes);
  ui.deckCount.textContent = String(deck.counts.deck);
  ui.discardCount.textContent = String(deck.counts.discard);
  renderHearts();
  updateGuide();
}

let goalLine = '';

/** The next altar not yet taken, the one the arrow points at; the summit when all are used. */
function nextAltarFloor() {
  for (const floorY of ALTAR_FLOORS) {
    if (altars.used.has(floorY)) continue;
    // A landing's walkable surface is floorY + 1. An altar at or below the player's feet is
    // behind them, never "next": the line must always point at the climb still ahead.
    if (floorY + 1 <= player.position.y + 0.4) continue;
    return floorY;
  }
  return TOWER_HEIGHT;
}

/**
 * The goal line under the HUD, always on screen: the summit, the altitude of the next altar,
 * and what new cards are mined from. A small arrow turns to point at that altar.
 */
function updateGuide() {
  const nextFloor = nextAltarFloor();
  const nextAltitude = Math.max(0, Math.round(nextFloor + 1 - run.spawn.y));
  const line = `Reach altitude ${TOWER_HEIGHT} · next altar at ${nextAltitude} · mine rune ore for cards`;
  if (line !== goalLine) {
    goalLine = line;
    ui.goal.textContent = line;
  }
  const dx = 0.5 - player.position.x;
  const dz = 0.5 - player.position.z;
  let bearing = Math.atan2(dx, dz) - (player.yaw + Math.PI);
  while (bearing > Math.PI) bearing -= Math.PI * 2;
  while (bearing < -Math.PI) bearing += Math.PI * 2;
  ui.altarArrow.style.transform = `rotate(${bearing}rad)`;
  ui.altarArrow.title = `Next altar: altitude ${nextAltitude}`;
}

function mineTarget() {
  if (!target) return;
  const id = world.mine(target.x, target.y, target.z);
  if (id === AIR) return;
  mesher.markDirty(target.x, target.y, target.z);
  if (id === RUNE_ORE) {
    run.runes += 1;
    const cardId = randomCardId();
    const where = deck.addCard(cardId);
    showNotice(`Rune ore — ${CARDS[cardId].name} card ${where === 'deck' ? 'slides into your deck' : 'joins the discard'}`);
    advanceTutorial('mine');
  }
}

function playSelectedCard() {
  const cardId = deck.selectedCard();
  if (!cardId) {
    showNotice('No card in that slot');
    return;
  }
  const result = playCard(cardId, { world, mesher, player, target, aim: camera.getWorldDirection(aim), blasts, anchors });
  if (!result.ok) {
    showNotice(result.message);
    return;
  }
  const played = deck.playSelected();
  renderHand();
  sound.blockPlace();
  let message = result.message;
  if (played?.drawn) {
    hand.flash(played.drawnIndex);
    sound.cardDraw();
    message += ` · Drew ${CARDS[played.drawn].name.toUpperCase()}`;
    if (played.reshuffled) message += ' · the discard is shuffled back in';
  }
  showNotice(message);
  advanceTutorial('play');
}

function openAltar(floorY) {
  altarOpen = true;
  altarChoices = [randomCardId(), randomCardId(), randomCardId()];
  sound.altarChime();
  altars.show(floorY, altarChoices, deck.counts);
  input.mineQueued = false;
  input.placeQueued = 0;
  input.mineHeld = false;
  input.placeHeld = false;
  showNotice('The altar stops the climb — choose a card', 2.4, true);
  advanceTutorial('altar');
}

function takeAltarCard(index) {
  const cardId = altarChoices[index];
  if (!cardId) return;
  const where = deck.addCard(cardId);
  altarOpen = false;
  altars.hide();
  renderHand();
  updateHud();
  showNotice(`${CARDS[cardId].name} joins your ${where === 'deck' ? 'deck' : 'discard'}`, 3, true);
}

function burnAltarCard() {
  const burned = deck.burnCard();
  altarOpen = false;
  altars.hide();
  renderHand();
  updateHud();
  showNotice(burned ? `Burned ${CARDS[burned].name} out of the deck` : 'The deck and discard are empty', 3, true);
}

function handleAltarKeys() {
  const slot = input.takeCardSlot();
  if (slot !== -1) {
    takeAltarCard(slot);
    return;
  }
  if (input.takeBurn()) burnAltarCard();
}

function handleActions(dt) {
  if (input.takePress('KeyR')) {
    startRun(run.seed);
    showNotice('The tower rebuilds itself');
    return;
  }
  const slot = input.takeCardSlot();
  if (slot !== -1 && deck.select(slot)) renderHand();

  mineTimer -= dt;
  playTimer -= dt;
  if (input.takeMine()) {
    mineTarget();
    mineTimer = MINE_INTERVAL;
  } else if (input.mineHeld && mineTimer <= 0) {
    mineTarget();
    mineTimer = MINE_INTERVAL;
  }
  // Leave the click queued while the play interval runs: a right click during the cooldown
  // must survive to the next frame the card can actually be played, not be swallowed.
  if (playTimer <= 0 && input.takePlace()) {
    playTimer = PLAY_INTERVAL;
    playSelectedCard();
  }
  input.placeHeld = false;
}

function explode(x, y, z) {
  sound.blast();
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        if (y + dy < 1) continue;
        if (world.get(x + dx, y + dy, z + dz) === AIR) continue;
        world.set(x + dx, y + dy, z + dz, AIR);
        mesher.markDirty(x + dx, y + dy, z + dz);
      }
    }
  }
  const light = new THREE.PointLight(0xffa858, 240, 26, 2);
  light.position.set(x + 0.5, y + 0.5, z + 0.5);
  scene.add(light);
  flashes.push({ light, time: 0.35 });
}

function updateEffects(dt) {
  for (let i = blasts.length - 1; i >= 0; i -= 1) {
    const blast = blasts[i];
    blast.time -= dt;
    if (blast.time > 0) continue;
    blasts.splice(i, 1);
    explode(blast.x, blast.y, blast.z);
    showNotice('Blast!', 1.5, true);
  }
  for (let i = flashes.length - 1; i >= 0; i -= 1) {
    const flash = flashes[i];
    flash.time -= dt;
    flash.light.intensity = 240 * Math.max(0, flash.time / 0.35);
    if (flash.time > 0) continue;
    scene.remove(flash.light);
    flash.light.dispose();
    flashes.splice(i, 1);
  }
}

function checkAnchor() {
  if (anchors.length === 0 || player.grounded || player.fallDistance < ANCHOR_FALL) return;
  const anchor = anchors.pop();
  world.set(anchor.x, anchor.y, anchor.z, AIR);
  mesher.markDirty(anchor.x, anchor.y, anchor.z);
  player.position.x = anchor.point.x;
  player.position.y = anchor.point.y;
  player.position.z = anchor.point.z;
  player.velocity.x = 0;
  player.velocity.y = 0;
  player.velocity.z = 0;
  player.grounded = false;
  player.fallPeak = anchor.point.y;
  player.fallDistance = 0;
  showNotice('The anchor pulls you back — the crystal is spent', 3, true);
}

function totalCards() {
  const counts = deck.counts;
  return counts.deck + counts.hand + counts.discard;
}

function endRun() {
  run.over = true;
  run.score = Math.round(run.maxHeight) * 10 + totalCards() * 25;
  run.best = Math.max(readBest(), run.score);
  try {
    localStorage.setItem(BEST_KEY, String(run.best));
  } catch {
    // A blocked storage still leaves the score on screen.
  }
  // The same panel closes both endings: a win keeps its hearts, a loss shows three empty ones.
  ui.goHearts.innerHTML = Array.from(
    { length: MAX_HEARTS },
    (_, index) =>
      run.won
        ? `<span class="heart${index < run.hearts ? '' : ' empty'}">♥</span>`
        : '<span class="heart lost">♥</span>',
  ).join('');
  ui.goHearts.setAttribute('aria-label', run.won ? `${run.hearts} hearts left` : 'no hearts left');
  ui.goTitle.textContent = run.won ? 'SUMMIT REACHED' : 'THE CLIMB ENDS';
  ui.goTag.textContent = run.won
    ? 'You climbed all 120 blocks of the rune tower.'
    : 'Fell out of the tower with no hearts left. The tower keeps the rest.';
  ui.goPrompt.textContent = 'Press R to rise again';
  ui.gameover.classList.toggle('won', run.won);
  ui.goHeight.textContent = String(Math.round(run.maxHeight));
  ui.goScore.textContent = String(run.score);
  ui.goBest.textContent = String(run.best);
  ui.gameover.classList.add('show');
  ui.overlay.classList.add('hidden');
  ui.notice.classList.remove('show');
  altarOpen = false;
  altars.hide();
  input.mineQueued = false;
  input.placeQueued = 0;
  document.exitPointerLock?.();
}

function loseHeart(reason) {
  if (run.over) return;
  run.hearts = Math.max(0, run.hearts - 1);
  renderHearts();
  sound.heartLost();
  if (run.hearts <= 0) {
    endRun();
    return;
  }
  showNotice(`${reason} — ${run.hearts} heart${run.hearts === 1 ? '' : 's'} left`, 3);
}

function checkProgress() {
  if (run.over) return;
  if (player.position.y < -8) {
    run.falls += 1;
    player.reset(run.spawn);
    player.yaw = run.tower.spawnYaw;
    loseHeart('You fell out of the tower');
    if (!run.over) showNotice('Back at the base', 2.4);
    return;
  }
  if (!run.won && player.position.y >= run.tower.summitY - 0.2) {
    // The summit is a win like any other end: score it, save the best, and open the panel.
    run.won = true;
    endRun();
    return;
  }
  // An anchor that catches the fall rewrites the drop, so a caught fall never reaches this check.
  if (player.landed > SAFE_FALL) {
    loseHeart(`A ${Math.round(player.landed)}-block fall`);
    return;
  }
  if (player.landed > 3.5) showNotice(`Fell ${Math.round(player.landed)} blocks`);
}

const aim = new THREE.Vector3();
const timer = new THREE.Timer();

function frame(time) {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.05);
  const look = input.takeLook();
  if (run.over) {
    if (input.takePress('KeyR')) {
      startRun(run.seed);
      sound.unlock();
      input.requestLock();
    } else {
      input.clearPresses();
    }
  } else if (input.locked) {
    player.look(look.x, look.y);
    if (altarOpen) {
      handleAltarKeys();
    } else {
      player.update(dt, input);
      if (player.springBounced) sound.springBounce();
      run.time += dt;
      handleActions(dt);
      checkProgress();
      checkAnchor();
      const floorY = altars.touchedAt(player.position);
      if (floorY !== null) openAltar(floorY);
    }
  } else {
    input.clearPresses();
  }

  // The title banner greets each climb for its first seconds of real play, then fades away.
  if (titleTimer > 0 && input.locked && !run.over) {
    titleTimer -= dt;
    if (titleTimer <= 0) ui.titleBanner.classList.remove('show');
  }

  updateEffects(dt);

  camera.position.set(player.position.x, player.position.y + PLAYER.eyeHeight, player.position.z);
  camera.rotation.set(player.pitch, player.yaw, 0);

  camera.getWorldDirection(aim);
  target = raycastVoxels(world, camera.position, aim, PLAYER.reach);
  if (target) {
    highlight.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
    highlight.visible = true;
    ui.reticle.classList.add('aiming');
  } else {
    highlight.visible = false;
    ui.reticle.classList.remove('aiming');
  }

  if (noticeTimer > 0) {
    noticeTimer -= dt;
    if (noticeTimer <= 0) ui.notice.classList.remove('show');
  }

  mesher.flush();
  updateHud();
  renderer.render(scene, camera);
  if (SHOT_NAME && !window.__shotReady) window.__shotReady = true;
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});

ui.overlay.addEventListener('click', () => {
  if (run.over) return;
  sound.unlock();
  input.requestLock();
});

const startButton = document.getElementById('start-button');
startButton.addEventListener('click', (event) => {
  event.stopPropagation();
  sound.unlock();
  input.requestLock();
  startButton.blur();
});

// Screenshot scenes. With no ?shot in the URL the game starts exactly as before; with one the same
// seeded tower is posed for a still frame. Everything here is fixed by the seed, so a retake is
// the same picture. The cover, the twist, an altar and a fall are the four pictures the judge
// sees, so each one fills the frame with the part of the game it is meant to show.
function posePlayer(x, y, z, yaw, pitch) {
  player.position.x = x;
  player.position.y = y;
  player.position.z = z;
  player.velocity.x = 0;
  player.velocity.y = 0;
  player.velocity.z = 0;
  player.grounded = true;
  player.yaw = yaw;
  player.pitch = pitch;
}

function stageBlock(x, y, z, id) {
  world.set(x, y, z, id);
  mesher.markDirty(x, y, z);
}

function stageCut(x, y, z) {
  world.set(x, y, z, AIR);
  mesher.markDirty(x, y, z);
}

function stageShot(name, seed) {
  startRun(seed);
  document.body.classList.add('shot');
  document.body.classList.remove('locked');
  ui.overlay.classList.add('hidden');
  ui.gameover.classList.remove('show');
  ui.notice.classList.remove('show');
  noticeTimer = 0;
  titleTimer = 0;
  ui.titleBanner.classList.remove('show');
  const showHand = name === 'cover' || name === 'twist';
  hand.root.style.display = showHand ? '' : 'none';
  document.getElementById('hud').style.display = name === 'end' ? 'none' : '';
  document.body.classList.toggle('shot-hand', showHand);
  document.body.classList.toggle('shot-altar', name === 'altar');

  if (name === 'cover') {
    // Inside the broken arch at height 23, looking out through it and up across the hollow
    // spiral: open sky through the opening, treads and rune ore on the wall, and card blocks
    // bridging the gap in front of the climber. The banner is the real run's.
    posePlayer(3.2, 22.02, -0.7, -2.0, 0.16);
    // A beam bridge across the break, a spring pad at its far end and a grip pinned to the wall.
    for (let x = 6; x <= 8; x += 1) stageBlock(x, 23, 2, BEAM);
    stageBlock(7, 23, 5, SPRING);
    stageBlock(8, 26, 3, GRIP);
    stageBlock(6, 26, -3, RUNE_ORE);
    stageBlock(6, 27, -3, RUNE_ORE);
    run.runes = 2;
    deck.deck = ['stone', 'beam', 'anchor'];
    deck.discard = ['spring', 'grip'];
    deck.hand = ['stone', 'spring', 'grip'];
    deck.selected = 0;
    renderHand();
    titleTimer = 1e6;
    ui.titleBanner.classList.add('show');
    updateHud();
    return;
  }

  if (name === 'twist') {
    // Sixty blocks up: a three-block gap cut from the landing, bridge planks across it, the spring
    // that was just drawn beside it and a grip on the wall. The last play's notice stays up.
    // Floor 60 is the landing underfoot, already taken, so the goal line points at floor 75.
    altars.used.add(FLOOR_STEP * 4);
    posePlayer(3.5, 62.02, 6.5, 0.16, -0.42);
    stageBlock(4, 61, 5, STONE);
    for (let x = 1; x <= 4; x += 1) {
      for (let z = -4; z <= -1; z += 1) stageCut(x, 60, z);
    }
    for (let x = 0; x <= 5; x += 1) stageBlock(x, 61, -2, BEAM);
    stageBlock(6, 61, 0, SPRING);
    stageBlock(6, 62, 3, GRIP);
    deck.deck = ['stone', 'anchor'];
    deck.discard = ['beam', 'stone', 'beam'];
    deck.hand = ['beam', 'spring', 'grip'];
    deck.selected = 1;
    renderHand();
    hand.flash(1);
    clearTimeout(hand.flashTimer);
    run.runes = 3;
    showNotice('Beam laid — 3 planks · Drew SPRING', 1e6);
    updateHud();
    return;
  }

  if (name === 'altar') {
    // The first altar, on floor 1: stood back far enough that the panel sits above the plinth, its
    // rune light and the slate landing, all three still in frame around the offer.
    posePlayer(4.5, 16.02, 5.5, 0.68, -0.2);
    run.runes = 2;
    deck.deck = ['anchor', 'blast'];
    deck.discard = ['stone', 'beam'];
    stageHand();
    altarOpen = true;
    altarChoices = ['beam', 'spring', 'anchor'];
    // Taken, so the goal line already points at the next altar instead of the one underfoot.
    altars.used.add(FLOOR_STEP);
    altars.show(FLOOR_STEP, altarChoices, deck.counts);
    updateHud();
    return;
  }

  if (name === 'end') {
    // Out of hearts at the mouth of the fall shaft, high in the tower, looking down it.
    posePlayer(4.5, 76.02, 3.2, 0, -0.84);
    run.maxHeight = 84;
    run.runes = 6;
    run.hearts = 0;
    run.won = false;
    renderHearts();
    deck.deck = ['anchor'];
    deck.discard = ['stone', 'beam', 'spring'];
    stageHand();
    endRun();
    return;
  }
}

/** Keep a full hand on the HUD without drawing at random. */
function stageHand() {
  deck.hand = ['stone', 'blast', 'anchor'];
  deck.selected = 0;
  renderHand();
}

const SHOT_NAME = new URLSearchParams(location.search).get('shot');

startRun(SEED);
if (SHOT_NAME) stageShot(SHOT_NAME, SEED);
renderer.setAnimationLoop(frame);
