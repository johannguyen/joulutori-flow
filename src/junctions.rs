use crate::{
    coverage::AREAS,
    visitor_boundary::{allows_approach, Point},
};
use joulutori_flow::route;
use serde::Serialize;

struct Junction {
    id: &'static str,
    display_id: u8,
    name: &'static str,
    position: Point,
    arrival: Point,
    sign_mount: Point,
    branches: [(usize, Point); 2],
    labels: [Option<&'static str>; 2],
}

// The layout follows the gaps between stalls on the illustrated map. Each
// sign controls one incoming aisle with two separate onward branches.
const JUNCTIONS: &[Junction] = &[
    Junction {
        id: "kauppakatu",
        display_id: 1,
        name: "Kauppakatu first fork · stall 4",
        position: (367, 289),
        arrival: (366, 269),
        sign_mount: (361, 277),
        branches: [(1, (367, 325)), (4, (339, 312))],
        labels: [Some("Straight"), Some("Right turn")],
    },
    Junction {
        id: "donut-west",
        display_id: 3,
        name: "Donut cafe split",
        position: (461, 355),
        arrival: (461, 378),
        sign_mount: (457, 375),
        branches: [(1, (414, 355)), (2, (516, 355))],
        labels: [Some("J04"), Some("J08")],
    },
    Junction {
        id: "central",
        display_id: 4,
        name: "Central junction",
        position: (414, 355),
        arrival: (414, 385),
        sign_mount: (402, 375),
        branches: [(1, (374, 355)), (6, (489, 355))],
        labels: [None, None],
    },
    Junction {
        id: "donut-east",
        display_id: 8,
        name: "Donut cafe east",
        position: (516, 378),
        arrival: (482, 378),
        sign_mount: (499, 369),
        branches: [(2, (516, 345)), (5, (516, 414))],
        labels: [None, None],
    },
    Junction {
        id: "north-market",
        display_id: 9,
        name: "North market aisle",
        position: (629, 303),
        arrival: (629, 269),
        sign_mount: (620, 278),
        branches: [(2, (600, 303)), (3, (668, 303))],
        labels: [None, None],
    },
    Junction {
        id: "restaurant-west",
        display_id: 10,
        name: "Restaurant west",
        position: (702, 431),
        arrival: (745, 431),
        sign_mount: (726, 443),
        branches: [(3, (702, 378)), (7, (702, 474))],
        labels: [None, None],
    },
    Junction {
        id: "sauna",
        display_id: 11,
        name: "Sauna approach",
        position: (681, 514),
        arrival: (681, 478),
        sign_mount: (692, 492),
        branches: [(6, (645, 514)), (7, (727, 514))],
        labels: [None, None],
    },
    Junction {
        id: "theatre",
        display_id: 12,
        name: "Theatre-side inner aisle",
        position: (920, 450),
        arrival: (885, 450),
        sign_mount: (900, 458),
        branches: [(3, (920, 409)), (7, (950, 450))],
        labels: [None, None],
    },
];

#[derive(Clone, Debug, Serialize)]
pub struct SignSnapshot {
    pub id: &'static str,
    pub display_id: u8,
    pub name: &'static str,
    pub x: u16,
    pub y: u16,
    pub branches: [&'static str; 2],
    pub branch_labels: [Option<&'static str>; 2],
    pub direction: Option<&'static str>,
    pub decision_point: Point,
    pub arrival_point: Point,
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

impl Junction {
    fn plate(&self, counts: &[Option<u32>; AREAS.len()]) -> Option<SignSnapshot> {
        let [(first_area, first_end), (second_area, second_end)] = self.branches;
        let first = visitor_arrow(self.arrival, self.position, first_end)?;
        let second = visitor_arrow(self.arrival, self.position, second_end)?;
        let (fx, fy) = vector(self.arrival, self.position);
        let (mx, my) = vector(self.arrival, self.sign_mount);
        let progress = (fx * mx + fy * my) / (fx * fx + fy * fy);
        let lateral = (fx * my - fy * mx).abs() / fx.hypot(fy);
        if first == second
            || !(0.0..1.0).contains(&progress)
            || !(3.0..=14.0).contains(&lateral)
            || !allows_approach(self.sign_mount, self.position)
            || [self.arrival, first_end, second_end]
                .into_iter()
                .any(|endpoint| !allows_approach(self.position, endpoint))
        {
            return None;
        }
        let branches = [first, second];
        let direction = counts[first_area]
            .zip(counts[second_area])
            .and_then(|(first, second)| route(&[first, second], &[true, true], true))
            .map(|index| branches[index]);
        let (x, y) = self.sign_mount;
        Some(SignSnapshot {
            id: self.id,
            display_id: self.display_id,
            name: self.name,
            x,
            y,
            branches,
            branch_labels: self.labels,
            direction,
            decision_point: self.position,
            arrival_point: self.arrival,
        })
    }
}

pub fn signs(counts: &[Option<u32>; AREAS.len()]) -> Vec<SignSnapshot> {
    JUNCTIONS
        .iter()
        .filter_map(|junction| junction.plate(counts))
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
    fn every_plate_has_a_separate_mount_before_the_turn() {
        for (sign, junction) in signs(&[None; AREAS.len()]).iter().zip(JUNCTIONS) {
            assert_eq!(sign.display_id, junction.display_id);
            assert_eq!((sign.x, sign.y), junction.sign_mount);
            assert_eq!(sign.arrival_point, junction.arrival);
            assert_eq!(sign.decision_point, junction.position);
            assert_ne!((sign.x, sign.y), sign.decision_point);
        }
    }

    #[test]
    fn plates_require_an_arrival_and_two_distinct_onward_aisles() {
        let neutral = signs(&[None; AREAS.len()]);
        assert_eq!(neutral.len(), JUNCTIONS.len());
        assert_eq!((neutral[0].x, neutral[0].y), (361, 277));
        assert_eq!(neutral[0].branches, ["↑", "↗"]);
        assert_eq!(
            neutral[0].branch_labels,
            [Some("Straight"), Some("Right turn")]
        );
        assert!(neutral.iter().all(|plate| plate.direction.is_none()));
        assert!(neutral
            .iter()
            .all(|plate| ![2, 5, 6, 7].contains(&plate.display_id)));

        let mut fake = Junction {
            arrival: JUNCTIONS[0].branches[0].1,
            ..JUNCTIONS[0]
        };
        assert!(fake.plate(&[None; AREAS.len()]).is_none());
        fake.arrival = JUNCTIONS[0].arrival;
        fake.branches[1].1 = (367, 650);
        assert!(fake.plate(&[None; AREAS.len()]).is_none());
    }
}
