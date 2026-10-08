
# Orbit Ops

Orbit Ops is a 2D top-down shooter made with JavaScript. Survive the swarm of red orbs, grab power-ups and climb the leaderboard.

## Demo

You can play the game from this link:

https://rohanmishra101.github.io/Orbit-Ops/

## Controls

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Move | W A S D or arrow keys | Left thumb stick |
| Aim / shoot | Mouse / click | Right thumb stick |
| Pause | Esc or P | Pause button |

## Run locally

The game uses ES modules, so it must be served over HTTP:

```bash
python -m http.server 5501
# open http://127.0.0.1:5501/
```

## Online leaderboard

Out of the box, scores are saved on the player's device. To share one global leaderboard between all players, set up the free Supabase backend described in [.docs/leaderboard-setup.md](.docs/leaderboard-setup.md).

## Screenshots

![App Screenshot](https://github.com/RohanMishra101/Orbit-Ops/blob/main/img/Screenshot/Screenshot%202023-10-29%20131733.png?raw=true)

![App Screenshot](https://github.com/RohanMishra101/Orbit-Ops/blob/main/img/Screenshot/Screenshot%202023-10-29%20131817.png?raw=true)

## Credits

See [CREDITS.md](CREDITS.md).
