import { describe, expect, it } from "vitest";
import { buildRoom } from "../src/core/room-editor";
import example from "../src/example.json";

const shape = { shape: "rectangle" as const, width: 400, depth: 300, notchWidth: 0, notchDepth: 0 };

describe("buildRoom", () => {
  it("builds a clockwise rectangle from the origin and keeps the name", () => {
    expect(buildRoom("Chambre", shape)).toEqual({ name: "Chambre", points: [[0, 0], [400, 0], [400, 300], [0, 300]] });
  });

  it("builds an L with the notch at the bottom-right corner", () => {
    const room = buildRoom("Salon", { shape: "L", width: 620, depth: 520, notchWidth: 320, notchDepth: 173 });
    expect(room.points).toEqual(example.room.points);
  });

  it("ignores notch fields for a rectangle", () => {
    expect(buildRoom("A", { ...shape, notchWidth: -3, notchDepth: 1.5 }).points).toHaveLength(4);
  });

  it.each([
    [{ width: 0 }, "largeur invalide (0)"],
    [{ depth: -5 }, "profondeur invalide (-5)"],
    [{ width: 12.5 }, "largeur invalide (12.5)"],
    [{ width: Number.NaN }, "largeur invalide (NaN)"],
  ])("refuses invalid sizes %o", (change, message) => {
    expect(() => buildRoom("A", { ...shape, ...change })).toThrow(`Pièce refusée : ${message}`);
  });

  it.each([
    [{ notchWidth: 0 }, "largeur de l'encoche invalide (0)"],
    [{ notchDepth: 2.5 }, "profondeur de l'encoche invalide (2.5)"],
    [{ notchWidth: 400 }, "moins large que la pièce"],
    [{ notchDepth: 301 }, "moins profonde que la pièce"],
  ])("refuses invalid notches %o", (change, message) => {
    expect(() => buildRoom("A", { ...shape, shape: "L", notchWidth: 100, notchDepth: 100, ...change })).toThrow(message);
  });
});
