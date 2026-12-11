import type { Box, Point } from "./plan";

export type CatalogItem = { id: string; name: string; width: number; depth: number; height: number; priceCents: number; color: string };
export type Placed = { catalogId: string; x: number; z: number; rotation: 0 | 90 | 180 | 270 };

const GRID = 5;
const SNAP_DISTANCE = 5;

export function footprint(item: CatalogItem, { x, z, rotation }: Placed): Box {
  const turned = rotation % 180 !== 0;
  return { x, z, width: turned ? item.depth : item.width, depth: turned ? item.width : item.depth };
}

export function rotate(placed: Placed, item: CatalogItem): Placed {
  const { width, depth } = footprint(item, placed);
  return {
    ...placed,
    x: placed.x + Math.trunc((width - depth) / 2),
    z: placed.z + Math.trunc((depth - width) / 2),
    rotation: ((placed.rotation + 90) % 360) as Placed["rotation"],
  };
}

// Murs d'abord : à distance égale, le premier candidat trouvé reste, donc le mur gagne.
function snapAxis(start: number, size: number, walls: number[], edges: number[]): number {
  let best: number | undefined;
  let bestDistance = SNAP_DISTANCE;
  for (const target of [...walls, ...edges]) {
    for (const candidate of [target, target - size]) {
      const distance = Math.abs(candidate - start);
      if (distance < bestDistance) [best, bestDistance] = [candidate, distance];
    }
  }
  return best ?? Math.round(start / GRID) * GRID;
}

export function snap(box: Box, points: Point[], others: Box[]): { x: number; z: number } {
  return {
    x: snapAxis(box.x, box.width, points.map((p) => p[0]), others.flatMap((o) => [o.x, o.x + o.width])),
    z: snapAxis(box.z, box.depth, points.map((p) => p[1]), others.flatMap((o) => [o.z, o.z + o.depth])),
  };
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.z < b.z + b.depth && b.z < a.z + a.depth;

function inside(x: number, z: number, points: Point[]): boolean {
  let result = false;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    if (a[0] === b[0] && a[0] > x && Math.min(a[1], b[1]) <= z && z < Math.max(a[1], b[1])) result = !result;
  });
  return result;
}

// Aucun mur dans l'intérieur de l'emprise : elle est toute dans la pièce ou toute dehors, le centre tranche.
// Les coins seuls ne suffisent pas : posé dans le creux d'un U, un meuble a ses 4 coins sur des murs.
export function isValid(box: Box, points: Point[], others: Box[]): boolean {
  const walls = points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    return { x: Math.min(a[0], b[0]), z: Math.min(a[1], b[1]), width: Math.abs(b[0] - a[0]), depth: Math.abs(b[1] - a[1]) };
  });
  return (
    !walls.some((wall) => overlaps(box, wall)) &&
    inside(box.x + box.width / 2, box.z + box.depth / 2, points) &&
    !others.some((other) => overlaps(box, other))
  );
}

export function firstFreeSpot(item: CatalogItem, points: Point[], others: Box[]): { x: number; z: number } | null {
  const [xs, zs] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const fromGrid = (v: number) => Math.ceil(v / GRID) * GRID;
  for (let z = fromGrid(Math.min(...zs)); z + item.depth <= Math.max(...zs); z += GRID) {
    for (let x = fromGrid(Math.min(...xs)); x + item.width <= Math.max(...xs); x += GRID) {
      if (isValid({ x, z, width: item.width, depth: item.depth }, points, others)) return { x, z };
    }
  }
  return null;
}
