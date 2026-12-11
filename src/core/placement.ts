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
