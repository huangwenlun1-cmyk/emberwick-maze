// world.js — level recipes, colour themes, and placing the exit gate, keys,
// embers, oil flasks and wisp sentries inside a freshly carved maze.

import { makeRng, seedForLevel, shuffleInPlace } from './rng.js';
import {
  generateMaze, bfsDistances, deadEndTiles, junctionTiles,
  allFloorTiles, pickSpreadTiles, tileIndex,
} from './maze-gen.js';

// Each theme re-skins the same bones: hedge at dusk, then deeper and stranger.
export const THEMES = [
  {
    name: 'Hedgewick Dusk', sky: '#1b2340', floorA: '#3d4a63', floorB: '#35425a',
    wallTop: '#4d7a52', wallFace: '#2e5238', wallEdge: '#6fae72', glow: '#ffd98a',
  },
  {
    name: 'Stonewick Crypt', sky: '#171a2e', floorA: '#454a63', floorB: '#3b4057',
    wallTop: '#7d86a8', wallFace: '#4a5170', wallEdge: '#a7b2d9', glow: '#ffe3a3',
  },
  {
    name: 'Emberwick Deep', sky: '#241423', floorA: '#57404a', floorB: '#4a3540',
    wallTop: '#9a5a44', wallFace: '#63382c', wallEdge: '#e08a5a', glow: '#ffc46b',
  },
  {
    name: 'Frostwick Hollow', sky: '#12202e', floorA: '#3d5a6b', floorB: '#33505f',
    wallTop: '#8fc3d9', wallFace: '#4d7d94', wallEdge: '#cdeefc', glow: '#fff0b8',
  },
  {
    name: 'Gloamwick Heart', sky: '#1a1030', floorA: '#4b3d66', floorB: '#403355',
    wallTop: '#7a5fa8', wallFace: '#4c3870', wallEdge: '#b79ae0', glow: '#ffd98a',
  },
];

export function themeForLevel(level) {
  return THEMES[(level - 1) % THEMES.length];
}

// How a level grows: bigger rooms grid, more keys, then sentries join in.
export function levelRecipe(level) {
  const cols = Math.min(13 + level * 2, 27);
  const rows = Math.min(9 + level * 2, 19);
  return {
    cols,
    rows,
    keysNeeded: level >= 3 ? 2 : 1,
    sentryCount: level < 2 ? 0 : Math.min(1 + Math.floor(level / 2), 4),
    emberCount: 10 + level * 3,
    flaskCount: 3 + Math.floor(level / 2),
    braidChance: 0.10 + Math.min(level, 6) * 0.012,
    oilDrainPerSecond: 0.40 + level * 0.035,
  };
}

// Build one complete level: maze plus everything living inside it.
// Positions are in tile units; an entity at (x, y) sits at that tile centre
// when x and y are *.5 fractions.
export function createLevel(baseSeed, level) {
  const rng = makeRng(seedForLevel(baseSeed, level));
  const recipe = levelRecipe(level);
  const maze = generateMaze(rng, recipe.cols, recipe.rows, recipe.braidChance);

  const start = { tx: 1, ty: 1 };
  const distFromStart = bfsDistances(maze, start.tx, start.ty);

  // The exit gate goes to the reachable tile farthest from the start, so a
  // run always crosses most of the maze.
  const exit = farthestTile(maze, distFromStart, [start]);
  const reserved = [start, exit];

  // Keys hide in dead ends far from both start and exit: fetching one bends
  // your route away from the direct line to the gate.
  const ends = deadEndTiles(maze).filter((t) => !sameTile(t, start) && !sameTile(t, exit));
  const keySpots = pickSpreadTiles(rng, maze,
    ends.length >= recipe.keysNeeded ? ends : allFloorTiles(maze),
    recipe.keysNeeded, reserved);
  const keys = keySpots.map((t) => makePickup('key', t));
  reserved.push(...keySpots);

  // Embers reward checking side passages; oil flasks sit near junctions so
  // a careful route can top up without a huge detour.
  const emberSpots = pickSpreadTiles(rng, maze,
    shuffleInPlace(rng, ends.concat(allFloorTiles(maze))),
    recipe.emberCount, reserved);
  const embers = emberSpots.map((t) => makePickup('ember', t));
  reserved.push(...emberSpots);

  const flaskSpots = pickSpreadTiles(rng, maze,
    junctionTiles(maze).concat(allFloorTiles(maze)),
    recipe.flaskCount, reserved);
  const flasks = flaskSpots.map((t) => makePickup('flask', t));
  reserved.push(...flaskSpots);

  const sentries = spawnSentries(rng, maze, recipe.sentryCount, start, distFromStart);

  return {
    level,
    recipe,
    theme: themeForLevel(level),
    maze,
    start,
    exit,
    keys,
    embers,
    flasks,
    sentries,
    explored: new Uint8Array(maze.width * maze.height),
    chalkMarks: new Set(),
  };
}

function makePickup(kind, tile) {
  return { kind, tx: tile.tx, ty: tile.ty, x: tile.tx + 0.5, y: tile.ty + 0.5, taken: false };
}

export function sameTile(a, b) {
  return a.tx === b.tx && a.ty === b.ty;
}

function farthestTile(maze, dist, avoid) {
  let best = { tx: 1, ty: 1 };
  let bestDist = -1;
  for (let ty = 1; ty < maze.height - 1; ty += 2) {
    for (let tx = 1; tx < maze.width - 1; tx += 2) {
      if (avoid.some((t) => sameTile(t, { tx, ty }))) continue;
      const d = dist[tileIndex(maze, tx, ty)];
      if (d > bestDist) {
        bestDist = d;
        best = { tx, ty };
      }
    }
  }
  return best;
}

// Wisps start far from the player and patrol between distant junctions.
function spawnSentries(rng, maze, count, start, distFromStart) {
  const sentries = [];
  const junctions = junctionTiles(maze).filter(
    (t) => distFromStart[tileIndex(maze, t.tx, t.ty)] > 14,
  );
  const spots = pickSpreadTiles(rng, maze,
    junctions.length > 0 ? junctions : allFloorTiles(maze), count, [start]);
  for (const spot of spots) {
    sentries.push({
      x: spot.tx + 0.5,
      y: spot.ty + 0.5,
      homeTx: spot.tx,
      homeTy: spot.ty,
      path: [],
      pathStep: 0,
      speed: 1.55 + rng() * 0.35,
      phase: rng() * Math.PI * 2,
      waitTimer: rng() * 1.5,
    });
  }
  return sentries;
}

// Mark every tile within the lantern's reach as explored (remembered dimly
// afterwards, and filled in on the minimap).
export function revealAround(world, centreX, centreY, radiusTiles) {
  const { maze, explored } = world;
  const minTx = Math.max(0, Math.floor(centreX - radiusTiles));
  const maxTx = Math.min(maze.width - 1, Math.ceil(centreX + radiusTiles));
  const minTy = Math.max(0, Math.floor(centreY - radiusTiles));
  const maxTy = Math.min(maze.height - 1, Math.ceil(centreY + radiusTiles));
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const dx = tx + 0.5 - centreX;
      const dy = ty + 0.5 - centreY;
      if (dx * dx + dy * dy <= radiusTiles * radiusTiles) {
        explored[tileIndex(maze, tx, ty)] = 1;
      }
    }
  }
}

export function exploredFraction(world) {
  let seen = 0;
  for (const flag of world.explored) if (flag) seen++;
  return seen / world.explored.length;
}

export function isExplored(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= world.maze.width || ty >= world.maze.height) return false;
  return world.explored[tileIndex(world.maze, tx, ty)] === 1;
}
