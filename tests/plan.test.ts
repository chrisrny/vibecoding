import { describe, expect, test } from "vitest";
import { type Box, type Point, parsePlan, wallBoxes } from "../src/core/plan";
import rectangle from "./fixtures/rectangle.json";
import lShape from "./fixtures/en-l.json";
import uShape from "./fixtures/en-u.json";
import slantedWall from "./fixtures/mur-biais.json";

const plan = (points: unknown) => JSON.stringify({ version: 1, room: { name: "Test", points } });

function refuse(text: string, message: string) {
  expect(() => parsePlan(text)).toThrow(new Error(`Plan refusé : ${message}`));
}

describe("format du fichier", () => {
  test("rectangle accepté", () => {
    expect(parsePlan(JSON.stringify(rectangle))).toEqual(rectangle.room);
  });

  test("items et champs inconnus ignorés", () => {
    const text = JSON.stringify({ ...rectangle, items: [{ catalogId: "x" }], extra: true });
    expect(parsePlan(text)).toEqual(rectangle.room);
  });

  test("JSON invalide refusé", () => refuse("{pas du json", "JSON invalide"));
  test("version inconnue refusée", () => refuse(JSON.stringify({ ...rectangle, version: 2 }), "version inconnue (2)"));
  test("version manquante refusée", () => refuse(JSON.stringify({ room: rectangle.room }), "version manquante"));
  test("JSON null refusé", () => refuse("null", "version manquante"));
  test("pièce nulle refusée", () => refuse(JSON.stringify({ version: 1, room: null }), "pièce manquante"));
  test("sommet qui n'est pas une paire refusé", () =>
    refuse(plan([[0, 0], 5, [400, 300], [0, 300]]), "sommet 2 invalide (5), coordonnées entières positives ou nulles attendues"));
  test("sommet à 3 valeurs refusé", () =>
    refuse(plan([[0, 0], [400, 0, 0], [400, 300], [0, 300]]), "sommet 2 invalide ([400,0,0]), coordonnées entières positives ou nulles attendues"));
  test("coordonnée en texte refusée", () =>
    refuse(plan([[0, 0], ["400", 0], [400, 300], [0, 300]]), 'sommet 2 invalide (["400",0]), coordonnées entières positives ou nulles attendues'));
  test("pièce manquante refusée", () => refuse(JSON.stringify({ version: 1 }), "pièce manquante"));
  test("nom manquant refusé", () =>
    refuse(JSON.stringify({ version: 1, room: { points: rectangle.room.points } }), "nom de pièce manquant"));
  test("sommets manquants refusés", () =>
    refuse(JSON.stringify({ version: 1, room: { name: "Test" } }), "sommets manquants"));
  test("coordonnée négative refusée", () =>
    refuse(plan([[0, 0], [400, 0], [400, -300], [0, 300]]), "sommet 3 invalide ([400,-300]), coordonnées entières positives ou nulles attendues"));
  test("coordonnée non entière refusée", () =>
    refuse(plan([[0, 0], [400.5, 0], [400, 300], [0, 300]]), "sommet 2 invalide ([400.5,0]), coordonnées entières positives ou nulles attendues"));
});

describe("forme de la pièce", () => {
  for (const fixture of [rectangle, lShape, uShape]) {
    test(`${fixture.room.name} acceptée dans les deux sens`, () => {
      expect(parsePlan(JSON.stringify(fixture)).points).toEqual(fixture.room.points);
      const inverse = [...fixture.room.points].reverse();
      expect(parsePlan(plan(inverse)).points).toEqual(inverse);
    });
  }

  test("moins de 4 sommets refusé", () => refuse(plan([[0, 0], [400, 0], [400, 300]]), "il faut au moins 4 sommets (3 donnés)"));
  test("sommet répété refusé", () =>
    refuse(plan([[0, 0], [400, 0], [400, 300], [0, 300], [0, 0]]), "sommet (0, 0) répété"));
  test("mur en biais refusé", () => refuse(JSON.stringify(slantedWall), "mur en biais entre (400, 300) et (10, 305)"));
  test("sommets alignés refusés", () =>
    refuse(plan([[0, 0], [200, 0], [400, 0], [400, 300], [0, 300]]), "sommets alignés autour de (200, 0)"));
  test("côtés qui se croisent refusés", () =>
    refuse(
      plan([[0, 0], [200, 0], [200, 200], [100, 200], [100, 100], [300, 100], [300, 300], [0, 300]]),
      "les murs (200, 0)-(200, 200) et (100, 100)-(300, 100) se croisent",
    ));
  test("sommet posé sur un autre côté refusé", () =>
    refuse(
      plan([[0, 0], [300, 0], [300, 300], [100, 300], [100, 100], [200, 100], [200, 300], [0, 300]]),
      "les murs (300, 300)-(100, 300) et (200, 100)-(200, 300) se croisent",
    ));
  test("demi-tour sur un mur refusé", () =>
    refuse(plan([[0, 0], [400, 0], [400, 300], [400, 100], [0, 100]]), "sommets alignés autour de (400, 300)"));
});

describe("murs", () => {
  const sorted = (boxes: Box[]) => [...boxes].sort((a, b) => a.x - b.x || a.z - b.z || a.width - b.width || a.depth - b.depth);
  const cases: [string, Point[], Box[]][] = [
    ["rectangle", rectangle.room.points as Point[], [
      { x: -10, z: -10, width: 420, depth: 10 },
      { x: 400, z: -10, width: 10, depth: 320 },
      { x: -10, z: 300, width: 420, depth: 10 },
      { x: -10, z: -10, width: 10, depth: 320 },
    ]],
    ["L", lShape.room.points as Point[], [
      { x: -10, z: -10, width: 520, depth: 10 },
      { x: 500, z: -10, width: 10, depth: 320 },
      { x: 250, z: 300, width: 260, depth: 10 },
      { x: 250, z: 300, width: 10, depth: 160 },
      { x: -10, z: 450, width: 270, depth: 10 },
      { x: -10, z: -10, width: 10, depth: 470 },
    ]],
    ["U", uShape.room.points as Point[], [
      { x: -10, z: -10, width: 620, depth: 10 },
      { x: 600, z: -10, width: 10, depth: 420 },
      { x: 390, z: 400, width: 220, depth: 10 },
      { x: 390, z: 150, width: 10, depth: 260 },
      { x: 200, z: 150, width: 200, depth: 10 },
      { x: 200, z: 150, width: 10, depth: 260 },
      { x: -10, z: 400, width: 220, depth: 10 },
      { x: -10, z: -10, width: 10, depth: 420 },
    ]],
  ];

  for (const [name, points, expected] of cases) {
    test(`${name} : murs à l'extérieur, prolongés aux seuls coins saillants, dans les deux sens`, () => {
      expect(sorted(wallBoxes(points))).toEqual(sorted(expected));
      expect(sorted(wallBoxes([...points].reverse()))).toEqual(sorted(expected));
    });
  }
});
