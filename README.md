# 🍔 Suburban Rush

A tiny 3D delivery driving game built with [Three.js](https://threejs.org/) and [Kenney](https://kenney.nl/) assets.

Pick up food from the restaurant and deliver it to the glowing house before the timer runs out. Each delivery adds time and builds your combo — but crashing into traffic resets it!

![gameplay](docs/screenshot.png)

## How to play

```bash
# any static file server works
python3 -m http.server 8787
# then open http://localhost:8787
```

| Key | Action |
| --- | --- |
| `W` / `↑` | Accelerate |
| `S` / `↓` | Reverse |
| `A` `D` / `←` `→` | Steer |
| `Space` | Handbrake (sharper turns) |

## Gameplay

- 🍕 Pick up a random food item at the restaurant (orange beacon)
- 🏠 Deliver it to the highlighted house (yellow beacon)
- ⏱ Each delivery grants +13 seconds and combo bonus points
- 💥 Hitting traffic costs 3 seconds and resets your combo
- 🚧 Traffic cones go flying when you hit them

## Tech

- Plain ES modules, no build step — Three.js r160 vendored in `lib/`
- Procedurally assembled suburban town from Kenney's City Kit (Suburban)
- Arcade car physics, AABB collisions, chase camera

## Credits

- 3D models: [Kenney](https://kenney.nl/) — Car Kit, City Kit (Suburban), Food Kit (CC0)
- Sounds: [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds) (CC0)
- Engine: [Three.js](https://threejs.org/) (MIT)
