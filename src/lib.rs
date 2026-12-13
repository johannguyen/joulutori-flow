//! Geometry and routing decisions for the Joulutori Flow prototype.
//!
//! The detector consumes a walkability mask, not a camera image. The routing
//! policy consumes separate counts and staff approvals. Neither requires the
//! optional venue map shown in the admin panel.

#![forbid(unsafe_code)]

use std::collections::VecDeque;

/// Maximum width or height of an ASCII mask, in cells.
pub const MAX_MASK_SIZE: usize = 96;

/// A rectangular grid stored as one vector, in row-major order.
#[derive(Debug)]
pub struct Mask {
    w: usize,
    h: usize,
    open: Vec<bool>,
}

/// The shapes this prototype can distinguish. No match is represented by `None`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    ThreeWay,
    T,
    FourWay,
}

/// Detected junction and its branch positions in zero-based grid coordinates.
#[derive(Debug, PartialEq, Eq)]
pub struct Junction {
    pub kind: Kind,
    pub center: (usize, usize),
    pub exits: Vec<(usize, usize)>,
}

impl Mask {
    /// Parses a rectangular ASCII grid 15–96 cells across each dimension.
    ///
    /// `.` is open and `#` is blocked. These labels describe the input
    /// geometry only; they say nothing about accessibility in a real venue.
    /// Returns an error for a malformed grid.
    pub fn parse(input: &str) -> Result<Self, &'static str> {
        let lines: Vec<_> = input
            .trim()
            .lines()
            .map(|line| line.trim_end_matches('\r'))
            .collect();
        let h = lines.len();
        let w = lines.first().map_or(0, |row| row.len());
        if !(15..=MAX_MASK_SIZE).contains(&w)
            || !(15..=MAX_MASK_SIZE).contains(&h)
            || lines.iter().any(|row| row.len() != w)
        {
            return Err("Expected a rectangular 15–96 cell ASCII mask.");
        }
        let open = lines
            .into_iter()
            .flat_map(str::bytes)
            .map(|p| match p {
                b'.' => Ok(true),
                b'#' => Ok(false),
                _ => Err("Only '.' and '#' are valid mask cells."),
            })
            .collect::<Result<_, _>>()?;
        Ok(Self { w, h, open })
    }

    fn at(&self, x: usize, y: usize) -> bool {
        // The width is the number of cells to skip for each complete row.
        self.open[y * self.w + x]
    }

    fn ring(x: usize, y: usize, r: usize) -> Vec<(usize, usize)> {
        let mut p = Vec::with_capacity(r * 8);
        for dx in x - r..x + r {
            p.push((dx, y - r));
        }
        for dy in y - r..y + r {
            p.push((x + r, dy));
        }
        for dx in (x - r + 1..=x + r).rev() {
            p.push((dx, y + r));
        }
        for dy in (y - r + 1..=y + r).rev() {
            p.push((x - r, dy));
        }
        p
    }

    fn enclosed_islands(&self) -> Vec<bool> {
        let mut visited = vec![false; self.open.len()];
        let mut islands = vec![false; self.open.len()];
        for start in 0..self.open.len() {
            if self.open[start] || visited[start] {
                continue;
            }
            visited[start] = true;
            let mut queue = VecDeque::from([start]);
            let mut cells = Vec::new();
            let (mut min_x, mut max_x, mut min_y, mut max_y) = (self.w, 0, self.h, 0);
            while let Some(cell) = queue.pop_front() {
                cells.push(cell);
                let (x, y) = (cell % self.w, cell / self.w);
                min_x = min_x.min(x);
                max_x = max_x.max(x);
                min_y = min_y.min(y);
                max_y = max_y.max(y);
                for ny in y.saturating_sub(1)..=(y + 1).min(self.h - 1) {
                    for nx in x.saturating_sub(1)..=(x + 1).min(self.w - 1) {
                        let neighbor = ny * self.w + nx;
                        if !self.open[neighbor] && !visited[neighbor] {
                            visited[neighbor] = true;
                            queue.push_back(neighbor);
                        }
                    }
                }
            }
            let enclosed = min_x > 0 && min_y > 0 && max_x + 1 < self.w && max_y + 1 < self.h;
            if enclosed && cells.len() >= 9 && max_x - min_x >= 2 && max_y - min_y >= 2 {
                for cell in cells {
                    islands[cell] = true;
                }
            }
        }
        islands
    }

    fn exits(&self, x: usize, y: usize, r: usize, islands: &[bool]) -> Vec<(usize, usize)> {
        let side = 2 * r + 1;
        let (left, top) = (x - r, y - r);
        let mut reached = vec![false; side * side];
        let index = |px, py| (py - top) * side + (px - left);
        // Flood-fill connected open cells from this candidate centre.
        let mut queue = VecDeque::from([(x, y)]);
        reached[index(x, y)] = true;
        while let Some((px, py)) = queue.pop_front() {
            for (nx, ny) in [(px - 1, py), (px + 1, py), (px, py - 1), (px, py + 1)] {
                if nx < left || nx > x + r || ny < top || ny > y + r {
                    continue;
                }
                if islands[ny * self.w + nx] {
                    return Vec::new();
                }
                let i = index(nx, ny);
                if !reached[i] && self.at(nx, ny) {
                    reached[i] = true;
                    queue.push_back((nx, ny));
                }
            }
        }
        // Start after a blocked perimeter cell so a run may wrap a corner.
        let ring = Self::ring(x, y, r);
        let Some(start) = ring.iter().position(|&(px, py)| !reached[index(px, py)]) else {
            return Vec::new();
        };
        let mut exits = Vec::new();
        let mut run = Vec::new();
        for n in 1..=ring.len() {
            let (px, py) = ring[(start + n) % ring.len()];
            if reached[index(px, py)] {
                run.push((px, py));
            } else {
                if (2..=r).contains(&run.len()) {
                    exits.push(run[run.len() / 2]);
                }
                run.clear();
            }
        }
        exits
    }

    /// The geometry walkout classifier assumes a roughly top-down image of a
    /// single narrow-aisle junction with a border of context. It abstains for
    /// missing or unstable branches; it is not a public-safety system.
    pub fn detect(&self) -> Option<Junction> {
        let r = ((self.w.min(self.h) - 2) / 3).clamp(5, 12);
        let islands = self.enclosed_islands();
        let mut best: Option<(usize, Junction)> = None;
        for y in r + 1..self.h - r - 1 {
            for x in r + 1..self.w - r - 1 {
                if !self.at(x, y) {
                    continue;
                }
                // An aisle needs to appear at both distances, in the same direction.
                let inner = self.exits(x, y, r - 2, &islands);
                if !(3..=4).contains(&inner.len()) {
                    continue;
                }
                let exits = self.exits(x, y, r, &islands);
                if inner.len() != exits.len() {
                    continue;
                }
                let angles = |ps: &[(usize, usize)]| {
                    ps.iter()
                        .map(|&(i, j)| (j as f64 - y as f64).atan2(i as f64 - x as f64))
                        .collect::<Vec<_>>()
                };
                let angle_dist = |a: f64, b: f64| {
                    ((a - b + std::f64::consts::PI).rem_euclid(std::f64::consts::TAU)
                        - std::f64::consts::PI)
                        .abs()
                };
                let outer_angles = angles(&exits);
                let inner_angles = angles(&inner);
                if !outer_angles.iter().all(|&a| {
                    inner_angles
                        .iter()
                        .filter(|&&b| angle_dist(a, b) < 0.4)
                        .count()
                        == 1
                }) || !inner_angles.iter().all(|&a| {
                    outer_angles
                        .iter()
                        .filter(|&&b| angle_dist(a, b) < 0.4)
                        .count()
                        == 1
                }) {
                    continue;
                }
                let through = outer_angles.iter().enumerate().any(|(i, &a)| {
                    outer_angles[i + 1..]
                        .iter()
                        .any(|&b| angle_dist(a, b) > 2.7)
                });
                let kind = if exits.len() == 4 {
                    Kind::FourWay
                } else if through {
                    Kind::T
                } else {
                    Kind::ThreeWay
                };
                let score = (2 * x + 1).abs_diff(self.w) + (2 * y + 1).abs_diff(self.h);
                if best.as_ref().map_or(true, |(old, _)| score < *old) {
                    best = Some((
                        score,
                        Junction {
                            kind,
                            center: (x, y),
                            exits,
                        },
                    ));
                }
            }
        }
        best.map(|(_, j)| j)
    }
}

/// Generates a synthetic mask for the browser demo and tests.
pub fn demo_mask(layout: &str) -> String {
    (0..35)
        .map(|y| {
            (0..35)
                .map(|x| {
                    let horizontal = (15..=19).contains(&y);
                    let vertical = (15..=19).contains(&x);
                    let open = match layout {
                        "cross" => horizontal || vertical,
                        "tee" => horizontal || vertical && y >= 17,
                        "straight" => horizontal,
                        _ => true,
                    };
                    if open {
                        '.'
                    } else {
                        '#'
                    }
                })
                .collect::<String>()
        })
        .collect::<Vec<_>>()
        .join("\n")
}

/// Recommends the zero-based index of a staff-approved route, or `None`.
///
/// The two best approved routes must differ by at least three people and the
/// input must be fresh. Counts should be comparable across zones; this threshold
/// is for the demo only. Never recommend routes from detector output alone.
///
/// ```
/// use joulutori_flow::route;
///
/// assert_eq!(route(&[15, 4, 0], &[true, true, false], true), Some(1));
/// assert_eq!(route(&[15, 4, 0], &[true, true, false], false), None);
/// ```
pub fn route(counts: &[u32], allowed: &[bool], fresh: bool) -> Option<usize> {
    if !fresh || counts.len() != allowed.len() {
        return None;
    }
    let mut candidates = counts
        .iter()
        .copied()
        .enumerate()
        .filter(|&(i, _)| allowed[i])
        .collect::<Vec<_>>();
    candidates.sort_unstable_by_key(|&(_, count)| count);
    match candidates.as_slice() {
        [(i, a), (_, b), ..] if b.saturating_sub(*a) >= 3 => Some(*i),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn recognises_t_and_cross_without_map() {
        assert_eq!(
            Mask::parse(&demo_mask("tee"))
                .unwrap()
                .detect()
                .unwrap()
                .kind,
            Kind::T
        );
        assert_eq!(
            Mask::parse(&demo_mask("cross"))
                .unwrap()
                .detect()
                .unwrap()
                .kind,
            Kind::FourWay
        );
    }
    #[test]
    fn does_not_invent_branches() {
        for layout in ["straight", "open"] {
            assert!(Mask::parse(&demo_mask(layout)).unwrap().detect().is_none());
        }
    }
    #[test]
    fn rejects_roundabouts_with_feeder_aisles() {
        for outer in [8_i32, 10, 12] {
            let mask = (-22_i32..=22)
                .map(|y| {
                    (-22_i32..=22)
                        .map(|x| {
                            let ring =
                                ((outer - 4).pow(2)..=outer.pow(2)).contains(&(x * x + y * y));
                            let feeder = (x.abs() <= 2 && y.abs() > outer - 3)
                                || (y.abs() <= 2 && x.abs() > outer - 3);
                            if ring || feeder {
                                '.'
                            } else {
                                '#'
                            }
                        })
                        .collect::<String>()
                })
                .collect::<Vec<_>>()
                .join("\n");
            assert!(Mask::parse(&mask).unwrap().detect().is_none());
        }
    }

    #[test]
    fn validates_shape() {
        assert!(Mask::parse("##\n###").is_err());
    }
    #[test]
    fn fails_closed() {
        assert_eq!(route(&[15, 4, 0], &[true, true, false], true), Some(1));
        assert_eq!(route(&[15, 4], &[true, true], false), None);
        assert_eq!(route(&[5, 4], &[true, true], true), None);
        assert_eq!(route(&[15, 4], &[true, false], true), None);
    }
}
