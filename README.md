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
2. Follow the Kauppakatu entrance aisle past stall 4 to **J01**. Click the narrow display marker just before the fork. The visitor-facing board shows **Straight** and **Right turn** from the Kauppakatu approach. At the opening, the quieter route is the right turn.
3. Select **J03 · Donut cafe split** and click **Confirm junction**. Its approach plate shows **J04** to the left and **J08** to the right. The opening queue makes J08 the suggested direction. The small diamond marks the split ahead; the narrow marker is the display location, not the turn itself. Press **Esc** to pick another junction, or open [J03 directly](http://127.0.0.1:7878/junction?id=donut-west).
4. Use the map legend to read camera coverage and counts.

   | Map mark | Meaning |
   | --- | --- |
   | Camera pin and label such as `C1 · 3 areas` | Proposed camera position and number of assigned counting areas. Select the label to see those areas and their readings. |
   | Tinted area with a solid outline | The combined footprint assigned to that camera, clipped to the modeled visitor boundary. |
   | Dark green perimeter and green gate marks | The visitor boundary, with three solid marks for the simulation gates and a dashed mark for the north opening. |
   | Dashed border and badge such as `A1 24` | One counting area and the current number of people in it. A dash means the reading is unavailable. |
   | Narrow display marker and ID such as `J03` | Click to open the visitor-facing board. The chevron shows the approach and the diamond is the turn. A green marker means the board recommends one aisle. |

5. Toggle **Camera coverage** to hide the camera tints and their borders while keeping the visitor boundary, gates, camera pins and area counts visible. **Stop simulator** clears the area readings, resets the market total to zero, and returns all signs to neutral.

Open **Junction detector and manual controls** to try the geometry fixtures, adjust the manual sign preview, or place a camera on a custom map.

The visitor boundary is traced from the gate marks and stall aisles on the illustrated reference map. The junction layout uses manually traced incoming aisles and onward branches. Gate openings, straight sections, and the fountain loop are excluded from the sign layout. Each display has one modeled approach. The board converts the traced branch vectors into the visitor’s left, straight, and right rather than using north-up map arrows. It does not show a reversed face to arrivals from unmodeled aisles.

### Proposed display locations

Coordinates use the 1050 × 668 reference map, with the origin at top left. The mounts sit to the side of their incoming aisle, before the diamond. This is a schematic placement, not an installed sign plan.

| Display | Mount | Placement and intended approach |
| --- | --- | --- |
| J01 | (361, 277) | Beside stall 4, facing visitors walking in from Kauppakatu. |
| J03 | (457, 375) | By the west side of stall 34, facing the aisle from the south. |
| J04 | (402, 375) | At the east edge of stall 14, facing the central aisle from the south. |
| J08 | (499, 369) | North edge of the short aisle between stall 34 and the east café split, facing west. |
| J09 | (620, 278) | West edge of the north opening approach, facing north. |
| J10 | (726, 443) | South side of the terrace-side approach, facing east. |
| J11 | (692, 492) | East side of the north approach to the sauna split. |
| J12 | (900, 458) | South side of the theatre-side approach, facing west. |

Check aisle clearance, mounting permission, and sign sightlines on site before installation. The public map is illustrated and measurements taken from it are not physical distances.

The simulator opens with 12 visitors already waiting in A2. A 55-second warm-up walks them into A2 through Kauppakatu, so all 12 are included in the entry tally. Each waits two minutes from joining the queue. The first finishes waiting 86 seconds into the demo, and the others finish in sequence. Further visitors arrive through Kauppakatu, Raatihuone, and the southeast gate and walk timed routes at an estimated 1.2 m/s. Camera reports arrive every two seconds. The simulator applies each full set together, keeping the market total equal to **entered − left**.

## Camera coverage and MQTT

The plan uses an exact minimum-set search over the proposed footprints in `src/coverage.rs`. Three candidates cover all eight modeled areas. Wherever two selected cameras can see the same area, the plan gives that area one reporting camera so the processor counts it once. These are schematic overhead views. Mount heights, lenses, stall roofs and on-site sightlines determine whether the same plan works at the venue.

| Map camera | MQTT camera ID | Assigned areas |
| --- | --- | --- |
| C1 | `west` | A1 `northwest`, A2 `info`, A5 `fountain` |
| C2 | `central` | A3 `north-market`, A6 `south-aisle`, A7 `market-ring` |
| C3 | `east` | A4 `northeast`, A8 `stage` |

Each camera publishes an occupancy snapshot to `joulutori/cameras/<camera-id>/occupancy` with QoS 1. Its JSON has a capture timestamp in Unix milliseconds and an `areas` object with one current nonnegative count per assigned area. The simulator sends this same message through the broker for each planned camera. The processor reads from the subscription, updates each area's latest count, and broadcasts shared map and sign state. A total appears after all eight areas have fresh counts. A sign returns to neutral if either approach lacks a fresh count. Reports expire after six seconds.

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
