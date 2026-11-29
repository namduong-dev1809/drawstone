// DRAWSTONE's twist: the blocks you can place live in a deck of cards. The deck holds at most
// twelve cards, three are in hand, and every card played goes to the discard. When the deck runs
// dry the discard is shuffled back in, so the hand never runs out while cards remain anywhere.
import { CARD_IDS } from './cardEffects.js';

export const MAX_DECK = 12;
export const HAND_SIZE = 3;
const STARTING_DECK = ['stone', 'stone', 'stone', 'stone', 'stone', 'stone'];

function shuffled(cards, random) {
  const copy = cards.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function randomCardId(random = Math.random) {
  return CARD_IDS[Math.floor(random() * CARD_IDS.length)];
}

export class DeckManager {
  constructor(random = Math.random) {
    this.random = random;
    this.deck = [];
    this.hand = [];
    this.discard = [];
    this.selected = 0;
    this.reset();
  }

  /** A fresh climb: six Stone cards, shuffled, with three in hand. */
  reset() {
    this.deck = shuffled(STARTING_DECK, this.random);
    this.hand = [];
    this.discard = [];
    this.selected = 0;
    while (this.hand.length < HAND_SIZE) {
      if (!this.drawIntoHand()) break;
    }
  }

  /** Move the discard back under the deck once it is empty. */
  reshuffle() {
    if (this.discard.length === 0) return false;
    this.deck = shuffled(this.discard, this.random);
    this.discard = [];
    return true;
  }

  drawIntoHand() {
    if (this.hand.length >= HAND_SIZE) return null;
    if (this.deck.length === 0) this.reshuffle();
    if (this.deck.length === 0) return null;
    const card = this.deck.pop();
    this.hand.push(card);
    return card;
  }

  select(index) {
    if (index < 0 || index >= this.hand.length) return false;
    this.selected = index;
    return true;
  }

  selectedCard() {
    return this.hand[this.selected] ?? null;
  }

  /**
   * Play the selected card: it goes on the discard and a new card is drawn into its slot.
   * Returns the card played and the card drawn (null if nothing was left to draw).
   */
  playSelected() {
    const card = this.hand[this.selected];
    if (!card) return null;
    this.discard.push(card);
    this.hand.splice(this.selected, 1);
    const drawn = this.drawIntoHand();
    if (this.selected >= this.hand.length) this.selected = Math.max(0, this.hand.length - 1);
    return { card, drawn };
  }

  /** A new card from a mined rune goes into the deck, or the discard when the deck is full. */
  addCard(cardId) {
    if (this.deck.length < MAX_DECK) {
      this.deck.push(cardId);
      return 'deck';
    }
    this.discard.push(cardId);
    return 'discard';
  }

  /** Burn a random card out of the deck, falling back to the discard pile. */
  burnCard() {
    const pile = this.deck.length > 0 ? this.deck : this.discard;
    if (pile.length === 0) return null;
    return pile.splice(Math.floor(this.random() * pile.length), 1)[0];
  }

  get counts() {
    return { deck: this.deck.length, hand: this.hand.length, discard: this.discard.length };
  }
}
