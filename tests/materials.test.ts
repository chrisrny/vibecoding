import { describe, expect, test } from "vitest";
import { generateTexturePixels, materialSettings, type MaterialKind } from "../src/materials";

function averageRgb(pixels: Uint8ClampedArray): [number, number, number] {
  let [r, g, b] = [0, 0, 0];
  const count = pixels.length / 4;
  for (let i = 0; i < pixels.length; i += 4) {
    r += pixels[i];
    g += pixels[i + 1];
    b += pixels[i + 2];
  }
  return [r / count, g / count, b / count];
}

function luminanceRange(pixels: Uint8ClampedArray): number {
  let min = 255;
  let max = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const lum = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
    if (lum < min) min = lum;
    if (lum > max) max = lum;
  }
  return max - min;
}

describe("materialSettings", () => {
  test("bois mat, tissu très rugueux, métal brillant et métallique", () => {
    const wood = materialSettings("wood");
    const fabric = materialSettings("fabric");
    const metal = materialSettings("metal");
    const parquet = materialSettings("parquet");
    const plaster = materialSettings("plaster");

    expect(fabric.roughness).toBeGreaterThanOrEqual(0.85);
    expect(fabric.metalness).toBe(0);

    expect(wood.roughness).toBeGreaterThanOrEqual(0.5);
    expect(wood.roughness).toBeLessThanOrEqual(0.85);
    expect(wood.metalness).toBeLessThanOrEqual(0.1);

    expect(metal.roughness).toBeLessThanOrEqual(0.45);
    expect(metal.metalness).toBeGreaterThanOrEqual(0.6);

    expect(parquet.roughness).toBeGreaterThan(0.4);
    expect(parquet.metalness).toBeLessThanOrEqual(0.1);
    expect(plaster.roughness).toBeGreaterThanOrEqual(0.85);
    expect(plaster.metalness).toBe(0);
  });
});

describe("generateTexturePixels", () => {
  const kinds: MaterialKind[] = ["wood", "fabric", "parquet", "plaster"];

  for (const kind of kinds) {
    test(`${kind} est déterministe, opaque et non uniforme`, () => {
      const size = 64;
      const a = generateTexturePixels(kind, "#8C6A4F", size);
      const b = generateTexturePixels(kind, "#8C6A4F", size);

      expect(a).toBeInstanceOf(Uint8ClampedArray);
      expect(a).toHaveLength(size * size * 4);
      expect(a).toEqual(b);
      expect(luminanceRange(a)).toBeGreaterThan(4);
      for (let i = 3; i < a.length; i += 4) expect(a[i]).toBe(255);
    });
  }

  test("un veinage atténué reste visible mais bien plus discret", () => {
    const soft = luminanceRange(generateTexturePixels("wood", "#B5B5B0", 64, 0.2));
    const full = luminanceRange(generateTexturePixels("wood", "#B5B5B0", 64));

    expect(soft).toBeGreaterThan(0);
    expect(soft).toBeLessThan(full * 0.5);
  });

  test("la teinte moyenne dérive de la couleur demandée", () => {
    const [rBlue, , bBlue] = averageRgb(generateTexturePixels("fabric", "#3060c0", 64));
    const [rWarm, , bWarm] = averageRgb(generateTexturePixels("wood", "#c06030", 64));

    expect(bBlue).toBeGreaterThan(rBlue + 40);
    expect(rWarm).toBeGreaterThan(bWarm + 40);
  });
});
