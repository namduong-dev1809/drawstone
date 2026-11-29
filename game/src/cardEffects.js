// The six cards of the deck, each a block and a rule. A card is only spent when it actually does
// something, so a wrong aim costs a notice rather than a card.
import { AIR, ANCHOR, BEAM, BLAST, GRIP, SPRING, STONE } from './voxelWorld.js';
import { PLAYER } from './playerController.js';

const icon = (body) => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;

export const CARDS = {
  stone: {
    name: 'Stone',
    color: '#e6dfcf',
    ink: '#24252b',
    effect: 'Place one stone block where you aim.',
    icon: icon('<path d="M24 6 41 15.5v17L24 42 7 32.5v-17Z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><path d="M7 15.5 24 25l17-9.5M24 25v17" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'),
  },
  beam: {
    name: 'Beam',
    color: '#e0a04a',
    ink: '#2a1b08',
    effect: 'Lay 3 planks in a line ahead — a bridge.',
    icon: icon('<rect x="4" y="17" width="12" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="2.5"/><rect x="18" y="17" width="12" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="2.5"/><rect x="32" y="17" width="12" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M4 24h40" stroke="currentColor" stroke-width="1.5"/>'),
  },
  spring: {
    name: 'Spring',
    color: '#4fd88c',
    ink: '#0b2a19',
    effect: 'Bounce pad: 2.5x jump height.',
    icon: icon('<path d="M12 36h24" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M14 32l10-6-10-6 10-6-10-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="M34 30V12m0 0-5 6m5-6 5 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'),
  },
  grip: {
    name: 'Grip',
    color: '#5aa9ef',
    ink: '#0a1e33',
    effect: 'Stick a hold to a wall, with no support.',
    icon: icon('<path d="M12 9v20m0 0c0 5 4 8 8 8m-8-8c0 5 4 8 8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M24 9v18m0 0c0 5 4 8 8 8m-8-8c0 5 4 8 8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M36 9v14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'),
  },
  blast: {
    name: 'Blast',
    color: '#f2643b',
    ink: '#2c0a04',
    effect: 'Explodes after 0.8s, clearing 3x3x3.',
    icon: icon('<path d="M24 5l4.5 9.5L38 9l-4 10 9.5 5-9.5 4 4 10-9.5-5.5L24 43l-4.5-10.5L10 38l4-10-9.5-4 9.5-5-4-10 9.5 5.5Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="24" cy="24" r="5" fill="currentColor"/>'),
  },
  anchor: {
    name: 'Anchor',
    color: '#b06bff',
    ink: '#1c0a30',
    effect: 'A fall returns you here, then it is spent.',
    icon: icon('<path d="M24 4 36 20 24 44 12 20Z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><path d="M24 4v40M12 20h24" stroke="currentColor" stroke-width="1.5" opacity=".7"/><path d="M18 20 24 10l6 10-6 6Z" fill="currentColor" opacity=".85"/>'),
  },
};

export const CARD_IDS = ['stone', 'beam', 'spring', 'grip', 'blast', 'anchor'];

const BLOCK_OF = {
  stone: STONE,
  beam: BEAM,
  spring: SPRING,
  grip: GRIP,
  blast: BLAST,
  anchor: ANCHOR,
};

function coversPlayer(player, x, y, z) {
  const p = player.position;
  const reach = PLAYER.halfWidth + 0.001;
  return (
    p.x + reach > x && p.x - reach < x + 1 &&
    p.y + PLAYER.height > y && p.y < y + 1 &&
    p.z + reach > z && p.z - reach < z + 1
  );
}

function canPlace(world, player, x, y, z) {
  if (y < 1 || y > 250) return false;
  if (world.get(x, y, z) !== AIR) return false;
  return !coversPlayer(player, x, y, z);
}

function targetSpot(target) {
  return {
    x: target.x + target.normal.x,
    y: target.y + target.normal.y,
    z: target.z + target.normal.z,
  };
}

/** The horizontal direction the player is looking, snapped to one axis. */
function horizontalAim(aim) {
  if (Math.abs(aim.x) >= Math.abs(aim.z)) return { x: Math.sign(aim.x) || 1, z: 0 };
  return { x: 0, z: Math.sign(aim.z) || 1 };
}

function put(ctx, x, y, z, blockId) {
  ctx.world.set(x, y, z, blockId);
  ctx.mesher.markDirty(x, y, z);
}

const FAIL_NO_TARGET = { ok: false, message: 'Aim at a block to play that card' };

/**
 * Resolve one card into the world. Context: { world, mesher, player, target, aim, blasts,
 * anchors }. Returns { ok, message } — an unplayable card is not spent.
 */
export function playCard(cardId, ctx) {
  const { player, target, aim } = ctx;
  if (!target) return FAIL_NO_TARGET;
  const spot = targetSpot(target);

  switch (cardId) {
    case 'stone': {
      if (!canPlace(ctx.world, player, spot.x, spot.y, spot.z)) return { ok: false, message: 'No room for a stone block there' };
      put(ctx, spot.x, spot.y, spot.z, STONE);
      return { ok: true, message: 'Stone placed' };
    }

    case 'beam': {
      const dir = horizontalAim(aim);
      let laid = 0;
      for (let step = 0; step < 3; step += 1) {
        const x = spot.x + dir.x * step;
        const z = spot.z + dir.z * step;
        if (!canPlace(ctx.world, player, x, spot.y, z)) continue;
        put(ctx, x, spot.y, z, BEAM);
        laid += 1;
      }
      if (laid === 0) return { ok: false, message: 'The beam has nowhere to go' };
      return { ok: true, message: `Beam laid — ${laid} plank${laid === 1 ? '' : 's'}` };
    }

    case 'spring': {
      if (!canPlace(ctx.world, player, spot.x, spot.y, spot.z)) return { ok: false, message: 'No room for the spring' };
      put(ctx, spot.x, spot.y, spot.z, SPRING);
      return { ok: true, message: 'Spring pad set — bounce high' };
    }

    case 'grip': {
      if (target.normal.y !== 0) return { ok: false, message: 'A grip only holds a vertical wall' };
      if (!canPlace(ctx.world, player, spot.x, spot.y, spot.z)) return { ok: false, message: 'That wall face is blocked' };
      put(ctx, spot.x, spot.y, spot.z, GRIP);
      return { ok: true, message: 'Grip fixed to the wall' };
    }

    case 'blast': {
      if (!canPlace(ctx.world, player, spot.x, spot.y, spot.z)) return { ok: false, message: 'No room for the blast charge' };
      put(ctx, spot.x, spot.y, spot.z, BLAST);
      ctx.blasts.push({ x: spot.x, y: spot.y, z: spot.z, time: 0.8 });
      return { ok: true, message: 'Blast lit — stand back' };
    }

    case 'anchor': {
      if (!canPlace(ctx.world, player, spot.x, spot.y, spot.z)) return { ok: false, message: 'No room for the anchor' };
      put(ctx, spot.x, spot.y, spot.z, ANCHOR);
      ctx.anchors.push({
        x: spot.x,
        y: spot.y,
        z: spot.z,
        point: { x: spot.x + 0.5, y: spot.y + 1.001, z: spot.z + 0.5 },
      });
      return { ok: true, message: 'Anchor crystal set' };
    }

    default:
      return { ok: false, message: 'Unknown card' };
  }
}
