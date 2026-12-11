import { describe, expect, test } from "vitest";
import type { Box, Point } from "../src/core/plan";
import { MIN_PASSAGE_CM, tightPassages, wallDistances } from "../src/core/measure";
import lShape from "./fixtures/en-l.json";
import uShape from "./fixtures/en-u.json";

const rect: Point[] = [[0, 0], [500, 0], [500, 400], [0, 400]];
const lPoints = lShape.room.points as Point[];
const uPoints = uShape.room.points as Point[];
const box = (x: number, z: number, width = 100, depth = 80): Box => ({ x, z, width, depth });

describe("cotes aux murs", () => {
  test("rectangle simple : 4 distances exactes centrées sur le meuble", () => {
    const result = wallDistances(box(120, 90, 100, 80), rect);
    expect(result).toEqual([
      { side: "left", distance: 120, from: [120, 130], to: [0, 130] },
      { side: "right", distance: 280, from: [220, 130], to: [500, 130] },
      { side: "top", distance: 90, from: [170, 90], to: [170, 0] },
      { side: "bottom", distance: 230, from: [170, 170], to: [170, 400] },
    ]);
  });

  test("meuble collé dans un coin : distances nulles sur les deux côtés en contact", () => {
    const result = wallDistances(box(0, 0, 100, 80), rect);
    expect(result).toEqual([
      { side: "left", distance: 0, from: [0, 40], to: [0, 40] },
      { side: "right", distance: 400, from: [100, 40], to: [500, 40] },
      { side: "top", distance: 0, from: [50, 0], to: [50, 0] },
      { side: "bottom", distance: 320, from: [50, 80], to: [50, 400] },
    ]);
  });

  test("pièce en L : meuble face au rentrant mesure le mur du rentrant et centre sur le chevauchement", () => {
    const result = wallDistances(box(100, 250, 100, 100), lPoints);
    const right = result.find((d) => d.side === "right");
    expect(right).toEqual({ side: "right", distance: 50, from: [200, 325], to: [250, 325] });

    const above = wallDistances(box(200, 200, 100, 60), lPoints);
    const bottom = above.find((d) => d.side === "bottom");
    expect(bottom).toEqual({ side: "bottom", distance: 40, from: [275, 260], to: [275, 300] });
  });

  test("pièce en L : un mur sans chevauchement strict sur l'axe orthogonal est ignoré", () => {
    const result = wallDistances(box(250, 200, 100, 100), lPoints);
    expect(result.find((d) => d.side === "left")).toEqual({ side: "left", distance: 250, from: [250, 250], to: [0, 250] });
    expect(result.find((d) => d.side === "bottom")).toEqual({ side: "bottom", distance: 0, from: [300, 300], to: [300, 300] });
  });

  test("pièce en U : meuble dans une branche mesure la distance au mur du creux", () => {
    const result = wallDistances(box(50, 200, 100, 100), uPoints);
    expect(result.find((d) => d.side === "right")).toEqual({ side: "right", distance: 50, from: [150, 250], to: [200, 250] });
  });
});

describe("passages étroits", () => {
  test("seuil par défaut à 80 cm", () => {
    expect(MIN_PASSAGE_CM).toBe(80);
  });

  test("aucun meuble : aucune alerte", () => {
    expect(tightPassages([], rect)).toEqual([]);
  });

  test("seuils contre un mur : 79 cm alerte, 80 cm et 0 cm aucune alerte", () => {
    expect(tightPassages([box(79, 150, 100, 80)], rect)).toEqual([
      { kind: "wall", axis: "x", distance: 79, from: [79, 190], to: [0, 190] },
    ]);
    expect(tightPassages([box(80, 150, 100, 80)], rect)).toEqual([]);
    expect(tightPassages([box(0, 150, 100, 80)], rect)).toEqual([]);
  });

  test("passages entre deux meubles face à face, horizontal et vertical", () => {
    const horizontal = tightPassages([box(100, 150, 100, 100), box(279, 190, 100, 100)], rect);
    expect(horizontal).toEqual([
      { kind: "item", axis: "x", distance: 79, from: [200, 220], to: [279, 220] },
    ]);

    const vertical = tightPassages([box(200, 100, 100, 60), box(240, 210, 100, 60)], rect);
    expect(vertical).toEqual([
      { kind: "item", axis: "z", distance: 50, from: [270, 160], to: [270, 210] },
    ]);
  });

  test("seuils entre deux meubles : 80 cm et contact 0 cm sans alerte", () => {
    expect(tightPassages([box(100, 150, 100, 100), box(280, 150, 100, 100)], rect)).toEqual([]);
    expect(tightPassages([box(100, 150, 100, 100), box(200, 150, 100, 100)], rect)).toEqual([]);
  });

  test("deux meubles en diagonale sans chevauchement strict : aucune alerte entre eux", () => {
    const alerts = tightPassages([box(100, 100, 80, 80), box(220, 180, 80, 80)], rect);
    expect(alerts.filter((a) => a.kind === "item")).toEqual([]);
  });

  test("pièce en U : deux meubles séparés par le creux ne génèrent pas d'alerte entre eux", () => {
    const narrowU: Point[] = [[0, 0], [500, 0], [500, 400], [260, 400], [260, 150], [200, 150], [200, 400], [0, 400]];
    const flush = tightPassages([box(100, 200, 100, 100), box(260, 200, 100, 100)], narrowU);
    expect(flush.filter((a) => a.kind === "item")).toEqual([]);

    const spaced = tightPassages([box(90, 200, 100, 100), box(265, 200, 100, 100)], narrowU);
    expect(spaced.filter((a) => a.kind === "item")).toEqual([]);
    expect(spaced.filter((a) => a.kind === "wall")).toEqual([
      { kind: "wall", axis: "x", distance: 10, from: [190, 250], to: [200, 250] },
      { kind: "wall", axis: "x", distance: 5, from: [265, 250], to: [260, 250] },
    ]);
  });

  test("meuble intermédiaire entre un meuble et un mur : pas de fausse alerte mur à travers lui", () => {
    const alerts = tightPassages([box(0, 150, 40, 100), box(70, 150, 100, 100)], rect);
    expect(alerts).toEqual([
      { kind: "item", axis: "x", distance: 30, from: [40, 200], to: [70, 200] },
    ]);
  });

  test("couloir coupé en partie par un 3e meuble : signalé par les écarts de ce meuble, pas par le couloir entier", () => {
    const alerts = tightPassages([box(0, 150, 40, 100), box(100, 150, 100, 100), box(50, 230, 30, 60)], rect);
    expect(alerts.some((a) => a.from[0] === 40 && a.to[0] === 100)).toBe(false);
    expect(alerts).toContainEqual({ kind: "item", axis: "x", distance: 10, from: [40, 240], to: [50, 240] });
    expect(alerts).toContainEqual({ kind: "item", axis: "x", distance: 20, from: [80, 240], to: [100, 240] });
  });
});
