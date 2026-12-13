use crate::{
    coverage::AREAS,
    junctions::{RouteCounts, RouteZone, ROUTE_LAYOUT},
};
use serde::Serialize;
use std::collections::BTreeMap;

pub const REPORT_INTERVAL_SECS: u64 = 2;
const WALK_SPEED_DECIMETRES_PER_SECOND: u64 = 12;
const EXIT_HEADWAY_SECS: u64 = 2;
const OPENING_WARMUP_SECS: u64 = 55;
const OPENING_ARRIVAL_HEADWAY_SECS: u64 = 3;
const OPENING_QUEUE_SIZE: u64 = 12;

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug, Serialize)]
pub struct GateFlow {
    pub entered: u64,
    pub exited: u64,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize)]
pub struct OpeningQueue {
    pub area: usize,
    pub waiting: u32,
}

#[derive(Clone, Copy)]
enum Gate {
    Kauppakatu,
    Raatihuone,
    Southeast,
    North,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Area {
    Northwest = 0,
    Info = 1,
    NorthMarket = 2,
    Northeast = 3,
    Fountain = 4,
    SouthAisle = 5,
    MarketRing = 6,
    Stage = 7,
}

use Area::*;

struct Stop {
    area: Area,
    metres_to_next: u16,
    dwell_secs: u16,
    route_zones: &'static [RouteZone],
}

const fn stop(area: Area, metres_to_next: u16, dwell_secs: u16) -> Stop {
    Stop {
        area,
        metres_to_next,
        dwell_secs,
        route_zones: match area {
            Northwest => &[RouteZone::Stall9],
            // Café frontage is in the headcount, not in any exit lane.
            Info => &[],
            NorthMarket => &[RouteZone::NorthWest],
            Northeast => &[RouteZone::NorthEast],
            Fountain => &[RouteZone::FountainSide, RouteZone::Stall24],
            SouthAisle => &[RouteZone::Stall14],
            MarketRing => &[RouteZone::EastAisle, RouteZone::SaunaNorth],
            Stage => &[RouteZone::SaunaSouth],
        },
    }
}

// This lane sits before the café junction, in the stalls 1–9 aisle.
const fn stall_4_stop(metres_to_next: u16, dwell_secs: u16) -> Stop {
    Stop {
        route_zones: &[RouteZone::Stall4],
        ..stop(Northwest, metres_to_next, dwell_secs)
    }
}

const fn stall_34_stop(metres_to_next: u16, dwell_secs: u16) -> Stop {
    Stop {
        route_zones: &[RouteZone::Stall34],
        ..stop(SouthAisle, metres_to_next, dwell_secs)
    }
}

impl Stop {
    fn walk_secs(&self) -> u64 {
        (u64::from(self.metres_to_next) * 10).div_ceil(WALK_SPEED_DECIMETRES_PER_SECOND)
    }

    fn time_to_next(&self) -> u64 {
        self.walk_secs() + u64::from(self.dwell_secs)
    }
}

struct Journey {
    stops: &'static [Stop],
    exit: Gate,
}

static OPENING_QUEUE_JOURNEY: Journey = Journey {
    stops: &[
        stall_4_stop(24, 0),
        stop(Info, 28, 120),
        stop(NorthMarket, 24, 8),
        stop(MarketRing, 26, 20),
        stop(Stage, 23, 8),
    ],
    exit: Gate::Southeast,
};

struct GateSchedule {
    gate: Gate,
    first_arrival: u64,
    arrival_headway: u64,
    journeys: [Journey; 2],
}

// Distances and dwell times are demo estimates for local aisle connections.
// The final leg in each journey ends at one of the four active gates.
const GATES: [GateSchedule; 4] = [
    GateSchedule {
        gate: Gate::Kauppakatu,
        first_arrival: 1,
        arrival_headway: 4,
        journeys: [
            Journey {
                stops: &[
                    stall_4_stop(24, 0),
                    stop(Info, 28, 24),
                    stop(NorthMarket, 24, 8),
                    stop(MarketRing, 26, 20),
                    stop(Stage, 23, 8),
                ],
                exit: Gate::Southeast,
            },
            Journey {
                stops: &[stop(Northwest, 27, 8), stop(Fountain, 14, 30)],
                exit: Gate::Raatihuone,
            },
        ],
    },
    GateSchedule {
        gate: Gate::Raatihuone,
        first_arrival: 4,
        arrival_headway: 6,
        journeys: [
            Journey {
                stops: &[
                    stop(Fountain, 24, 18),
                    stop(SouthAisle, 29, 10),
                    stop(MarketRing, 28, 24),
                    stop(Stage, 23, 12),
                ],
                exit: Gate::Southeast,
            },
            Journey {
                stops: &[stop(Fountain, 27, 24), stop(Northwest, 17, 7)],
                exit: Gate::Kauppakatu,
            },
        ],
    },
    GateSchedule {
        gate: Gate::Southeast,
        first_arrival: 7,
        arrival_headway: 5,
        journeys: [
            Journey {
                stops: &[
                    stop(Stage, 26, 12),
                    stop(Northeast, 28, 35),
                    stop(NorthMarket, 14, 6),
                ],
                exit: Gate::North,
            },
            Journey {
                stops: &[
                    stop(Stage, 30, 30),
                    stop(MarketRing, 28, 8),
                    stall_34_stop(24, 12),
                    stop(Fountain, 14, 8),
                ],
                exit: Gate::Raatihuone,
            },
        ],
    },
    GateSchedule {
        gate: Gate::North,
        first_arrival: 3,
        arrival_headway: 5,
        journeys: [
            Journey {
                stops: &[
                    stop(NorthMarket, 28, 8),
                    stop(Info, 24, 12),
                    stall_4_stop(17, 5),
                ],
                exit: Gate::Kauppakatu,
            },
            Journey {
                stops: &[
                    stop(NorthMarket, 28, 5),
                    stop(Northeast, 26, 24),
                    stop(Stage, 23, 12),
                ],
                exit: Gate::Southeast,
            },
        ],
    },
];

struct Visitor {
    journey: &'static Journey,
    stop: usize,
    next_move_at: u64,
}

#[derive(Default)]
pub struct Simulation {
    elapsed_secs: u64,
    warmup_secs: u64,
    visitors: Vec<Visitor>,
    gate_flow: [GateFlow; GATES.len()],
    regular_arrivals: [usize; GATES.len()],
    next_exit_at: [u64; GATES.len()],
}

impl Simulation {
    pub fn opening_demo() -> Self {
        let mut simulation = Self {
            warmup_secs: OPENING_WARMUP_SECS,
            ..Self::default()
        };
        simulation.advance_to(0);
        simulation
    }

    pub fn advance_to(&mut self, elapsed_secs: u64) {
        while self.elapsed_secs < self.warmup_secs + elapsed_secs {
            self.elapsed_secs += 1;
            self.step(self.elapsed_secs);
        }
    }

    fn step(&mut self, now: u64) {
        self.visitors.retain_mut(|visitor| {
            if visitor.next_move_at > now {
                return true;
            }
            if let Some(next) = visitor.journey.stops.get(visitor.stop + 1) {
                visitor.stop += 1;
                visitor.next_move_at = now + next.time_to_next();
                return true;
            }
            let gate = visitor.journey.exit as usize;
            if self.next_exit_at[gate] > now {
                visitor.next_move_at = self.next_exit_at[gate];
                return true;
            }
            self.next_exit_at[gate] = now + EXIT_HEADWAY_SECS;
            self.gate_flow[gate].exited += 1;
            false
        });

        if now <= self.warmup_secs {
            let since_first = now - 1;
            if since_first % OPENING_ARRIVAL_HEADWAY_SECS == 0
                && since_first / OPENING_ARRIVAL_HEADWAY_SECS < OPENING_QUEUE_SIZE
            {
                self.admit(Gate::Kauppakatu, &OPENING_QUEUE_JOURNEY, now);
            }
            return;
        }

        let demo_time = now - self.warmup_secs;
        for schedule in &GATES {
            if demo_time < schedule.first_arrival
                || (demo_time - schedule.first_arrival) % schedule.arrival_headway != 0
            {
                continue;
            }
            let gate = schedule.gate as usize;
            let journey = &schedule.journeys[self.regular_arrivals[gate] % schedule.journeys.len()];
            self.regular_arrivals[gate] += 1;
            self.admit(schedule.gate, journey, now);
        }
    }

    fn admit(&mut self, gate: Gate, journey: &'static Journey, now: u64) {
        self.gate_flow[gate as usize].entered += 1;
        self.visitors.push(Visitor {
            journey,
            stop: 0,
            next_move_at: now + journey.stops[0].time_to_next(),
        });
    }

    pub fn opening_queue(&self) -> Option<OpeningQueue> {
        let waiting = self
            .visitors
            .iter()
            .filter(|visitor| {
                let stop = &visitor.journey.stops[visitor.stop];
                std::ptr::eq(visitor.journey, &OPENING_QUEUE_JOURNEY)
                    && stop.area == Info
                    && self.elapsed_secs < visitor.next_move_at - stop.walk_secs()
            })
            .count() as u32;
        (waiting > 0).then_some(OpeningQueue {
            area: Info as usize,
            waiting,
        })
    }

    pub fn counts(&self) -> [u32; AREAS.len()] {
        let mut counts = [0; AREAS.len()];
        for visitor in &self.visitors {
            counts[visitor.journey.stops[visitor.stop].area as usize] += 1;
        }
        counts
    }

    pub fn route_counts(&self) -> RouteCounts {
        // Count modeled visitors where they actually are at this tick.
        // Fine sections split an existing stop's time; they are not added to
        // the broader camera totals or to the market's headcount.
        let mut by_zone = BTreeMap::<RouteZone, u32>::new();
        for visitor in &self.visitors {
            let stop = &visitor.journey.stops[visitor.stop];
            if stop.route_zones.is_empty() {
                continue;
            }
            let duration = stop.time_to_next().max(1);
            let remaining = visitor.next_move_at.saturating_sub(self.elapsed_secs);
            let elapsed = duration.saturating_sub(remaining).min(duration - 1);
            let slot = (elapsed as usize * stop.route_zones.len()) / duration as usize;
            *by_zone.entry(stop.route_zones[slot]).or_default() += 1;
        }
        ROUTE_LAYOUT
            .iter()
            .map(|&(face, _, zones)| {
                let readings = zones
                    .iter()
                    .map(|zone| *by_zone.get(zone).unwrap_or(&0))
                    .collect();
                (face.into(), readings)
            })
            .collect()
    }

    pub fn flow(&self) -> GateFlow {
        self.gate_flow
            .iter()
            .fold(GateFlow::default(), |total, gate| GateFlow {
                entered: total.entered + gate.entered,
                exited: total.exited + gate.exited,
            })
    }
}

// Preview every named branch next to the others, without inventing a crowd.
pub const JUNCTION_TEST_HOLD_SECS: u64 = 4;
pub const JUNCTION_TEST_STAGES: usize = 5;

pub fn junction_test_counts(stage: usize) -> RouteCounts {
    let slot = stage % JUNCTION_TEST_STAGES;
    if slot == JUNCTION_TEST_STAGES - 1 {
        return RouteCounts::new();
    }
    ROUTE_LAYOUT
        .iter()
        .map(|&(face, _, routes)| {
            let mut counts = vec![12; routes.len()];
            counts[slot % routes.len()] = 1;
            (face.into(), counts)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opening_queue_is_built_by_gate_arrivals_and_drains_gradually() {
        let mut sim = Simulation::opening_demo();
        assert_eq!(
            sim.flow(),
            GateFlow {
                entered: 12,
                exited: 0
            }
        );
        assert_eq!(sim.counts()[Info as usize], 12);
        for second in 0..=60 {
            sim.advance_to(second);
            assert_eq!(sim.opening_queue().unwrap().waiting, 12);
            let flow = sim.flow();
            assert_eq!(
                sim.counts().into_iter().map(u64::from).sum::<u64>(),
                flow.entered - flow.exited
            );
        }
        sim.advance_to(86);
        assert_eq!(sim.opening_queue().unwrap().waiting, 11);
        sim.advance_to(119);
        assert_eq!(sim.opening_queue(), None);
    }

    #[test]
    fn stall_4_walkers_are_measured_separately_from_cafe_frontage() {
        let mut sim = Simulation::opening_demo();
        assert_eq!(sim.counts()[Info as usize], 12);
        assert!(sim
            .route_counts()
            .values()
            .all(|route| route.iter().all(|count| *count == 0)));
        sim.advance_to(2);
        assert_eq!(sim.counts()[Info as usize], 12);
        assert_eq!(sim.route_counts()["fountain-stall-15"][0], 1);
    }

    #[test]
    fn demo_measures_the_two_right_routes_separately() {
        let mut sim = Simulation::opening_demo();
        assert_eq!(sim.route_counts()["fountain-stall-15"], [0, 0, 0]);
        let mut saw_stall_14 = false;
        let mut saw_stall_34 = false;
        for second in 1..=240 {
            sim.advance_to(second);
            let counts = sim.route_counts();
            let at_j02 = &counts["fountain-stall-15"];
            assert_eq!(at_j02[1] + at_j02[2], sim.counts()[SouthAisle as usize]);
            saw_stall_14 |= at_j02[1] > 0;
            saw_stall_34 |= at_j02[2] > 0;
        }
        assert!(saw_stall_14 && saw_stall_34);
    }

    #[test]
    fn walking_between_areas_takes_time() {
        let mut sim = Simulation::default();
        sim.advance_to(20);
        assert_eq!(sim.counts()[Info as usize], 0);
        sim.advance_to(21);
        assert_eq!(sim.counts()[Info as usize], 1);
        assert_eq!(sim.flow().exited, 0);
    }

    #[test]
    fn busy_demo_admits_visitors_at_all_four_gates_in_the_first_minute() {
        let mut sim = Simulation::opening_demo();
        let warmup = sim.gate_flow;
        sim.advance_to(60);
        let arrivals = std::array::from_fn::<_, { GATES.len() }, _>(|index| {
            sim.gate_flow[index].entered - warmup[index].entered
        });
        assert_eq!(arrivals, [15, 10, 11, 12]); // Kauppakatu, Raatihuone, southeast, north
    }

    #[test]
    fn only_gate_crossings_change_the_market_total() {
        let mut sim = Simulation::default();
        let mut prior = [GateFlow::default(); GATES.len()];
        let gate_areas = [Northwest, Fountain, Stage, NorthMarket];

        for schedule in &GATES {
            for journey in &schedule.journeys {
                assert_eq!(journey.stops[0].area, gate_areas[schedule.gate as usize]);
                assert_eq!(
                    journey.stops.last().unwrap().area,
                    gate_areas[journey.exit as usize]
                );
            }
        }

        for second in 0..900 {
            sim.advance_to(second);
            let flow = sim.flow();
            let occupancy: u64 = sim.counts().into_iter().map(u64::from).sum();
            assert_eq!(occupancy, flow.entered - flow.exited);
            for (now, before) in sim.gate_flow.iter().zip(prior) {
                assert!(now.entered - before.entered <= 1);
                assert!(now.exited - before.exited <= 1);
            }
            prior = sim.gate_flow;
        }
        assert!(sim
            .gate_flow
            .iter()
            .all(|gate| gate.entered > 0 && gate.exited > 0));
    }
}
