import { describe, expect, it } from "vitest";
import { createCustomItem, parseEuroToCents } from "../src/core/custom-item";
import type { CatalogItem } from "../src/core/placement";

const catalog: CatalogItem[] = [
  { id: "perso-etagere", name: "Étagère", width: 80, depth: 30, height: 180, priceCents: 5000, color: "#FFFFFF" },
];

describe("parseEuroToCents", () => {
  it.each([["0", 0], ["49", 4900], ["49,99", 4999], ["49.99", 4999], ["49,5", 4950], [" 12,03 ", 1203]])(
    "convertit %s en centimes",
    (raw, expected) => expect(parseEuroToCents(raw)).toBe(expected),
  );

  it.each(["", " ", "-1", "1,234", "abc", "1000000,01", "1.2,3"])("refuse %s", (raw) => {
    expect(() => parseEuroToCents(raw)).toThrowError(Error);
  });
});

describe("createCustomItem", () => {
  it("normalise le nom, la couleur et crée un identifiant unique", () => {
    const item = createCustomItem({ name: "  Étagère en chêne ! ", width: 80, depth: 30, height: 180, priceCents: 0, color: "#aBc123" }, catalog);
    expect(item).toEqual({ id: "perso-etagere-en-chene", name: "Étagère en chêne !", width: 80, depth: 30, height: 180, priceCents: 0, color: "#ABC123" });
    expect(createCustomItem({ name: "Étagère", width: 10, depth: 10, height: 10, priceCents: 1, color: "#000000" }, catalog).id).toBe("perso-etagere-2");
  });

  it.each([
    [{ name: " ", width: 1, depth: 1, height: 1, priceCents: 0, color: "#000000" }, "nom"],
    [{ name: "x".repeat(61), width: 1, depth: 1, height: 1, priceCents: 0, color: "#000000" }, "60"],
    [{ name: "x", width: 0, depth: 1, height: 1, priceCents: 0, color: "#000000" }, "largeur"],
    [{ name: "x", width: 1, depth: 1001, height: 1, priceCents: 0, color: "#000000" }, "profondeur"],
    [{ name: "x", width: 1, depth: 1, height: 251, priceCents: 0, color: "#000000" }, "hauteur"],
    [{ name: "x", width: 1, depth: 1, height: 1, priceCents: -1, color: "#000000" }, "prix"],
    [{ name: "x", width: 1, depth: 1, height: 1, priceCents: 0, color: "red" }, "couleur"],
  ] as const)("refuse une saisie invalide (%s)", (input, cause) => {
    expect(() => createCustomItem(input, [])).toThrow(new RegExp(`Meuble refusé : .*${cause}`, "i"));
  });
});
