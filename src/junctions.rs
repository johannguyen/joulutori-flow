use crate::{
    coverage::AREAS,
    visitor_boundary::{allows_approach, Point},
};
use joulutori_flow::route;
use serde::Serialize;

#[derive(Clone, Copy)]
struct Leg {
    id: &'static str,
    endpoint: Point,
    mount: Point,
    downstream_area: usize,
}

const fn leg(id: &'static str, endpoint: Point, mount: Point, downstream_area: usize) -> Leg {
    Leg {
        id,
        endpoint,
        mount,
        downstream_area,
    }
}

struct Junction {
    display_id: u8,
    name: &'static str,
    position: Point,
    legs: [Leg; 3],
    primary_labels: [Option<&'static str>; 2],
}

// Only the marked north entrance uses separate onward camera counts.
const NORTH_ENTRANCE: Junction = Junction {
    display_id: 9,
    name: "North market aisle",
    position: (629, 303),
    legs: [
        leg("north-market", (629, 269), (620, 278), 2),
        leg("north-market-via-1", (600, 303), (610, 309), 2),
        leg("north-market-via-2", (668, 303), (652, 309), 3),
    ],
    primary_labels: [Some("Right aisle"), Some("Left aisle")],
};

#[derive(Clone, Debug, Serialize)]
pub struct SignSnapshot {
    pub id: &'static str,
    pub display_id: u8,
    pub name: &'static str,
    pub x: u16,
    pub y: u16,
    pub branches: Vec<&'static str>,
    pub branch_labels: Vec<Option<&'static str>>,
    pub direction: Option<&'static str>,
    pub decision_point: Point,
    pub arrival_point: Point,
}

// Two destinations may share their first turn. A turn recommendation does not
// identify a specific destination unless the direction is unique.
struct WayfindingSign {
    display_id: u8,
    id: &'static str,
    name: &'static str,
    arrival: Point,
    mount: Point,
    decision: Point,
    routes: &'static [(&'static str, &'static str)],
}

const WAYFINDING_SIGNS: &[WayfindingSign] = &[
    WayfindingSign {
        display_id: 1,
        id: "kauppakatu",
        name: "Kauppakatu first fork · stall 4",
        arrival: (366, 274),
        mount: (361, 277),
        decision: (367, 289),
        routes: &[("→", "Stall 9"), ("↑", "Stall 14"), ("↑", "Stall 34")],
    },
    WayfindingSign {
        display_id: 2,
        id: "fountain-stall-15",
        name: "Fountain approach · stall 15",
        arrival: (300, 385),
        mount: (303, 375),
        decision: (316, 366),
        routes: &[
            ("↑", "Stall 4 road"),
            ("→", "Turn at stall 14"),
            ("→", "Turn at stall 34"),
        ],
    },
    WayfindingSign {
        display_id: 4,
        id: "central",
        name: "Central junction",
        arrival: (414, 385),
        mount: (402, 375),
        decision: (414, 355),
        routes: &[("←", "Stall 4"), ("←", "Stall 9"), ("→", "Stall 34")],
    },
    WayfindingSign {
        display_id: 8,
        id: "donut-east-via-2",
        name: "Donut cafe east",
        arrival: (516, 414),
        mount: (510, 401),
        decision: (516, 378),
        routes: &[
            ("→", "Right aisle"),
            ("←", "Stall 14"),
            ("←", "Far left: stall 9"),
            ("↖", "Stall 4"),
        ],
    },
    WayfindingSign {
        display_id: 11,
        id: "sauna-via-2",
        name: "Stage-side fork · sauna approach",
        arrival: (727, 514),
        mount: (704, 508),
        decision: (681, 514),
        routes: &[("←", "Left aisle"), ("→", "Right aisle")],
    },
    WayfindingSign {
        display_id: 13,
        id: "raatihuone-entry",
        name: "Raatihuone entrance",
        arrival: (178, 497),
        mount: (192, 494),
        decision: (191, 481),
        routes: &[("←", "Fountain side"), ("→", "Stall 24 side")],
    },
    WayfindingSign {
        display_id: 14,
        id: "stall-47-fork",
        name: "Stall 47 fork",
        arrival: (531, 348),
        mount: (524, 337),
        decision: (533, 322),
        routes: &[("←", "Turn left"), ("→", "Turn right")],
    },
];

impl WayfindingSign {
    fn plate(&self) -> Option<SignSnapshot> {
        if !valid_mount(self.arrival, self.mount, self.decision) {
            return None;
        }
        let (x, y) = self.mount;
        Some(SignSnapshot {
            id: self.id,
            display_id: self.display_id,
            name: self.name,
            x,
            y,
            branches: self.routes.iter().map(|(arrow, _)| *arrow).collect(),
            branch_labels: self.routes.iter().map(|(_, label)| Some(*label)).collect(),
            direction: None,
            decision_point: self.decision,
            arrival_point: self.arrival,
        })
    }
}

// Map Y increases down the page. A positive signed angle therefore turns
// clockwise (to the visitor's right), irrespective of the map orientation.
fn visitor_arrow(arrival: Point, junction: Point, onward: Point) -> Option<&'static str> {
    let (fx, fy) = vector(arrival, junction);
    let (ox, oy) = vector(junction, onward);
    if (fx, fy) == (0.0, 0.0) || (ox, oy) == (0.0, 0.0) {
        return None;
    }
    let clockwise = (fx * oy - fy * ox).atan2(fx * ox + fy * oy);
    let sector = (clockwise / std::f64::consts::FRAC_PI_4).round() as i32;
    // A branch pointing back down the approach is not a valid onward choice.
    ["↑", "↗", "→", "↘", "", "↙", "←", "↖"]
        .get(sector.rem_euclid(8) as usize)
        .copied()
        .filter(|arrow| !arrow.is_empty())
}

fn vector(start: Point, end: Point) -> (f64, f64) {
    (
        f64::from(end.0) - f64::from(start.0),
        f64::from(end.1) - f64::from(start.1),
    )
}

fn valid_mount(arrival: Point, mount: Point, decision: Point) -> bool {
    let (fx, fy) = vector(arrival, decision);
    let (mx, my) = vector(arrival, mount);
    let progress = (fx * mx + fy * my) / (fx * fx + fy * fy);
    let lateral = (fx * my - fy * mx).abs() / fx.hypot(fy);
    (0.0..1.0).contains(&progress)
        && (3.0..=14.0).contains(&lateral)
        && allows_approach(arrival, decision)
        && allows_approach(mount, decision)
}

impl Junction {
    fn plate(&self, incoming: usize, counts: &[Option<u32>; AREAS.len()]) -> Option<SignSnapshot> {
        let arrival = &self.legs[incoming];
        let mut onward = self
            .legs
            .iter()
            .enumerate()
            .filter(|(index, _)| *index != incoming);
        let (_, first_leg) = onward.next()?;
        let (_, second_leg) = onward.next()?;
        let first = visitor_arrow(arrival.endpoint, self.position, first_leg.endpoint)?;
        let second = visitor_arrow(arrival.endpoint, self.position, second_leg.endpoint)?;
        if first == second
            || !valid_mount(arrival.endpoint, arrival.mount, self.position)
            || self
                .legs
                .iter()
                .any(|leg| !allows_approach(self.position, leg.endpoint))
        {
            return None;
        }
        let branches = [first, second];
        let direction = counts[first_leg.downstream_area]
            .zip(counts[second_leg.downstream_area])
            .and_then(|(first, second)| route(&[first, second], &[true, true], true))
            .map(|index| branches[index]);
        let (x, y) = arrival.mount;
        Some(SignSnapshot {
            id: arrival.id,
            display_id: self.display_id,
            name: self.name,
            x,
            y,
            branches: branches.to_vec(),
            branch_labels: if incoming == 0 {
                self.primary_labels.to_vec()
            } else {
                vec![None; 2]
            },
            direction,
            decision_point: self.position,
            arrival_point: arrival.endpoint,
        })
    }
}

fn simulated_fountain_turn(counts: &[Option<u32>; AREAS.len()]) -> Option<&'static str> {
    // Use simulated A2 (stall 4 road) and A6 (the shared right-hand corridor)
    // as proxies. A6 does not distinguish the right turns at stalls 14 and 34.
    let (stall_4, right_corridor) = counts[1].zip(counts[5])?;
    route(&[stall_4, right_corridor], &[true, true], true).map(|index| ["↑", "→"][index])
}

pub fn signs(counts: &[Option<u32>; AREAS.len()], simulator_running: bool) -> Vec<SignSnapshot> {
    WAYFINDING_SIGNS
        .iter()
        .filter_map(WayfindingSign::plate)
        .map(|mut sign| {
            if simulator_running && sign.display_id == 2 {
                sign.direction = simulated_fountain_turn(counts);
            }
            sign
        })
        .chain(NORTH_ENTRANCE.plate(0, counts))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn left_and_right_follow_the_visitor_not_the_map() {
        let junction = (100, 100);
        for (arrival, left, right, ahead) in [
            ((100, 130), (70, 100), (130, 100), (100, 70)),
            ((100, 70), (130, 100), (70, 100), (100, 130)),
            ((70, 100), (100, 70), (100, 130), (130, 100)),
            ((130, 100), (100, 130), (100, 70), (70, 100)),
        ] {
            assert_eq!(visitor_arrow(arrival, junction, left), Some("←"));
            assert_eq!(visitor_arrow(arrival, junction, right), Some("→"));
            assert_eq!(visitor_arrow(arrival, junction, ahead), Some("↑"));
            assert_eq!(visitor_arrow(arrival, junction, arrival), None);
        }
    }

    #[test]
    fn only_the_eight_marked_approaches_publish_a_screen() {
        let plates = signs(&[None; AREAS.len()], false);
        let mut ids = std::collections::BTreeSet::new();
        let mut mounts = std::collections::HashSet::new();
        for sign in &plates {
            assert!(ids.insert(sign.id));
            assert!(mounts.insert((sign.x, sign.y)));
            assert!(valid_mount(
                sign.arrival_point,
                (sign.x, sign.y),
                sign.decision_point
            ));
        }
        assert_eq!(
            ids.into_iter().collect::<Vec<_>>(),
            [
                "central",
                "donut-east-via-2",
                "fountain-stall-15",
                "kauppakatu",
                "north-market",
                "raatihuone-entry",
                "sauna-via-2",
                "stall-47-fork",
            ]
        );
    }

    #[test]
    fn entrance_faces_publish_named_routes_in_the_visitors_frame() {
        let plates = signs(&[Some(30); AREAS.len()], false);
        for (id, arrows, labels) in [
            (
                "raatihuone-entry",
                &["←", "→"][..],
                &["Fountain side", "Stall 24 side"][..],
            ),
            (
                "fountain-stall-15",
                &["↑", "→", "→"][..],
                &["Stall 4 road", "Turn at stall 14", "Turn at stall 34"][..],
            ),
            (
                "kauppakatu",
                &["→", "↑", "↑"][..],
                &["Stall 9", "Stall 14", "Stall 34"][..],
            ),
            (
                "central",
                &["←", "←", "→"][..],
                &["Stall 4", "Stall 9", "Stall 34"][..],
            ),
            (
                "donut-east-via-2",
                &["→", "←", "←", "↖"][..],
                &["Right aisle", "Stall 14", "Far left: stall 9", "Stall 4"][..],
            ),
            (
                "stall-47-fork",
                &["←", "→"][..],
                &["Turn left", "Turn right"][..],
            ),
            (
                "sauna-via-2",
                &["←", "→"][..],
                &["Left aisle", "Right aisle"][..],
            ),
        ] {
            let sign = plates
                .iter()
                .find(|sign| sign.id == id)
                .unwrap_or_else(|| panic!("missing {id}"));
            assert!(valid_mount(
                sign.arrival_point,
                (sign.x, sign.y),
                sign.decision_point
            ));
            assert_eq!(sign.branches, arrows);
            assert_eq!(
                sign.branch_labels
                    .iter()
                    .copied()
                    .flatten()
                    .collect::<Vec<_>>(),
                labels
            );
            assert_eq!(sign.direction, None);
        }
        assert_eq!(plates.iter().filter(|sign| sign.display_id == 1).count(), 1);
    }

    #[test]
    fn j02_compares_fresh_demo_corridors_without_recommending_in_live_mode() {
        let mut counts = [None; AREAS.len()];
        let direction = |counts: &[Option<u32>; AREAS.len()], running| {
            signs(counts, running)
                .into_iter()
                .find(|sign| sign.display_id == 2)
                .unwrap()
                .direction
        };

        counts[1] = Some(12);
        assert_eq!(direction(&counts, true), None);
        counts[5] = Some(0);
        assert_eq!(direction(&counts, true), Some("→"));
        assert_eq!(direction(&counts, false), None);
        counts[5] = Some(10);
        assert_eq!(direction(&counts, true), None);
        counts[5] = Some(16);
        assert_eq!(direction(&counts, true), Some("↑"));
        counts[1] = None;
        assert_eq!(direction(&counts, true), None);
    }

    #[test]
    fn north_gate_screen_shows_left_and_right_to_arriving_visitors() {
        let plates = signs(&[None; AREAS.len()], false);
        let gate = plates
            .iter()
            .find(|sign| sign.id == "north-market")
            .unwrap();
        assert_eq!(gate.branches, ["→", "←"]);
        assert_eq!(
            gate.branch_labels,
            [Some("Right aisle"), Some("Left aisle")]
        );
        assert_eq!(gate.direction, None);

        let mut counts = [None; AREAS.len()];
        counts[2] = Some(30); // west (right)
        counts[3] = Some(10); // east (left)
        assert_eq!(
            NORTH_ENTRANCE.plate(0, &counts).unwrap().direction,
            Some("←")
        );
        counts[3] = None;
        assert_eq!(NORTH_ENTRANCE.plate(0, &counts).unwrap().direction, None);
    }

    #[test]
    fn invalid_mounts_and_backtracking_are_rejected() {
        let source = &NORTH_ENTRANCE;
        let mut fake = Junction {
            legs: source.legs,
            ..*source
        };
        fake.legs[0].mount = fake.position;
        assert!(fake.plate(0, &[None; AREAS.len()]).is_none());
        fake.legs[0].mount = source.legs[0].mount;
        fake.legs[1].endpoint = fake.legs[0].endpoint;
        assert!(fake.plate(0, &[None; AREAS.len()]).is_none());
    }
}
