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
  return { name: room.name, points: room.points };
}
