# best-survival-game

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/sera-png/best-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/sera-png/best-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**Emberwood** — an original top-down survival game: Wren the forager gathers wood, stone, berries and herbs in the Hollow Wood by day, crafts torches and fences, eats (better by the campfire), and keeps the fire burning. Each night wolves — and from the third night, shades — hunt in waves, slowed only by firelight. Survive five nights to see the dawn and win; starve or fall to the night and the wood goes quiet. Day and night cycle with sun, moon and stars, firelight that pools in the dark, particles, floating pickups, and a full WebAudio soundscape — all canvas-drawn and synthesised, zero external assets.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. No build step, no network requests — the game is static files under `game/`.

**Controls** — WASD / arrows move, Space or click swing the axe (chop, mine, gather, fight), 1 eat a berry (cooked by the fire when close to it), 2 place a torch (2 wood + 1 herb), 3 build a fence (3 wood + 2 stone), 4 bandage (1 herb, +30 HP), F feed the fire (2 wood), P pause, M mute.

**Screenshots** — `?shot=start|play|night|end&seed=7` stages each scene deterministically; see `shots.json`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=9j1qmfj0&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
