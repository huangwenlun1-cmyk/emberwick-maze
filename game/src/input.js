// input.js — keyboard, mouse waypoint clicks and on-screen touch buttons,
// gathered into one small state object the game loop reads each frame.

export class InputState {
  constructor(canvas) {
    this.canvas = canvas;
    this.keysDown = new Set();
    this.pressedThisFrame = new Set();
    this.clickQueue = [];
    this.touchVector = { x: 0, y: 0 };
    this.anyInteraction = false;
    this.touchSeen = false;
    this.bindKeyboard();
    this.bindMouse();
    this.bindTouchButtons();
  }

  bindKeyboard() {
    window.addEventListener('keydown', (event) => {
      const code = event.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressedThisFrame.add(code);
      this.keysDown.add(code);
      this.anyInteraction = true;
    });
    window.addEventListener('keyup', (event) => {
      this.keysDown.delete(event.code);
    });
    window.addEventListener('blur', () => this.keysDown.clear());
  }

  bindMouse() {
    this.canvas.addEventListener('pointerdown', (event) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * this.canvas.width;
      const y = ((event.clientY - rect.top) / rect.height) * this.canvas.height;
      this.clickQueue.push({ x, y, button: event.button });
      this.anyInteraction = true;
    });
  }

  // Four invisible-but-drawn pads in the lower corners for touch play; the
  // renderer draws them faintly and hit-testing happens here.
  bindTouchButtons() {
    this.touchPads = [
      { id: 'up', x: 86, y: 596, r: 30, dx: 0, dy: -1 },
      { id: 'down', x: 86, y: 668, r: 30, dx: 0, dy: 1 },
      { id: 'left', x: 38, y: 632, r: 30, dx: -1, dy: 0 },
      { id: 'right', x: 134, y: 632, r: 30, dx: 1, dy: 0 },
    ];
    const updateTouch = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * this.canvas.width;
      const y = ((event.clientY - rect.top) / rect.height) * this.canvas.height;
      this.touchVector = { x: 0, y: 0 };
      for (const pad of this.touchPads) {
        const d = Math.hypot(x - pad.x, y - pad.y);
        if (d <= pad.r + 8) this.touchVector = { x: pad.dx, y: pad.dy };
      }
    };
    this.canvas.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch') { this.touchSeen = true; updateTouch(event); }
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' && event.buttons > 0) updateTouch(event);
    });
    this.canvas.addEventListener('pointerup', () => {
      this.touchVector = { x: 0, y: 0 };
    });
  }

  // Movement intent from WASD / arrows / touch, normalised to length <= 1.
  moveVector() {
    let x = this.touchVector.x;
    let y = this.touchVector.y;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) x -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) x += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) y -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) y += 1;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  }

  isSprinting() {
    return this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight');
  }

  wasPressed(code) {
    return this.pressedThisFrame.has(code);
  }

  drainClicks() {
    const clicks = this.clickQueue;
    this.clickQueue = [];
    return clicks;
  }

  endFrame() {
    this.pressedThisFrame.clear();
  }
}
