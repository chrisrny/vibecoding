import { describe, expect, test } from "vitest";
import { formatEuros, totalCents } from "../src/core/budget";
import type { CatalogItem, Placed } from "../src/core/placement";

const entry = (id: string, priceCents: number): CatalogItem =>
  ({ id, name: id, width: 50, depth: 50, height: 50, priceCents, color: "#888888" });
const placed = (catalogId: string): Placed => ({ catalogId, x: 0, z: 0, rotation: 0 });
const catalog = [entry("a", 19900), entry("b", 4999), entry("c", 1)];

describe("totalCents", () => {
  test("liste vide : 0", () => {
    expect(totalCents([], catalog)).toBe(0);
  });

  test("19900 + 4999 + 1 = 24900", () => {
    expect(totalCents([placed("a"), placed("b"), placed("c")], catalog)).toBe(24900);
  });

  test("un même meuble placé deux fois compte deux fois", () => {
    expect(totalCents([placed("b"), placed("b")], catalog)).toBe(9998);
  });

  test("le prix vient du catalogue, pas du meuble placé", () => {
    const withPrice = { ...placed("c"), priceCents: 99999 };
    expect(totalCents([withPrice], catalog)).toBe(1);
  });

  test("catalogId inconnu : erreur claire", () => {
    expect(() => totalCents([placed("zzz")], catalog)).toThrow('Budget impossible : catalogId inconnu ("zzz")');
  });
});

describe("formatEuros", () => {
  test("affiche les centimes en euros à la française", () => {
    expect(formatEuros(27399)).toBe("273,99\u00a0€");
    expect(formatEuros(0)).toBe("0,00\u00a0€");
    expect(formatEuros(125000)).toBe("1\u202f250,00\u00a0€");
  });
});
