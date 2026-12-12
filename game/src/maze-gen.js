// maze-gen.js — procedural maze carving on a tile grid, plus breadth-first
// distances and pathfinding used by placement, sentries and click-to-walk.
//
// A maze is { cols, rows, width, height, walls } where cols/rows count rooms
// and width/height count tiles (width = 2*cols+1). Room (cx, cy) lives at
// tile (2*cx+1, 2*cy+1); the tiles between rooms are either wall or doorway.

import { shuffleInPlace } from './rng.js';

export const TILE_WALL = 1;
export const TILE_FLOOR = 0;

export function tileIndex(maze, tx, ty) {
  return ty * maze.width + tx;
}

export function isWallTile(maze, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= maze.width || ty >= maze.height) return true;
  return maze.walls[tileIndex(maze, tx, ty)] === TILE_WALL;
}

export function roomToTile(cx, cy) {
  return { tx: cx * 2 + 1, ty: cy * 2 + 1 };
}

// Recursive-backtracker carve: guarantees every room is reachable, so the
// exit is always findable. Then "braiding" knocks out a few extra walls to
// make loops, so a wrong turn is a detour rather than a dead stop.
export function generateMaze(rng, cols, rows, braidChance) {
  const width = cols * 2 + 1;
  const height = rows * 2 + 1;
  const walls = new Uint8Array(width * height).fill(TILE_WALL);
  const maze = { cols, rows, width, height, walls };
  const visited = new Uint8Array(cols * rows);
  const stack = [{ cx: 0, cy: 0 }];
  visited[0] = 1;
  carveTile(maze, 1, 1);

  const directions = [
    { dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 },
  ];
  while (stack.length > 0) {
    const here = stack[stack.length - 1];
    const options = [];
    for (const d of directions) {
      const nx = here.cx + d.dx;
      const ny = here.cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (visited[ny * cols + nx]) continue;
      options.push({ nx, ny, dx: d.dx, dy: d.dy });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const step = options[Math.floor(rng() * options.length)];
    // Knock through the wall tile between the two rooms, then the room itself.
    carveTile(maze, here.cx * 2 + 1 + step.dx, here.cy * 2 + 1 + step.dy);
    carveTile(maze, step.nx * 2 + 1, step.ny * 2 + 1);
    visited[step.ny * cols + step.nx] = 1;
    stack.push({ cx: step.nx, cy: step.ny });
  }

  braidMaze(rng, maze, braidChance);
  return maze;
}

function carveTile(maze, tx, ty) {
  maze.walls[tileIndex(maze, tx, ty)] = TILE_FLOOR;
}

// Remove some interior walls that separate two floor tiles, creating loops.
export function braidMaze(rng, maze, braidChance) {
  for (let ty = 1; ty < maze.height - 1; ty++) {
    for (let tx = 1; tx < maze.width - 1; tx++) {
      if (!isWallTile(maze, tx, ty)) continue;
      const horizontalPair = !isWallTile(maze, tx - 1, ty) && !isWallTile(maze, tx + 1, ty);
      const verticalPair = !isWallTile(maze, tx, ty - 1) && !isWallTile(maze, tx, ty + 1);
      if ((horizontalPair || verticalPair) && rng() < braidChance) {
        carveTile(maze, tx, ty);
      }
    }
  }
}

// Breadth-first distances (in tiles) from one floor tile to everywhere.
export function bfsDistances(maze, startTx, startTy) {
  const dist = new Int32Array(maze.width * maze.height).fill(-1);
  const queue = [startTx, startTy];
  dist[tileIndex(maze, startTx, startTy)] = 0;
  let head = 0;
  while (head < queue.length) {
    const tx = queue[head++];
    const ty = queue[head++];
    const d = dist[tileIndex(maze, tx, ty)];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (isWallTile(maze, nx, ny)) continue;
      const idx = tileIndex(maze, nx, ny);
      if (dist[idx] !== -1) continue;
      dist[idx] = d + 1;
      queue.push(nx, ny);
    }
  }
  return dist;
}

// Shortest tile path from A to B (inclusive), or null when unreachable.
export function findPath(maze, fromTx, fromTy, toTx, toTy) {
  if (isWallTile(maze, toTx, toTy)) return null;
  const prev = new Int32Array(maze.width * maze.height).fill(-2);
  const queue = [fromTx, fromTy];
  prev[tileIndex(maze, fromTx, fromTy)] = -1;
  let head = 0;
  while (head < queue.length) {
    const tx = queue[head++];
    const ty = queue[head++];
    if (tx === toTx && ty === toTy) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (isWallTile(maze, nx, ny)) continue;
      const idx = tileIndex(maze, nx, ny);
      if (prev[idx] !== -2) continue;
      prev[idx] = tileIndex(maze, tx, ty);
      queue.push(nx, ny);
    }
  }
  const goalIdx = tileIndex(maze, toTx, toTy);
  if (prev[goalIdx] === -2) return null;
  const path = [];
  let cursor = goalIdx;
  while (cursor !== -1) {
    path.push({ tx: cursor % maze.width, ty: Math.floor(cursor / maze.width) });
    cursor = prev[cursor];
  }
  path.reverse();
  return path;
}

// Floor tiles with exactly one floor neighbour: natural homes for treasure.
export function deadEndTiles(maze) {
  const ends = [];
  for (let ty = 1; ty < maze.height - 1; ty++) {
    for (let tx = 1; tx < maze.width - 1; tx++) {
      if (isWallTile(maze, tx, ty)) continue;
      let neighbours = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!isWallTile(maze, tx + dx, ty + dy)) neighbours++;
      }
      if (neighbours === 1) ends.push({ tx, ty });
    }
  }
  return ends;
}

// Junctions (3+ exits) — where chalk marks and sentries matter most.
export function junctionTiles(maze) {
  const spots = [];
  for (let ty = 1; ty < maze.height - 1; ty++) {
    for (let tx = 1; tx < maze.width - 1; tx++) {
      if (isWallTile(maze, tx, ty)) continue;
      let neighbours = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!isWallTile(maze, tx + dx, ty + dy)) neighbours++;
      }
      if (neighbours >= 3) spots.push({ tx, ty });
    }
  }
  return spots;
}

export function allFloorTiles(maze) {
  const floors = [];
  for (let ty = 0; ty < maze.height; ty++) {
    for (let tx = 0; tx < maze.width; tx++) {
      if (!isWallTile(maze, tx, ty)) floors.push({ tx, ty });
    }
  }
  return floors;
}

// Pick `count` tiles from candidates, preferring ones far from `avoid`
// and far from each other, so pickups spread across the whole maze.
export function pickSpreadTiles(rng, maze, candidates, count, avoidTiles) {
  const pool = shuffleInPlace(rng, candidates.slice());
  const chosen = [];
  const minGap = 5;
  for (const cand of pool) {
    if (chosen.length >= count) break;
    let ok = true;
    for (const other of chosen.concat(avoidTiles)) {
      const gap = Math.abs(other.tx - cand.tx) + Math.abs(other.ty - cand.ty);
      if (gap < minGap) { ok = false; break; }
    }
    if (ok) chosen.push(cand);
  }
  // Relax the spacing if the maze was too tight to satisfy it.
  for (const cand of pool) {
    if (chosen.length >= count) break;
    if (!chosen.includes(cand)) chosen.push(cand);
  }
  return chosen;
}
