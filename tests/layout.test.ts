import { describe, expect, test } from "vitest";
import { parseLayout, serializeLayout } from "../src/core/layout";
import type { CatalogItem, Placed } from "../src/core/placement";
import type { Room } from "../src/core/plan";

const entry = (id: string, width: number, depth: number, priceCents = 100): CatalogItem =>
  ({ id, name: id, width, depth, height: 80, priceCents, color: "#888888" });
const catalog = [entry("a", 100, 50), entry("b", 60, 40)];
const room: Room = { name: "Pièce en L", points: [[0, 0], [500, 0], [500, 300], [250, 300], [250, 450], [0, 450]] };
const items: Placed[] = [
  { catalogId: "a", x: 0, z: 0, rotation: 0 },
  { catalogId: "b", x: 100, z: 0, rotation: 90 },
  { catalogId: "a", x: 200, z: 100, rotation: 270 },
  { catalogId: "a", x: 0, z: 100, rotation: 0 },
];
const file = (extra: object, points = room.points) => JSON.stringify({ version: 1, room: { name: "T", points }, ...extra });
const load = (extra: object) => () => parseLayout(file(extra), catalog);

describe("serializeLayout", () => {
  test("forme normalisée : items toujours présent, ordre gardé", () => {
    expect(serializeLayout(room, items)).toEqual({ version: 1, room, items });
    expect(serializeLayout(room, []).items).toEqual([]);
  });

  test("aucun champ en plus", () => {
    const extra = { ...items[0], priceCents: 1 } as Placed;
    const saved = serializeLayout({ ...room, color: "red" } as Room, [extra]);
    expect(Object.keys(saved.room)).toEqual(["name", "points"]);
    expect(Object.keys(saved.items[0])).toEqual(["catalogId", "x", "z", "rotation"]);
  });

  test("enregistre les meubles personnalisés seulement si présents", () => {
    const customItems = [entry("perso-etagere", 80, 30)];
    expect(serializeLayout(room, items, customItems)).toEqual({ version: 1, room, items, customItems });
    expect(serializeLayout(room, items)).not.toHaveProperty("customItems");
  });
});

describe("parseLayout", () => {
  test("sauvegarder puis recharger redonne le même état", () => {
    const saved = serializeLayout(room, items);
    const loaded = parseLayout(JSON.stringify(saved), catalog);
    expect(loaded).toEqual({ room, items, customItems: [] });
    expect(serializeLayout(loaded.room, loaded.items)).toEqual(saved);
  });

  test("items absent : aucun meuble", () => {
    expect(parseLayout(file({}), catalog).items).toEqual([]);
  });

  test("résout et conserve un meuble personnalisé pour les meubles placés", () => {
    const customItems = [entry("perso-etagere", 80, 30, 4999)];
    const placed: Placed[] = [{ catalogId: "perso-etagere", x: 100, z: 0, rotation: 0 }];
    const saved = serializeLayout(room, placed, customItems);
    const loaded = parseLayout(JSON.stringify(saved), catalog);
    expect(loaded).toEqual({ room, items: placed, customItems });
    expect(serializeLayout(loaded.room, loaded.items, loaded.customItems)).toEqual(saved);
  });

  test("customItems absent vaut liste vide", () => {
    expect(parseLayout(file({}), catalog).customItems).toEqual([]);
  });

  test("customItems nul ou non tableau : refusé", () => {
    expect(() => parseLayout(file({ customItems: null }), catalog)).toThrow("Plan refusé : meubles personnalisés invalides, un tableau est attendu");
    expect(() => parseLayout(file({ customItems: {} }), catalog)).toThrow("Plan refusé : meubles personnalisés invalides, un tableau est attendu");
  });

  test("id personnalisé sans préfixe perso- ou en double : refusé", () => {
    expect(() => parseLayout(file({ customItems: [entry("etagere", 80, 30)] }), catalog)).toThrow('Plan refusé : id personnalisé invalide ("etagere")');
    expect(() => parseLayout(file({ customItems: [entry("perso-a", 80, 30), entry("perso-a", 60, 30)] }), catalog)).toThrow("Plan refusé : id personnalisé en double (perso-a)");
    expect(() => parseLayout(file({ customItems: [entry("perso-a", 80, 30)] }), [entry("perso-a", 10, 10)])).toThrow("Plan refusé : id personnalisé en double (perso-a)");
  });

  test("valide les meubles personnalisés comme ceux créés dans l'interface, avec leur rang", () => {
    expect(() => parseLayout(file({ customItems: [{ ...entry("perso-a", 0, 30), name: "" }] }), catalog)).toThrow("Plan refusé : meuble personnalisé 1, nom vide");
    expect(() => parseLayout(file({ customItems: [entry("perso-a", 80, 30), { ...entry("perso-b", 80, 30), name: 42 }] }), catalog)).toThrow("Plan refusé : meuble personnalisé 2, nom invalide");
    expect(() => parseLayout(file({ customItems: [{ ...entry("perso-a", 80, 30), height: 251 }] }), catalog)).toThrow("Plan refusé : meuble personnalisé 1, hauteur invalide, entier entre 1 et 250 cm attendu");
  });

  test("meuble placé qui vise un meuble personnalisé absent : refusé", () => {
    expect(() => parseLayout(file({ items: [{ catalogId: "perso-x", x: 0, z: 0, rotation: 0 }] }), catalog)).toThrow('Plan refusé : meuble 1, catalogId inconnu ("perso-x")');
  });

  test("meuble personnalisé non placé : conservé à l'identique", () => {
    const customItems = [entry("perso-etagere", 80, 30, 4999)];
    const saved = serializeLayout(room, items, customItems);
    const loaded = parseLayout(JSON.stringify(saved), catalog);
    expect(loaded.customItems).toEqual(customItems);
    expect(serializeLayout(loaded.room, loaded.items, loaded.customItems)).toEqual(saved);
  });

  test("tout ou rien : meubles personnalisés valides mais meuble placé invalide, refusé", () => {
    const customItems = [entry("perso-etagere", 80, 30)];
    expect(() => parseLayout(file({ customItems, items: [{ catalogId: "perso-etagere", x: -5, z: 0, rotation: 0 }] }), catalog)).toThrow("Plan refusé : meuble 1, hors de la pièce");
  });

  test("champs inconnus ignorés, prix du fichier compris", () => {
    const loaded = parseLayout(file({ foo: 1, items: [{ catalogId: "a", x: 0, z: 0, rotation: 0, priceCents: 1, bar: true }] }), catalog);
    expect(loaded.items).toEqual([{ catalogId: "a", x: 0, z: 0, rotation: 0 }]);
  });

  test("les erreurs du plan remontent telles quelles", () => {
    expect(() => parseLayout("{", catalog)).toThrow("Plan refusé : JSON invalide");
  });

  test("items pas un tableau : refusé", () => {
    expect(load({ items: {} })).toThrow("Plan refusé : meubles invalides, un tableau est attendu");
    expect(load({ items: null })).toThrow("Plan refusé : meubles invalides, un tableau est attendu");
  });

  test("meuble pas un objet : refusé", () => {
    expect(load({ items: [null] })).toThrow("Plan refusé : meuble 1, objet attendu");
  });

  test("catalogId inconnu : refusé", () => {
    expect(load({ items: [{ catalogId: "xyz", x: 0, z: 0, rotation: 0 }] })).toThrow(
      'Plan refusé : meuble 1, catalogId inconnu ("xyz")',
    );
  });

  test("x non entier : refusé", () => {
    expect(load({ items: [{ catalogId: "a", x: 0.5, z: 0, rotation: 0 }] })).toThrow(
      "Plan refusé : meuble 1, x invalide (0.5), entier attendu",
    );
    expect(load({ items: [{ catalogId: "a", x: 0, z: "1", rotation: 0 }] })).toThrow(
      'Plan refusé : meuble 1, z invalide ("1"), entier attendu',
    );
  });

  test("rotation invalide : refusée", () => {
    expect(load({ items: [{ catalogId: "a", x: 0, z: 0, rotation: 0 }, { catalogId: "a", x: 0, z: 100, rotation: 45 }] })).toThrow(
      "Plan refusé : meuble 2, rotation invalide (45)",
    );
  });

  test("hors de la pièce : refusé", () => {
    expect(load({ items: [{ catalogId: "a", x: 450, z: 0, rotation: 0 }] })).toThrow(
      "Plan refusé : meuble 1, hors de la pièce",
    );
    expect(load({ items: [{ catalogId: "a", x: 400, z: 350, rotation: 0 }] })).toThrow("hors de la pièce");
    expect(load({ items: [{ catalogId: "a", x: 401, z: 0, rotation: 0 }] })).toThrow("hors de la pièce");
    expect(load({ items: [{ catalogId: "a", x: 200, z: 280, rotation: 0 }] })).toThrow("hors de la pièce");
  });

  test("emprise tournée : largeur et profondeur échangées", () => {
    const turned = [{ catalogId: "a", x: 450, z: 0, rotation: 90 }];
    expect(parseLayout(file({ items: turned }), catalog).items).toEqual(turned);
  });

  test("chevauchement : refusé, meuble nommé", () => {
    expect(load({ items: [{ catalogId: "a", x: 0, z: 0, rotation: 0 }, { catalogId: "b", x: 99, z: 0, rotation: 0 }] })).toThrow(
      "Plan refusé : meuble 2, chevauche le meuble 1",
    );
  });

  test("contact accepté", () => {
    const touching = [{ catalogId: "a", x: 0, z: 0, rotation: 0 }, { catalogId: "b", x: 100, z: 0, rotation: 0 }];
    expect(parseLayout(file({ items: touching }), catalog).items).toEqual(touching);
  });
});
