import * as THREE from "three";

export type MaterialKind = "wood" | "fabric" | "metal" | "parquet" | "plaster";

export type MaterialSettings = {
  roughness: number;
  metalness: number;
  envMapIntensity: number;
};

const SETTINGS: Record<MaterialKind, MaterialSettings> = {
  wood: { roughness: 0.68, metalness: 0.02, envMapIntensity: 0.55 },
  fabric: { roughness: 0.94, metalness: 0, envMapIntensity: 0.35 },
  metal: { roughness: 0.3, metalness: 0.8, envMapIntensity: 1.0 },
  parquet: { roughness: 0.58, metalness: 0.02, envMapIntensity: 0.6 },
  plaster: { roughness: 0.92, metalness: 0, envMapIntensity: 0.35 },
};

const WHITE = new THREE.Color("#ffffff");
const BLACK = new THREE.Color("#000000");
const textureCache = new Map<string, THREE.CanvasTexture>();

export function materialSettings(kind: MaterialKind): MaterialSettings {
  return { ...SETTINGS[kind] };
}

export function shadeHex(hex: string, factor: number): string {
  const color = new THREE.Color(hex);
  if (factor > 0) color.lerp(WHITE, factor);
  else if (factor < 0) color.lerp(BLACK, -factor);
  return `#${color.getHexString()}`;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const value = Number.parseInt(clean, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function hash2(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileNoise(u: number, v: number, periodX: number, periodY: number, seed: number): number {
  const fx = u * periodX;
  const fy = v * periodY;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const wx0 = ((x0 % periodX) + periodX) % periodX;
  const wy0 = ((y0 % periodY) + periodY) % periodY;
  const x1 = (wx0 + 1) % periodX;
  const y1 = (wy0 + 1) % periodY;
  const a = hash2(wx0, wy0, seed);
  const b = hash2(x1, wy0, seed);
  const c = hash2(wx0, y1, seed);
  const d = hash2(x1, y1, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

export function generateTexturePixels(kind: MaterialKind, hex: string, size = 256, grain = 1): Uint8ClampedArray {
  const [br, bg, bb] = parseHex(hex);
  const seed = (br * 73 + bg * 151 + bb * 283) | 0;
  const out = new Uint8ClampedArray(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let delta = 0;
      let warm = 0;

      if (kind === "wood") {
        const warp = tileNoise(u, v, 3, 2, seed) * 0.35 + tileNoise(u, v, 6, 3, seed + 7) * 0.12;
        const broad = Math.sin((u * 5 + warp * 2.5) * Math.PI * 2) * 0.5 + 0.5;
        const streak = tileNoise(u, v, 28, 3, seed + 13) - 0.5;
        const fiber = tileNoise(u, v, 64, 8, seed + 19) - 0.5;
        delta = ((broad - 0.5) * 0.065 + streak * 0.1 + fiber * 0.055) * grain;
        warm = delta * 0.06;
      } else if (kind === "fabric") {
        const wx = Math.sin(u * 48 * Math.PI * 2);
        const wy = Math.sin(v * 48 * Math.PI * 2);
        const weave = wx * wy * 0.05;
        const slub = (tileNoise(u, v, 16, 16, seed) - 0.5) * 0.07 + (tileNoise(u, v, 64, 64, seed + 5) - 0.5) * 0.04;
        delta = weave + slub;
      } else if (kind === "parquet") {
        const rows = 6;
        const row = Math.floor(v * rows);
        const vLocal = v * rows - row;
        const offset = ((row * 37) % 100) / 100;
        const uShifted = (u + offset) % 1;
        const plankShift = (hash2(row, 1, seed) - 0.5) * 0.13;
        const warp = tileNoise(uShifted, vLocal, 3, 4, seed + row) * 1.6;
        const grain = Math.sin((vLocal * 4 + warp) * Math.PI * 2) * 0.045 + (tileNoise(uShifted, vLocal, 6, 32, seed + row + 13) - 0.5) * 0.06;
        const seam = vLocal < 0.018 || vLocal > 0.982 || uShifted < 0.005 || uShifted > 0.995 ? -0.17 : 0;
        delta = plankShift + grain + seam;
        warm = plankShift * 0.08;
      } else if (kind === "plaster") {
        const cloud = (tileNoise(u, v, 6, 6, seed) - 0.5) * 0.05;
        const mid = (tileNoise(u, v, 18, 18, seed + 11) - 0.5) * 0.035;
        const fine = (tileNoise(u, v, 64, 64, seed + 23) - 0.5) * 0.025;
        delta = cloud + mid + fine;
      }

      const idx = (y * size + x) * 4;
      out[idx] = clampByte(br * (1 + delta + warm));
      out[idx + 1] = clampByte(bg * (1 + delta));
      out[idx + 2] = clampByte(bb * (1 + delta - warm));
      out[idx + 3] = 255;
    }
  }
  return out;
}

export function getProceduralTexture(kind: MaterialKind, hex: string, repeatX = 1, repeatY = 1, grain = 1): THREE.CanvasTexture | undefined {
  if (kind === "metal" || typeof document === "undefined") return undefined;
  const key = `${kind}:${hex}:${repeatX}:${repeatY}:${grain}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = kind === "parquet" ? 512 : 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  const pixels = generateTexturePixels(kind, hex, size, grain);
  const imageData = ctx.createImageData(size, size);
  imageData.data.set(pixels);
  ctx.putImageData(imageData, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  texture.repeat.set(repeatX, repeatY);
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

// Relief tiré de la texture de couleur : les zones sombres (joints, fibres, trame) deviennent des creux.
const BUMP_SCALE: Record<MaterialKind, number> = { wood: 0.6, fabric: 1.6, metal: 0, parquet: 1.4, plaster: 1.2 };

const FINISH: Record<MaterialKind, THREE.MeshPhysicalMaterialParameters> = {
  wood: { clearcoat: 0.3, clearcoatRoughness: 0.4 },
  fabric: { sheen: 1, sheenRoughness: 0.55 },
  metal: { clearcoat: 0.5, clearcoatRoughness: 0.15 },
  parquet: { clearcoat: 0.45, clearcoatRoughness: 0.28 },
  plaster: {},
};

export function createMaterial(kind: MaterialKind, hex: string, shadeFactor = 0, repeatX = 1, repeatY = 1): THREE.MeshPhysicalMaterial {
  const tinted = shadeHex(hex, shadeFactor);
  // Meuble blanc ou crème : stratifié ou laque, le veinage se devine à peine, y compris sur ses teintes plus sombres.
  const [r, g, b] = parseHex(hex);
  const grain = 0.299 * r + 0.587 * g + 0.114 * b > 215 ? 0.2 : 1;
  const map = getProceduralTexture(kind, tinted, repeatX, repeatY, grain);
  return new THREE.MeshPhysicalMaterial({
    color: map ? "#ffffff" : tinted,
    ...(map ? { map, bumpMap: map, bumpScale: BUMP_SCALE[kind] } : {}),
    ...(kind === "fabric" ? { sheenColor: shadeHex(tinted, 0.45) } : {}),
    ...FINISH[kind],
    ...materialSettings(kind),
  });
}
