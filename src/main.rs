//! HTTP and WebSocket entry point for the browser demo.

#![forbid(unsafe_code)]
mod coverage;
mod junctions;
mod mqtt;
mod processing;
mod simulator;
mod visitor_boundary;

use axum::{
    extract::{
        ws::{Message, WebSocket},
        DefaultBodyLimit, Path, State, WebSocketUpgrade,
    },
    http::{header, HeaderMap, StatusCode, Uri},
    response::{Html, IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use joulutori_flow::{demo_mask, route, Kind, Mask};
use processing::{Command, Input, MapSnapshot, Processor};
use serde_json::{json, Value};
use std::time::Duration;
use tokio::{
    net::TcpListener,
    sync::{mpsc, watch},
};

#[derive(Clone)]
struct AppState {
    inputs: mpsc::Sender<Input>,
    updates: watch::Receiver<MapSnapshot>,
}

fn app(state: AppState) -> Router {
    Router::new()
        .route("/", get(page))
        .route("/junction", get(page))
        .route("/junction/", get(page))
        .route(
            "/assets/app.js",
            get(|| bundle("app.js", "text/javascript; charset=utf-8")),
        )
        .route(
            "/assets/app.css",
            get(|| bundle("app.css", "text/css; charset=utf-8")),
        )
        .route("/assets/joulutori-2026.webp", get(map_image))
        .route("/ws", get(websocket))
        .route("/api/simulator", get(current_snapshot))
        .route("/api/simulator/{frame}", get(preview_frame))
        .route("/api/counts", get(historical_counts))
        .route("/api/demo/{layout}", get(mask_fixture))
        .route("/api/detect", post(detect))
        .route("/api/route", post(manual_route))
        .layer(DefaultBodyLimit::max(10_000))
        .with_state(state)
}

async fn page() -> Html<&'static str> {
    Html(include_str!("../web/index.html"))
}

async fn bundle(file: &str, content_type: &'static str) -> Response {
    let dist = std::env::var_os("WEB_DIST")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("web/dist"));
    let path = dist.join(file);
    match tokio::fs::read(path).await {
        Ok(bytes) => (
            [
                (header::CONTENT_TYPE, content_type),
                (header::CACHE_CONTROL, "no-cache"),
            ],
            bytes,
        )
            .into_response(),
        Err(_) => (
            StatusCode::SERVICE_UNAVAILABLE,
            "Build the frontend with npm ci --prefix web and npm run build --prefix web.",
        )
            .into_response(),
    }
}

async fn map_image() -> impl IntoResponse {
    (
        [(header::CONTENT_TYPE, "image/webp")],
        include_bytes!("../web/assets/joulutori-2026.webp").as_slice(),
    )
}

async fn websocket(
    State(state): State<AppState>,
    headers: HeaderMap,
    upgrade: WebSocketUpgrade,
) -> Response {
    // Reject cross-origin browser clients before accepting simulator commands.
    if let Some(origin) = headers.get(header::ORIGIN) {
        let origin = origin
            .to_str()
            .ok()
            .and_then(|value| value.parse::<Uri>().ok());
        let host = headers
            .get(header::HOST)
            .and_then(|value| value.to_str().ok());
        if !origin.is_some_and(|uri| {
            matches!(uri.scheme_str(), Some("http" | "https"))
                && uri
                    .authority()
                    .is_some_and(|authority| Some(authority.as_str()) == host)
        }) {
            return StatusCode::FORBIDDEN.into_response();
        }
    }
    upgrade
        .max_message_size(1024)
        .max_frame_size(1024)
        .on_upgrade(move |socket| session(socket, state))
}

async fn send_snapshot(socket: &mut WebSocket, updates: &mut watch::Receiver<MapSnapshot>) -> bool {
    let payload =
        serde_json::to_string(&*updates.borrow_and_update()).expect("map snapshot is serializable");
    matches!(
        tokio::time::timeout(
            Duration::from_secs(5),
            socket.send(Message::Text(payload.into()))
        )
        .await,
        Ok(Ok(()))
    )
}

async fn session(
    mut socket: WebSocket,
    AppState {
        inputs,
        mut updates,
    }: AppState,
) {
    if !send_snapshot(&mut socket, &mut updates).await {
        return;
    }
    loop {
        tokio::select! {
            result = updates.changed() => {
                if result.is_err() || !send_snapshot(&mut socket, &mut updates).await {
                    break;
                }
            }
            message = socket.recv() => match message {
                Some(Ok(Message::Text(text))) => {
                    if let Ok(command) = serde_json::from_str::<Command>(&text) {
                        if inputs.send(Input::Control(command)).await.is_err() {
                            break;
                        }
                    }
                }
                Some(Ok(Message::Close(_)) | Err(_)) | None => break,
                _ => {}
            }
        }
    }
}

async fn current_snapshot(State(state): State<AppState>) -> Json<MapSnapshot> {
    Json(state.updates.borrow().clone())
}

async fn preview_frame(Path(frame): Path<u64>) -> Result<Json<MapSnapshot>, StatusCode> {
    processing::preview_frame(frame)
        .map(Json)
        .ok_or(StatusCode::BAD_REQUEST)
}

async fn historical_counts() -> impl IntoResponse {
    (
        [(header::CONTENT_TYPE, "application/json")],
        include_str!("../data/tampere_counts.json"),
    )
}

async fn mask_fixture(Path(layout): Path<String>) -> Result<String, StatusCode> {
    match layout.as_str() {
        "tee" | "cross" | "straight" => Ok(demo_mask(&layout)),
        _ => Err(StatusCode::NOT_FOUND),
    }
}

async fn detect(input: String) -> Result<Json<Value>, (StatusCode, &'static str)> {
    let mask = Mask::parse(&input).map_err(|error| (StatusCode::BAD_REQUEST, error))?;
    let Some(junction) = mask.detect() else {
        return Ok(Json(json!({"type": "unknown", "exits": []})));
    };
    let kind = match junction.kind {
        Kind::T => "T",
        Kind::ThreeWay => "three-way",
        Kind::FourWay => "four-way",
    };
    Ok(Json(
        json!({"type": kind, "center": junction.center, "exits": junction.exits}),
    ))
}

async fn manual_route(input: String) -> Json<Value> {
    let mut rows = input.lines();
    let counts = rows
        .next()
        .unwrap_or("")
        .split(',')
        .map(str::parse::<u32>)
        .collect::<Result<Vec<_>, _>>();
    let flags = rows
        .next()
        .unwrap_or("")
        .split(',')
        .map(|flag| match flag {
            "1" => Ok(true),
            "0" => Ok(false),
            _ => Err(()),
        })
        .collect::<Result<Vec<_>, _>>();
    let fresh = rows.next() == Some("fresh");
    let index = counts
        .ok()
        .zip(flags.ok())
        .and_then(|(counts, flags)| route(&counts, &flags, fresh));
    Json(json!({"route": index}))
}

#[tokio::main]
async fn main() -> std::io::Result<()> {
    let port = std::env::var("PORT")
        .ok()
        .and_then(|port| port.parse::<u16>().ok())
        .unwrap_or(7878);
    let bind_addr = std::env::var("BIND_ADDR").unwrap_or_else(|_| "127.0.0.1".into());
    let listener = TcpListener::bind((bind_addr.as_str(), port)).await?;
    let simulator = std::env::var("CAMERA_SOURCE").as_deref() != Ok("live");
    let (inputs, input_rx) = mpsc::channel(32);
    let processor = Processor::new(simulator);
    let (snapshot_tx, updates) = watch::channel(processor.snapshot(0, 0));
    let mqtt = mqtt::connect(
        mqtt::Config {
            host: std::env::var("MQTT_HOST").unwrap_or_else(|_| "127.0.0.1".into()),
            port: std::env::var("MQTT_PORT")
                .ok()
                .and_then(|port| port.parse().ok())
                .unwrap_or(1883),
            topic_prefix: std::env::var("MQTT_TOPIC_PREFIX")
                .unwrap_or_else(|_| "joulutori/cameras".into()),
        },
        inputs.clone(),
    );
    tokio::spawn(
        processor.run(input_rx, snapshot_tx, move |camera, at, counts, routes| {
            mqtt.publish(camera, at, counts, routes)
        }),
    );

    println!("Joulutori Flow demo: http://{}", listener.local_addr()?);
    axum::serve(listener, app(AppState { inputs, updates })).await
}
