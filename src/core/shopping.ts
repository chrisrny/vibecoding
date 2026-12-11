import { formatEuros, totalCents } from "./budget";
import type { CatalogItem, Placed } from "./placement";

export type ShoppingEntry = { item: CatalogItem; quantity: number };

export function buildShoppingList(items: Placed[], catalog: CatalogItem[]): ShoppingEntry[] {
  const entries = new Map<string, ShoppingEntry>();
  for (const { catalogId } of items) {
    const item = catalog.find((c) => c.id === catalogId);
    if (!item) throw new Error(`Liste de courses impossible : catalogId inconnu (${JSON.stringify(catalogId)})`);
    const entry = entries.get(catalogId);
    if (entry) entry.quantity++;
    else entries.set(catalogId, { item, quantity: 1 });
  }
  return [...entries.values()];
}

const size = ({ width, depth, height }: CatalogItem) => `${width} x ${depth} x ${height}`;

export function formatShoppingText(items: Placed[], catalog: CatalogItem[], roomName: string): string {
  const lines = buildShoppingList(items, catalog).map(({ item, quantity }) =>
    `- ${quantity} x ${item.name} (${size(item)} cm) : ${formatEuros(quantity * item.priceCents)} (${formatEuros(item.priceCents)} l'unité)`);
  return [`Liste de courses - ${roomName}`, ...(lines.length ? lines : ["Aucun meuble."]), `Total : ${formatEuros(totalCents(items, catalog))}`].join("\n");
}

// Un tableur exécute une cellule qui commence par = + - @ : on la préfixe d'une apostrophe.
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[;"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const decimal = (cents: number) => `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, "0")}`;

export function formatShoppingCsv(items: Placed[], catalog: CatalogItem[], roomName: string): string {
  const rows = buildShoppingList(items, catalog).map(({ item, quantity }) =>
    [csvCell(roomName), csvCell(item.name), size(item), String(quantity), decimal(item.priceCents), decimal(quantity * item.priceCents)].join(";"));
  return ["Pièce;Meuble;Dimensions (cm);Quantité;Prix unitaire (EUR);Total (EUR)", ...rows].join("\n");
}
