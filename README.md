# Joulutori Flow

Private Tampere Joulutori hackathon prototype. A Rust core classifies local junction geometry and decides when a physical sign may show a quieter approved route. A small HTML interface previews the sign and includes optional admin map placement.

**New to Rust?** Start with the [beginner walkthrough](docs/rust-walkthrough.md).

## Run locally

```sh
cargo test --locked
cargo run --locked
```

Open <http://127.0.0.1:7878>. The server only listens on loopback. The visitor sign is a browser preview intended for a dedicated display; no LED hardware is connected yet.

1. Select the T, four-way, or straight control fixture. Detection needs no map or camera-placement data.
2. The admin panel opens on the bundled official 2026 market map, even offline. Use **Venue map** to switch to a custom image. You can mark a camera and set its heading on either map; each map keeps its own marker until the tab reloads.
3. Approve two comparable routes to the same destination and adjust the simulated counts. Uncheck data freshness to see the sign return to neutral.

## Data boundary

- Default map: [official 2026 Tampere Christmas Market map](https://joulutori.tampere.fi/uploads/sites/83/2026/11/b163e4c3-joulutori-kartta-aito-saunan-kohtaamispaikka.pdf#page=1), bundled as a WebP rendering of page 1. It is an admin reference image, not an input to automatic junction detection.

- Real input verified: City of Tampere [pedestrian and bicycle counts, WFS](https://data.tampere.fi/data/en_GB/dataset/tampereen-jalankulun-ja-pyorailyn-liikennemaaria), CC BY 4.0. The sample in `data/tampere_counts.json` contains 14 selected nearby records from December 6, 2026's query, with translated column names and no extrapolation. Source layer: `liikenneverkot:liikennemaarat_jalankulku_pyoraily_counter_point_TM35`. Query bounding box (CRS84): 23.757,61.496,23.765,61.500, sorted by measurement date descending. Counts are historical context, not live aisle occupancy.
- Public camera endpoint was documented but did not return usable camera metadata when tested. Do not promise Keskustori imagery; request a permitted sample with unobstructed approaches from the organizers.
- Version one classifies **walkability masks**, not raw photographs. The fixtures are synthetic and the route counts are manual. Geometry inference uses connected exits at two radii and is scoped to one narrow-aisle junction in a roughly overhead view. It can return unknown. A vision adapter that turns fixed-view camera images into masks and an independent camera test set are the next milestone.
- Experimental only. It must not be used for emergency guidance or public routing as-is.

## Lean workflow

Keep `main` runnable. Make small changes on short-lived branches, run `cargo fmt --check` and `cargo test --locked` before merging, and add one acceptance test per change. First slice: map-free mask detection, a neutral sign fallback, and separately labelled public counts. Next slice: camera-to-mask adapter, validated on a T, a four-way junction and an obscured view.
