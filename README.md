# Joulutori Flow

Private Tampere Joulutori hackathon prototype. Cameras report occupancy by counting area over MQTT. Rust processes the reports and sends one WebSocket snapshot to the React market map and junction display. The Rust core also classifies local junction geometry from walkability masks.

**New to Rust?** Start with the [beginner walkthrough](docs/rust-walkthrough.md).

## Run with Docker

```sh
docker compose up --build -d
```

Compose starts the web app and Mosquitto. The host ports default to `7878` for the app and `1884` for MQTT. Set `WEB_PORT` or `MQTT_HOST_PORT` before starting Compose to change them.

When finished, stop both services.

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
2. Follow the Kauppakatu entrance past stall 4 to **J01**. Click its single incoming display marker to see **right toward stall 9** and **straight toward stalls 14 and 34**.
3. At **J03 · Donut cafe split**, choose the **south**, **west**, or **east** approach. The main map previews the corresponding visitor-facing board without navigating away. Use **Open full-screen sign** for a kiosk, or select an approach in the [junction picker](http://127.0.0.1:7878/junction). Existing bookmarked URLs such as [J03 from the south](http://127.0.0.1:7878/junction?id=donut-west) still work.
4. Use the map legend to read camera coverage and counts.

   | Map mark | Meaning |
   | --- | --- |
   | Camera pin and label such as `C1 · 3 areas` | Proposed camera position and number of assigned counting areas. Select the label to see those areas and their readings. |
   | Tinted area with a solid outline | The combined footprint assigned to that camera, clipped to the modeled visitor boundary. |
   | Dark green perimeter and green gate marks | The visitor boundary, with three solid marks for the simulation gates and a dashed mark for the north opening. |
   | Dashed border and badge such as `A1 24` | One counting area and the current number of people in it. A dash means the reading is unavailable. |
   | Narrow display marker and ID such as `J03` | Click to preview that approach’s visitor-facing board on the map. The chevron shows the approach and the diamond is the turn. A green marker means the board recommends one aisle. |

5. Toggle **Camera coverage** to hide the camera tints and their borders while keeping the visitor boundary, gates, camera pins and area counts visible. **Stop simulator** clears the area readings, resets the market total to zero, and returns all signs to neutral.

Open **Junction detector and manual controls** to try the geometry fixtures, adjust the manual sign preview, or place a camera on a custom map.

The visitor boundary is traced from the gate marks and stall aisles on the illustrated reference map. The junction layout uses manually traced incoming aisles and onward branches. Interior junctions use one face per modeled incoming leg and share a decision diamond. The named wayfinding faces show directions for their specific incoming approach, even when two destinations share an arrow. They do not highlight quieter aisles: the camera zones do not distinguish those named routes. Other faces use fresh downstream counts to highlight the quieter of two exits.

### Walking in from the four gates

Use **Walking approach** on the main map to trace an inward route and highlight the matching sign face when there is one. These lines are interpretations of the illustrated map, not live routing or measured pedestrian trajectories.

| Entrance | Inward walking approach | First mapped display |
| --- | --- | --- |
| Kauppakatu, northwest | Southeast between stall rows, then bends south beside stall 4. | J01, from the north |
| North opening | South from the gap near stall 55 into the northern aisle. | J09, from the north; not simulated |
| Raatihuone, southwest | Left toward the fountain side or right toward stall 24. | J13, just inside the gate |
| Theatre / stage, southeast | Northwest toward the stage, then east toward the inner theatre aisle, skirting the fountain to its west. | J12, from the west, on this traced approach |

### Proposed display locations

Coordinates use the 1050 × 668 reference map, with the origin at top left. Mounts are to the side of the incoming aisle before the turn. These are schematic placements, not installed signs.

| Junction | Proposed mounts by incoming side |
| --- | --- |
| J01 · Kauppakatu | North (361, 277), one face only |
| J02 · Fountain approach near stall 15 | Southwest (303, 375), one face only |
| J03 · Donut cafe split | South (457, 375), west (444, 350), east (484, 349) |
| J04 · Central | South (402, 375), west (391, 361), east (431, 362) |
| J08 · Donut cafe east | West (499, 369), north (510, 357), south (510, 401) |
| J09 · North market | North (620, 278), west (610, 309), east (652, 309) |
| J10 · Restaurant west | East (726, 443), north (696, 408), south (708, 454) |
| J11 · Sauna | North (692, 492), west (658, 520), east (704, 508) |
| J12 · Theatre | West (900, 458), north (926, 427), east (939, 444) |
| J13 · Raatihuone entrance | Southwest (192, 494), one face only |
| J14 · Stall 47 fork | South (524, 337), one face only |

J02 points ahead toward the stall 4 road and lists the two right turns at stalls 14 and 34 separately. The south-facing J04 board points left toward stalls 4 and 9 or right toward stall 34. From the south at J08, the screen shows the right aisle, left toward stall 14, farther left toward stall 9, or slightly ahead-left toward stall 4.

Check aisle clearance, mounting permission, and sign sightlines on site before installation. The public map is illustrated and measurements taken from it are not physical distances.

The simulator opens with 12 visitors already waiting in A2. A 55-second warm-up walks them into A2 through Kauppakatu, so all 12 are included in the entry tally. Each waits two minutes from joining the queue. The first finishes waiting 86 seconds into the demo, and the others finish in sequence. Further visitors arrive through Kauppakatu, Raatihuone, and the southeast gate and walk timed routes at an estimated 1.2 m/s. Camera reports arrive every two seconds. The simulator applies each full set together, keeping the market total equal to **entered − left**.

## Camera coverage and MQTT

The plan uses an exact minimum-set search over the proposed footprints in `src/coverage.rs`. Three candidates cover all eight modeled areas. Wherever two selected cameras can see the same area, the plan gives that area one reporting camera so the processor counts it once. These are schematic overhead views. Mount heights, lenses, stall roofs and on-site sightlines determine whether the same plan works at the venue.

| Map camera | MQTT camera ID | Assigned areas |
| --- | --- | --- |
| C1 | `west` | A1 `northwest`, A2 `info`, A5 `fountain` |
| C2 | `central` | A3 `north-market`, A6 `south-aisle`, A7 `market-ring` |
| C3 | `east` | A4 `northeast`, A8 `stage` |

Each camera publishes an occupancy snapshot to `joulutori/cameras/<camera-id>/occupancy` with QoS 1. Its JSON has a capture timestamp in Unix milliseconds and an `areas` object with one current nonnegative count per assigned area. The simulator sends this same message through the broker for each planned camera. The processor reads from the subscription, updates each area's latest count, and broadcasts shared map and sign state. A total appears after all eight areas have fresh counts. A congestion-aware sign returns to neutral if either exit lacks a fresh count. Reports expire after six seconds.

To use external camera publishers, start Compose with `CAMERA_SOURCE=live docker compose up --build -d`, or start the standalone server with `CAMERA_SOURCE=live cargo run --locked`. Both modes use the same MQTT contract. Override the topic prefix with `MQTT_TOPIC_PREFIX`. The standalone server uses `MQTT_HOST` and `MQTT_PORT` to connect to a broker other than `127.0.0.1:1883`.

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
