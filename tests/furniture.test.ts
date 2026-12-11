import * as THREE from "three";
import { describe, expect, test } from "vitest";
import catalog from "../src/catalog.json";
import { buildFurniture } from "../src/furniture";

const ROTATIONS = [0, 90, 180, 270] as const;
const EPS = 1e-6;

function meshesOf(group: THREE.Group): THREE.Mesh[] {
  const result: THREE.Mesh[] = [];
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) result.push(child);
  });
  return result;
}

describe("buildFurniture", () => {
  for (const item of catalog) {
    for (const rotation of ROTATIONS) {
      test(`${item.id} à rotation ${rotation} tient dans l'emprise et la hauteur`, () => {
        const group = buildFurniture(item, rotation);
        group.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(group);
        const turned = rotation % 180 !== 0;
        const halfW = (turned ? item.depth : item.width) / 2;
        const halfD = (turned ? item.width : item.depth) / 2;

        expect(box.min.x).toBeGreaterThanOrEqual(-halfW - EPS);
        expect(box.max.x).toBeLessThanOrEqual(halfW + EPS);
        expect(box.min.z).toBeGreaterThanOrEqual(-halfD - EPS);
        expect(box.max.z).toBeLessThanOrEqual(halfD + EPS);
        expect(box.min.y).toBeGreaterThanOrEqual(-EPS);
        expect(box.max.y).toBeLessThanOrEqual(item.height + EPS);

        expect(Math.abs(box.min.x + halfW)).toBeLessThanOrEqual(EPS);
        expect(Math.abs(box.max.x - halfW)).toBeLessThanOrEqual(EPS);
        expect(Math.abs(box.min.z + halfD)).toBeLessThanOrEqual(EPS);
        expect(Math.abs(box.max.z - halfD)).toBeLessThanOrEqual(EPS);
        expect(Math.abs(box.min.y)).toBeLessThanOrEqual(EPS);
        expect(Math.abs(box.max.y - item.height)).toBeLessThanOrEqual(EPS);
      });
    }

    test(`${item.id} est composé de plusieurs volumes`, () => {
      expect(meshesOf(buildFurniture(item, 0)).length).toBeGreaterThan(1);
    });
  }

  test("id inconnu : boîte pleine aux dimensions exactes", () => {
    const unknown = { id: "inconnu", width: 80, depth: 50, height: 60, color: "#888888" };
    const group = buildFurniture(unknown, 90);
    group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(group);

    expect(meshesOf(group)).toHaveLength(1);
    expect(Math.abs(box.min.x + 25)).toBeLessThanOrEqual(EPS);
    expect(Math.abs(box.max.x - 25)).toBeLessThanOrEqual(EPS);
    expect(Math.abs(box.min.z + 40)).toBeLessThanOrEqual(EPS);
    expect(Math.abs(box.max.z - 40)).toBeLessThanOrEqual(EPS);
    expect(Math.abs(box.min.y)).toBeLessThanOrEqual(EPS);
    expect(Math.abs(box.max.y - 60)).toBeLessThanOrEqual(EPS);
  });

  test("rotation horaire vue du dessus : la tête de lit passe de z min à x max à 90", () => {
    const bed = catalog.find((item) => item.id === "lit-double")!;
    const headboardCenter = (rotation: (typeof ROTATIONS)[number]) => {
      const group = buildFurniture(bed, rotation);
      group.updateMatrixWorld(true);
      const highest = meshesOf(group).find((mesh) => {
        const box = new THREE.Box3().setFromObject(mesh);
        return Math.abs(box.max.y - bed.height) <= EPS;
      })!;
      return new THREE.Box3().setFromObject(highest).getCenter(new THREE.Vector3());
    };

    expect(headboardCenter(0).z).toBeLessThan(0);
    expect(headboardCenter(90).x).toBeGreaterThan(0);
    expect(headboardCenter(180).z).toBeGreaterThan(0);
    expect(headboardCenter(270).x).toBeLessThan(0);
  });
});
