import { type Box, type Room, parsePlan, refuse } from "./plan";
import { type CatalogItem, type Placed, footprint, isValid } from "./placement";
import { createCustomItem } from "./custom-item";

const ROTATIONS = [0, 90, 180, 270];

export function serializeLayout(room: Room, items: Placed[], customItems: CatalogItem[] = []) {
  return {
    version: 1,
    room: { name: room.name, points: room.points.map(([x, z]) => [x, z]) },
    items: items.map(({ catalogId, x, z, rotation }) => ({ catalogId, x, z, rotation })),
    ...(customItems.length ? { customItems } : {}),
  };
}

export function parseLayout(text: string, catalog: CatalogItem[]): { room: Room; items: Placed[]; customItems: CatalogItem[] } {
  const room = parsePlan(text);
  const data = JSON.parse(text);
  const rawCustomItems = "customItems" in data ? data.customItems : [];
  if (!Array.isArray(rawCustomItems)) refuse("meubles personnalisés invalides, un tableau est attendu");
  const customItems: CatalogItem[] = [];
  rawCustomItems.forEach((entry: unknown, index: number) => {
    if (typeof entry !== "object" || entry === null) refuse(`meuble personnalisé ${index + 1}, objet attendu`);
    const raw = entry as Record<string, unknown>;
    if (typeof raw.id !== "string" || !raw.id.startsWith("perso-")) refuse(`id personnalisé invalide (${JSON.stringify(raw.id)})`);
    if ([...catalog, ...customItems].some(({ id }) => id === raw.id)) refuse(`id personnalisé en double (${raw.id})`);
    try {
      customItems.push({ ...createCustomItem(raw as Omit<CatalogItem, "id">, []), id: raw.id });
    } catch (error) {
      refuse(`meuble personnalisé ${index + 1}, ${(error as Error).message.replace("Meuble refusé : ", "")}`);
    }
  });
  const itemsCatalog = [...catalog, ...customItems];
  const raw = "items" in data ? data.items : [];
  if (!Array.isArray(raw)) refuse("meubles invalides, un tableau est attendu");
  const items: Placed[] = [];
  const boxes: Box[] = [];
  raw.forEach((entry: unknown, index: number) => {
    const n = index + 1;
    if (typeof entry !== "object" || entry === null) refuse(`meuble ${n}, objet attendu`);
    const { catalogId, x, z, rotation } = entry as Record<string, unknown>;
    const item = itemsCatalog.find((c) => c.id === catalogId);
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
  return { room, items, customItems };
}
