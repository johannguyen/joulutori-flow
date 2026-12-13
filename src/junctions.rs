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

// Interior junctions have a face on each incoming leg. The original face IDs
// remain valid for kiosk bookmarks and the simulator.
const JUNCTIONS: &[Junction] = &[
    Junction {
        display_id: 3,
        name: "Donut cafe split",
        position: (461, 355),
        legs: [
            leg("donut-west", (461, 378), (457, 375), 5),
            leg("donut-west-via-1", (414, 355), (444, 350), 1),
            leg("donut-west-via-2", (516, 355), (484, 349), 2),
        ],
        primary_labels: [Some("J04"), Some("J08")],
    },
    Junction {
        display_id: 4,
        name: "Central junction",
        position: (414, 355),
        legs: [
            leg("central", (414, 385), (402, 375), 5),
            leg("central-via-1", (374, 355), (391, 361), 1),
            leg("central-via-2", (489, 355), (431, 362), 6),
        ],
        primary_labels: [None, None],
    },
    Junction {
        display_id: 8,
        name: "Donut cafe east",
        position: (516, 378),
        legs: [
            leg("donut-east", (482, 378), (499, 369), 5),
            leg("donut-east-via-1", (516, 345), (510, 357), 2),
            leg("donut-east-via-2", (516, 414), (510, 401), 5),
        ],
        primary_labels: [None, None],
    },
    Junction {
        display_id: 9,
        name: "North market aisle",
        position: (629, 303),
        legs: [
            leg("north-market", (629, 269), (620, 278), 2),
            leg("north-market-via-1", (600, 303), (610, 309), 2),
            leg("north-market-via-2", (668, 303), (652, 309), 3),
        ],
        primary_labels: [Some("Right aisle"), Some("Left aisle")],
    },
    Junction {
        display_id: 10,
        name: "Restaurant west",
        position: (702, 431),
        legs: [
            leg("restaurant-west", (745, 431), (726, 443), 7),
            leg("restaurant-west-via-1", (702, 378), (696, 408), 3),
            leg("restaurant-west-via-2", (702, 474), (708, 454), 7),
        ],
        primary_labels: [None, None],
    },
    Junction {
        display_id: 11,
        name: "Sauna approach",
        position: (681, 514),
        legs: [
            leg("sauna", (681, 478), (692, 492), 6),
            leg("sauna-via-1", (645, 514), (658, 520), 6),
            leg("sauna-via-2", (727, 514), (704, 508), 7),
        ],
        primary_labels: [None, None],
    },
    Junction {
        display_id: 12,
        name: "Theatre-side inner aisle",
        position: (920, 450),
        legs: [
            leg("theatre", (885, 450), (900, 458), 7),
            leg("theatre-via-1", (920, 409), (926, 427), 3),
            leg("theatre-via-2", (950, 450), (939, 444), 7),
        ],
        primary_labels: [None, None],
    },
];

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

// These signs give directions to named destinations, not lane-by-lane
// congestion advice. Two destinations may start with the same turn.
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

pub fn signs(counts: &[Option<u32>; AREAS.len()]) -> Vec<SignSnapshot> {
    WAYFINDING_SIGNS
        .iter()
        .filter_map(WayfindingSign::plate)
        .chain(JUNCTIONS.iter().flat_map(|junction| {
            (0..junction.legs.len())
                .filter(move |&index| {
                    !WAYFINDING_SIGNS
                        .iter()
                        .any(|sign| sign.id == junction.legs[index].id)
                })
                .filter_map(|index| junction.plate(index, counts))
        }))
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
    fn every_walkable_leg_has_one_unique_face_mounted_before_the_turn() {
        let plates = signs(&[None; AREAS.len()]);
        let mut ids = std::collections::HashSet::new();
        let mut mounts = std::collections::HashSet::new();
        for junction in JUNCTIONS {
            let at_junction: Vec<_> = plates
                .iter()
                .filter(|sign| sign.display_id == junction.display_id)
                .collect();
            assert_eq!(at_junction.len(), junction.legs.len());
            for leg in &junction.legs {
                let sign = at_junction.iter().find(|sign| sign.id == leg.id).unwrap();
                assert!(ids.insert(sign.id));
                assert!(mounts.insert((sign.x, sign.y)));
                assert_eq!((sign.x, sign.y), leg.mount);
                assert_eq!(sign.arrival_point, leg.endpoint);
                assert_eq!(sign.decision_point, junction.position);
                assert_ne!((sign.x, sign.y), sign.decision_point);
                assert!(sign.direction.is_none());
            }
        }
        for sign in plates
            .iter()
            .filter(|sign| [1, 2, 13, 14].contains(&sign.display_id))
        {
            assert!(ids.insert(sign.id));
            assert!(mounts.insert((sign.x, sign.y)));
        }
        assert_eq!(ids.len(), plates.len());
    }

    #[test]
    fn entrance_faces_publish_named_routes_in_the_visitors_frame() {
        let plates = signs(&[Some(30); AREAS.len()]);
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
    fn donut_split_turns_change_for_each_approach_and_use_the_correct_counts() {
        let mut counts = [None; AREAS.len()];
        counts[1] = Some(80); // west
        counts[2] = Some(20); // east
        counts[5] = Some(10); // south
        let faces: Vec<_> = signs(&counts)
            .into_iter()
            .filter(|s| s.display_id == 3)
            .collect();
        assert_eq!(faces[0].branches, ["←", "→"]);
        assert_eq!(faces[0].direction, Some("→"));
        assert_eq!(faces[1].branches, ["→", "↑"]); // arriving from west
        assert_eq!(faces[1].direction, Some("→"));
        assert_eq!(faces[2].branches, ["←", "↑"]); // arriving from east
        assert_eq!(faces[2].direction, Some("←"));

        counts[5] = None;
        let faces: Vec<_> = signs(&counts)
            .into_iter()
            .filter(|s| s.display_id == 3)
            .collect();
        assert!(faces[1..].iter().all(|face| face.direction.is_none()));
    }

    #[test]
    fn north_gate_screen_shows_left_and_right_to_arriving_visitors() {
        let plates = signs(&[None; AREAS.len()]);
        let gate = plates.iter().find(|sign| sign.id == "north-market").unwrap();
        assert_eq!(gate.branches, ["→", "←"]);
        assert_eq!(gate.branch_labels, [Some("Right aisle"), Some("Left aisle")]);
        assert_eq!(gate.direction, None);
    }

    #[test]
    fn invalid_mounts_and_backtracking_are_rejected() {
        let source = &JUNCTIONS[0];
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
