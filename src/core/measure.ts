import type { Box, Point } from "./plan";
import { isValid } from "./placement";

export const MIN_PASSAGE_CM = 80;

export type Side = "left" | "right" | "top" | "bottom";
export type WallDistance = {
  side: Side;
  distance: number;
  from: Point;
  to: Point;
};
export type PassageAlert = {
  kind: "wall" | "item";
  axis: "x" | "z";
  distance: number;
  from: Point;
  to: Point;
};

type Segment = { vertical: boolean; coord: number; min: number; max: number };
type WallMeasurement = WallDistance & { corridor: Box };

function wallSegments(points: Point[]): Segment[] {
  return points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    if (a[0] === b[0]) {
      return { vertical: true, coord: a[0], min: Math.min(a[1], b[1]), max: Math.max(a[1], b[1]) };
    }
    return { vertical: false, coord: a[1], min: Math.min(a[0], b[0]), max: Math.max(a[0], b[0]) };
  });
}

function closestWall(
  side: Side,
  vertical: boolean,
  edge: number,
  direction: -1 | 1,
  spanMin: number,
  spanMax: number,
  segments: Segment[],
): WallMeasurement | null {
  let best: { distance: number; coord: number; oMin: number; oMax: number } | null = null;
  for (const seg of segments) {
    if (seg.vertical !== vertical) continue;
    const distance = direction === 1 ? seg.coord - edge : edge - seg.coord;
    if (distance < 0) continue;
    const oMin = Math.max(seg.min, spanMin);
    const oMax = Math.min(seg.max, spanMax);
    if (oMax <= oMin) continue;
    if (!best || distance < best.distance) {
      best = { distance, coord: seg.coord, oMin, oMax };
    }
  }
  if (!best) return null;
  const mid = Math.round((best.oMin + best.oMax) / 2);
  if (vertical) {
    return {
      side,
      distance: best.distance,
      from: [edge, mid],
      to: [best.coord, mid],
      corridor: { x: Math.min(edge, best.coord), z: best.oMin, width: best.distance, depth: best.oMax - best.oMin },
    };
  }
  return {
    side,
    distance: best.distance,
    from: [mid, edge],
    to: [mid, best.coord],
    corridor: { x: best.oMin, z: Math.min(edge, best.coord), width: best.oMax - best.oMin, depth: best.distance },
  };
}

function measureWalls(box: Box, points: Point[]): WallMeasurement[] {
  const segments = wallSegments(points);
  const candidates = [
    closestWall("left", true, box.x, -1, box.z, box.z + box.depth, segments),
    closestWall("right", true, box.x + box.width, 1, box.z, box.z + box.depth, segments),
    closestWall("top", false, box.z, -1, box.x, box.x + box.width, segments),
    closestWall("bottom", false, box.z + box.depth, 1, box.x, box.x + box.width, segments),
  ];
  return candidates.filter((m): m is WallMeasurement => m !== null);
}

export function wallDistances(box: Box, points: Point[]): WallDistance[] {
  return measureWalls(box, points).map(({ side, distance, from, to }) => ({ side, distance, from, to }));
}

export function tightPassages(boxes: Box[], points: Point[], minPassage = MIN_PASSAGE_CM): PassageAlert[] {
  const alerts: PassageAlert[] = [];

  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];

      const zMin = Math.max(a.z, b.z);
      const zMax = Math.min(a.z + a.depth, b.z + b.depth);
      if (zMax > zMin) {
        const x1 = Math.min(a.x + a.width, b.x + b.width);
        const x2 = Math.max(a.x, b.x);
        const distance = x2 - x1;
        if (distance > 0 && distance < minPassage) {
          const corridor: Box = { x: x1, z: zMin, width: distance, depth: zMax - zMin };
          // isValid vérifie qu'aucun mur ni meuble ne coupe le passage et qu'il reste dans la pièce (creux d'un U).
          if (isValid(corridor, points, boxes)) {
            const midZ = Math.round((zMin + zMax) / 2);
            alerts.push({ kind: "item", axis: "x", distance, from: [x1, midZ], to: [x2, midZ] });
          }
        }
      }

      const xMin = Math.max(a.x, b.x);
      const xMax = Math.min(a.x + a.width, b.x + b.width);
      if (xMax > xMin) {
        const z1 = Math.min(a.z + a.depth, b.z + b.depth);
        const z2 = Math.max(a.z, b.z);
        const distance = z2 - z1;
        if (distance > 0 && distance < minPassage) {
          const corridor: Box = { x: xMin, z: z1, width: xMax - xMin, depth: distance };
          if (isValid(corridor, points, boxes)) {
            const midX = Math.round((xMin + xMax) / 2);
            alerts.push({ kind: "item", axis: "z", distance, from: [midX, z1], to: [midX, z2] });
          }
        }
      }
    }
  }

  for (const box of boxes) {
    for (const wall of measureWalls(box, points)) {
      if (wall.distance > 0 && wall.distance < minPassage && isValid(wall.corridor, points, boxes)) {
        alerts.push({
          kind: "wall",
          axis: wall.side === "left" || wall.side === "right" ? "x" : "z",
          distance: wall.distance,
          from: wall.from,
          to: wall.to,
        });
      }
    }
  }

  return alerts;
}
