# Joulutori Flow

Private Tampere Joulutori hackathon prototype. Cameras report occupancy by counting area over MQTT. The Rust and ASP.NET Core backends each process camera reports and send WebSocket snapshots to the shared React map and junction displays. Both also classify junction geometry from walkability masks.

**New to Rust?** Start with the [beginner walkthrough](docs/rust-walkthrough.md).

## Run with Docker

```sh
docker compose up --build -d
```

Compose starts both backends, the failover frontend, and Mosquitto. No profile flag is needed.

| Open | What it connects to | Port override |
| --- | --- | --- |
| [localhost:7880](http://localhost:7880) | Either backend, with automatic failover | `COMPARE_WEB_PORT` |
| [localhost:7878](http://localhost:7878) | Rust directly | `WEB_PORT` |
| [localhost:7879](http://localhost:7879) | .NET directly | `DOTNET_WEB_PORT` |
| MQTT at `localhost:1884` | Shared broker with separate topics for each backend | `MQTT_HOST_PORT` |

When finished, stop the stack.

```sh
docker compose down
```

## Run without Docker

Install Node.js 24 or newer, Rust with Cargo, and Mosquitto. Start the broker in one terminal.

```sh
mosquitto -c infra/mosquitto.conf
```

Build and run the app in another terminal.

```sh
npm ci --prefix web
npm run build --prefix web
cargo run --locked
```

The standalone web app and broker listen on loopback at ports `7878` and `1883` by default.

## Use the demo

1. Open the [full map](http://127.0.0.1:7878/) and [junction picker](http://127.0.0.1:7878/junction) side by side. Click **Run simulator** on the map.
2. Follow the Kauppakatu entrance past stall 4 to **J01**. Its square is neutral (a dot) when there is no route recommendation.
3. Click any square on the map to preview its live field monitor without leaving the map. Drag the title to move it, or drag the lower-right corner to resize it. **Open full monitor** opens the dedicated arrow-or-dot screen; the [junction picker](http://127.0.0.1:7878/junction) is still available for standalone displays.
4. Use the map legend to read camera coverage and counts.

   | Map mark | Meaning |
   | --- | --- |
   | Camera pin and label such as `C1 · 3 areas` | Proposed camera position and number of assigned counting areas. Select the label to see those areas and their readings. |
   | Tinted area with a solid outline | The combined footprint assigned to that camera, clipped to the modeled visitor boundary. |
   | Dark green perimeter and green gate marks | The visitor boundary, with solid marks for all four simulation gates. |
   | Dashed border and badge such as `A1 24` | One counting area and the current number of people in it. A dash means the reading is unavailable. |
   | Square display marker such as `J09` | The arrow follows the traced route in the map’s frame; a dot means neutral. Hover or use keyboard focus to see the aisle trace on the map (including the incoming bend at J01 and J09), or click to preview the visitor-facing monitor. If two routes tie, the trace follows their common aisle up to the split without choosing a destination. The separate diamond marks the turn. |

5. Toggle **Camera coverage** to hide the camera tints and their borders while keeping the visitor boundary, gates, camera pins and area counts visible. **Stop simulator** clears the area readings, resets the market total to zero, and returns all signs to neutral.

Open **Junction detector and manual controls** to try the geometry fixtures, adjust the manual sign preview, or place a camera on a custom map.

The visitor boundary is traced from the gate marks and stall aisles on the illustrated reference map. The junction layout uses manually traced incoming aisles and onward branches. The overview arrows come from the 23 local aisle centerlines in `web/src/features/market-map/walkingPaths.ts`. The separate kiosk keeps visitor-relative arrows; for example, at J01 the route to stall 14 is right then down on the map but straight then right on the kiosk; the stall 34 kiosk arrow marks one junction to pass before turning right. These paths are based on the illustrated plan, not a field survey. The map and kiosk show only the eight selected incoming faces. Each incoming screen compares its separately measured route counts. If the gap from the lowest count is less than 10% of the larger count, the counts are similar (including exact ties). One clear winner gets its own arrow. Similar best routes get a shared arrow only if they start in the same direction; otherwise the sign remains neutral. Missing or stale route counts also mean neutral.

### Walking in from the four gates

These entrance paths explain which way each screen faces. They are interpretations of the illustrated map, not live routing or measured pedestrian trajectories.

| Entrance | Inward walking approach | First mapped display |
| --- | --- | --- |
| Kauppakatu, northwest | Southeast between stall rows, then bends south beside stall 4. | J01, from the north |
| North opening | South from the gap near stall 55 into the northern aisle. | J09, from the north |
| Raatihuone, southwest | Left toward the fountain side or right toward stall 24. | J13, just inside the gate |
| Theatre / stage, southeast | Northwest toward the stage, then west through the open space. | J11, from the east |

### Proposed display locations

Coordinates use the 1050 × 668 reference map, with the origin at top left. Mounts are to the side of the incoming aisle before the turn. These are schematic placements, not installed signs.

| Junction | Proposed mounts by incoming side |
| --- | --- |
| J01 · Kauppakatu | North (361, 277), one face only |
| J02 · Fountain approach near stall 15 | Southwest (303, 375), one face only |
| J04 · Central | South (402, 375), one face only |
| J08 · Donut cafe east | South (510, 401), one face only |
| J09 · North market | North (620, 278), one face only |
| J11 · Sauna | East (704, 508), one face only |
| J13 · Raatihuone entrance | Southwest (192, 494), one face only |
| J14 · Stall 47 westbound | Northeast (551, 309), before the westbound turn |

J02 points ahead toward the stall 4 road and lists the two right turns at stalls 14 and 34 separately. The south-facing J04 board points left toward stalls 4 and 9 or right toward stall 34. From the south at J08, the right-aisle route continues straight past stall 46 before turning right via the open lane north of stall 47. It does not go through the gap between stalls 45 and 46. Other options are left toward stall 14, farther left toward stall 9, or slightly ahead-left toward stall 4. J14 faces arrivals from the northeast before the bend near stall 47. It only recommends the westbound corridor toward stalls 34, 14, 9, or 4, never the lane pointing back into the stall ring.

Check aisle clearance, mounting permission, and sign sightlines on site before installation. The public map is illustrated and measurements taken from it are not physical distances.

The simulator starts empty. Visitors enter and leave only through the Kauppakatu, Raatihuone, southeast, or north gates. Staggered gate schedules admit 72 people in the first simulated minute, settling around 75 per simulated minute. Visitors first count in the area inside their entrance, then follow timed walking and browsing itineraries. The café queue forms only after people reach A2, which stays count-only and never affects route recommendations.

**Busy-market demo:** Tampere had [263,337 residents in 2025](https://www.tampere.fi/en/city-and-decision-making/information-on-tampere). On 13 December 2025, the city's Pulse system counted [over 40,000 visits to the market area](https://www.tampere.fi/en/current/2025/12/18/christmas-market-receives-praise-visitors-festive-atmosphere-continues), and the market's [main opening hours](https://joulutori.tampere.fi/en/news/the-opening-of-the-christmas-market-will-be-celebrated-on-saturday-november-29th/) spanned eight hours. That gives an approximate busy-day benchmark of 83 area visits per minute if spread across those hours. The demo uses a nearby rate, not a measured gate rate, capacity estimate, or estimate of unique residents visiting.

The dashboard plays market time at **5× speed**: each two-second report represents ten seconds of gate crossings. After the first visitors have had time to reach an exit, both inputs and outputs typically rise by 10–15 each report. Camera frames still apply atomically, keeping headcount equal to **entered − left**. Live MQTT and sign-test timing are unchanged. `/api/simulator/{frame}` returns the corresponding demo frame (e.g. frame 6 is one simulated minute).

**Test all signs** is a separate simulator mode. It cycles all eight signs
together through their routes, then a neutral frame, and repeats. It uses
synthetic route counts over the same MQTT path without showing synthetic
visitors walking. It is not available in live camera mode. The normal crowd
simulation remains separate.

Area colors show each area's share of the market total, not density. The badge
shows only the headcount. Green is below 10%, amber is 10% to below 25%, and red
is 25% or more. Gray means an area count or the whole-market total is missing.

## Camera coverage and MQTT

The plan uses an exact minimum-set search over the proposed footprints in `src/coverage.rs`. Three candidates cover all eight modeled areas. Wherever two selected cameras can see the same area, the plan gives that area one reporting camera so the processor counts it once. These are schematic overhead views. Mount heights, lenses, stall roofs and on-site sightlines determine whether the same plan works at the venue.

| Map camera | MQTT camera ID | Assigned areas |
| --- | --- | --- |
| C1 | `west` | A1 `northwest`, A2 `info` (café frontage, count only), A5 `fountain` |
| C2 | `central` | A3 `north-market`, A6 `south-aisle`, A7 `market-ring` |
| C3 | `east` | A4 `northeast`, A8 `stage` |

Each camera publishes an occupancy snapshot to `joulutori/cameras/<camera-id>/occupancy` with QoS 1. Its JSON has a capture timestamp in Unix milliseconds and an `areas` object with one current nonnegative count per assigned area. The simulator sends this same message through the broker for each planned camera. The processor reads from the subscription, updates each area's latest count, and broadcasts shared map and sign state. A total appears after all eight areas have fresh counts. A sign returns to neutral without a complete fresh set of its own exit counts. Reports expire after six seconds.

To use external camera publishers, start Compose with `CAMERA_SOURCE=live docker compose up --build -d`, or start the standalone server with `CAMERA_SOURCE=live cargo run --locked`. Both modes use the same MQTT contract. Override the topic prefix with `MQTT_TOPIC_PREFIX`. The standalone server uses `MQTT_HOST` and `MQTT_PORT` to connect to a broker other than `127.0.0.1:1883`.

For route recommendations, an assigned publisher includes an optional `routes` object in the same MQTT report. Each value is an array of independent counts in the following order. A value of zero means the route was measured and empty; omit the face when it cannot be measured. Large-area counts are not used to fill any gaps.

| Screen ID | Publisher | Count order |
| --- | --- | --- |
| `kauppakatu` | `west` | Stall 9, stall 14, stall 34 |
| `fountain-stall-15` (J02) | `west` | Stall 4 road, right at stall 14, right at stall 34 |
| `central` | `central` | Stall 4, stall 9, stall 34 |
| `donut-east-via-2` | `central` | Right aisle, stall 14, far left toward stall 9, stall 4 |
| `north-market` | `central` | Right aisle, left aisle |
| `sauna-via-2` | `east` | Left aisle, right aisle |
| `raatihuone-entry` | `west` | Fountain side, stall 24 side |
| `stall-47-fork` | `central` | Stall 34, stall 14, stall 9, stall 4 |

For example, `"routes":{"fountain-stall-15":[12,5,1]}` recommends the signed route at stall 34. With `[12,11,10]`, the kiosk shows a plain right arrow and the map highlights only the common first segment. The simulator derives these readings from the visitors in its modeled lane sections. Live mode needs a camera adapter or another authorized publisher with independently calibrated counts; the prototype does not ship with a live camera feed. These publishers are schematic assignments.

Publish a sample for C1 to the Docker broker. For the standalone broker, change `1884` to `1883`. Each camera must keep publishing fresh reports for the market total to remain visible.

```sh
captured_at=$(python3 -c 'import time; print(time.time_ns() // 1_000_000)')
mosquitto_pub -h 127.0.0.1 -p 1884 -q 1 -t joulutori/cameras/west/occupancy \
  -m "{\"captured_at_ms\":$captured_at,\"areas\":{\"northwest\":24,\"info\":56,\"fountain\":32}}"
```

## Data boundary

- Default map: [official 2026 Tampere Christmas Market map](https://joulutori.tampere.fi/uploads/sites/83/2026/11/b163e4c3-joulutori-kartta-aito-saunan-kohtaamispaikka.pdf#page=1), bundled as a WebP rendering of page 1. The dashboard hides the introductory copy and overlays the proposed cameras and junction signs. The detector still works independently from this map.

- Real input verified: City of Tampere [pedestrian and bicycle counts, WFS](https://data.tampere.fi/data/en_GB/dataset/tampereen-jalankulun-ja-pyorailyn-liikennemaaria), CC BY 4.0. The sample in `data/tampere_counts.json` contains 14 selected nearby records from December 6, 2026's query, with translated column names and no extrapolation. Source layer: `liikenneverkot:liikennemaarat_jalankulku_pyoraily_counter_point_TM35`. Query bounding box (CRS84): 23.757,61.496,23.765,61.500, sorted by measurement date descending. Counts are historical context, not live aisle occupancy.
- The public camera endpoint did not return usable camera metadata when tested. The live-mode interface accepts occupancy reports over MQTT from an external publisher.
- Geometry inference uses synthetic **walkability masks** and connected exits at two radii. It is scoped to one narrow-aisle junction in a roughly overhead view and can return unknown. The map scenario uses scripted camera counts. A vision adapter that turns fixed-view camera images into masks and an independent camera test set are the next milestone.
- Experimental only. It must not be used for emergency guidance or public routing as-is.

## Lean workflow

The React entry point is [`web/src/main.tsx`](web/src/main.tsx). The market map, junction display, and prototype tools live under [`web/src/features`](web/src/features). WebSocket reconnection and payload validation live under [`web/src/live-map`](web/src/live-map). See the [walkthrough](docs/rust-walkthrough.md#3-follow-camera-reports-to-both-react-views) for how the MQTT, WebSocket, and map layers fit together.

Keep `main` runnable. Make small changes on short-lived branches and add one acceptance test per change. Run the same frontend and Rust checks as CI before merging.

```sh
npm run typecheck --prefix web
npm test --prefix web
npm run build --prefix web
cargo fmt --check
cargo test --locked
```

## ASP.NET Core 10 backend and comparison mode

Both backends serve the same React build and API, including MQTT camera input,
gate simulation, sign testing, junction detection, and the sign WebSocket. To
start just one backend and the broker, target `app` (Rust) or `dotnet` (.NET),
for example `docker compose up --build dotnet`.

For automatic selection, open <http://localhost:7880> after a plain `docker compose up --build`. The frontend picks Rust or .NET at random for the
tab, then uses that backend for the WebSocket and API calls. When that WebSocket
fails, it tries the other backend, discarding the old snapshot. If neither
is reachable, it retries with backoff. Failover does not move or restart the other
simulator. It shows the other backend's own state. The comparison page itself
is served separately, so it remains available if one backend stops.

The broker is shared, but the default topic prefixes are separate:
`joulutori/cameras` (Rust) and `joulutori-dotnet/cameras` (.NET). Compose uses
`MQTT_TOPIC_PREFIX` and `MQTT_TOPIC_PREFIX_DOTNET` respectively. Keep the prefixes
distinct for simulation. In live mode, publish camera frames to the appropriate
prefix for the backend or backends you want to feed.

The .NET code lives under [dotnet/](dotnet/): MVC controllers own HTTP and
WebSocket routes, domain classes own routing and simulation rules, and hosted
services own MQTT and serialize state updates. No Rust executable is needed
for the .NET backend. To run it without Docker, start a broker, build the shared
frontend, then run `dotnet run --project dotnet/JoulutoriFlow.csproj`; the standalone
default is port 7879 and MQTT port 1883. Set `MQTT_PORT=1884` if using the Compose
broker from the host. Run `node scripts/backend-parity.mjs` with both backends
up in comparison mode to check their public contracts and simulator behavior.

## SDLC and manual release

See [the manual local release runbook](docs/manual-local-release.md) for CI, approval, and deployment. Nothing deploys automatically.
