// The hand at the bottom of the screen: three large HTML cards, each in its own colour with an
// icon, a name and one line of rules. The selected card sits raised; a freshly drawn card drops in
// with a "DRAWN" stamp so a play and a draw are visible at a glance.
import { CARDS } from './cardEffects.js';

const KEY_LABELS = ['1', '2', '3'];

/** The face of one card, shared by the hand and the altar's offer. */
export function cardFaceHtml(cardId) {
  const card = CARDS[cardId];
  return `
    <div class="card-glyph">${card.icon}</div>
    <div class="card-name">${card.name}</div>
    <div class="card-effect">${card.effect}</div>
  `;
}

function cardStyle(cardId) {
  const card = CARDS[cardId];
  return `--c:${card.color};--ink:${card.ink}`;
}

export class CardHand {
  constructor(root) {
    this.root = root;
    this.slots = [];
    this.flashTimer = 0;
    this.render([], 0);
  }

  render(hand, selected) {
    this.root.innerHTML = hand
      .map(
        (cardId, index) => `
      <div class="hand-card${index === selected ? ' selected' : ''}" style="${cardStyle(cardId)}">
        <span class="slot-key">${KEY_LABELS[index] ?? ''}</span>
        <span class="stamp">DRAWN</span>
        ${cardFaceHtml(cardId)}
      </div>`,
      )
      .join('');
    this.slots = Array.from(this.root.children);
  }

  /** Make one card drop in with the DRAWN stamp. */
  flash(index) {
    const slot = this.slots[index];
    if (!slot) return;
    slot.classList.remove('drawn');
    void slot.offsetWidth;
    slot.classList.add('drawn');
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => slot.classList.remove('drawn'), 950);
  }
}
