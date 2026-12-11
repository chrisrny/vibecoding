import { describe, expect, test } from "vitest";
import type { Box, Point } from "../src/core/plan";
import { type CatalogItem, type Placed, firstFreeSpot, footprint, isValid, rotate, snap } from "../src/core/placement";
import catalog from "../src/catalog.json";
import lShape from "./fixtures/en-l.json";
import uShape from "./fixtures/en-u.json";

const square: Point[] = [[0, 0], [1000, 0], [1000, 1000], [0, 1000]];
const box = (x: number, z: number, width = 100, depth = 50): Box => ({ x, z, width, depth });
const item = (width: number, depth: number): CatalogItem =>
  ({ id: "test", name: "Test", width, depth, height: 80, priceCents: 100, color: "#888888" });
const placed = (x: number, z: number, rotation: Placed["rotation"] = 0): Placed => ({ catalogId: "test", x, z, rotation });

describe("catalogue", () => {
  test("meubles conformes aux règles", () => {
    const ids = new Set(catalog.map((c) => c.id));
    expect(ids.size).toBe(catalog.length);
    for (const c of catalog) {
      for (const v of [c.width, c.depth, c.height, c.priceCents]) expect(Number.isInteger(v) && v > 0).toBe(true);
      expect(c.height).toBeLessThanOrEqual(250);
      expect(c.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(c.name).not.toBe("");
    }
    expect(catalog.map((c) => c.priceCents)).toEqual(expect.arrayContaining([19900, 4999, 2500]));
  });
});

describe("aimantation", () => {
  test("loin de tout bord : grille de 5 cm comptée depuis 0", () => {
    expect(snap(box(312, 413), square, [])).toEqual({ x: 310, z: 415 });
    expect(snap(box(312.5, 407.4), square, [])).toEqual({ x: 315, z: 405 });
  });

  test("un bord à 3 cm d'un mur en x = 347 s'y colle", () => {
    const room: Point[] = [[0, 0], [347, 0], [347, 300], [0, 300]];
    expect(snap(box(144, 100, 200), room, [])).toEqual({ x: 147, z: 100 });
  });

  test("un bord à 3 cm d'un autre meuble s'y colle", () => {
    expect(snap(box(603, 512, 80, 40), square, [box(500, 500, 100, 100)])).toEqual({ x: 600, z: 510 });
  });

  test("à 5 cm, plus d'aimantation", () => {
    expect(snap(box(606, 512, 80, 40), square, [box(501, 500, 100, 100)])).toEqual({ x: 605, z: 510 });
  });

  test("aimantation sur l'axe z, au mur et à un meuble", () => {
    const room: Point[] = [[0, 0], [347, 0], [347, 300], [0, 300]];
    expect(snap(box(100, 247, 100, 50), room, [])).toEqual({ x: 100, z: 250 });
    expect(snap(box(100, 153, 100, 50), room, [box(0, 0, 50, 150)])).toEqual({ x: 100, z: 150 });
  });

  test("le plus proche gagne", () => {
    const room: Point[] = [[0, 0], [347, 0], [347, 300], [0, 300]];
    expect(snap(box(244, 100), room, [box(142, 0, 100, 50)])).toEqual({ x: 242, z: 100 });
  });

  test("le mur gagne en cas d'égalité", () => {
    const room: Point[] = [[0, 0], [347, 0], [347, 300], [0, 300]];
    expect(snap(box(244, 100), room, [box(141, 0, 100, 50)])).toEqual({ x: 247, z: 100 });
  });
});

describe("rotation", () => {
  test("largeur et profondeur échangées à 90 et 270", () => {
    expect(footprint(item(200, 90), placed(10, 20, 90))).toEqual(box(10, 20, 90, 200));
    expect(footprint(item(200, 90), placed(10, 20, 180))).toEqual(box(10, 20, 200, 90));
    expect(footprint(item(200, 90), placed(10, 20, 270))).toEqual(box(10, 20, 90, 200));
  });

  test("un 200 x 90 en (100, 100) tourné devient 90 x 200 en (155, 45)", () => {
    const turned = rotate(placed(100, 100), item(200, 90));
    expect(turned).toEqual(placed(155, 45, 90));
    expect(footprint(item(200, 90), turned)).toEqual(box(155, 45, 90, 200));
  });

  test("un 75 x 40 tourné 4 fois revient à sa position de départ", () => {
    const start = placed(100, 100);
    let current = start;
    const seen: Placed[] = [];
    for (let i = 0; i < 4; i++) {
      current = rotate(current, item(75, 40));
      seen.push(current);
    }
    expect(seen.map((p) => p.rotation)).toEqual([90, 180, 270, 0]);
    expect(seen.every((p) => Number.isInteger(p.x) && Number.isInteger(p.z))).toBe(true);
    expect(current).toEqual(start);
  });
});

describe("validité", () => {
  const lPoints = lShape.room.points as Point[];
  const uPoints = uShape.room.points as Point[];

  test("contact bord à bord et contre les murs accepté", () => {
    expect(isValid(box(200, 0), square, [box(100, 0)])).toBe(true);
    expect(isValid(box(900, 950), square, [])).toBe(true);
    expect(isValid(box(0, 50), square, [box(0, 0)])).toBe(true);
  });

  test("chevauchement d'1 cm refusé", () => {
    expect(isValid(box(199, 0), square, [box(100, 0)])).toBe(false);
  });

  test("sortie d'1 cm refusée", () => {
    expect(isValid(box(901, 100), square, [])).toBe(false);
    expect(isValid(box(100, -1), square, [])).toBe(false);
  });

  test("meuble à cheval sur le creux du L refusé", () => {
    expect(isValid(box(200, 250, 100, 100), lPoints, [])).toBe(false);
    expect(isValid(box(150, 250, 100, 200), lPoints, [])).toBe(true);
  });

  test("meuble posé dans le creux du U refusé, même coins sur les murs", () => {
    expect(isValid(box(200, 150, 200, 250), uPoints, [])).toBe(false);
    expect(isValid(box(0, 150, 200, 250), uPoints, [])).toBe(true);
  });

  test("meuble plus grand que la pièce refusé", () => {
    expect(isValid(box(0, 0, 1100, 50), square, [])).toBe(false);
  });
});

describe("premier emplacement libre", () => {
  test("pièce vide : coin en (0, 0)", () => {
    expect(firstFreeSpot(item(100, 50), square, [])).toEqual({ x: 0, z: 0 });
  });

  test("multiples de 5 comptés depuis 0", () => {
    const room: Point[] = [[3, 3], [503, 3], [503, 303], [3, 303]];
    expect(firstFreeSpot(item(100, 50), room, [])).toEqual({ x: 5, z: 5 });
  });

  test("z croissant puis x croissant", () => {
    expect(firstFreeSpot(item(100, 50), square, [box(0, 0, 100, 50)])).toEqual({ x: 100, z: 0 });
    expect(firstFreeSpot(item(100, 50), square, [box(0, 0, 1000, 50)])).toEqual({ x: 0, z: 50 });
  });

  test("pièce en L sans coin en (0, 0)", () => {
    const room: Point[] = [[250, 0], [500, 0], [500, 450], [0, 450], [0, 150], [250, 150]];
    expect(firstFreeSpot(item(100, 50), room, [])).toEqual({ x: 250, z: 0 });
  });

  test("pièce pleine : aucun emplacement", () => {
    const room: Point[] = [[0, 0], [200, 0], [200, 100], [0, 100]];
    expect(firstFreeSpot(item(50, 50), room, [box(0, 0, 200, 100)])).toBeNull();
    expect(firstFreeSpot(item(300, 50), room, [])).toBeNull();
  });
});
