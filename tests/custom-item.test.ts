import { describe, expect, it } from "vitest";
import { createCustomItem, parseEuroToCents } from "../src/core/custom-item";
import type { CatalogItem } from "../src/core/placement";

const catalog: CatalogItem[] = [
  { id: "perso-etagere", name: "Étagère", width: 80, depth: 30, height: 180, priceCents: 5000, color: "#FFFFFF" },
  { id: "perso-etagere-2", name: "Étagère", width: 80, depth: 30, height: 180, priceCents: 5000, color: "#FFFFFF" },
];
const valid = { name: "x", width: 1, depth: 1, height: 1, priceCents: 0, color: "#000000" };

describe("parseEuroToCents", () => {
  it.each([["0", 0], ["49", 4900], ["49,99", 4999], ["49.99", 4999], ["0,5", 50], ["0,05", 5], [" 12,03 ", 1203], ["1000000", 100000000]])(
    "convertit %s en centimes",
    (raw, expected) => expect(parseEuroToCents(raw)).toBe(expected),
  );

  it.each(["", " ", "-1", "1,234", "abc", "1.2,3", "12.", "1e3", ".5", "1 000", "99999999999999999"])("refuse %s", (raw) => {
    expect(() => parseEuroToCents(raw)).toThrow(/Prix invalide/);
  });
});

describe("createCustomItem", () => {
  it("normalise le nom, la couleur et crée un identifiant unique", () => {
    const item = createCustomItem({ name: "  Étagère en chêne ! ", width: 80, depth: 30, height: 180, priceCents: 0, color: "#aBc123" }, catalog);
    expect(item).toEqual({ id: "perso-etagere-en-chene", name: "Étagère en chêne !", width: 80, depth: 30, height: 180, priceCents: 0, color: "#ABC123" });
    expect(createCustomItem({ ...valid, name: "Étagère" }, catalog).id).toBe("perso-etagere-3");
    expect(createCustomItem({ ...valid, name: "!!!" }, catalog).id).toBe("perso-meuble");
  });

  it("accepte les bornes du cadrage", () => {
    expect(createCustomItem({ ...valid, width: 5000, depth: 1, height: 250 }, []).height).toBe(250);
  });

  it.each([
    ["nom vide", { name: " " }, "nom"],
    ["largeur nulle", { width: 0 }, "largeur"],
    ["largeur non entière", { width: 1.5 }, "largeur"],
    ["profondeur négative", { depth: -1 }, "profondeur"],
    ["hauteur au-dessus des murs", { height: 251 }, "hauteur"],
    ["prix négatif", { priceCents: -1 }, "prix"],
    ["prix non entier", { priceCents: 0.5 }, "prix"],
    ["prix démesuré", { priceCents: 1e300 }, "prix"],
    ["couleur nommée", { color: "red" }, "couleur"],
    ["couleur courte", { color: "#12345" }, "couleur"],
    ["couleur non hexadécimale", { color: "#GGGGGG" }, "couleur"],
  ] as const)("refuse : %s", (_label, change, cause) => {
    expect(() => createCustomItem({ ...valid, ...change }, [])).toThrow(new RegExp(`Meuble refusé : .*${cause}`, "i"));
  });
});
