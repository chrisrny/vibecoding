import { describe, expect, it } from "vitest";
import { buildShoppingList, formatShoppingCsv, formatShoppingText } from "../src/core/shopping";
import type { CatalogItem, Placed } from "../src/core/placement";

const table: CatalogItem = { id: "table", name: "Table", width: 120, depth: 60, height: 75, priceCents: 4999, color: "#FFFFFF" };
const chaise: CatalogItem = { id: "chaise", name: "Chaise", width: 45, depth: 50, height: 90, priceCents: 2500, color: "#000000" };
const catalog = [table, chaise];
const items: Placed[] = [
  { catalogId: "table", x: 0, z: 0, rotation: 0 },
  { catalogId: "chaise", x: 200, z: 0, rotation: 0 },
  { catalogId: "table", x: 0, z: 200, rotation: 90 },
];

describe("buildShoppingList", () => {
  it("regroupe dans l'ordre d'apparition avec les prix du catalogue", () => {
    expect(buildShoppingList(items, catalog)).toEqual([
      { item: table, quantity: 2 },
      { item: chaise, quantity: 1 },
    ]);
  });

  it("signale un identifiant absent du catalogue", () => {
    expect(() => buildShoppingList([{ catalogId: "inconnu", x: 0, z: 0, rotation: 0 }], catalog)).toThrow(/catalogId inconnu \("inconnu"\)/);
  });
});

describe("exports", () => {
  it("formate le résumé texte", () => {
    expect(formatShoppingText(items, catalog, "Salon")).toBe([
      "Liste de courses - Salon",
      "- 2 x Table (120 x 60 x 75 cm) : 99,98 € (49,99 € l'unité)",
      "- 1 x Chaise (45 x 50 x 90 cm) : 25,00 € (25,00 € l'unité)",
      "Total : 124,98 €",
    ].join("\n"));
    expect(formatShoppingText([], catalog, "Bureau")).toBe("Liste de courses - Bureau\nAucun meuble.\nTotal : 0,00 €");
  });

  it("produit un CSV français avec échappement et neutralisation des formules", () => {
    const danger: CatalogItem = { id: "danger", name: '=2+2; "test"', width: 1, depth: 2, height: 3, priceCents: 105, color: "#000000" };
    expect(formatShoppingCsv([{ catalogId: "danger", x: 0, z: 0, rotation: 0 }], [danger], "=Pièce")).toBe([
      "Pièce;Meuble;Dimensions (cm);Quantité;Prix unitaire (EUR);Total (EUR)",
      "'=Pièce;\"'=2+2; \"\"test\"\"\";1 x 2 x 3;1;1,05;1,05",
    ].join("\n"));
  });
});
