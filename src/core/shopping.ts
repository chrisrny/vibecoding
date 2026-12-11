import type { CatalogItem, Placed } from "./placement";

export type ShoppingEntry = {
  catalogId: string;
  name: string;
  width: number;
  depth: number;
  height: number;
  quantity: number;
  unitPriceCents: number;
  totalPriceCents: number;
};

export type ShoppingList = {
  entries: ShoppingEntry[];
  totalItems: number;
  totalCents: number;
};

export function buildShoppingList(items: Placed[], catalog: CatalogItem[]): ShoppingList {
  const byId = new Map(catalog.map((item) => [item.id, item]));
  const grouped = new Map<string, ShoppingEntry>();
  for (const { catalogId } of items) {
    const item = byId.get(catalogId);
    if (!item) throw new Error(`Liste de courses impossible : catalogId inconnu (${JSON.stringify(catalogId)})`);
    const entry = grouped.get(catalogId);
    if (entry) {
      entry.quantity++;
      entry.totalPriceCents += item.priceCents;
    } else {
      grouped.set(catalogId, {
        catalogId,
        name: item.name,
        width: item.width,
        depth: item.depth,
        height: item.height,
        quantity: 1,
        unitPriceCents: item.priceCents,
        totalPriceCents: item.priceCents,
      });
    }
  }
  const entries = [...grouped.values()];
  return {
    entries,
    totalItems: items.length,
    totalCents: entries.reduce((sum, entry) => sum + entry.totalPriceCents, 0),
  };
}

export function formatCentsFr(cents: number): string {
  const euros = Math.floor(cents / 100);
  const whole = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${whole},${String(cents % 100).padStart(2, "0")} €`;
}

export function formatShoppingText(list: ShoppingList, roomName: string): string {
  const lines = [`Liste de courses - ${roomName}`];
  if (list.entries.length === 0) lines.push("Aucun meuble.");
  else {
    for (const entry of list.entries) {
      lines.push(`- ${entry.quantity}x ${entry.name} (${entry.width}x${entry.depth}x${entry.height} cm) : ${formatCentsFr(entry.totalPriceCents)} (${formatCentsFr(entry.unitPriceCents)} / u)`);
    }
  }
  lines.push(`Total (${list.totalItems} meuble(s)) : ${formatCentsFr(list.totalCents)}`);
  return lines.join("\n");
}

function safeCsvText(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[;"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function formatShoppingCsv(list: ShoppingList, roomName: string): string {
  const rows = ["Pièce;Meuble;Dimensions (cm);Quantité;Prix unitaire (EUR);Total (EUR)"];
  for (const entry of list.entries) {
    rows.push([
      safeCsvText(roomName),
      safeCsvText(entry.name),
      `${entry.width}x${entry.depth}x${entry.height}`,
      String(entry.quantity),
      `${Math.floor(entry.unitPriceCents / 100)},${String(entry.unitPriceCents % 100).padStart(2, "0")}`,
      `${Math.floor(entry.totalPriceCents / 100)},${String(entry.totalPriceCents % 100).padStart(2, "0")}`,
    ].join(";"));
  }
  return rows.join("\n");
}
