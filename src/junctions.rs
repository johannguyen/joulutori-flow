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
    sign_mount: Option<Point>,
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
        sign_mount: None,
        branches: [(1, (367, 325)), (4, (339, 312))],
        labels: [Some("Straight"), Some("Right turn")],
    },
    Junction {
        id: "donut-west",
        display_id: 3,
        name: "Donut cafe split",
        position: (461, 355),
        arrival: (461, 378),
        sign_mount: Some((457, 375)),
        branches: [(1, (414, 355)), (2, (516, 355))],
        labels: [Some("J04"), Some("J08")],
    },
    Junction {
        id: "central",
        display_id: 4,
        name: "Central junction",
        position: (414, 355),
        arrival: (414, 385),
        sign_mount: None,
        branches: [(1, (374, 355)), (6, (489, 355))],
        labels: [None, None],
    },
    Junction {
        id: "donut-east",
        display_id: 8,
        name: "Donut cafe east",
        position: (516, 378),
        arrival: (482, 378),
        sign_mount: None,
        branches: [(2, (516, 345)), (5, (516, 414))],
        labels: [None, None],
    },
    Junction {
        id: "north-market",
        display_id: 9,
        name: "North market aisle",
        position: (629, 303),
        arrival: (629, 269),
        sign_mount: None,
        branches: [(2, (600, 303)), (3, (668, 303))],
        labels: [None, None],
    },
    Junction {
        id: "restaurant-west",
        display_id: 10,
        name: "Restaurant west",
        position: (702, 431),
        arrival: (745, 431),
        sign_mount: None,
        branches: [(3, (702, 378)), (7, (702, 474))],
        labels: [None, None],
    },
    Junction {
        id: "sauna",
        display_id: 11,
        name: "Sauna approach",
        position: (681, 514),
        arrival: (681, 478),
        sign_mount: None,
        branches: [(6, (645, 514)), (7, (727, 514))],
        labels: [None, None],
    },
    Junction {
        id: "theatre",
        display_id: 12,
        name: "Theatre-side inner aisle",
        position: (920, 450),
        arrival: (885, 450),
        sign_mount: None,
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
    pub decision_point: Option<Point>,
}

fn arrow(start: Point, end: Point) -> Option<&'static str> {
    use std::cmp::Ordering::*;
    match (end.0.cmp(&start.0), end.1.cmp(&start.1)) {
        (Less, Equal) => Some("←"),
        (Greater, Equal) => Some("→"),
        (Equal, Less) => Some("↑"),
        (Equal, Greater) => Some("↓"),
        (Less, Less) => Some("↖"),
        (Greater, Less) => Some("↗"),
        (Less, Greater) => Some("↙"),
        (Greater, Greater) => Some("↘"),
        (Equal, Equal) => None,
    }
}

impl Junction {
    fn plate(&self, counts: &[Option<u32>; AREAS.len()]) -> Option<SignSnapshot> {
        let [(first_area, first_end), (second_area, second_end)] = self.branches;
        let arrival = arrow(self.position, self.arrival)?;
        let first = arrow(self.position, first_end)?;
        let second = arrow(self.position, second_end)?;
        if first == second
            || first == arrival
            || second == arrival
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
        let mount = self
            .sign_mount
            .filter(|&mount| allows_approach(mount, self.position));
        let (x, y) = mount.unwrap_or(self.position);
        Some(SignSnapshot {
            id: self.id,
            display_id: self.display_id,
            name: self.name,
            x,
            y,
            branches,
            branch_labels: self.labels,
            direction,
            decision_point: mount.map(|_| self.position),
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
    fn plates_require_an_arrival_and_two_distinct_onward_aisles() {
        let neutral = signs(&[None; AREAS.len()]);
        assert_eq!(neutral.len(), JUNCTIONS.len());
        assert_eq!((neutral[0].x, neutral[0].y), (367, 289));
        assert_eq!(neutral[0].branches, ["↓", "↙"]);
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
