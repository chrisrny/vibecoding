import { describe, expect, it } from "vitest";
import { buildShoppingList, formatCentsFr, formatShoppingCsv, formatShoppingText } from "../src/core/shopping";
import type { CatalogItem, Placed } from "../src/core/placement";

const catalog: CatalogItem[] = [
  { id: "table", name: "Table", width: 120, depth: 60, height: 75, priceCents: 4999, color: "#FFFFFF" },
  { id: "chaise", name: "Chaise", width: 45, depth: 50, height: 90, priceCents: 2500, color: "#000000" },
];
const items: Placed[] = [
  { catalogId: "table", x: 0, z: 0, rotation: 0 },
  { catalogId: "chaise", x: 1, z: 0, rotation: 0 },
  { catalogId: "table", x: 2, z: 0, rotation: 90 },
];

describe("buildShoppingList", () => {
  it("regroupe dans l'ordre d'apparition et utilise les prix du catalogue", () => {
    expect(buildShoppingList(items, catalog)).toEqual({
      entries: [
        { catalogId: "table", name: "Table", width: 120, depth: 60, height: 75, quantity: 2, unitPriceCents: 4999, totalPriceCents: 9998 },
        { catalogId: "chaise", name: "Chaise", width: 45, depth: 50, height: 90, quantity: 1, unitPriceCents: 2500, totalPriceCents: 2500 },
      ], totalItems: 3, totalCents: 12498,
    });
  });

  it("signale un identifiant absent du catalogue", () => {
    expect(() => buildShoppingList([{ catalogId: "inconnu", x: 0, z: 0, rotation: 0 }], catalog)).toThrow("Liste de courses impossible : catalogId inconnu (\"inconnu\")");
  });
});

describe("formatCentsFr", () => {
  it.each([[24900, "249,00 €"], [4999, "49,99 €"], [0, "0,00 €"], [125000, "1 250,00 €"]])("formate %i centimes", (cents, expected) => {
    expect(formatCentsFr(cents)).toBe(expected);
  });
});

describe("exports", () => {
  const list = buildShoppingList(items, catalog);

  it("formate le résumé texte", () => {
    expect(formatShoppingText(list, "Salon")).toBe([
      "Liste de courses - Salon",
      "- 2x Table (120x60x75 cm) : 99,98 € (49,99 € / u)",
      "- 1x Chaise (45x50x90 cm) : 25,00 € (25,00 € / u)",
      "Total (3 meuble(s)) : 124,98 €",
    ].join("\n"));
    expect(formatShoppingText({ entries: [], totalItems: 0, totalCents: 0 }, "Bureau")).toContain("Aucun meuble");
  });

  it("produit un CSV français avec échappement et neutralisation des formules", () => {
    const unsafe = buildShoppingList([{ catalogId: "danger", x: 0, z: 0, rotation: 0 }], [
      { id: "danger", name: '=2+2; "test"', width: 1, depth: 2, height: 3, priceCents: 0, color: "#000000" },
    ]);
    expect(formatShoppingCsv(unsafe, "=Pièce")).toBe([
      "Pièce;Meuble;Dimensions (cm);Quantité;Prix unitaire (EUR);Total (EUR)",
      "'=Pièce;\"'=2+2; \"\"test\"\"\";1x2x3;1;0,00;0,00",
    ].join("\n"));
    expect(formatShoppingCsv(list, "Salon").split("\n")[0]).toBe("Pièce;Meuble;Dimensions (cm);Quantité;Prix unitaire (EUR);Total (EUR)");
  });
});
