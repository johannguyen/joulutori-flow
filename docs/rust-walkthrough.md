# Learn Rust through Joulutori Flow

If you know C#, start with the domain logic in [`src/lib.rs`](../src/lib.rs). It has no web or hardware dependencies. The executable in [`src/main.rs`](../src/main.rs) serves it over HTTP, and [`web/index.html`](../web/index.html) is the browser UI.

## Run it first

```sh
cargo run --locked
```

Open <http://127.0.0.1:7878>. The admin panel loads the bundled market map. Try **T fixture**, **Four-way fixture**, and **Straight fixture**. Then approve two comparable routes in the visitor-sign preview. Turn off **Simulated readings are fresh** to see it go back to neutral.

```sh
cargo test --locked
cargo doc --no-deps --open
```

The first command runs unit tests and the examples in the Rust documentation comments. The second builds browsable documentation locally. Cargo is Rust's build, dependency, and test tool, roughly what `dotnet` and NuGet do together. `--locked` tells it not to change dependency resolution in `Cargo.lock`. This project currently uses only Rust's standard library.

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

The detector is a geometry heuristic for a cropped, roughly overhead view of one junction. It does not interpret real camera images, prove accessibility, or know where an aisle leads. It can miss or misclassify geometry outside those assumptions.

## 3. Connect Rust to the web page

```text
Mask fixture or pasted grid → POST /api/detect → Rust junction result → branch overlay
Simulated counts and approvals → POST /api/route → route index or null → sign preview
Bundled map / custom image → admin camera marker → kept in the current browser tab
```

- **`main()`** starts a small local HTTP server on `127.0.0.1`, port 7878 by default. It is not ASP.NET or a production server; it uses `TcpListener` from the standard library and handles requests one at a time.
- **`handle(&mut TcpStream)`** reads a request and uses `match (method, path)` to route it. **`reply`** writes the headers and body. A mutable borrow lets the function write to the connection without taking ownership. The **`?`** operator returns early with the error if an I/O step fails, so the code doesn't need to wrap each read in a try/catch.
- **`include_str!`** and **`include_bytes!`** embed the page, historical counts, and official map when Rust compiles. The prototype serves them locally, so the default map does not need a connection to Tampere's site.
- **JavaScript** draws the overlay, displays the sign, and handles map selection and camera markers. The map and markers are independent of the Rust detector. The historical Tampere counts are displayed for context; they do not drive the arrow. There is no live camera or physical-display connection yet.

To watch a request without the UI, leave the server running and use a second terminal:

```sh
curl -fsS http://127.0.0.1:7878/api/demo/tee |
  curl -fsS --data-binary @- http://127.0.0.1:7878/api/detect
```

Look for `"type":"T"` and the centre and exit coordinates in the JSON reply.

## Your first change

Start with the `fails_closed` unit test near the bottom of `src/lib.rs`. Add one assertion for two approved routes with counts `[8, 8]`. Predict the result before you run `cargo test --locked fails_closed`. Next try `[8, 5]`: exactly three separates them. These two examples teach you the policy and let you practice Rust tests without touching the HTTP server.
