import type { CatalogItem, Placed } from "./placement";

export function totalCents(items: Placed[], catalog: CatalogItem[]): number {
  return items.reduce((sum, { catalogId }) => {
    const entry = catalog.find((c) => c.id === catalogId);
    if (!entry) throw new Error(`Budget impossible : catalogId inconnu (${JSON.stringify(catalogId)})`);
    return sum + entry.priceCents;
  }, 0);
}
