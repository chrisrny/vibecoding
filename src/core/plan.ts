export type Point = [number, number];
export type Room = { name: string; points: Point[] };

function refuse(message: string): never {
  throw new Error(`Plan refusé : ${message}`);
}

const isCoordinate = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;

export function parsePlan(text: string): Room {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    refuse("JSON invalide");
  }
  if (data?.version !== 1) refuse(`version inconnue (${JSON.stringify(data?.version)})`);
  const room = data.room;
  if (typeof room !== "object" || room === null) refuse("pièce manquante");
  if (typeof room.name !== "string") refuse("nom de pièce manquant");
  if (!Array.isArray(room.points)) refuse("sommets manquants");
  room.points.forEach((p: unknown, i: number) => {
    if (!Array.isArray(p) || p.length !== 2 || !p.every(isCoordinate)) {
      refuse(`sommet ${i + 1} invalide (${JSON.stringify(p)}), coordonnées entières positives ou nulles attendues`);
    }
  });
  const points: Point[] = room.points;
  checkShape(points);
  return { name: room.name, points };
}

const format = ([x, z]: Point) => `(${x}, ${z})`;

function checkShape(points: Point[]) {
  const n = points.length;
  if (n < 4) refuse(`il faut au moins 4 sommets (${n} donnés)`);
  const seen = new Set<string>();
  for (const p of points) {
    if (seen.has(format(p))) refuse(`sommet ${format(p)} répété`);
    seen.add(format(p));
  }
  const next = (i: number) => points[(i + 1) % n];
  points.forEach((a, i) => {
    const b = next(i);
    if (a[0] !== b[0] && a[1] !== b[1]) refuse(`mur en biais entre ${format(a)} et ${format(b)}`);
  });
  points.forEach((b, i) => {
    const a = points[(i + n - 1) % n];
    if ((a[0] === b[0]) === (b[0] === next(i)[0])) refuse(`sommets alignés autour de ${format(b)}`);
  });  // Côtés à angles droits : deux côtés se touchent si leurs boîtes englobantes se chevauchent.
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n - (i === 0 ? 1 : 0); j++) {
      const [a, b, c, d] = [points[i], next(i), points[j], next(j)];
      const overlap = (k: 0 | 1) =>
        Math.max(Math.min(a[k], b[k]), Math.min(c[k], d[k])) <= Math.min(Math.max(a[k], b[k]), Math.max(c[k], d[k]));
      if (overlap(0) && overlap(1)) {
        refuse(`les murs ${format(a)}-${format(b)} et ${format(c)}-${format(d)} se croisent`);
      }
    }
  }
}

export const WALL_THICKNESS = 10;
export const WALL_HEIGHT = 250;

export type Box = { x: number; z: number; width: number; depth: number };

export function wallBoxes(_points: Point[]): Box[] {
  return [];
}
