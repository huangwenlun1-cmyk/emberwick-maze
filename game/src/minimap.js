// minimap.js — the parchment map in the sidebar. It fills in tile by tile as
// the lantern explores; unexplored maze stays blank parchment-dark. Markers
// for the gate and keys appear once discovered (or while the compass pulses).

import { isWallTile } from './maze-gen.js';
import { isExplored, exploredFraction } from './world.js';
import { roundRectPath } from './render.js';

export const MINIMAP = { x: 936, y: 118, w: 320, h: 252 };

export function drawMinimap(ctx, game, timeSeconds) {
  const { world } = game;
  const theme = world.theme;

  // Panel + heading.
  ctx.fillStyle = 'rgba(16,20,40,0.92)';
  roundRectPath(ctx, MINIMAP.x - 8, MINIMAP.y - 34, MINIMAP.w + 16, MINIMAP.h + 62, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.35)';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, MINIMAP.x - 8, MINIMAP.y - 34, MINIMAP.w + 16, MINIMAP.h + 62, 12);
  ctx.stroke();
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('MAP — fills as you explore', MINIMAP.x, MINIMAP.y - 12);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#b8c4e8';
  ctx.fillText(`${Math.round(exploredFraction(world) * 100)}% charted`,
    MINIMAP.x + MINIMAP.w, MINIMAP.y - 12);

  // Parchment.
  const parchment = ctx.createLinearGradient(0, MINIMAP.y, 0, MINIMAP.y + MINIMAP.h);
  parchment.addColorStop(0, '#241f33');
  parchment.addColorStop(1, '#171426');
  ctx.fillStyle = parchment;
  roundRectPath(ctx, MINIMAP.x, MINIMAP.y, MINIMAP.w, MINIMAP.h, 8);
  ctx.fill();

  const maze = world.maze;
  const cell = Math.min(MINIMAP.w / maze.width, MINIMAP.h / maze.height);
  const originX = MINIMAP.x + (MINIMAP.w - cell * maze.width) / 2;
  const originY = MINIMAP.y + (MINIMAP.h - cell * maze.height) / 2;
  const toMap = (tx, ty) => ({ x: originX + (tx + 0.5) * cell, y: originY + (ty + 0.5) * cell });

  // Explored tiles only: corridors pale, walls in the theme colour.
  for (let ty = 0; ty < maze.height; ty++) {
    for (let tx = 0; tx < maze.width; tx++) {
      if (!isExplored(world, tx, ty)) continue;
      const px = originX + tx * cell;
      const py = originY + ty * cell;
      ctx.fillStyle = isWallTile(maze, tx, ty) ? theme.wallFace : '#cdbf9d';
      ctx.fillRect(px, py, cell + 0.6, cell + 0.6);
    }
  }

  // Chalk marks remembered on the map.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  for (const key of world.chalkMarks) {
    const [tx, ty] = key.split(',').map(Number);
    const c = toMap(tx, ty);
    ctx.beginPath();
    ctx.moveTo(c.x - 3, c.y - 3);
    ctx.lineTo(c.x + 3, c.y + 3);
    ctx.moveTo(c.x + 3, c.y - 3);
    ctx.lineTo(c.x - 3, c.y + 3);
    ctx.stroke();
  }

  // Waypoint flag.
  if (game.waypoint) {
    const c = toMap(game.waypoint.tx, game.waypoint.ty);
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - 7);
    ctx.lineTo(c.x + 8, c.y - 3.5);
    ctx.lineTo(c.x, c.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - 7);
    ctx.lineTo(c.x, c.y + 6);
    ctx.stroke();
  }

  const compassOn = game.compassPulse > 0;
  // Key markers: once seen, or revealed by a compass pulse.
  for (const key of world.keys) {
    if (key.taken) continue;
    if (!isExplored(world, key.tx, key.ty) && !compassOn) continue;
    const c = toMap(key.tx, key.ty);
    markerDot(ctx, c.x, c.y, '#ffd95a', 5, timeSeconds);
    mapLabel(ctx, 'KEY', c.x, c.y - 9, '#ffd95a');
  }
  // Flask markers once seen (small, no label).
  for (const flask of world.flasks) {
    if (flask.taken || !isExplored(world, flask.tx, flask.ty)) continue;
    const c = toMap(flask.tx, flask.ty);
    markerDot(ctx, c.x, c.y, '#7fd4f2', 3, timeSeconds);
  }
  // Sentry markers once their tile is charted.
  for (const sentry of world.sentries) {
    const tx = Math.floor(sentry.x);
    const ty = Math.floor(sentry.y);
    if (!isExplored(world, tx, ty) && !compassOn) continue;
    const c = toMap(tx, ty);
    markerDot(ctx, c.x, c.y, '#b79aff', 4.5, timeSeconds);
  }
  // The exit gate: the prize marker, green once unlocked.
  const exitSeen = isExplored(world, world.exit.tx, world.exit.ty) || compassOn;
  if (exitSeen) {
    const c = toMap(world.exit.tx, world.exit.ty);
    const unlocked = game.keysHeld >= world.recipe.keysNeeded;
    markerDot(ctx, c.x, c.y, unlocked ? '#4fe39a' : '#ffb84d', 6.5, timeSeconds);
    mapLabel(ctx, 'EXIT', c.x, c.y - 11, unlocked ? '#7dffbe' : '#ffb84d');
  }

  // Player: a warm dot with a facing tick and a soft ring.
  const playerMap = {
    x: originX + game.player.x * cell,
    y: originY + game.player.y * cell,
  };
  ctx.strokeStyle = 'rgba(255,217,138,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(playerMap.x, playerMap.y, 8 + Math.sin(timeSeconds * 4) * 1.6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath();
  ctx.arc(playerMap.x, playerMap.y, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a3a24';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  mapLabel(ctx, 'YOU', playerMap.x, playerMap.y + 19, '#fff3cf');

  drawMapLegend(ctx, game);
}

function markerDot(ctx, x, y, colour, radius, timeSeconds) {
  ctx.fillStyle = colour;
  ctx.strokeStyle = 'rgba(10,12,24,0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x, y, radius + Math.sin(timeSeconds * 4) * 0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function mapLabel(ctx, text, x, y, colour) {
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(10,12,24,0.75)';
  const w = ctx.measureText(text).width + 8;
  roundRectPath(ctx, x - w / 2, y - 10, w, 14, 4);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y + 1);
}

function drawMapLegend(ctx, game) {
  const y = MINIMAP.y + MINIMAP.h + 22;
  ctx.font = '12.5px Georgia, serif';
  ctx.textAlign = 'left';
  const items = [
    ['#fff3cf', 'you'], ['#ffd95a', 'key'], ['#ffb84d', 'exit'],
    ['#7fd4f2', 'oil'], ['#b79aff', 'wisp'],
  ];
  let x = MINIMAP.x;
  for (const [colour, label] of items) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x + 5, y - 4, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9d3f2';
    ctx.fillText(label, x + 14, y);
    x += 14 + ctx.measureText(label).width + 16;
  }
}
