// render.js — draws the maze itself: chequered stone floor, hedge/stone walls
// with lit top faces and drop shadows, the lantern-keeper, keys, embers, oil
// flasks, chalk marks, wisp sentries, the exit gate, and the fog of darkness
// that the lantern pushes back. Explored tiles stay dimly remembered;
// unexplored tiles are near-black silhouettes.

import { isWallTile } from './maze-gen.js';
import { isExplored } from './world.js';

export const VIEW = { x: 20, y: 80, w: 884, h: 596 };
export const TILE_PX = 34;

export function cameraFor(game) {
  const mazePxW = game.world.maze.width * TILE_PX;
  const mazePxH = game.world.maze.height * TILE_PX;
  let camX = game.player.x * TILE_PX - VIEW.w / 2;
  let camY = game.player.y * TILE_PX - VIEW.h / 2;
  camX = clampCamera(camX, mazePxW, VIEW.w);
  camY = clampCamera(camY, mazePxH, VIEW.h);
  return { x: camX, y: camY };
}

function clampCamera(value, worldPx, viewPx) {
  if (worldPx <= viewPx) return (worldPx - viewPx) / 2;
  return Math.max(0, Math.min(value, worldPx - viewPx));
}

export function makeProjector(camera) {
  return (worldX, worldY) => ({
    x: VIEW.x + worldX * TILE_PX - camera.x,
    y: VIEW.y + worldY * TILE_PX - camera.y,
  });
}

export function screenToWorld(camera, screenX, screenY) {
  return {
    x: (screenX - VIEW.x + camera.x) / TILE_PX,
    y: (screenY - VIEW.y + camera.y) / TILE_PX,
  };
}

// How far the lantern currently reaches, in tiles: oil is light.
export function lanternRadius(game) {
  const oilFraction = Math.max(0, Math.min(1, game.oil / 100));
  return 2.6 + oilFraction * 4.6 + (game.compassPulse > 0 ? 0.8 : 0);
}

export function drawMazeScene(ctx, game, timeSeconds) {
  const { world } = game;
  const theme = world.theme;
  const camera = cameraFor(game);
  const project = makeProjector(camera);

  ctx.save();
  roundRectPath(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 12);
  ctx.clip();

  // Dusk backdrop behind everything.
  const sky = ctx.createLinearGradient(0, VIEW.y, 0, VIEW.y + VIEW.h);
  sky.addColorStop(0, theme.sky);
  sky.addColorStop(1, '#0d1020');
  ctx.fillStyle = sky;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  drawDistantStars(ctx, game, camera);

  const radius = lanternRadius(game);
  drawFloorTiles(ctx, game, camera, radius);
  drawChalkMarks(ctx, game, project);
  drawWaypointPath(ctx, game, project, timeSeconds);
  drawPickups(ctx, game, project, timeSeconds, radius);
  drawExitGate(ctx, game, project, timeSeconds);
  drawWallTiles(ctx, game, camera, radius);
  drawSentries(ctx, game, project, timeSeconds);
  drawLanternKeeper(ctx, game, project, timeSeconds);
  game.particles.draw(ctx, project, TILE_PX);
  drawDarkness(ctx, game, project, radius, timeSeconds);
  drawCompassArrow(ctx, game, project, timeSeconds);
  if (game.flashTimer > 0) drawCatchFlash(ctx, game);

  ctx.restore();

  // Frame around the playfield.
  ctx.strokeStyle = 'rgba(255, 217, 138, 0.35)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 12);
  ctx.stroke();
}

function visibleTileRange(camera, maze) {
  return {
    minTx: Math.max(0, Math.floor(camera.x / TILE_PX) - 1),
    maxTx: Math.min(maze.width - 1, Math.ceil((camera.x + VIEW.w) / TILE_PX) + 1),
    minTy: Math.max(0, Math.floor(camera.y / TILE_PX) - 1),
    maxTy: Math.min(maze.height - 1, Math.ceil((camera.y + VIEW.h) / TILE_PX) + 1),
  };
}

// Brightness of a tile: full inside the lantern, dim if remembered, dark if new.
function tileLight(game, tx, ty, radius) {
  const dx = tx + 0.5 - game.player.x;
  const dy = ty + 0.5 - game.player.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= radius) {
    const falloff = 1 - (dist / radius) * 0.28;
    return { level: falloff, remembered: false };
  }
  if (isExplored(game.world, tx, ty)) return { level: 0.68, remembered: true };
  return { level: 0.22, remembered: false };
}

function drawFloorTiles(ctx, game, camera, radius) {
  const { world } = game;
  const theme = world.theme;
  const range = visibleTileRange(camera, world.maze);
  for (let ty = range.minTy; ty <= range.maxTy; ty++) {
    for (let tx = range.minTx; tx <= range.maxTx; tx++) {
      if (isWallTile(world.maze, tx, ty)) continue;
      const sx = VIEW.x + tx * TILE_PX - camera.x;
      const sy = VIEW.y + ty * TILE_PX - camera.y;
      const light = tileLight(game, tx, ty, radius);
      ctx.globalAlpha = light.level;
      ctx.fillStyle = (tx + ty) % 2 === 0 ? theme.floorA : theme.floorB;
      ctx.fillRect(sx, sy, TILE_PX + 1, TILE_PX + 1);
      // Worn flagstone speckle, stable per tile so it does not shimmer.
      const speck = hashTile(tx, ty);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(sx + 4 + speck * 20, sy + 5 + ((speck * 37) % 1) * 20, 3, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(sx, sy + TILE_PX - 3, TILE_PX, 3);
    }
  }
  ctx.globalAlpha = 1;
}

function drawWallTiles(ctx, game, camera, radius) {
  const { world } = game;
  const theme = world.theme;
  const range = visibleTileRange(camera, world.maze);
  // Draw top-to-bottom so lower walls overlap the shadow of the row above.
  for (let ty = range.minTy; ty <= range.maxTy; ty++) {
    for (let tx = range.minTx; tx <= range.maxTx; tx++) {
      if (!isWallTile(world.maze, tx, ty)) continue;
      const sx = VIEW.x + tx * TILE_PX - camera.x;
      const sy = VIEW.y + ty * TILE_PX - camera.y;
      const light = tileLight(game, tx, ty, radius);
      const floorBelow = !isWallTile(world.maze, tx, ty + 1);
      ctx.globalAlpha = Math.min(1, light.level + 0.08);
      // Drop shadow onto the corridor below.
      if (floorBelow) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(sx, sy + TILE_PX - 2, TILE_PX + 1, 8);
      }
      // Front face.
      const face = ctx.createLinearGradient(0, sy, 0, sy + TILE_PX);
      face.addColorStop(0, theme.wallFace);
      face.addColorStop(1, shade(theme.wallFace, -28));
      ctx.fillStyle = face;
      ctx.fillRect(sx, sy + 7, TILE_PX + 1, TILE_PX - 7);
      // Lit top face, slightly inset, with a bright rim.
      ctx.fillStyle = theme.wallTop;
      ctx.fillRect(sx, sy, TILE_PX + 1, 12);
      ctx.fillStyle = theme.wallEdge;
      ctx.globalAlpha = Math.min(1, light.level + 0.08) * 0.8;
      ctx.fillRect(sx, sy, TILE_PX + 1, 3);
      // Brick / leaf speckle on the face.
      ctx.globalAlpha = Math.min(1, light.level + 0.08) * 0.5;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      const speck = hashTile(tx * 3 + 1, ty * 5 + 2);
      ctx.fillRect(sx + 5 + speck * 18, sy + 16 + ((speck * 53) % 1) * 10, 7, 3);
    }
  }
  ctx.globalAlpha = 1;
}

function hashTile(tx, ty) {
  let h = Math.imul(tx + 1, 374761393) ^ Math.imul(ty + 1, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Darken a #rrggbb colour by an amount per channel.
export function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp255((n >> 16) + amount);
  const g = clamp255(((n >> 8) & 0xff) + amount);
  const b = clamp255((n & 0xff) + amount);
  return `rgb(${r},${g},${b})`;
}

function clamp255(v) {
  return Math.max(0, Math.min(255, v));
}

function drawDistantStars(ctx, game, camera) {
  ctx.fillStyle = 'rgba(255,244,214,0.55)';
  for (let i = 0; i < 70; i++) {
    const sx = VIEW.x + ((i * 137.5 - camera.x * 0.15) % VIEW.w + VIEW.w) % VIEW.w;
    const sy = VIEW.y + ((i * 89.3) % 150);
    ctx.globalAlpha = 0.25 + (i % 5) * 0.12;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
}

function drawChalkMarks(ctx, game, project) {
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const key of game.world.chalkMarks) {
    const [tx, ty] = key.split(',').map(Number);
    const c = project(tx + 0.5, ty + 0.5);
    const r = 8;
    ctx.beginPath();
    ctx.moveTo(c.x - r, c.y - r);
    ctx.lineTo(c.x + r, c.y + r);
    ctx.moveTo(c.x + r, c.y - r);
    ctx.lineTo(c.x - r, c.y + r);
    ctx.stroke();
  }
}

function drawWaypointPath(ctx, game, project, timeSeconds) {
  if (!game.waypoint || game.waypointPath.length === 0) return;
  ctx.strokeStyle = 'rgba(255, 217, 138, 0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([2, 9]);
  ctx.lineDashOffset = -timeSeconds * 26;
  ctx.beginPath();
  const start = project(game.player.x, game.player.y);
  ctx.moveTo(start.x, start.y);
  for (const step of game.waypointPath) {
    const p = project(step.tx + 0.5, step.ty + 0.5);
    ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  // Pulsing ring on the destination tile.
  const goal = project(game.waypoint.tx + 0.5, game.waypoint.ty + 0.5);
  const pulse = 11 + Math.sin(timeSeconds * 5) * 3;
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(goal.x, goal.y, pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(goal.x, goal.y, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawPickups(ctx, game, project, timeSeconds, radius) {
  const bob = Math.sin(timeSeconds * 3.2) * 3;
  for (const ember of game.world.embers) {
    if (ember.taken || !nearPlayer(game, ember, radius + 1)) continue;
    const p = project(ember.x, ember.y);
    glowDot(ctx, p.x, p.y + bob * 0.5, 13, 'rgba(255,170,60,0.55)');
    ctx.fillStyle = '#ffb84d';
    diamondPath(ctx, p.x, p.y + bob * 0.5, 7);
    ctx.fill();
    ctx.fillStyle = '#fff3cf';
    diamondPath(ctx, p.x, p.y + bob * 0.5 - 1, 3.2);
    ctx.fill();
  }
  for (const flask of game.world.flasks) {
    if (flask.taken || !nearPlayer(game, flask, radius + 1)) continue;
    const p = project(flask.x, flask.y);
    glowDot(ctx, p.x, p.y, 15, 'rgba(120,220,255,0.45)');
    drawOilFlask(ctx, p.x, p.y + bob * 0.4);
  }
  for (const key of game.world.keys) {
    if (key.taken || !nearPlayer(game, key, radius + 1.5)) continue;
    const p = project(key.x, key.y);
    glowDot(ctx, p.x, p.y, 20, 'rgba(255,217,90,0.65)');
    drawBrassKey(ctx, p.x, p.y + bob, timeSeconds);
  }
}

function nearPlayer(game, item, radius) {
  return Math.hypot(item.x - game.player.x, item.y - game.player.y) <= radius
    || isExplored(game.world, item.tx, item.ty);
}

export function drawBrassKey(ctx, x, y, timeSeconds) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(timeSeconds * 2) * 0.18 - 0.5);
  ctx.strokeStyle = '#ffd95a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(-6, 0, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(15, 0);
  ctx.moveTo(11, 0);
  ctx.lineTo(11, 6);
  ctx.moveTo(15, 0);
  ctx.lineTo(15, 8);
  ctx.stroke();
  ctx.restore();
}

export function drawOilFlask(ctx, x, y) {
  ctx.fillStyle = '#7fd4f2';
  roundRectPath(ctx, x - 6, y - 4, 12, 14, 4);
  ctx.fill();
  ctx.fillStyle = '#3d8fb5';
  ctx.fillRect(x - 3, y - 10, 6, 7);
  ctx.fillStyle = '#c98d4b';
  ctx.fillRect(x - 4, y - 13, 8, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(x - 4, y - 1, 3, 8);
}

function drawExitGate(ctx, game, project, timeSeconds) {
  const { exit } = game.world;
  const centre = project(exit.tx + 0.5, exit.ty + 0.5);
  const unlocked = game.keysHeld >= game.world.recipe.keysNeeded;
  const pulse = 0.75 + Math.sin(timeSeconds * 3) * 0.25;

  // Portal glow spilling onto the corridor.
  glowDot(ctx, centre.x, centre.y, 52 * pulse,
    unlocked ? 'rgba(120,255,190,0.50)' : 'rgba(255,190,90,0.38)');

  // Stone arch.
  ctx.fillStyle = '#2c3350';
  roundRectPath(ctx, centre.x - 17, centre.y - 24, 34, 46, 14);
  ctx.fill();
  ctx.strokeStyle = unlocked ? '#7dffbe' : '#ffb84d';
  ctx.lineWidth = 3;
  roundRectPath(ctx, centre.x - 17, centre.y - 24, 34, 46, 14);
  ctx.stroke();

  // Swirling doorway.
  const door = ctx.createRadialGradient(centre.x, centre.y, 2, centre.x, centre.y, 20);
  door.addColorStop(0, unlocked ? '#eafff2' : '#ffe9c4');
  door.addColorStop(0.55, unlocked ? '#4fe39a' : '#e08a3c');
  door.addColorStop(1, unlocked ? '#14532d' : '#5c2e12');
  ctx.fillStyle = door;
  roundRectPath(ctx, centre.x - 12, centre.y - 19, 24, 38, 11);
  ctx.fill();

  // Chains and padlock while keys are still missing.
  if (!unlocked) {
    ctx.strokeStyle = '#d7deef';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(centre.x - 13, centre.y - 10);
    ctx.lineTo(centre.x + 13, centre.y + 8);
    ctx.moveTo(centre.x + 13, centre.y - 10);
    ctx.lineTo(centre.x - 13, centre.y + 8);
    ctx.stroke();
    ctx.fillStyle = '#ffd95a';
    roundRectPath(ctx, centre.x - 7, centre.y - 2, 14, 12, 3);
    ctx.fill();
    ctx.strokeStyle = '#8a6a1f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y - 2, 5, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#5c4510';
    ctx.beginPath();
    ctx.arc(centre.x, centre.y + 4, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // EXIT sign above the arch — the way out, named.
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  const label = unlocked ? 'EXIT · OPEN' : 'EXIT · LOCKED';
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = 'rgba(10,14,28,0.88)';
  roundRectPath(ctx, centre.x - w / 2, centre.y - 46, w, 19, 6);
  ctx.fill();
  ctx.strokeStyle = unlocked ? '#7dffbe' : '#ffb84d';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, centre.x - w / 2, centre.y - 46, w, 19, 6);
  ctx.stroke();
  ctx.fillStyle = unlocked ? '#b8ffd9' : '#ffe1ae';
  ctx.fillText(label, centre.x, centre.y - 32);
}

function drawSentries(ctx, game, project, timeSeconds) {
  for (const sentry of game.world.sentries) {
    const p = project(sentry.x, sentry.y);
    const hover = Math.sin(timeSeconds * 3.4 + sentry.phase) * 4;
    glowDot(ctx, p.x, p.y + hover, 30, 'rgba(150,120,255,0.50)');
    // Wispy body: a teardrop of violet flame.
    const body = ctx.createRadialGradient(p.x, p.y + hover - 4, 2, p.x, p.y + hover, 17);
    body.addColorStop(0, '#efe8ff');
    body.addColorStop(0.5, '#9a7bff');
    body.addColorStop(1, 'rgba(80,50,180,0.15)');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + hover - 20);
    ctx.quadraticCurveTo(p.x + 13, p.y + hover - 2, p.x + 8, p.y + hover + 12);
    ctx.quadraticCurveTo(p.x, p.y + hover + 18, p.x - 8, p.y + hover + 12);
    ctx.quadraticCurveTo(p.x - 13, p.y + hover - 2, p.x, p.y + hover - 20);
    ctx.fill();
    // Eyes that track the keeper.
    const lookX = Math.sign(game.player.x - sentry.x) * 2.5;
    ctx.fillStyle = '#1c1038';
    ctx.beginPath();
    ctx.arc(p.x - 4.5 + lookX, p.y + hover - 3, 2.3, 0, Math.PI * 2);
    ctx.arc(p.x + 4.5 + lookX, p.y + hover - 3, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLanternKeeper(ctx, game, project, timeSeconds) {
  const p = project(game.player.x, game.player.y);
  const moving = game.player.moving;
  const bob = moving ? Math.abs(Math.sin(timeSeconds * 11)) * 3 : Math.sin(timeSeconds * 2.2) * 1.2;
  const facing = game.player.facing;

  // Soft shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 15, 12, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cloak.
  const cloak = ctx.createLinearGradient(0, p.y - 16, 0, p.y + 16);
  cloak.addColorStop(0, '#c95f3d');
  cloak.addColorStop(1, '#8a3a24');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 17 - bob);
  ctx.quadraticCurveTo(p.x + 12, p.y - 6 - bob, p.x + 10, p.y + 14);
  ctx.quadraticCurveTo(p.x, p.y + 18, p.x - 10, p.y + 14);
  ctx.quadraticCurveTo(p.x - 12, p.y - 6 - bob, p.x, p.y - 17 - bob);
  ctx.fill();

  // Hood and face.
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath();
  ctx.arc(p.x + facing * 2, p.y - 10 - bob, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a3320';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(p.x, p.y - 11 - bob, 8.5, Math.PI * 0.95, Math.PI * 2.05);
  ctx.stroke();
  ctx.fillStyle = '#2c1a12';
  ctx.beginPath();
  ctx.arc(p.x + facing * 4.5, p.y - 10 - bob, 1.6, 0, Math.PI * 2);
  ctx.fill();

  // Scarf.
  ctx.fillStyle = '#ffd98a';
  roundRectPath(ctx, p.x - 7, p.y - 4 - bob, 14, 5, 2.5);
  ctx.fill();

  // The lantern, held out in the facing direction, swinging as you walk.
  const swing = moving ? Math.sin(timeSeconds * 11) * 3 : Math.sin(timeSeconds * 2.2) * 1.5;
  const lx = p.x + facing * 15;
  const ly = p.y + 2 - bob + swing * 0.4;
  glowDot(ctx, lx, ly, 30, 'rgba(255,205,110,0.65)');
  ctx.strokeStyle = '#5c4510';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(p.x + facing * 7, p.y - 2 - bob);
  ctx.lineTo(lx, ly - 9);
  ctx.stroke();
  ctx.fillStyle = '#3a2c14';
  roundRectPath(ctx, lx - 6, ly - 9, 12, 16, 3);
  ctx.fill();
  const flame = ctx.createRadialGradient(lx, ly, 1, lx, ly, 7);
  flame.addColorStop(0, '#fff7dd');
  flame.addColorStop(0.6, '#ffc46b');
  flame.addColorStop(1, '#e07b2a');
  ctx.fillStyle = flame;
  roundRectPath(ctx, lx - 4, ly - 6, 8, 11, 3);
  ctx.fill();
}

export function glowDot(ctx, x, y, radius, colour) {
  const gradient = ctx.createRadialGradient(x, y, 1, x, y, radius);
  gradient.addColorStop(0, colour);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function diamondPath(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
}

// Darkness outside the lantern: a radial gradient centred on the keeper,
// deeper as oil runs low, with a gentle flicker.
function drawDarkness(ctx, game, project, radius, timeSeconds) {
  const p = project(game.player.x, game.player.y);
  const flicker = 1 + Math.sin(timeSeconds * 9.3) * 0.012 + Math.sin(timeSeconds * 23.7) * 0.008;
  const inner = radius * TILE_PX * 0.62 * flicker;
  const outer = radius * TILE_PX * 1.55 * flicker;
  const dark = ctx.createRadialGradient(p.x, p.y, inner, p.x, p.y, outer);
  dark.addColorStop(0, 'rgba(5,7,18,0)');
  dark.addColorStop(0.65, 'rgba(5,7,18,0.20)');
  dark.addColorStop(1, 'rgba(4,6,16,0.55)');
  ctx.fillStyle = dark;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  // Vignette corners.
  const vig = ctx.createRadialGradient(
    VIEW.x + VIEW.w / 2, VIEW.y + VIEW.h / 2, VIEW.h * 0.42,
    VIEW.x + VIEW.w / 2, VIEW.y + VIEW.h / 2, VIEW.w * 0.72,
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.30)');
  ctx.fillStyle = vig;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
}

// While the compass pulses, an arrow at the keeper points to the goal.
function drawCompassArrow(ctx, game, project, timeSeconds) {
  if (game.compassPulse <= 0 || !game.compassTarget) return;
  const p = project(game.player.x, game.player.y);
  const dx = game.compassTarget.x - game.player.x;
  const dy = game.compassTarget.y - game.player.y;
  const angle = Math.atan2(dy, dx);
  const distance = Math.round(Math.hypot(dx, dy));
  const ax = p.x + Math.cos(angle) * 52;
  const ay = p.y + Math.sin(angle) * 52;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = '#ffd95a';
  ctx.strokeStyle = 'rgba(60,40,0,0.8)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-8, -9);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(`${game.compassTarget.label} · ${distance}`, ax, ay - 18);
}

function drawCatchFlash(ctx, game) {
  ctx.fillStyle = `rgba(150,90,255,${Math.min(0.45, game.flashTimer)})`;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
}

export function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
