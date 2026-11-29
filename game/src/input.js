// Keyboard and mouse for DRAWSTONE: held keys, one-shot key presses, pointer-lock mouse look,
// and mine/place clicks. It only collects what the player does; the game decides what it means.

export class Input {
  constructor(canvas, onLockChange = () => {}) {
    this.canvas = canvas;
    this.onLockChange = onLockChange;
    this.held = new Set();
    this.pressed = new Set();
    this.look = { x: 0, y: 0 };
    this.mineHeld = false;
    this.placeHeld = false;
    this.mineQueued = false;
    this.placeQueued = 0;
    this.locked = false;
    this.bind();
  }

  bind() {
    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      this.held.add(event.code);
      this.pressed.add(event.code);
      if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    });
    window.addEventListener('keyup', (event) => {
      this.held.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.held.clear();
      this.mineHeld = false;
      this.placeHeld = false;
    });

    this.canvas.addEventListener('mousedown', (event) => {
      if (!this.locked) {
        this.requestLock();
        return;
      }
      if (event.button === 0) {
        this.mineHeld = true;
        this.mineQueued = true;
      } else if (event.button === 2) {
        this.placeHeld = true;
        // Counted, not collapsed to one: a burst of right clicks is that many cards to play.
        this.placeQueued += 1;
      }
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) this.mineHeld = false;
      if (event.button === 2) this.placeHeld = false;
    });
    window.addEventListener('contextmenu', (event) => event.preventDefault());

    document.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.look.x += event.movementX;
      this.look.y += event.movementY;
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) {
        this.held.clear();
        this.mineHeld = false;
        this.placeHeld = false;
      }
      this.onLockChange(this.locked);
    });
  }

  requestLock() {
    if (document.pointerLockElement !== this.canvas) this.canvas.requestPointerLock?.();
  }

  isDown(code) {
    return this.held.has(code);
  }

  /** Forget presses made while the game was paused. */
  clearPresses() {
    this.pressed.clear();
    this.look.x = 0;
    this.look.y = 0;
  }

  /** True once for each press of the key, then forgotten. */
  takePress(code) {
    if (!this.pressed.has(code)) return false;
    this.pressed.delete(code);
    return true;
  }

  /** The card slot whose number key (1, 2 or 3) was just pressed, or -1. */
  takeCardSlot() {
    for (let slot = 0; slot < 3; slot += 1) {
      if (this.takePress(`Digit${slot + 1}`) || this.takePress(`Numpad${slot + 1}`)) return slot;
    }
    return -1;
  }

  /** True once for a press of B, the altar's burn key. */
  takeBurn() {
    return this.takePress('KeyB');
  }

  /** Mouse movement since the last call, in pixels. */
  takeLook() {
    const look = { x: this.look.x, y: this.look.y };
    this.look.x = 0;
    this.look.y = 0;
    return look;
  }

  takeMine() {
    if (!this.mineQueued) return false;
    this.mineQueued = false;
    return true;
  }

  takePlace() {
    if (this.placeQueued <= 0) return false;
    this.placeQueued -= 1;
    return true;
  }
}
