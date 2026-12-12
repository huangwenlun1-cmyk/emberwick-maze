# Emberwick — The Lantern Maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/huangwenlun1-cmyk/emberwick-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/huangwenlun1-cmyk/emberwick-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

You keep the last lantern in a hedge maze that regrows at dusk. Every level is a fresh
procedural maze: find the brass key (two from level 3 on), unlock the EXIT gate, and
escape before your lantern oil burns dry. The parchment map fills in as you explore,
embers reward checking dead ends, chalk marks remember the junctions you have tried,
and violet wisps patrol the deeper levels — get caught and you are sent back to the
entrance with 15 seconds added to the clock. Wrong turns are never free: they cost
oil, time and steps, and sprinting flares the flame and drains the tank faster.

## How to play

- **WASD / arrow keys** — move (smooth, slides along walls)
- **Shift** — sprint (faster, but burns oil)
- **Mouse click** on the maze — set a waypoint and walk there along the shortest path
- **Space / C** — chalk an X on the floor to mark a tried junction
- **Q / E** — compass pulse: an arrow points to the nearest key (or the EXIT), 8s cooldown
- **P / Esc** — pause · **M** — mute · touch pads appear in the lower-left corner

Grab blue oil flasks to refill the lantern, collect embers for score (combos pay more),
and watch the HUD: level, timer, steps, embers, keys and score are always counted.
Levels grow, gain a second key, then wisps, across five themes — Hedgewick Dusk,
Stonewick Crypt, Emberwick Deep, Frostwick Hollow and Gloamwick Heart. All art is drawn
in code and all sound is synthesized with WebAudio; there are no external assets.

## Run it

Serve the `game/` folder with any static file server and open it in a desktop browser:

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080
```

Add `?seed=7` for a reproducible maze, or `?shot=cover|title|play|win&seed=7` for the
deterministic states used for the screenshots. To produce the competition hand-in
(game + screenshots + dossier) exactly as the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
