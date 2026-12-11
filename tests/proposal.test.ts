import { describe, expect, test } from "vitest";
import { parseProposal } from "../src/core/proposal";
import type { CatalogItem } from "../src/core/placement";
import type { Room } from "../src/core/plan";

const entry = (id: string, width: number, depth: number): CatalogItem =>
  ({ id, name: id, width, depth, height: 80, priceCents: 100, color: "#888888" });
const catalog = [entry("a", 100, 50)];
const room: Room = { name: "Pièce", points: [[0, 0], [300, 0], [300, 200], [0, 200]] };
const text = (items: unknown) => JSON.stringify({ items });

describe("parseProposal", () => {
  test("accepte une proposition valide", () => {
    const items = [{ catalogId: "a", x: 0, z: 0, rotation: 0 }, { catalogId: "a", x: 100, z: 0, rotation: 90 }];
    expect(parseProposal(text(items), room, catalog)).toEqual(items);
  });

  test("ignore les champs en trop renvoyés par le modèle", () => {
    const extra = [{ catalogId: "a", x: 0, z: 0, rotation: 0, priceCents: 1, name: "Faux" }];
    expect(parseProposal(text(extra), room, catalog)).toEqual([{ catalogId: "a", x: 0, z: 0, rotation: 0 }]);
  });

  test("accepte une liste vide", () => {
    expect(parseProposal(text([]), room, catalog)).toEqual([]);
  });

  test("refuse un JSON invalide", () => {
    expect(() => parseProposal("pas du json", room, catalog)).toThrow(/^Proposition refusée : JSON invalide/);
  });

  test("refuse un objet sans items ou avec items qui n'est pas un tableau", () => {
    expect(() => parseProposal("{}", room, catalog)).toThrow("Proposition refusée : meubles invalides, un tableau est attendu");
    expect(() => parseProposal(text("x"), room, catalog)).toThrow("Proposition refusée : meubles invalides, un tableau est attendu");
    expect(() => parseProposal("[]", room, catalog)).toThrow("Proposition refusée : objet attendu");
  });

  test("refuse un meuble hors catalogue", () => {
    const items = [{ catalogId: "a", x: 0, z: 0, rotation: 0 }, { catalogId: "xyz", x: 0, z: 100, rotation: 0 }];
    expect(() => parseProposal(text(items), room, catalog)).toThrow('Proposition refusée : meuble 2, catalogId inconnu ("xyz")');
  });

  test("refuse une collision", () => {
    const items = [{ catalogId: "a", x: 0, z: 0, rotation: 0 }, { catalogId: "a", x: 99, z: 0, rotation: 0 }];
    expect(() => parseProposal(text(items), room, catalog)).toThrow("Proposition refusée : meuble 2, chevauche le meuble 1");
  });

  test("refuse une sortie de pièce", () => {
    expect(() => parseProposal(text([{ catalogId: "a", x: 201, z: 0, rotation: 0 }]), room, catalog))
      .toThrow("Proposition refusée : meuble 1, hors de la pièce");
  });
});
