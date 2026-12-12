// shots.js — deterministic screenshot setups (?shot=cover|title|play|win).
// Each one puts the real game into a rich, readable mid-run state: explored
// map, non-zero timer/steps/embers, markers showing. Normal play (no query)
// never touches this file's setups.

import { findPath, junctionTiles } from './maze-gen.js';
import { revealAround } from './world.js';

// Walk the lantern along a tile path, charting the map as a real run would.
function chartAlongPath(game, path, radius) {
  for (const step of path) {
    revealAround(game.world, step.tx + 0.5, step.ty + 0.5, radius);
  }
}

function pathTo(game, tile) {
  const from = { tx: Math.floor(game.player.x), ty: Math.floor(game.player.y) };
  return findPath(game.world.maze, from.tx, from.ty, tile.tx, tile.ty) || [];
}

function placePlayerOnPath(game, path, fraction) {
  const idx = Math.min(path.length - 1, Math.floor(path.length * fraction));
  const tile = path[idx];
  game.player.x = tile.tx + 0.5;
  game.player.y = tile.ty + 0.5;
  game.player.facing = 1;
  game.player.moving = true;
  return idx;
}

function takeSomeEmbers(game, count) {
  let taken = 0;
  for (const ember of game.world.embers) {
    if (taken >= count) break;
    ember.taken = true;
    taken++;
  }
  return taken;
}

function chalkJunctionsNear(game, path, count) {
  const onPath = new Set(path.map((s) => `${s.tx},${s.ty}`));
  let marked = 0;
  for (const junction of junctionTiles(game.world.maze)) {
    if (marked >= count) break;
    if (onPath.has(`${junction.tx},${junction.ty}`)) {
      game.world.chalkMarks.add(`${junction.tx},${junction.ty}`);
      marked++;
    }
  }
}

// Cover: deep into level 3 — one key held, compass pointing at the second,
// a wisp nearby, waypoint set, map mostly charted, oil burning down.
function setupCoverShot(game) {
  game.startRunAtLevel(3);
  const keyA = game.world.keys[0];
  const keyB = game.world.keys[1];
  const toKey = pathTo(game, keyA);
  chartAlongPath(game, toKey, 4.6);
  keyA.taken = true;
  game.keysHeld = 1;
  game.player.x = keyA.x;
  game.player.y = keyA.y;
  const toExit = pathTo(game, game.world.exit);
  chartAlongPath(game, toExit, 4.2);
  const idx = placePlayerOnPath(game, toExit, 0.52);
  revealAround(game.world, game.player.x, game.player.y, 6);
  // Also chart the way toward the second key so its marker is earned.
  const toKeyB = pathTo(game, keyB);
  chartAlongPath(game, toKeyB.slice(0, Math.floor(toKeyB.length * 0.8)), 3.6);
  revealAround(game.world, keyB.x, keyB.y, 2.5);
  revealAround(game.world, game.world.exit.tx + 0.5, game.world.exit.ty + 0.5, 3);

  game.setWaypoint(game.world.exit.tx, game.world.exit.ty);
  chalkJunctionsNear(game, toExit, 4);
  game.embersCollected = takeSomeEmbers(game, 9);
  game.totalEmbers = 21;
  game.levelTime = 167;
  game.runTime = 512;
  game.steps = 214;
  game.totalSteps = 588;
  game.oil = 64;
  game.score = 1475;
  game.message = 'Compass pulse — follow the golden arrow';
  game.messageTimer = 99;
  game.fireCompass();
  game.compassCooldown = 0;

  // Park a wisp a few tiles ahead so the danger reads in frame.
  if (game.world.sentries.length > 0) {
    const ahead = toExit[Math.min(toExit.length - 1, idx + 6)];
    const sentry = game.world.sentries[0];
    sentry.x = ahead.tx + 0.5;
    sentry.y = ahead.ty + 0.5;
    revealAround(game.world, sentry.x, sentry.y, 2);
  }
  game.state = 'playing';
}

// Title: the title panel over a partly-charted first maze.
function setupTitleShot(game) {
  game.startRunAtLevel(1);
  const toExit = pathTo(game, game.world.exit);
  chartAlongPath(game, toExit, 4.4);
  placePlayerOnPath(game, toExit, 0.3);
  revealAround(game.world, game.player.x, game.player.y, 6);
  revealAround(game.world, game.world.exit.tx + 0.5, game.world.exit.ty + 0.5, 3);
  game.embersCollected = takeSomeEmbers(game, 4);
  game.levelTime = 48;
  game.steps = 71;
  game.oil = 88;
  game.score = 225;
  game.state = 'title';
}

// Play: level 2, closing on the brass key with the locked gate charted.
function setupPlayShot(game) {
  game.startRunAtLevel(2);
  const key = game.world.keys[0];
  const toKey = pathTo(game, key);
  chartAlongPath(game, toKey, 4.6);
  const idx = placePlayerOnPath(game, toKey, 0.86);
  revealAround(game.world, game.player.x, game.player.y, 6);
  revealAround(game.world, key.x, key.y, 3);
  const toExit = pathTo(game, game.world.exit);
  chartAlongPath(game, toExit.slice(0, Math.floor(toExit.length * 0.7)), 3.8);
  revealAround(game.world, game.world.exit.tx + 0.5, game.world.exit.ty + 0.5, 3);
  game.setWaypoint(key.tx, key.ty);
  chalkJunctionsNear(game, toKey, 3);
  game.embersCollected = takeSomeEmbers(game, 7);
  game.totalEmbers = 15;
  game.levelTime = 96;
  game.runTime = 238;
  game.steps = 132;
  game.totalSteps = 301;
  game.oil = 79;
  game.score = 860;
  game.message = 'The brass key is close…';
  game.messageTimer = 99;
  if (game.world.sentries.length > 0) {
    const behind = toKey[Math.max(0, idx - 9)];
    game.world.sentries[0].x = behind.tx + 0.5;
    game.world.sentries[0].y = behind.ty + 0.5;
  }
  game.state = 'playing';
}

// Win: the level-complete ledger over the charted maze.
function setupWinShot(game) {
  game.startRunAtLevel(2);
  const key = game.world.keys[0];
  const toKey = pathTo(game, key);
  chartAlongPath(game, toKey, 4.8);
  key.taken = true;
  game.keysHeld = 1;
  game.player.x = key.x;
  game.player.y = key.y;
  const toExit = pathTo(game, game.world.exit);
  chartAlongPath(game, toExit, 4.8);
  placePlayerOnPath(game, toExit, 0.97);
  revealAround(game.world, game.player.x, game.player.y, 6);
  game.embersCollected = takeSomeEmbers(game, 11);
  game.totalEmbers = 23;
  game.levelTime = 141;
  game.runTime = 384;
  game.steps = 186;
  game.totalSteps = 402;
  game.oil = 57;
  game.score = 1320;
  game.finishLevel();
  game.state = 'levelComplete';
}

export function setupShot(game, shotName) {
  const setups = {
    cover: setupCoverShot,
    title: setupTitleShot,
    play: setupPlayShot,
    win: setupWinShot,
  };
  const setup = setups[shotName];
  if (!setup) return false;
  setup(game);
  game.shotMode = shotName;
  // A few sparks around the lantern so the still frame feels alive.
  game.particles.burst(game.player.x, game.player.y - 0.2, '#ffcf7d', 16, 1.1);
  game.particles.gateMotes(game.world.exit.tx + 0.5, game.world.exit.ty + 0.5, 1);
  return true;
}
