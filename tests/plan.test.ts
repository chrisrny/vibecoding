import { describe, expect, test } from "vitest";
import { parsePlan } from "../src/core/plan";
import rectangle from "./fixtures/rectangle.json";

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
