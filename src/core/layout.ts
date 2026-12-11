import { type Room, parsePlan } from "./plan";
import type { CatalogItem, Placed } from "./placement";

export function serializeLayout(room: Room, items: Placed[]) {
  return {
    version: 1,
    room: { name: room.name, points: room.points.map(([x, z]) => [x, z]) },
    items: items.map(({ catalogId, x, z, rotation }) => ({ catalogId, x, z, rotation })),
  };
}

export function parseLayout(text: string, catalog: CatalogItem[]): { room: Room; items: Placed[] } {
  const room = parsePlan(text);
  const raw = JSON.parse(text).items ?? [];
  return { room, items: raw.map(({ catalogId, x, z, rotation }: Placed) => ({ catalogId, x, z, rotation })) };
}
