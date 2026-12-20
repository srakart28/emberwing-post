# Emberwing Post

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/srakart28/emberwing-post/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/srakart28/emberwing-post/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An original flight game built for the make.fun bounty
**[Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200)**.

You fly the Emberwing mail plane over a volcanic archipelago: take off from
Ember Field runway 36, thread the golden mail rings over the river and the
harbour town, drop parcels on marked squares, watch your fuel, gear and
airframe, fight the wind on the gale sortie, and land on Gullhaven Strip
runway 09 for the postmaster's grade.

## Sorties

1. **Morning Ring Run** — 7 golden rings in calm air, then land.
2. **Parcel Round** — 4 rings plus parcel drops on the town square and the
   lighthouse point.
3. **Gale Dash** — 7 rings and a dock drop in a gusting westerly.

## Controls

| Key | Action |
| --- | --- |
| W / S | Throttle up / down |
| ← → or A / D | Bank and turn |
| ↑ ↓ | Pitch nose down / up (stick style) |
| Mouse drag | Steer (optional yoke) |
| Space | Drop the mail parcel |
| G | Landing gear |
| C | Cockpit / chase view |
| P | Pause |
| M | Mute |
| R | Restart sortie |

Stall warning, fuel burn, gear drag, bank turns, wind gusts, rough-field
damage and landing grades are all modelled — throttle and turn discipline
decide whether the mail (and the aeroplane) arrives in one piece.

## Run it

The game is static files with no build step and no network requests.
Open `game/index.html` in desktop Chrome, or serve it:

```sh
node serve.ts          # http://localhost:8080
```

Package the make.fun entry (copies `game/` + `screenshots/` to the output
directory and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshot staging frames live at `game/index.html?shot=ring|takeoff|cockpit|landing`.

## Layout

- `game/src/config.js` — constants, palette, math helpers
- `game/src/world.js` — the archipelago: islands, volcano, town, runways, rings
- `game/src/aircraft.js` — flight model (stall, bank, fuel, damage, grading)
- `game/src/missions.js` — sorties, objectives, parcel drops
- `game/src/camera.js` — chase camera and perspective projection
- `game/src/render-*.js` — sky/sea, terrain, aircraft, HUD and screens
- `game/src/input.js`, `game/src/audio.js` — keyboard/mouse, synthesised sound
- `main.ts` — entry validation and packaging; `vendor/makefun-game.ts` — make.fun kit library

## License

MIT — see [LICENSE](LICENSE).
