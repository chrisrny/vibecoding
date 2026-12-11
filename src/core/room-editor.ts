import { parsePlan, type Point, type Room } from "./plan";

export type RoomShape = { shape: "rectangle" | "L"; width: number; depth: number; notchWidth: number; notchDepth: number };

function refuseRoom(message: string): never {
  throw new Error(`Pièce refusée : ${message}`);
}

export function buildRoom(name: string, { shape, width, depth, notchWidth, notchDepth }: RoomShape): Room {
  const sizes: [string, number][] = [["largeur", width], ["profondeur", depth]];
  if (shape === "L") sizes.push(["largeur de l'encoche", notchWidth], ["profondeur de l'encoche", notchDepth]);
  for (const [label, value] of sizes) {
    if (!Number.isInteger(value) || value <= 0) refuseRoom(`${label} invalide (${value}), entier strictement positif attendu`);
  }
  let points: Point[] = [[0, 0], [width, 0], [width, depth], [0, depth]];
  if (shape === "L") {
    if (notchWidth >= width) refuseRoom(`l'encoche (${notchWidth} cm) doit être moins large que la pièce (${width} cm)`);
    if (notchDepth >= depth) refuseRoom(`l'encoche (${notchDepth} cm) doit être moins profonde que la pièce (${depth} cm)`);
    points = [[0, 0], [width, 0], [width, depth - notchDepth], [width - notchWidth, depth - notchDepth], [width - notchWidth, depth], [0, depth]];
  }
  return parsePlan(JSON.stringify({ version: 1, room: { name, points } }));
}
