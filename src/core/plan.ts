export type Point = [number, number];
export type Room = { name: string; points: Point[] };

export function refuse(message: string): never {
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
  if (data?.version === undefined) refuse("version manquante");
  if (data.version !== 1) refuse(`version inconnue (${JSON.stringify(data.version)})`);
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
  });
  // Côtés à angles droits : deux côtés se touchent si leurs boîtes englobantes se chevauchent.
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

const cross = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);

// Épaisseur vers l'extérieur ; prolongement aux seuls coins saillants, sinon le mur dépasse dans la pièce.
export function wallBoxes(points: Point[]): Box[] {
  const n = points.length;
  const at = (i: number) => points[(i + n) % n];
  const orientation = Math.sign(points.reduce((sum, a, i) => sum + a[0] * at(i + 1)[1] - at(i + 1)[0] * a[1], 0));
  const extension = (i: number) =>
    Math.sign(cross(at(i - 1), at(i), at(i + 1))) === orientation ? WALL_THICKNESS : 0;
  return points.map((a, i) => {
    const b = at(i + 1);
    const [startExt, endExt] = [extension(i), extension(i + 1)];
    if (a[1] === b[1]) {
      const outwardDown = Math.sign(b[0] - a[0]) * orientation < 0;
      return {
        x: a[0] < b[0] ? a[0] - startExt : b[0] - endExt,
        z: outwardDown ? a[1] : a[1] - WALL_THICKNESS,
        width: Math.abs(b[0] - a[0]) + startExt + endExt,
        depth: WALL_THICKNESS,
      };
    }
    const outwardRight = Math.sign(b[1] - a[1]) * orientation > 0;
    return {
      x: outwardRight ? a[0] : a[0] - WALL_THICKNESS,
      z: a[1] < b[1] ? a[1] - startExt : b[1] - endExt,
      width: WALL_THICKNESS,
      depth: Math.abs(b[1] - a[1]) + startExt + endExt,
    };
  });
}
