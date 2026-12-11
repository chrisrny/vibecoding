import { type Box, type Room, parsePlan, refuse } from "./plan";
import { type CatalogItem, type Placed, footprint, isValid } from "./placement";

const ROTATIONS = [0, 90, 180, 270];

export function serializeLayout(room: Room, items: Placed[]) {
  return {
    version: 1,
    room: { name: room.name, points: room.points.map(([x, z]) => [x, z]) },
    items: items.map(({ catalogId, x, z, rotation }) => ({ catalogId, x, z, rotation })),
  };
}

export function parseLayout(text: string, catalog: CatalogItem[]): { room: Room; items: Placed[] } {
  const room = parsePlan(text);
  const data = JSON.parse(text);
  return { room, items: parseItems("items" in data ? data.items : [], room, catalog) };
}

export function parseItems(raw: unknown, room: Room, catalog: CatalogItem[]): Placed[] {
  if (!Array.isArray(raw)) refuse("meubles invalides, un tableau est attendu");
  const items: Placed[] = [];
  const boxes: Box[] = [];
  raw.forEach((entry: unknown, index: number) => {
    const n = index + 1;
    if (typeof entry !== "object" || entry === null) refuse(`meuble ${n}, objet attendu`);
    const { catalogId, x, z, rotation } = entry as Record<string, unknown>;
    const item = catalog.find((c) => c.id === catalogId);
    if (!item) refuse(`meuble ${n}, catalogId inconnu (${JSON.stringify(catalogId)})`);
    for (const [name, value] of [["x", x], ["z", z]]) {
      if (!Number.isInteger(value)) refuse(`meuble ${n}, ${name} invalide (${JSON.stringify(value)}), entier attendu`);
    }
    if (!ROTATIONS.includes(rotation as number)) refuse(`meuble ${n}, rotation invalide (${JSON.stringify(rotation)})`);
    const placed = { catalogId, x, z, rotation } as Placed;
    const box = footprint(item, placed);
    if (!isValid(box, room.points, [])) refuse(`meuble ${n}, hors de la pièce`);
    const clash = boxes.findIndex((other) => !isValid(box, room.points, [other]));
    if (clash >= 0) refuse(`meuble ${n}, chevauche le meuble ${clash + 1}`);
    items.push(placed);
    boxes.push(box);
  });
  return items;
}
