use crate::{
    coverage::{minimum_camera_plan, Camera, AREAS},
    junctions::{route_layout, signs, RouteCounts, SignSnapshot},
    mqtt::CameraReport,
    simulator::{
        junction_test_counts, GateFlow, OpeningQueue, Simulation, JUNCTION_TEST_HOLD_SECS,
        MARKET_SECONDS_PER_REPORT, REPORT_INTERVAL_SECS,
    },
};
use serde::{Deserialize, Serialize};
use std::{
    collections::BTreeMap,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio::{
    sync::{mpsc, watch},
    time::{self, MissedTickBehavior},
};

const MAX_AGE_MS: u64 = 6_000;
const MAX_FUTURE_MS: u64 = 2_000;

#[derive(Clone, Debug, Serialize)]
pub struct MapSnapshot {
    pub revision: u64,
    pub simulator: bool,
    pub junction_test: bool,
    pub running: bool,
    pub mqtt_connected: bool,
    pub cameras: Vec<Camera>,
    pub counts: [Option<u32>; AREAS.len()],
    pub total: Option<u64>,
    pub gate_flow: Option<GateFlow>,
    pub entrance_counts: Option<[u32; AREAS.len()]>,
    pub opening_queue: Option<OpeningQueue>,
    pub signs: Vec<SignSnapshot>,
}

pub fn preview_frame(frame: u64) -> Option<MapSnapshot> {
    let seconds = frame.checked_mul(REPORT_INTERVAL_SECS)?;
    if seconds > 3600 {
        return None;
    }
    let mut simulation = Simulation::default();
    simulation.advance_to(frame * MARKET_SECONDS_PER_REPORT);
    let mut snapshot = Processor::new(true).snapshot(now_ms(), 0);
    snapshot.running = true;
    snapshot.counts = simulation.counts().map(Some);
    snapshot.total = total(&snapshot.counts);
    snapshot.gate_flow = Some(simulation.flow());
    snapshot.entrance_counts = Some(simulation.entrance_counts());
    snapshot.opening_queue = simulation.opening_queue();
    snapshot.signs = signs(&simulation.route_counts());
    Some(snapshot)
}

fn total(counts: &[Option<u32>; AREAS.len()]) -> Option<u64> {
    counts.iter().map(|count| count.map(u64::from)).sum()
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

pub enum Input {
    Control(Command),
    Broker(bool),
    Report(String, CameraReport),
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum Command {
    Start,
    Test,
    Stop,
}

pub struct Processor {
    cameras: Vec<Camera>,
    simulator: bool,
    junction_test: bool,
    mqtt_connected: bool,
    started_at: Option<u64>,
    readings: [Option<(u64, u32)>; AREAS.len()],
    route_readings: BTreeMap<String, (u64, Vec<u32>)>,
    pending_frame: Option<PendingFrame>,
    gate_flow: Option<GateFlow>,
    entrance_counts: Option<[u32; AREAS.len()]>,
    opening_queue: Option<OpeningQueue>,
}

struct PendingFrame {
    captured_at: u64,
    counts: [Option<u32>; AREAS.len()],
    routes: RouteCounts,
    gate_flow: GateFlow,
    entrance_counts: [u32; AREAS.len()],
    opening_queue: Option<OpeningQueue>,
}

impl Processor {
    pub fn new(simulator: bool) -> Self {
        Self {
            cameras: minimum_camera_plan(),
            simulator,
            junction_test: false,
            mqtt_connected: false,
            started_at: None,
            readings: [None; AREAS.len()],
            route_readings: BTreeMap::new(),
            pending_frame: None,
            gate_flow: None,
            entrance_counts: None,
            opening_queue: None,
        }
    }

    pub fn snapshot(&self, now: u64, revision: u64) -> MapSnapshot {
        let counts = self.readings.map(|reading| {
            reading
                .filter(|(captured_at, _)| now.saturating_sub(*captured_at) <= MAX_AGE_MS)
                .map(|(_, count)| count)
        });
        let running = self.started_at.is_some();
        let reported_total = total(&counts);
        let routes = self
            .route_readings
            .iter()
            .filter(|(_, (captured, _))| now.saturating_sub(*captured) <= MAX_AGE_MS)
            .map(|(id, (_, counts))| (id.clone(), counts.clone()))
            .collect();
        MapSnapshot {
            revision,
            simulator: self.simulator,
            junction_test: self.junction_test,
            running,
            mqtt_connected: self.mqtt_connected,
            cameras: self.cameras.clone(),
            counts,
            total: if self.simulator && !running {
                Some(0)
            } else {
                reported_total
            },
            gate_flow: reported_total.and(self.gate_flow),
            entrance_counts: reported_total.and(self.entrance_counts),
            opening_queue: reported_total.and(self.opening_queue),
            signs: signs(&routes),
        }
    }

    fn accept_report(&mut self, camera_id: &str, report: CameraReport, now: u64) {
        let captured = report.captured_at_ms;
        if !self.mqtt_connected
            || (self.simulator && !self.started_at.is_some_and(|start| captured >= start))
            || captured < now.saturating_sub(MAX_AGE_MS)
            || captured > now.saturating_add(MAX_FUTURE_MS)
        {
            return;
        }
        let Some(camera) = self.cameras.iter().find(|camera| camera.id == camera_id) else {
            return;
        };
        if report.areas.len() != camera.areas.len()
            || camera
                .areas
                .iter()
                .any(|&area| !report.areas.contains_key(AREAS[area]))
            || self.readings[camera.areas[0]].is_some_and(|(previous, _)| previous >= captured)
        {
            return;
        }
        let routes = report.routes.into_iter().filter(|(face, counts)| {
            route_layout(face)
                .is_some_and(|(source, length)| source == camera_id && length == counts.len())
        });
        if self.simulator {
            let Some(frame) = self.pending_frame.as_mut() else {
                return;
            };
            if frame.captured_at != captured {
                return;
            }
            for &area in &camera.areas {
                frame.counts[area] = Some(report.areas[AREAS[area]]);
            }
            frame.routes.extend(routes);
            if let Some(occupancy) = total(&frame.counts) {
                // Commit one MQTT batch so an internal transfer cannot
                // appear as an entry or exit while cameras report separately.
                if frame.gate_flow.entered.checked_sub(frame.gate_flow.exited) == Some(occupancy) {
                    self.readings = frame
                        .counts
                        .map(|count| count.map(|count| (captured, count)));
                    self.route_readings = std::mem::take(&mut frame.routes)
                        .into_iter()
                        .map(|(id, counts)| (id, (captured, counts)))
                        .collect();
                    self.gate_flow = Some(frame.gate_flow);
                    self.entrance_counts = Some(frame.entrance_counts);
                    self.opening_queue = frame.opening_queue;
                }
                self.pending_frame = None;
            }
            return;
        }
        for &area in &camera.areas {
            self.readings[area] = Some((captured, report.areas[AREAS[area]]));
        }
        // Missing or incomplete face readings in a newer capture are neutral.
        self.route_readings
            .retain(|face, _| route_layout(face).is_some_and(|(source, _)| source != camera_id));
        self.route_readings
            .extend(routes.map(|(id, counts)| (id, (captured, counts))));
    }

    fn apply(&mut self, input: Input, now: u64) {
        match input {
            Input::Control(command @ (Command::Start | Command::Test))
                if self.simulator && self.started_at.is_none() =>
            {
                self.junction_test = matches!(command, Command::Test);
                self.started_at = Some(now);
            }
            Input::Control(Command::Stop) if self.simulator => {
                self.started_at = None;
                self.junction_test = false;
                self.readings.fill(None);
                self.route_readings.clear();
                self.pending_frame = None;
                self.gate_flow = None;
                self.entrance_counts = None;
                self.opening_queue = None;
            }
            Input::Broker(connected) => {
                self.mqtt_connected = connected;
                if !connected {
                    self.readings.fill(None);
                    self.route_readings.clear();
                    self.pending_frame = None;
                    self.gate_flow = None;
                    self.entrance_counts = None;
                    self.opening_queue = None;
                }
            }
            Input::Report(camera, report) => self.accept_report(&camera, report, now),
            Input::Control(_) => {}
        }
    }

    pub async fn run(
        mut self,
        mut inputs: mpsc::Receiver<Input>,
        updates: watch::Sender<MapSnapshot>,
        mut publish: impl FnMut(&Camera, u64, &[u32; AREAS.len()], &RouteCounts),
    ) {
        let mut simulation = Simulation::default();
        let mut simulation_clock = time::Instant::now();
        let mut last_capture = 0;
        let mut timer = time::interval(Duration::from_secs(REPORT_INTERVAL_SECS));
        timer.set_missed_tick_behavior(MissedTickBehavior::Delay);

        loop {
            let time = tokio::select! {
                input = inputs.recv() => {
                    let Some(input) = input else { break };
                    let now = now_ms();
                    let starting = self.simulator && matches!(input, Input::Control(Command::Start | Command::Test))
                        && self.started_at.is_none();
                    let reconnecting = matches!(input, Input::Broker(true)) && !self.mqtt_connected;
                    self.apply(input, now);
                    if starting {
                        simulation = Simulation::default();
                        simulation_clock = time::Instant::now();
                    }
                    if starting || reconnecting { timer.reset_immediately(); }
                    now
                }
                _ = timer.tick() => {
                    let now = now_ms();
                    if self.started_at.is_some() && self.mqtt_connected {
                        let seconds = simulation_clock.elapsed().as_secs();
                        if !self.junction_test {
                            simulation.advance_to((seconds / REPORT_INTERVAL_SECS) * MARKET_SECONDS_PER_REPORT);
                        }
                        last_capture = now.max(last_capture + 1);
                        self.pending_frame = Some(PendingFrame {
                            captured_at: last_capture,
                            counts: [None; AREAS.len()],
                            routes: RouteCounts::new(),
                            gate_flow: simulation.flow(),
                            entrance_counts: simulation.entrance_counts(),
                            opening_queue: simulation.opening_queue(),
                        });
                        let counts = simulation.counts();
                        let routes = if self.junction_test {
                            junction_test_counts((seconds / JUNCTION_TEST_HOLD_SECS) as usize)
                        } else { simulation.route_counts() };
                        for camera in &self.cameras { publish(camera, last_capture, &counts, &routes); }
                    }
                    now
                }
            };
            updates.send_if_modified(|previous| {
                let next = self.snapshot(time, previous.revision + 1);
                if (
                    next.running,
                    next.junction_test,
                    next.mqtt_connected,
                    next.counts,
                    next.gate_flow,
                    next.entrance_counts,
                    next.opening_queue,
                    &next.signs,
                ) == (
                    previous.running,
                    previous.junction_test,
                    previous.mqtt_connected,
                    previous.counts,
                    previous.gate_flow,
                    previous.entrance_counts,
                    previous.opening_queue,
                    &previous.signs,
                ) {
                    return false;
                }
                *previous = next;
                true
            });
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sign_test_sweeps_all_branches_together_then_goes_neutral() {
        let fixture: serde_json::Value =
            serde_json::from_str(include_str!("../web/test/fixtures/gate-journeys.json")).unwrap();
        let expected = fixture["signs"].as_object().unwrap();
        let mut visited = RouteCounts::new();
        for stage in 0..crate::simulator::JUNCTION_TEST_STAGES {
            let frame = signs(&junction_test_counts(stage));
            assert_eq!(frame.len(), expected.len());
            for sign in frame {
                let info = &expected[sign.id];
                let choices = info["choices"].as_array().unwrap();
                assert_eq!(serde_json::json!(sign.arrival_point), info["arrival"]);
                assert_eq!(serde_json::json!([sign.x, sign.y]), info["mount"]);
                assert_eq!(sign.branch_labels.len(), choices.len());
                for (route, choice) in choices.iter().enumerate() {
                    assert_eq!(sign.branch_labels[route], choice[0].as_str());
                    assert!(choice[1]
                        .as_str()
                        .unwrap()
                        .starts_with(sign.branches[route]));
                }
                if stage == crate::simulator::JUNCTION_TEST_STAGES - 1 {
                    assert_eq!(sign.direction, None);
                    assert_eq!(sign.recommended_branch, None);
                } else {
                    let route = stage % choices.len();
                    assert_eq!(sign.recommended_branch, Some(route));
                    assert_eq!(sign.direction, Some(sign.branches[route]));
                    visited
                        .entry(sign.id.into())
                        .or_default()
                        .push(route as u32);
                }
            }
        }
        for (id, routes) in visited {
            for index in 0..expected[&id]["choices"].as_array().unwrap().len() {
                assert!(routes.contains(&(index as u32)), "{id} route {index}");
            }
        }
    }

    #[test]
    fn sign_test_cannot_start_on_live_cameras_and_can_stop_in_simulator() {
        let mut live = Processor::new(false);
        live.apply(Input::Control(Command::Test), 1);
        assert!(!live.snapshot(1, 0).junction_test);
        assert!(!live.snapshot(1, 0).running);

        let mut demo = Processor::new(true);
        demo.apply(Input::Control(Command::Test), 2);
        assert!(demo.snapshot(2, 0).junction_test);
        demo.apply(Input::Control(Command::Stop), 3);
        assert!(!demo.snapshot(3, 0).junction_test);
        assert!(!demo.snapshot(3, 0).running);
    }

    #[test]
    fn preview_starts_empty_and_arrivals_show_only_near_their_gates() {
        let start = preview_frame(0).unwrap();
        assert_eq!(start.total, Some(0));
        assert_eq!(start.counts, [Some(0); AREAS.len()]);
        assert_eq!(start.gate_flow, Some(GateFlow::default()));
        assert_eq!(start.opening_queue, None);

        let early = preview_frame(1).unwrap(); // Ten simulated seconds after Start.
        assert_eq!(early.entrance_counts.unwrap().map(Some), early.counts);
        assert!(early.total.unwrap() > 0);
        assert_eq!(early.counts[1], Some(0));
        assert!(early.signs.iter().all(|sign| sign
            .route_counts
            .as_ref()
            .unwrap()
            .iter()
            .all(|count| *count == 0)));
    }

    #[test]
    fn cafe_queue_is_visible_only_after_arrivals_reach_the_cafe() {
        assert_eq!(preview_frame(2).unwrap().opening_queue, None);
        let snapshot = preview_frame(3).unwrap();
        let queue = snapshot.opening_queue.unwrap();
        assert_eq!(queue.waiting, 2);
        assert_eq!(queue.area, 1);
        assert_eq!(snapshot.counts[1], Some(2));
        assert!(!snapshot.signs.iter().any(|sign| sign.id == "donut-west"));
    }

    fn report(readings: &[(&str, u32)], at: u64) -> CameraReport {
        CameraReport {
            captured_at_ms: at,
            areas: readings
                .iter()
                .map(|&(area, count)| (area.into(), count))
                .collect(),
            routes: RouteCounts::new(),
        }
    }

    #[test]
    fn live_cafe_headcount_does_not_change_the_j02_recommendation() {
        let now = 100_000;
        let mut processor = Processor::new(false);
        processor.apply(Input::Broker(true), now);
        for (i, info) in [0, 50, 500].into_iter().enumerate() {
            let at = now + i as u64;
            let mut input = report(&[("northwest", 1), ("info", info), ("fountain", 1)], at);
            input
                .routes
                .insert("fountain-stall-15".into(), vec![12, 5, 1]);
            processor.apply(Input::Report("west".into(), input), at);
            let snapshot = processor.snapshot(at, 0);
            let j02 = snapshot.signs.iter().find(|s| s.display_id == 2).unwrap();
            assert_eq!(snapshot.counts[1], Some(info));
            assert_eq!(j02.recommended_branch, Some(2));
        }
    }

    #[test]
    fn live_j02_uses_only_complete_fresh_route_readings_from_its_assigned_camera() {
        let now = 100_000;
        let mut processor = Processor::new(false);
        processor.apply(Input::Broker(true), now);
        let read = |processor: &Processor, time| {
            processor
                .snapshot(time, 0)
                .signs
                .into_iter()
                .find(|sign| sign.display_id == 2)
                .unwrap()
        };
        let mut wrong = report(
            &[("north-market", 1), ("south-aisle", 1), ("market-ring", 1)],
            now,
        );
        wrong
            .routes
            .insert("fountain-stall-15".into(), vec![12, 5, 1]);
        processor.apply(Input::Report("central".into(), wrong), now);
        assert!(read(&processor, now).direction.is_none());

        let mut correct = report(&[("northwest", 1), ("info", 1), ("fountain", 1)], now);
        correct
            .routes
            .insert("fountain-stall-15".into(), vec![12, 5, 1]);
        processor.apply(Input::Report("west".into(), correct), now);
        let sign = read(&processor, now);
        assert_eq!(sign.direction, Some("→"));
        assert_eq!(sign.recommended_branch, Some(2));
        assert!(read(&processor, now + MAX_AGE_MS + 1).direction.is_none());

        let mut similar = report(&[("northwest", 1), ("info", 1), ("fountain", 1)], now + 1);
        similar
            .routes
            .insert("fountain-stall-15".into(), vec![12, 11, 10]);
        processor.apply(Input::Report("west".into(), similar), now + 1);
        let sign = read(&processor, now + 1);
        assert_eq!(sign.direction, Some("→"));
        assert!(sign.recommended_branch.is_none());

        let mut incomplete = report(&[("northwest", 1), ("info", 1), ("fountain", 1)], now + 2);
        incomplete
            .routes
            .insert("fountain-stall-15".into(), vec![12, 5]);
        processor.apply(Input::Report("west".into(), incomplete), now + 2);
        assert!(read(&processor, now + 2).direction.is_none());
    }

    #[test]
    fn combines_camera_area_counts_without_double_counting() {
        let mut processor = Processor::new(true);
        let now = 10_000;
        processor.apply(Input::Broker(true), now);
        processor.apply(Input::Control(Command::Start), now);
        processor.pending_frame = Some(PendingFrame {
            captured_at: now,
            counts: [None; AREAS.len()],
            routes: RouteCounts::new(),
            gate_flow: GateFlow {
                entered: 260,
                exited: 5,
            },
            entrance_counts: [0; AREAS.len()],
            opening_queue: None,
        });
        processor.apply(
            Input::Report(
                "west".into(),
                report(&[("northwest", 24), ("info", 56), ("fountain", 32)], now),
            ),
            now,
        );
        assert_eq!(processor.snapshot(now, 0).total, None);
        processor.apply(
            Input::Report(
                "central".into(),
                report(
                    &[
                        ("north-market", 42),
                        ("south-aisle", 28),
                        ("market-ring", 21),
                    ],
                    now,
                ),
            ),
            now,
        );
        processor.apply(
            Input::Report(
                "east".into(),
                report(&[("northeast", 18), ("stage", 34)], now),
            ),
            now,
        );
        let snapshot = processor.snapshot(now, 1);
        assert_eq!(snapshot.total, Some(255));
        assert_eq!(
            snapshot.gate_flow,
            Some(GateFlow {
                entered: 260,
                exited: 5
            })
        );
        assert!(snapshot.signs.iter().all(|sign| sign.direction.is_none()));
        assert_eq!(processor.snapshot(now + MAX_AGE_MS + 1, 2).total, None);

        // A transfer across camera zones does not alter the total, even
        // before the receiving camera's report has reached the broker.
        processor.pending_frame = Some(PendingFrame {
            captured_at: now + 1,
            counts: [None; AREAS.len()],
            routes: RouteCounts::new(),
            gate_flow: GateFlow {
                entered: 260,
                exited: 5,
            },
            entrance_counts: [0; AREAS.len()],
            opening_queue: None,
        });
        processor.apply(
            Input::Report(
                "west".into(),
                report(
                    &[("northwest", 24), ("info", 55), ("fountain", 32)],
                    now + 1,
                ),
            ),
            now + 1,
        );
        assert_eq!(processor.snapshot(now + 1, 2).counts[1], Some(56));
        assert_eq!(processor.snapshot(now + 1, 2).total, Some(255));
        processor.apply(
            Input::Report(
                "east".into(),
                report(&[("northwest", 99), ("stage", 99)], now + 1),
            ),
            now + 1,
        );
        processor.apply(
            Input::Report(
                "east".into(),
                report(&[("northeast", 99), ("stage", 99)], now - 1),
            ),
            now + 1,
        );
        assert_eq!(processor.snapshot(now + 1, 3).total, Some(255));
        processor.apply(
            Input::Report(
                "central".into(),
                report(
                    &[
                        ("north-market", 43),
                        ("south-aisle", 28),
                        ("market-ring", 21),
                    ],
                    now + 1,
                ),
            ),
            now + 1,
        );
        processor.apply(
            Input::Report(
                "east".into(),
                report(&[("northeast", 18), ("stage", 34)], now + 1),
            ),
            now + 1,
        );
        let transferred = processor.snapshot(now + 1, 4);
        assert_eq!(transferred.total, Some(255));
        assert_eq!(&transferred.counts[1..3], &[Some(55), Some(43)]);
        processor.apply(Input::Control(Command::Stop), now + 2);
        processor.apply(
            Input::Report(
                "east".into(),
                report(&[("northeast", 99), ("stage", 99)], now + 2),
            ),
            now + 2,
        );
        assert_eq!(processor.snapshot(now + 2, 4).counts, [None; 8]);
        assert_eq!(processor.snapshot(now + 2, 4).gate_flow, None);
    }
}
