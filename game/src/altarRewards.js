// The altar on every fifteenth floor. Walking into one stops the climb and offers three cards
// to add to the deck — or the player can burn one of the deck's cards instead. The offer is HTML
// over the still-locked game: no cursor, no pause menu, just keys 1/2/3 or B.
import { CARDS } from './cardEffects.js';
import { cardFaceHtml } from './cardHand.js';
import { FLOOR_STEP, TOWER_HEIGHT } from './towerGenerator.js';

const TOUCH_RADIUS = 2.7;
const TOUCH_HEIGHT = 2.8;

export class AltarRewards {
  constructor(root) {
    this.root = root;
    this.used = new Set();
    this.open = false;
    this.floorY = 0;
    this.choices = [];
  }

  reset() {
    this.used.clear();
    this.open = false;
    this.choices = [];
    this.root.classList.remove('show');
    this.root.innerHTML = '';
  }

  /** The lowest altar the player is touching and has not used, or null. */
  touchedAt(position) {
    for (let floorY = 0; floorY <= TOWER_HEIGHT; floorY += FLOOR_STEP) {
      if (this.used.has(floorY)) continue;
      if (Math.abs(position.y - (floorY + 1)) > TOUCH_HEIGHT) continue;
      if (Math.hypot(position.x - 0.5, position.z - 0.5) > TOUCH_RADIUS) continue;
      this.used.add(floorY);
      return floorY;
    }
    return null;
  }

  show(floorY, choices, counts) {
    this.open = true;
    this.floorY = floorY;
    this.choices = choices;
    this.root.innerHTML = `
      <div class="altar-panel">
        <div class="altar-kicker">Altar · floor ${Math.floor(floorY / FLOOR_STEP)}</div>
        <h2>Take a card</h2>
        <div class="altar-choices">
          ${choices
            .map(
              (cardId, index) => `
            <div class="altar-choice" style="--c:${CARDS[cardId].color};--ink:${CARDS[cardId].ink}">
              <span class="choice-key">${index + 1}</span>
              ${cardFaceHtml(cardId)}
            </div>`,
            )
            .join('')}
        </div>
        <p class="altar-hint"><b>1 2 3</b> add a card to your deck &nbsp;·&nbsp; <b>B</b> burn one card from the deck instead</p>
        <p class="altar-counts">Deck ${counts.deck} &nbsp;·&nbsp; Discard ${counts.discard}</p>
      </div>`;
    this.root.classList.add('show');
  }

  hide() {
    this.open = false;
    this.root.classList.remove('show');
    this.root.innerHTML = '';
  }
}
