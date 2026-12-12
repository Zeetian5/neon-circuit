# Neon Circuit

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Zeetian5/neon-circuit/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Zeetian5/neon-circuit/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

An entry to the [make.fun best maze game bounty](https://make.fun/bounty/best-maze-game-20261212-1200).

**Charge the cores, dodge the drones, escape the grid.** A bright
neon-arcade maze: you are a glowing orb in a cyan circuit, collecting
**three power cores** to unlock the labelled EXIT portal while magenta
patrol drones hunt you by corridor. Eight circuits, each larger and a new
neon palette; the whole maze is always in frame, the side map fills in only
where you have explored, and every run is timed against par and counted in
moves.

No build step, no dependencies, no network. Serve the `game/` folder with
any static file server (or `node serve.ts`) and play in desktop Chrome.

## Controls

| Action | Keys / mouse |
| --- | --- |
| Move | WASD / arrow keys, or click a corridor to walk there |
| Dash | Hold Shift (stamina drains) |
| Pulse | Space — stuns drones, reveals the map around you |
| Pause | P or Esc |
| Help | H |
| Restart circuit | R |
| Mute | M |

## How a circuit works

- The maze is carved fresh from a seed each circuit, with loops braided in
  so fleeing is a route choice, not a retrace.
- Power cores sit in the far corners of the route graph; the EXIT waits at
  the corridor-farthest cell, locked until every core is held.
- Drones patrol when far and hunt by corridor distance when close. A touch
  costs a heart and throws you back; three hearts, one regained per circuit.
- Score rewards beating par, keeping hearts, and advancing. Best times
  per circuit are kept on the panel.

## Layout

- `game/` — the playable game: `index.html` plus ES modules in `game/src/`
  (`maze.js` generation and routes, `world.js` rules, `render.js` drawing,
  `input.js`, `audio.js` synthesised WebAudio, `shots.js` screenshot scenes)
- `screenshots/` — four renders of the game itself, cover first
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json`, refusing any screenshot that breaks
  the harness gate (long side ≤ 1280, short side ≥ 480, ≤ 256 KiB)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
