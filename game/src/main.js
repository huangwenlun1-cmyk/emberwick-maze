// main.js — Emberwick's game loop and rules: smooth lantern-keeper movement
// with wall collision, click-to-walk waypoints, oil that burns down as light,
// keys that unlock the exit gate, chalk marks, a compass pulse, patrolling
// wisp sentries, scoring, and the title / pause / complete / game-over flow.

import { createLevel, revealAround, exploredFraction } from './world.js';
import { isWallTile, findPath, junctionTiles } from './maze-gen.js';
import { InputState } from './input.js';
import { LanternAudio } from './audio.js';
import { ParticleField } from './particles.js';
import {
  drawMazeScene, lanternRadius, cameraFor, screenToWorld, VIEW,
} from './render.js';
import { drawMinimap } from './minimap.js';
import {
  drawTopBar, drawSidebar, drawControlsFooter, drawTouchPads,
  drawTitleScreen, drawPausePanel, drawLevelCompletePanel, drawGameOverPanel,
} from './hud.js';
import { setupShot } from './shots.js';

const WALK_SPEED = 3.45;      // tiles per second
const SPRINT_SPEED = 5.3;
const PLAYER_RADIUS = 0.30;
const COMPASS_PULSE_SECONDS = 2.6;
const COMPASS_COOLDOWN_SECONDS = 8;

class EmberwickGame {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = new InputState(canvas);
    this.audio = new LanternAudio();
    this.particles = new ParticleField();

    const params = new URLSearchParams(window.location.search);
    const seedParam = Number(params.get('seed'));
    this.baseSeed = Number.isFinite(seedParam) && seedParam > 0
      ? Math.floor(seedParam)
      : Math.floor(Math.random() * 1000000000) + 1;
    this.shotMode = null;

    this.state = 'title';
    this.level = 1;
    this.score = 0;
    this.runTime = 0;
    this.totalSteps = 0;
    this.totalEmbers = 0;
    this.lastLevelStats = null;
    this.flashTimer = 0;
    this.message = '';
    this.messageTimer = 0;
    this.compassPulse = 0;
    this.compassCooldown = 0;
    this.compassCooldownMax = COMPASS_COOLDOWN_SECONDS;
    this.compassTarget = null;
    this.waypoint = null;
    this.waypointPath = [];
    this.invulnerableTimer = 0;
    this.lockedMessageCooldown = 0;
    this.emberCombo = 0;
    this.emberComboTimer = 0;

    this.loadLevel(1);

    const shot = params.get('shot');
    if (shot) setupShot(this, shot);

    this.lastTimestamp = performance.now();
    this.visualTime = 0;
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---- level lifecycle ----------------------------------------------------

  loadLevel(level) {
    this.level = level;
    this.world = createLevel(this.baseSeed, level);
    this.player = {
      x: this.world.start.tx + 0.5,
      y: this.world.start.ty + 0.5,
      facing: 1,
      moving: false,
      sprinting: false,
      tileTx: this.world.start.tx,
      tileTy: this.world.start.ty,
    };
    this.levelTime = 0;
    this.steps = 0;
    this.embersCollected = 0;
    this.keysHeld = 0;
    this.oil = 100;
    this.waypoint = null;
    this.waypointPath = [];
    this.compassPulse = 0;
    this.compassCooldown = 0;
    this.compassTarget = null;
    this.invulnerableTimer = 0;
    this.particles.clear();
    revealAround(this.world, this.player.x, this.player.y, lanternRadius(this));
  }

  startRunAtLevel(level) {
    this.score = 0;
    this.runTime = 0;
    this.totalSteps = 0;
    this.totalEmbers = 0;
    this.loadLevel(level);
  }

  startNewRun() {
    this.startRunAtLevel(1);
    this.state = 'playing';
    this.say('Find the brass key — mind your oil');
    this.audio.uiClick();
  }

  chartedPercent() {
    return exploredFraction(this.world) * 100;
  }

  say(text) {
    this.message = text;
    this.messageTimer = 3.2;
  }

  // ---- per-frame ----------------------------------------------------------

  frame(timestamp) {
    const dt = Math.min(0.05, (timestamp - this.lastTimestamp) / 1000);
    this.lastTimestamp = timestamp;
    this.visualTime += dt;
    if (this.input.anyInteraction) this.audio.ensureStarted();
    this.handleMetaKeys();
    this.handleClicks();
    if (this.state === 'playing' && !this.shotMode) this.update(dt);
    if (this.shotMode) this.particles.update(dt * 0.4);
    this.draw();
    this.input.endFrame();
    requestAnimationFrame((t) => this.frame(t));
  }

  handleMetaKeys() {
    const input = this.input;
    if (input.wasPressed('KeyM')) {
      const muted = this.audio.toggleMute();
      this.say(muted ? 'Sound off' : 'Sound on');
    }
    if (this.state === 'title') {
      if (input.wasPressed('Enter') || input.wasPressed('Space')) this.startNewRun();
      return;
    }
    if (this.state === 'levelComplete') {
      if (input.wasPressed('Enter') || input.wasPressed('Space')) {
        this.loadLevel(this.level + 1);
        this.state = 'playing';
        this.say(`Level ${this.level} — ${this.world.theme.name}`);
        this.audio.uiClick();
      }
      return;
    }
    if (this.state === 'gameOver') {
      if (input.wasPressed('Enter') || input.wasPressed('Space')) this.startNewRun();
      return;
    }
    if (input.wasPressed('KeyP') || input.wasPressed('Escape')) {
      this.state = this.state === 'paused' ? 'playing' : 'paused';
      this.audio.uiClick();
    }
  }

  handleClicks() {
    for (const click of this.input.drainClicks()) {
      if (this.state === 'title' || this.state === 'gameOver') {
        this.startNewRun();
        continue;
      }
      if (this.state === 'levelComplete') {
        this.loadLevel(this.level + 1);
        this.state = 'playing';
        continue;
      }
      if (this.state !== 'playing') continue;
      const inView = click.x >= VIEW.x && click.x <= VIEW.x + VIEW.w
        && click.y >= VIEW.y && click.y <= VIEW.y + VIEW.h;
      if (!inView) continue;
      const worldPoint = screenToWorld(cameraFor(this), click.x, click.y);
      const tx = Math.floor(worldPoint.x);
      const ty = Math.floor(worldPoint.y);
      if (!isWallTile(this.world.maze, tx, ty)) {
        this.setWaypoint(tx, ty);
        this.audio.uiClick();
      }
    }
  }

  // Click-to-walk: pathfind through the maze and stroll there hands-free.
  setWaypoint(tx, ty) {
    const fromTx = Math.floor(this.player.x);
    const fromTy = Math.floor(this.player.y);
    const path = findPath(this.world.maze, fromTx, fromTy, tx, ty);
    if (!path || path.length < 2) {
      this.waypoint = null;
      this.waypointPath = [];
      return false;
    }
    this.waypoint = { tx, ty };
    this.waypointPath = path.slice(1);
    return true;
  }

  clearWaypoint() {
    this.waypoint = null;
    this.waypointPath = [];
  }

  // ---- simulation ---------------------------------------------------------

  update(dt) {
    this.levelTime += dt;
    this.runTime += dt;
    if (this.messageTimer > 0) this.messageTimer -= dt;
    if (this.flashTimer > 0) this.flashTimer -= dt;
    if (this.invulnerableTimer > 0) this.invulnerableTimer -= dt;
    if (this.lockedMessageCooldown > 0) this.lockedMessageCooldown -= dt;
    if (this.compassPulse > 0) this.compassPulse -= dt;
    if (this.compassCooldown > 0) this.compassCooldown -= dt;
    if (this.emberComboTimer > 0) {
      this.emberComboTimer -= dt;
      if (this.emberComboTimer <= 0) this.emberCombo = 0;
    }

    this.handleActionKeys();
    this.movePlayer(dt);
    this.burnOil(dt);
    this.updateSentries(dt);
    this.collectPickups();
    this.checkExitGate();
    revealAround(this.world, this.player.x, this.player.y, lanternRadius(this) + 0.6);
    this.particles.lanternSparks(this.player.x, this.player.y, dt, this.player.sprinting);
    this.particles.gateMotes(this.world.exit.tx + 0.5, this.world.exit.ty + 0.5, dt);
    this.particles.update(dt);
  }

  handleActionKeys() {
    if (this.input.wasPressed('Space') || this.input.wasPressed('KeyC')) {
      this.toggleChalkMark();
    }
    if (this.input.wasPressed('KeyQ') || this.input.wasPressed('KeyE')) {
      this.fireCompass();
    }
  }

  // Chalk an X on the floor (or rub it out) so a junction reads as "tried".
  toggleChalkMark() {
    const key = `${Math.floor(this.player.x)},${Math.floor(this.player.y)}`;
    if (this.world.chalkMarks.has(key)) {
      this.world.chalkMarks.delete(key);
      this.say('Chalk mark rubbed out');
    } else {
      this.world.chalkMarks.add(key);
      this.say('Chalk X marked — this way is tried');
      this.audio.chalkMark();
    }
  }

  // A brief pulse that points at the nearest key, or the gate once unlocked.
  fireCompass() {
    if (this.compassCooldown > 0 && this.state === 'playing' && !this.shotMode) {
      this.say('Compass still recharging…');
      return false;
    }
    let target = null;
    let bestDist = Infinity;
    for (const key of this.world.keys) {
      if (key.taken) continue;
      const d = Math.hypot(key.x - this.player.x, key.y - this.player.y);
      if (d < bestDist) {
        bestDist = d;
        target = { x: key.x, y: key.y, label: 'KEY' };
      }
    }
    if (!target) {
      target = {
        x: this.world.exit.tx + 0.5,
        y: this.world.exit.ty + 0.5,
        label: 'EXIT',
      };
    }
    this.compassTarget = target;
    this.compassPulse = COMPASS_PULSE_SECONDS;
    this.compassCooldown = COMPASS_COOLDOWN_SECONDS;
    this.audio.compassPulse();
    return true;
  }

  movePlayer(dt) {
    const manual = this.input.moveVector();
    const sprinting = this.input.isSprinting() && this.oil > 1;
    let vx = manual.x;
    let vy = manual.y;

    if (Math.hypot(vx, vy) > 0.01) {
      this.clearWaypoint(); // hands on keys always win over the waypoint
    } else if (this.waypointPath.length > 0) {
      const step = this.waypointPath[0];
      const dx = step.tx + 0.5 - this.player.x;
      const dy = step.ty + 0.5 - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.08) {
        this.waypointPath.shift();
        if (this.waypointPath.length === 0) this.clearWaypoint();
      } else {
        vx = dx / dist;
        vy = dy / dist;
      }
    }

    const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
    this.player.sprinting = sprinting && Math.hypot(vx, vy) > 0.01;
    this.player.moving = Math.hypot(vx, vy) > 0.01;
    if (!this.player.moving) return;
    if (Math.abs(vx) > 0.05) this.player.facing = vx > 0 ? 1 : -1;

    const beforeX = this.player.x;
    const beforeY = this.player.y;
    this.tryMoveAxis(vx * speed * dt, 0);
    this.tryMoveAxis(0, vy * speed * dt);
    const moved = Math.hypot(this.player.x - beforeX, this.player.y - beforeY);
    if (moved < speed * dt * 0.25) this.audio.bumpWall();
    else this.audio.footstep(this.player.sprinting);

    // Count a step each time the keeper crosses into a new tile.
    const tx = Math.floor(this.player.x);
    const ty = Math.floor(this.player.y);
    if (tx !== this.player.tileTx || ty !== this.player.tileTy) {
      this.player.tileTx = tx;
      this.player.tileTy = ty;
      this.steps++;
      this.totalSteps++;
    }
  }

  // Circle-vs-walls, one axis at a time so you slide along hedge corners.
  tryMoveAxis(dx, dy) {
    const nextX = this.player.x + dx;
    const nextY = this.player.y + dy;
    const r = PLAYER_RADIUS;
    const corners = [
      [nextX - r, nextY - r], [nextX + r, nextY - r],
      [nextX - r, nextY + r], [nextX + r, nextY + r],
    ];
    for (const [cx, cy] of corners) {
      if (isWallTile(this.world.maze, Math.floor(cx), Math.floor(cy))) return;
    }
    this.player.x = nextX;
    this.player.y = nextY;
  }

  burnOil(dt) {
    let drain = this.world.recipe.oilDrainPerSecond;
    if (this.player.sprinting) drain += 2.1; // sprinting flares the flame
    this.oil -= drain * dt;
    if (this.oil <= 0) {
      this.oil = 0;
      this.state = 'gameOver';
      this.audio.gameOver();
    }
  }

  updateSentries(dt) {
    for (const sentry of this.world.sentries) {
      if (sentry.waitTimer > 0) {
        sentry.waitTimer -= dt;
        continue;
      }
      if (sentry.path.length === 0) {
        sentry.path = this.nextPatrolPath(sentry);
        if (sentry.path.length === 0) {
          sentry.waitTimer = 1;
          continue;
        }
      }
      const step = sentry.path[0];
      const dx = step.tx + 0.5 - sentry.x;
      const dy = step.ty + 0.5 - sentry.y;
      const dist = Math.hypot(dx, dy);
      const travel = sentry.speed * dt;
      if (dist <= travel) {
        sentry.x = step.tx + 0.5;
        sentry.y = step.ty + 0.5;
        sentry.path.shift();
        if (sentry.path.length === 0) sentry.waitTimer = 0.6 + Math.random() * 1.2;
      } else {
        sentry.x += (dx / dist) * travel;
        sentry.y += (dy / dist) * travel;
      }
      this.checkSentryCatch(sentry);
    }
  }

  // Patrol between junctions far from home, so wisps sweep the corridors.
  nextPatrolPath(sentry) {
    const junctions = junctionTiles(this.world.maze);
    if (junctions.length === 0) return [];
    for (let attempt = 0; attempt < 8; attempt++) {
      const target = junctions[Math.floor(Math.random() * junctions.length)];
      const gap = Math.abs(target.tx - Math.floor(sentry.x))
        + Math.abs(target.ty - Math.floor(sentry.y));
      if (gap < 7) continue;
      const path = findPath(this.world.maze,
        Math.floor(sentry.x), Math.floor(sentry.y), target.tx, target.ty);
      if (path && path.length > 2) return path.slice(1);
    }
    return [];
  }

  checkSentryCatch(sentry) {
    if (this.invulnerableTimer > 0 || this.state !== 'playing') return;
    const dist = Math.hypot(sentry.x - this.player.x, sentry.y - this.player.y);
    if (dist > 0.55) return;
    // Caught: back to the level entrance, +15s on the clock, oil keeps burning.
    this.flashTimer = 0.7;
    this.invulnerableTimer = 2.5;
    this.levelTime += 15;
    this.runTime += 15;
    this.player.x = this.world.start.tx + 0.5;
    this.player.y = this.world.start.ty + 0.5;
    this.player.tileTx = this.world.start.tx;
    this.player.tileTy = this.world.start.ty;
    this.clearWaypoint();
    this.say('A wisp caught you! Back to the entrance (+15s)');
    this.audio.sentryCatch();
    this.particles.burst(this.player.x, this.player.y, '#b79aff', 26, 2.2);
  }

  collectPickups() {
    const reach = 0.58;
    for (const ember of this.world.embers) {
      if (ember.taken) continue;
      if (Math.hypot(ember.x - this.player.x, ember.y - this.player.y) > reach) continue;
      ember.taken = true;
      this.embersCollected++;
      this.totalEmbers++;
      this.emberCombo++;
      this.emberComboTimer = 4;
      const gained = 25 + Math.min(this.emberCombo - 1, 8) * 5;
      this.score += gained;
      this.audio.pickupEmber(this.emberCombo);
      this.particles.burst(ember.x, ember.y, '#ffb84d', 12, 1.5);
      this.say(`Ember +${gained}${this.emberCombo > 2 ? `  (combo x${this.emberCombo})` : ''}`);
    }
    for (const flask of this.world.flasks) {
      if (flask.taken) continue;
      if (Math.hypot(flask.x - this.player.x, flask.y - this.player.y) > reach) continue;
      flask.taken = true;
      this.oil = Math.min(100, this.oil + 38);
      this.score += 10;
      this.audio.pickupFlask();
      this.particles.burst(flask.x, flask.y, '#7fd4f2', 14, 1.4);
      this.say('Oil flask +38 — the lantern flares brighter');
    }
    for (const key of this.world.keys) {
      if (key.taken) continue;
      if (Math.hypot(key.x - this.player.x, key.y - this.player.y) > reach) continue;
      key.taken = true;
      this.keysHeld++;
      this.score += 100;
      this.audio.pickupKey();
      this.particles.burst(key.x, key.y, '#ffd95a', 24, 2);
      if (this.keysHeld >= this.world.recipe.keysNeeded) {
        this.say('Gate unlocked — reach the EXIT!');
        this.audio.gateUnlocked();
      } else {
        this.say(`Brass key ${this.keysHeld} of ${this.world.recipe.keysNeeded} — one more to find`);
      }
    }
  }

  checkExitGate() {
    const exitX = this.world.exit.tx + 0.5;
    const exitY = this.world.exit.ty + 0.5;
    const dist = Math.hypot(exitX - this.player.x, exitY - this.player.y);
    if (dist > 0.62) return;
    if (this.keysHeld >= this.world.recipe.keysNeeded) {
      this.finishLevel();
      this.state = 'levelComplete';
      this.audio.levelComplete();
      this.particles.burst(exitX, exitY, '#7dffbe', 42, 2.6);
    } else if (this.lockedMessageCooldown <= 0) {
      this.lockedMessageCooldown = 2.5;
      const missing = this.world.recipe.keysNeeded - this.keysHeld;
      this.say(`Locked. ${missing} brass key${missing > 1 ? 's' : ''} still missing — try Q compass`);
      this.audio.bumpWall();
    }
  }

  finishLevel() {
    const oilBonus = Math.round(this.oil) * 2;
    const timeBonus = Math.max(0, 320 - Math.round(this.levelTime) * 2);
    this.score += oilBonus + timeBonus + 150;
    this.lastLevelStats = {
      level: this.level,
      themeName: this.world.theme.name,
      time: this.levelTime,
      steps: this.steps,
      embers: this.embersCollected,
      charted: exploredFraction(this.world),
      oilLeft: this.oil,
      oilBonus,
      timeBonus,
    };
  }

  // ---- drawing --------------------------------------------------------------

  draw() {
    const ctx = this.ctx;
    ctx.fillStyle = '#0b0e1a';
    ctx.fillRect(0, 0, 1280, 720);
    drawMazeScene(ctx, this, this.visualTime);
    drawMinimap(ctx, this, this.visualTime);
    drawSidebar(ctx, this, this.visualTime);
    drawTopBar(ctx, this);
    drawControlsFooter(ctx, this);
    if (this.state === 'playing') drawTouchPads(ctx, this.input);
    if (this.state === 'title') drawTitleScreen(ctx, this, this.visualTime);
    if (this.state === 'paused') drawPausePanel(ctx, this);
    if (this.state === 'levelComplete') drawLevelCompletePanel(ctx, this, this.visualTime);
    if (this.state === 'gameOver') drawGameOverPanel(ctx, this, this.visualTime);
  }
}

const canvas = document.getElementById('game-canvas');
const game = new EmberwickGame(canvas);
// Exposed for automated play-testing (position/state assertions).
window.__emberwick = game;
