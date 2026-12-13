# Learn Rust through Joulutori Flow

If you know C#, start with the domain logic in [`src/lib.rs`](../src/lib.rs). It has no web or hardware dependencies. The executable in [`src/main.rs`](../src/main.rs) serves the HTTP and WebSocket endpoints, and [`web/src/App.tsx`](../web/src/App.tsx) selects the React view for each URL.

## Run it first

Start the app and its MQTT broker with [Docker Compose](../README.md#run-with-docker), or follow the [standalone setup](../README.md#run-without-docker) to run Cargo and Mosquitto separately.

Open the [market map](http://127.0.0.1:7878/) and click **Run simulator**. Follow the Kauppakatu entrance aisle to **J01** past stall 4 to see the straight and right-turn choices. Select **J03 · Donut cafe split** in the [junction picker](http://127.0.0.1:7878/junction) and confirm. The opening queue makes the J03 plate highlight the arrow toward J08 while still showing the arrow toward J04. The diamond marks the split ahead of the plate.

To explore the independent mask detector and manual preview, open **Junction detector and manual controls**. Choose **T fixture**, **Four-way fixture**, or **Straight fixture**. Approve two comparable routes in the visitor-sign preview. Turn off **Simulated readings are fresh** to see the manual sign return to neutral.

```sh
cargo test --locked
cargo doc --no-deps --open
```

The first command runs unit tests and the examples in the Rust documentation comments. The second builds browsable documentation locally. Cargo is Rust's build, dependency, and test tool, roughly what `dotnet` and NuGet do together. `--locked` tells it not to change dependency resolution in `Cargo.lock`.

## 1. Start with one decision: should we show an arrow?

Read [`route`](../src/lib.rs) first. It receives three things: a list of crowd counts, a list showing which routes staff approved, and whether the readings are fresh. It removes unapproved routes, sorts the rest by count, and recommends the least busy route only if it beats the next best route by at least three. These are demo counts, and the threshold is a demo rule, not a safety standard.

```rust
use joulutori_flow::route;

let choice = route(&[15, 4, 0], &[true, true, false], true);
assert_eq!(choice, Some(1));
assert_eq!(route(&[15, 4, 0], &[true, true, false], false), None);
```

Why not route 2, the one with zero people? Staff did not approve it. Why does `Some(1)` mean route 2 on screen? Indexes start at zero.

Rust details to notice:

- **`&[u32]`** is a borrowed view of a list of unsigned 32-bit integers. Think of `ReadOnlySpan<uint>` as an analogy, not an exact equivalent. The caller still owns the data; this function can read it without copying the list.
- **`Option<usize>`** is either `Some(index)` or `None`, closer to a nullable value type than a magic number such as `-1`. Here `None` is a valid outcome: no arrow.
- **`iter().copied().enumerate().filter(...)`** is similar to LINQ. The code keeps the original index, even after sorting, so it returns the correct route.
- **`match`** is like an exhaustive switch that can unpack values. The slice pattern `[(i, a), (_, b), ..]` names the first two candidates and ignores any later ones. That branch cannot run when there is only one approved route.

## 2. Follow a junction through the code

The browser sends an ASCII **walkability mask**: `.` is open ground, `#` is an obstacle. A real computer-vision adapter would produce this grid from an image; the current version uses test fixtures or a grid you paste.

1. **`Mask::parse(&str)`** validates the grid and stores it in a flat `Vec<bool>`. The cell at column `x`, row `y` is at `y * width + x`. `Mask` owns the vector. Methods that just inspect it take `&self`.
2. **`Mask::detect(&self)`** tries possible junction centres. For each centre, **`exits`** starts at that cell and walks north, east, south, and west through open cells in a local square. It uses a `VecDeque` as a queue, like `Queue<T>` in C#. This breadth-first search marks which cells you can reach without going through a wall.
3. **`ring`** lists cells along the square's perimeter. Consecutive reachable perimeter cells form possible exits. The detector checks two square sizes and looks for stable exit directions, which helps reject small openings that don't extend into aisles.
4. Four stable exits yield `Kind::FourWay`. Three with a roughly straight through-path yield `Kind::T`; other three-way layouts yield `Kind::ThreeWay`. If multiple centres qualify, the current demo chooses the one nearest the middle of the input. If none qualify, it returns `None`, which the HTTP API renders as `"unknown"`.

Notice the difference between **`Result`** and **`Option`**. A malformed grid is an error, so parsing returns `Result<Mask, &'static str>` with `Ok(mask)` or `Err(message)`. A valid image of a straight corridor can yield no junction, so detection returns `Option<Junction>`. In this project that becomes HTTP 400 for bad input, but HTTP 200 with `"unknown"` for a valid grid without a supported junction.

The detector is a geometry heuristic for a cropped, roughly overhead view of one junction. A candidate whose connected aisles meet a sufficiently large enclosed island returns no junction, which prevents typical roundabout masks from standing in for a fork. The detector does not interpret real camera images, prove accessibility, or know where an aisle leads. It can miss or misclassify geometry outside those assumptions.

## 3. Follow camera reports to both React views

```mermaid
flowchart LR
    Demo["Simulated cameras or external MQTT publishers"] --> MQTT["Mosquitto"]
    MQTT --> Processor["Rust occupancy processor"]
    Processor --> WS["WebSocket /ws"]
    WS --> Map["Market map"]
    WS --> Sign["Junction display"]
```

1. [`src/coverage.rs`](../src/coverage.rs) finds the smallest set of proposed camera footprints that covers all eight modeled areas. It assigns exactly one reporting camera per area so overlapping footprints do not double-count people.
2. [`src/simulator.rs`](../src/simulator.rs) advances visitors through timed itineraries between three active gates. A warm-up builds the opening A2 queue through timed gate arrivals and walking. Each visitor occupies one area at a time until they leave at a gate. [`src/mqtt.rs`](../src/mqtt.rs) publishes those area counts every two seconds using the same camera report format as external publishers.
3. [`src/processing.rs`](../src/processing.rs) applies each simulated batch once all three reports share its capture timestamp. An internal move can change two area counts together while the market total stays the same. In live mode, the processor uses the latest fresh report for each area. [`src/junctions.rs`](../src/junctions.rs) checks each incoming aisle and two onward branches. It sends both arrows and highlights the quieter route when both reports are fresh and the counts differ by at least three.
4. [`src/main.rs`](../src/main.rs) serves the app with Axum and Tokio. The processor writes complete map snapshots to a Tokio `watch` channel. Each WebSocket client gets the latest snapshot on connect and receives updates as state changes. The same socket carries the simulator start and stop commands back to Rust.
5. [`web/src/live-map`](../web/src/live-map) validates each incoming snapshot and reconnects when the socket closes. The [market map](../web/src/features/market-map) and [junction display](../web/src/features/junction-display) use the same direction from that snapshot. The picker shows **J03** from the numeric `display_id`. The direct link `/junction?id=donut-west` uses the stable junction ID.

The map uses a 1050 × 668 reference coordinate system. Camera positions and area assignments come from the Rust coverage plan. [`areas.ts`](../web/src/features/market-map/areas.ts) defines the eight counting polygons and places their occupancy badges. [`visitor-boundary.json`](../web/assets/visitor-boundary.json) traces the modeled visitor perimeter and four gate marks. Rust uses it to check the full segment of every junction approach. React uses the same outline to clip camera coverage and draw the gates. The camera pins mark proposed positions on the map.

## 4. Inspect the interfaces

With the Docker demo running and the simulator active, watch the next three messages at the broker.

```sh
docker compose exec mqtt mosquitto_sub -h 127.0.0.1 \
  -t 'joulutori/cameras/+/occupancy' -v -C 3
```

Look for the camera ID in each topic and the assigned area counts in its JSON payload. Compare them with the badges on the market map. The [MQTT contract](../README.md#camera-coverage-and-mqtt) lists the topic names, camera assignments, and live-mode setup.

The prototype tools also use HTTP for standalone experiments.

```text
Mask fixture or pasted grid → POST /api/detect → Rust junction result → branch overlay
Simulated counts and approvals → POST /api/route → route index or null → sign preview
GET /api/counts → historical Tampere pedestrian counts
```

Axum's `Router` maps each path to an async Rust handler. The `?` operator returns an error early when a handler cannot parse its input. `include_str!` and `include_bytes!` embed the HTML shell, historical counts, and official map. The server serves the compiled React JavaScript and CSS from the frontend build.

Try the detector from a second terminal.

```sh
curl -fsS http://127.0.0.1:7878/api/demo/tee |
  curl -fsS --data-binary @- http://127.0.0.1:7878/api/detect
```

Look for `"type":"T"` and the centre and exit coordinates in the JSON reply.

## Your first change

Start with the `fails_closed` unit test near the bottom of `src/lib.rs`. Add one assertion for two approved routes with counts `[8, 8]`. Predict the result before you run `cargo test --locked fails_closed`. Next try `[8, 5]`: exactly three separates them. These two examples teach you the policy and let you practice Rust tests without touching the HTTP server.
