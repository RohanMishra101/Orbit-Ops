
# Orbit Ops

Orbit Ops is a 2D top-down survival shooter made with JavaScript. Fight off waves of enemies and bosses, chain kills for a score multiplier, level up to build your ship, and climb the leaderboard.

## Features

- **31 enemy types:** swarmers, chargers, snipers, mortars, bombers, minelayers, medics, shielded guardians, ghosts, carriers and more, plus gold elite versions and three bosses that take turns every 75 seconds.
- **Six sectors:** each map has its own space backdrop, arena size, enemy roster and difficulty. The arena is larger than the screen; the camera follows your ship over a parallax background, with a minimap in the corner.
- **Six ships:** each starts with different stats and upgrades.
- **Shop:** every run pays credits, spent on ships, sectors and eight permanent upgrades (more hull, rerolls, a free starting upgrade, a one-time revive and others).
- **Dash and combo:** dash through danger, and keep killing quickly to raise your score multiplier up to x8.
- **Upgrades:** collect shards to level up and pick one of three. There are 17 upgrades (spread, piercing, chain shot, explosive and cryo rounds, crits, drones, dash nova and more), and masteries with no limit once those run out.
- **Eight power-ups:** damage boost, rapid fire, repair, shield, nova bomb, shard magnet, stasis and double score.
- **Daily run:** the same sector and waves for every player each day, with its own leaderboard.
- **Achievements:** 16 to earn, which unlock ship colours and bullet trails in the Hangar.

## Demo

You can play the game from this link:

https://rohanmishra101.github.io/Orbit-Ops/

## Controls

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Move | W A S D or arrow keys | Left thumb stick |
| Aim / shoot | Mouse / hold left button | Right thumb stick |
| Dash | Space, Shift or right click | Dash button |
| Pick an upgrade | 1, 2, 3 or click (R rerolls) | Tap the card |
| Pause | Esc or P | Pause button |

## Run locally

The game uses ES modules, so it must be served over HTTP:

```bash
python -m http.server 5501
# open http://127.0.0.1:5501/
```

## Smoke test

There is no build step. `node tools/smoke.mjs [seconds] [runs] [skill] [map] [ship]` plays a few runs headlessly with a simple bot and reports crashes, rough balance numbers and whether the runs would pass the server's score checks.

## Online leaderboard

Out of the box, scores are saved on the player's device. To share one global leaderboard between all players, set up the free Supabase backend described in [.docs/leaderboard-setup.md](.docs/leaderboard-setup.md).

## Screenshots

![App Screenshot](https://github.com/RohanMishra101/Orbit-Ops/blob/main/img/Screenshot/Screenshot%202023-10-29%20131733.png?raw=true)

![App Screenshot](https://github.com/RohanMishra101/Orbit-Ops/blob/main/img/Screenshot/Screenshot%202023-10-29%20131817.png?raw=true)

## Credits

See [CREDITS.md](CREDITS.md).
