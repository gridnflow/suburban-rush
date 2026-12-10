# 🍔 Suburban Rush

A tiny 3D delivery driving game built with [Three.js](https://threejs.org/) and free [Kenney](https://kenney.nl/) assets.

Pick up food from the restaurant and deliver it to the glowing house before the timer runs out. Each delivery adds time and builds your combo — but crashing into traffic resets it.

![gameplay](docs/screenshot.png)

## Why this idea

I had Kenney's Car Kit, City Kit (Suburban), and Food Kit on hand and wanted a game that would use all three together — a car needs somewhere to drive and something to deliver, and a suburban town plus food models is the obvious combination. An endless-delivery timer game is also a small enough scope to build solo while still needing real systems: procedural level layout, arcade car handling, collision response, and a scoring loop with risk/reward (combos reward cautious driving, but the clock keeps pushing you to take risks).

## How it works

**Stack**: plain ES modules, no build step or bundler — Three.js r160 is vendored directly in `lib/`.

**World generation**: `buildCity()` assembles a suburban town procedurally from Kenney's City Kit (Suburban) models — roads, houses, and props are placed programmatically rather than hand-authored, using a seeded PRNG (`mulberry32`) so the layout is reproducible between runs. `buildGround()` lays the base terrain, and `addObstacleFromObject()` registers collidable geometry (shrunk slightly from the visual mesh) for each placed object.

**Driving**: `buildPlayer()` sets up the car model, and `updatePlayer(dt)` implements arcade-style car physics — acceleration, reverse, steering, and a handbrake for sharper turns — rather than a full physics engine. Collision against the city and traffic uses simple AABB checks (`resolveObstacles()`).

**Delivery loop**: `buildRestaurantSign()` and `buildBeacon()` mark the pickup and drop-off points. `setPickupTarget()` / `setDeliveryTarget()` pick a random food item and destination house each time; successful delivery adds time and combo score (`updateGame`), while hitting traffic (`updateTraffic`) costs time and resets the combo. Traffic cones (`buildCones()` / `updateCones()`) are physically knocked around on impact for a bit of tactile feedback.

**Camera and audio**: a chase camera follows the car (`updateCamera`), and short sound effects from Kenney's Interface Sounds pack play on pickup, delivery, and collision via `playSound()`.

## Running it

```bash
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

## Credits

- 3D models: [Kenney](https://kenney.nl/) — Car Kit, City Kit (Suburban), Food Kit (CC0)
- Sounds: [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds) (CC0)
- Engine: [Three.js](https://threejs.org/) (MIT)
