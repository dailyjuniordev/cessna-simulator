# Mengudara

A flight simulator in the browser: a single-engine trainer over the island of Java, from Jakarta to Banyuwangi.
Written entirely in TypeScript: the interface in React, the scenery in Three.js, and the instrument panel and map drawn on canvas.
Run and bundled with [Bun](https://bun.sh). `bun run typecheck` checks everything in `strict` mode.
The in-game interface is in Indonesian.

![Chase view over Bandung, with the compact instrument strip](docs/screenshots/chase.jpg)

| Cockpit on approach to Halim | Main menu |
| --- | --- |
| ![Cockpit view with the six-pack instruments, approaching Halim with Jakarta on the horizon](docs/screenshots/cockpit.jpg) | ![Main menu with the first flight ready to start and the Walet 180 on the runway](docs/screenshots/menu.jpg) |

![Phone in landscape: touch throttle, flap, trim and brake buttons on the left, stick on the right](docs/screenshots/phone.jpg)

## Running

Requires Bun 1.5 or newer (`brew install oven-sh/bun/bun`).

```bash
git clone https://github.com/dailyjuniordev/mengudara.git
cd mengudara
bun install
bun run dev         # development server with hot reload: http://localhost:5173
bun test            # physics checks against POH figures, systems tests and mission tests
bun run typecheck
bun run build       # static site ready to deploy in dist/ (data/ included)
bun run start       # production server from source
```

`server.ts` serves the page (bundled by Bun together with its JS and CSS) and the `data/` folder as is,
because the game loads terrain data at runtime. Change the port with `PORT=5174 bun run dev`.

### Install and offline play

The game is a PWA. `public/` holds the manifest, the service worker (`sw.js`) and the icons; they are served
as is and copied to the root of `dist/`. Over HTTPS (or on localhost), Chrome shows a **Pasang di perangkat** button in Pengaturan.
The installed app opens full screen.

- **First visit:** the service worker stores the page, the code, the fonts and the terrain overview, so the next visit works without internet.
- **Terrain tiles:** each tile is stored the first time it is loaded, so offline flights work in areas the player has visited. Tiles are kept per data version and survive a `CACHE` bump.
- **Updates:** pages come from the network first, so a new deploy is picked up on the next online visit.
- **Development:** the dev server (`bun run dev`) never registers the service worker.
- **New cached files:** after changing which files must be cached, bump `CACHE` in `public/sw.js`.

### Anonymous statistics

The live site can count events such as missions started, landings, crashes and the step where a flight was left. They go to [GoatCounter](https://www.goatcounter.com), without cookies or player identifiers. Set the site code in `src/config/stats.ts`; while it is empty nothing is sent. Nothing is sent from other hosts, when the browser asks not to be tracked, or when the player turns it off in the settings.

### Leaderboard

Players can send their best daily challenge score of the day under a name they choose. The server in `leaderboard/` is a Cloudflare Worker with a D1 database. It needs Node 24 and is not part of the static site. Set its address in `src/config/leaderboard.ts`; while it is empty the leaderboard is hidden. On localhost the game always uses the local server on port 8788.

```sh
cd leaderboard
npm install
npm run dev          # local server with its own database
npm test
npm run typecheck
```

First deployment, after `npx cf auth login`:

```sh
npx cf d1 create --name mengudara-leaderboard     # put the id in cloudflare.config.ts
npx cf d1 migrations apply <database id>
npm run deploy                                    # put the address in src/config/leaderboard.ts
```

The server stores a name, a score, a time and a hash of a random player id, and deletes them after 30 days. Names are checked by `src/core/playerName.ts` in the game and again on the server. Scores are computed in the browser, so a determined player can send a false one; the server only checks the range and limits how often one address can send. To remove an entry:

```sh
npx cf d1 query <database id> --sql "DELETE FROM scores WHERE date = '2026-12-25' AND name = 'Name'"
```

## Code layout

| Folder | Contents | May depend on |
| --- | --- | --- |
| `src/config` | Data: aircraft, airports, weather, missions, checklists | `core` |
| `src/core` | Vectors, units, fixed-step loop, PNG reader, `Store`, small DOM helper | nothing |
| `src/sim` | Aircraft physics and systems. Knows nothing about the screen | `config`, `core` |
| `src/world` | Terrain, runways, ground surface | `config`, `core` |
| `src/render` | Three.js: terrain, sky, aircraft, camera | `sim` (read only), `world` |
| `src/input` | Keyboard, mouse, gamepad; touch control values are set by the React deck | `core` |
| `src/ui` | Canvas drawing: instrument panel and map | `sim`, `world` |
| `src/app` | React interface: menu, dialogs, HUD, drawers and touch controls. Reads `game.ui` with `useUi`, sends commands through `game.act` | `game/uiState`, `core` |
| `src/audio` | Web Audio sound, button sounds and the theme song, generated in code | `core` |
| `src/game` | Coordinator: wires everything together, missions, scoring | everything |
| `leaderboard` | Leaderboard server on Cloudflare Workers, with its own packages and tests | `core/playerName`, `config/leaderboard` |
| `tests` | Run in Bun (`node:test`) without a browser | |
| `tools` | Terrain data builder from open sources | |

`sim` must not import `render` or `ui`. That is what keeps the physics testable without a screen.

## Game and React

`Game` runs the simulation and publishes a summary of its state to `game.ui` (a `Store`) about ten times per second.
Components in `src/app` read it with `useUi(select)` and re-render only when the selected part changes.
Commands go back through `game.act(name)` or `game.operate(change)`. The panel and map canvases are created by `Game` and attached by React through `CanvasSlot`.

## Changing things

- **New aircraft:** copy the object in `src/config/aircraft.ts`, then run `bun test`.
- **New mission:** add one object to `src/config/lessons.ts` or `src/config/tours.ts`. For a lesson with stars, also add its id to `PATH` in `src/game/Progress.ts`.
- **New airport:** add it to `src/config/airports.ts` and to `AIRPORTS` in `tools/build_terrain.py`, then rebuild the terrain data so the ground around the runway is flat.
- **Key bindings:** `src/input/bindings.ts`.

- **New landmark:** add it to `LANDMARKS` in `src/config/airports.ts`, then run `bun tools/cut_terrain.ts` to store its elevation.

## Terrain tiles

`tools/build_terrain.py` writes the full rasters to `tools/terrain/`, which are not shipped. `bun tools/cut_terrain.ts` cuts them into what the game loads from `data/`:
an 800 m overview of the whole region, and 25.6 km tiles at 100 m. The game loads the tiles within 30 km of the aircraft and drops those farther than 90 km.

## Axes and units

The simulation uses SI units with NED axes (x north, y east, z down). Three.js uses y up.
The two meet only in `src/render/coordinates.ts`.

## Data

Copernicus DEM GLO-30, ESA WorldCover 2021 (CC BY 4.0) and OurAirports (public domain).
Full attribution is in the "Sumber data" (data sources) menu. Not for real-world navigation or flight training.

## License

The code is released under the [MIT License](LICENSE).
The terrain files in `data/` are derived from the sources above and keep their own terms:
Copernicus DEM GLO-30 and ESA WorldCover 2021 (CC BY 4.0) require attribution, and OurAirports is public domain.
