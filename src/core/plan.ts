export type Point = [number, number];
export type Room = { name: string; points: Point[] };

export function parsePlan(_text: string): Room {
  throw new Error("non implémenté");
}
