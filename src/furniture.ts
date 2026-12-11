import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Placed } from "./core/placement";
import { createMaterial } from "./materials";

export type FurnitureSpec = {
  id: string;
  width: number;
  depth: number;
  height: number;
  color: string;
};

const WOOD_TILE = 80;
const FABRIC_TILE = 32;
const ACCENT = "#c8a15a";
const BOOK_COLORS = ["#7b2d26", "#2f4858", "#c9a66b", "#4a6b52", "#8a8d91", "#d8cfc0", "#5b3a5e", "#b5562f"];

// Aléatoire déterministe : le même meuble a toujours les mêmes livres.
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function scaleUVs(geometry: THREE.BufferGeometry, tileCm: number) {
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    if (ay >= ax && ay >= az) uv.setXY(i, z / tileCm, x / tileCm);
    else if (az >= ax) uv.setXY(i, x / tileCm, y / tileCm);
    else uv.setXY(i, z / tileCm, y / tileCm);
  }
  uv.needsUpdate = true;
}

function boxGeo(sx: number, sy: number, sz: number, tileCm = WOOD_TILE): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(sx, sy, sz);
  scaleUVs(geo, tileCm);
  return geo;
}

function roundedGeo(sx: number, sy: number, sz: number, radius: number, tileCm = WOOD_TILE, segments = 2): THREE.BufferGeometry {
  const r = Math.min(radius, sx / 2 - 0.05, sy / 2 - 0.05, sz / 2 - 0.05);
  const geo = new RoundedBoxGeometry(sx, sy, sz, segments, Math.max(0.2, r));
  scaleUVs(geo, tileCm);
  return geo;
}

function cushionGeo(sx: number, sy: number, sz: number, radius: number, dome: number): THREE.BufferGeometry {
  const r = Math.min(radius, sx / 2 - 0.05, sy / 2 - 0.05, sz / 2 - 0.05);
  const geo = new RoundedBoxGeometry(sx, sy, sz, 3, Math.max(0.2, r));
  const pos = geo.attributes.position;
  const [hx, hy, hz] = [sx / 2, sy / 2, sz / 2];
  for (let i = 0; i < pos.count; i++) {
    const vy = pos.getY(i);
    if (vy <= 0) continue;
    const nx = Math.min(1, Math.abs(pos.getX(i)) / hx);
    const nz = Math.min(1, Math.abs(pos.getZ(i)) / hz);
    const edge = 1 - (1 - nx * nx) * (1 - nz * nz);
    pos.setY(i, vy - dome * edge * (vy / hy));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  scaleUVs(geo, FABRIC_TILE);
  return geo;
}

function place(
  group: THREE.Group,
  geometry: THREE.BufferGeometry,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  material: THREE.MeshStandardMaterial,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

// Coussin debout, face bombée vers l'avant, incliné vers le dossier.
function addThrowPillow(group: THREE.Group, size: number, xCenter: number, y0: number, zCenter: number, material: THREE.MeshStandardMaterial) {
  const geometry = cushionGeo(size, 12, size, 4, 3).rotateX(Math.PI / 2);
  const mesh = place(group, geometry, xCenter - size / 2, xCenter + size / 2, y0, y0 + size + 3, zCenter - 6, zCenter + 6, material);
  mesh.rotation.x = -0.25;
}

function bookMaterials() {
  return BOOK_COLORS.map((color) => createMaterial("fabric", color, 0));
}

// Rangée de livres debout de x0 à x1, posée en y0, hauteur au plus maxH, dos alignés sur zFront.
function addBookRow(group: THREE.Group, x0: number, x1: number, y0: number, maxH: number, zFront: number, maxDepth: number, random: () => number, materials: THREE.MeshStandardMaterial[]) {
  let x = x0 + 1 + random() * 4;
  while (true) {
    const thickness = 1.8 + random() * 3.2;
    if (x + thickness > x1 - 1) break;
    const height = maxH * (0.7 + random() * 0.3);
    const depth = maxDepth * (0.75 + random() * 0.25);
    const material = materials[Math.floor(random() * materials.length)];
    place(group, roundedGeo(thickness, height, depth, 0.35, FABRIC_TILE, 1), x, x + thickness, y0, y0 + height, zFront - depth, zFront, material);
    x += thickness + (random() < 0.12 ? 3 + random() * 6 : 0.15);
  }
}

// Pile de livres couchés, centrée en xCenter.
function addBookStack(group: THREE.Group, xCenter: number, y0: number, count: number, zCenter: number, random: () => number, materials: THREE.MeshStandardMaterial[]) {
  let y = y0;
  for (let i = 0; i < count; i++) {
    const [w, d, t] = [20 + random() * 6, 14 + random() * 4, 2 + random() * 1.5];
    const dx = (random() - 0.5) * 2;
    place(group, roundedGeo(w, t, d, 0.35, FABRIC_TILE, 1), xCenter - w / 2 + dx, xCenter + w / 2 + dx, y, y + t, zCenter - d / 2, zCenter + d / 2, materials[Math.floor(random() * materials.length)]);
    y += t;
  }
}

function addBox(
  group: THREE.Group,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  material: THREE.MeshStandardMaterial,
  tileCm = WOOD_TILE,
) {
  place(group, boxGeo(x1 - x0, y1 - y0, z1 - z0, tileCm), x0, x1, y0, y1, z0, z1, material);
}

function addRounded(
  group: THREE.Group,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  material: THREE.MeshStandardMaterial,
  radius: number,
  tileCm = WOOD_TILE,
) {
  place(group, roundedGeo(x1 - x0, y1 - y0, z1 - z0, radius, tileCm), x0, x1, y0, y1, z0, z1, material);
}

function addLegs(
  group: THREE.Group,
  hw: number,
  hd: number,
  inset: number,
  size: number,
  height: number,
  material: THREE.MeshStandardMaterial,
  frontInset = inset,
) {
  const geo = boxGeo(size, height, size, WOOD_TILE);
  for (const sx of [-1, 1]) {
    const x0 = sx < 0 ? -hw + inset : hw - inset - size;
    const zBack = -hd + inset;
    const zFront = hd - frontInset - size;
    place(group, geo, x0, x0 + size, 0, height, zBack, zBack + size, material);
    place(group, geo, x0, x0 + size, 0, height, zFront, zFront + size, material);
  }
}

function buildBed(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const frame = createMaterial("wood", color, 0);
  const dark = createMaterial("wood", color, -0.32);
  const mattress = createMaterial("fabric", color, 0.8);
  const duvet = createMaterial("fabric", color, 0.28);
  const pillow = createMaterial("fabric", color, 0.9);
  const headD = 8;
  const footH = 8;
  const frameTop = 20;
  const mattressTop = 31;

  addRounded(group, -hw, hw, 0, h, -hd, -hd + headD, frame, 1.2);
  const footGeo = boxGeo(8, footH, 8, WOOD_TILE);
  place(group, footGeo, -hw + 2, -hw + 10, 0, footH, hd - 10, hd - 2, dark);
  place(group, footGeo, hw - 10, hw - 2, 0, footH, hd - 10, hd - 2, dark);
  addRounded(group, -hw, hw, footH, frameTop, -hd + headD, hd, frame, 0.8);
  addRounded(group, -hw + 4, hw - 4, frameTop, mattressTop, -hd + headD + 2, hd - 4, mattress, 2.8, FABRIC_TILE);
  addRounded(group, -hw + 3.5, hw - 3.5, mattressTop, mattressTop + 2.5, -hd + headD + 54, hd - 3.5, duvet, 1.4, FABRIC_TILE);

  const throwMat = createMaterial("fabric", ACCENT, -0.1);
  addRounded(group, -hw + 2, hw - 2, mattressTop + 1, mattressTop + 4, hd - 48, hd - 2, throwMat, 1.4, FABRIC_TILE);

  const [pz0, pz1] = [-hd + headD + 6, -hd + headD + 38];
  if (w < 120) {
    place(group, cushionGeo(w - 24, 6.5, 32, 2.4, 1.8), -hw + 12, hw - 12, mattressTop, mattressTop + 6.5, pz0, pz1, pillow);
    return;
  }
  const pillowGeo = cushionGeo(hw - 12, 6.5, 32, 2.4, 1.8);
  place(group, pillowGeo, -hw + 8, -4, mattressTop, mattressTop + 6.5, pz0, pz1, pillow);
  place(group, pillowGeo, 4, hw - 8, mattressTop, mattressTop + 6.5, pz0, pz1, pillow);
}

function buildWardrobe(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const body = createMaterial("wood", color, -0.16);
  const door = createMaterial("wood", color, 0.06);
  const plinth = createMaterial("wood", color, -0.38);
  const panel = createMaterial("wood", color, 0.12);
  const handle = createMaterial("metal", color, -0.5);
  const plinthH = 8;
  const crownH = 5;
  const doorD = 2.5;
  const panelD = 0.8;
  const handleD = 2.5;
  const frontZ = hd - handleD - doorD;
  const gap = 1.6;
  const top = h - crownH;

  addBox(group, -hw, hw, 0, plinthH, -hd, frontZ - 2, plinth);
  addBox(group, -hw, hw, plinthH, top, -hd, frontZ, body);
  addRounded(group, -hw, hw, top, h, -hd, hd - handleD + panelD, plinth, 1.2);

  const doorW = hw - gap * 1.5;
  const doorH = top - plinthH - 2 * gap;
  const doorGeo = roundedGeo(doorW, doorH, doorD, 0.7);
  const panelGeo = roundedGeo(doorW - 16, doorH - 20, panelD, 0.4);
  for (const [x0, x1] of [[-hw + gap, -gap / 2], [gap / 2, hw - gap]]) {
    place(group, doorGeo, x0, x1, plinthH + gap, top - gap, frontZ, hd - handleD, door);
    place(group, panelGeo, x0 + 8, x1 - 8, plinthH + gap + 10, top - gap - 10, hd - handleD, hd - handleD + panelD, panel);
  }

  const handleH = h * 0.11;
  const handleGeo = roundedGeo(2.2, handleH, handleD, 0.5);
  place(group, handleGeo, -7, -4.8, h * 0.45, h * 0.45 + handleH, hd - handleD, hd, handle);
  place(group, handleGeo, 4.8, 7, h * 0.45, h * 0.45 + handleH, hd - handleD, hd, handle);
}

function buildSeat(group: THREE.Group, w: number, d: number, h: number, color: string, cushions: number) {
  const [hw, hd] = [w / 2, d / 2];
  const main = createMaterial("fabric", color, 0);
  const base = createMaterial("fabric", color, -0.18);
  const seatMat = createMaterial("fabric", color, 0.14);
  const backMat = createMaterial("fabric", color, 0.08);
  const leg = createMaterial("wood", color, -0.48);
  const legH = cushions > 1 ? 10 : 12;
  const baseTop = legH + 14;
  const seatTop = baseTop + 18;
  const armTop = baseTop + 36;
  const armW = cushions > 1 ? 18 : 12;
  const backD = 18;
  const backCushionD = 10;

  addLegs(group, hw, hd, 3, cushions > 1 ? 7 : 6, legH, leg);
  addRounded(group, -hw, hw, legH, baseTop, -hd, hd, base, 1.5, FABRIC_TILE);
  addRounded(group, -hw, hw, baseTop, h, -hd, -hd + backD, main, 2.5, FABRIC_TILE);

  const armGeo = roundedGeo(armW, armTop - baseTop, d - backD, 2.4, FABRIC_TILE);
  place(group, armGeo, -hw, -hw + armW, baseTop, armTop, -hd + backD, hd, main);
  place(group, armGeo, hw - armW, hw, baseTop, armTop, -hd + backD, hd, main);

  const gap = cushions > 1 ? 2 : 1.5;
  const innerW = w - 2 * armW;
  const cushionW = (innerW - (cushions + 1) * gap) / cushions;
  const seatGeo = cushionGeo(cushionW, seatTop - baseTop, d - backD, 3, 1.8);
  const backGeo = cushionGeo(cushionW, h - 8 - seatTop, backCushionD, 2.6, 1.2);
  for (let i = 0; i < cushions; i++) {
    const x0 = -hw + armW + gap + i * (cushionW + gap);
    const x1 = x0 + cushionW;
    place(group, seatGeo, x0, x1, baseTop, seatTop, -hd + backD, hd, seatMat);
    place(group, backGeo, x0, x1, seatTop, h - 8, -hd + backD, -hd + backD + backCushionD, backMat);
  }

  // Dossier bas : pas la place pour un coussin déco.
  if (h - seatTop < 40) return;
  const accent = createMaterial("fabric", ACCENT, 0);
  const pillow = cushions > 1 ? 36 : 32;
  const pillowZ = -hd + backD + backCushionD + 7;
  if (cushions > 1) {
    addThrowPillow(group, pillow, -hw + armW + gap + pillow / 2 + 4, seatTop, pillowZ, accent);
    addThrowPillow(group, pillow, hw - armW - gap - pillow / 2 - 4, seatTop, pillowZ, accent);
  } else {
    addThrowPillow(group, pillow, 0, seatTop, pillowZ, accent);
  }
}

function buildDesk(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const top = createMaterial("wood", color, 0.08);
  const frame = createMaterial("wood", color, -0.2);
  const groove = createMaterial("wood", color, -0.36);
  const drawer = createMaterial("wood", color, 0.02);
  const handle = createMaterial("metal", color, -0.5);
  const topT = 4.5;
  const legS = 5;
  const inset = 2;

  addLegs(group, hw, hd, inset, legS, h - topT, frame);
  addBox(group, -hw + inset + legS, hw - inset - legS, h - topT - 20, h - topT, -hd + inset + 1, -hd + inset + 3.5, frame);
  const railGeo = boxGeo(legS - 2, 8, d - 2 * (inset + legS), WOOD_TILE);
  place(group, railGeo, -hw + inset + 1, -hw + inset + legS - 1, h - topT - 8, h - topT, -hd + inset + legS, hd - inset - legS, frame);
  place(group, railGeo, hw - inset - legS + 1, hw - inset - 1, h - topT - 8, h - topT, -hd + inset + legS, hd - inset - legS, frame);
  addBox(group, -hw + inset + legS, hw - inset - legS, 12, 15, -hd + inset + 1, -hd + inset + 4, frame);
  addBox(group, hw - 42, hw - inset - legS, h - topT - 16, h - topT, -hd + inset + 3.5, hd - inset - 2, groove);
  addRounded(group, hw - 40.5, hw - inset - legS - 1.5, h - topT - 14.5, h - topT - 1.5, hd - inset - 2, hd - inset, drawer, 0.6);
  addRounded(group, hw - 28.5, hw - 20.5, h - topT - 9, h - topT - 7, hd - inset, hd, handle, 0.4);
  addRounded(group, -hw, hw, h - topT, h, -hd, hd, top, 1.2);
}

function buildChair(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const frame = createMaterial("wood", color, -0.22);
  const seat = createMaterial("wood", color, 0.08);
  const slat = createMaterial("wood", color, 0.02);
  const legS = 4;
  const seatH = 45;
  const seatT = 4;

  const backLegGeo = boxGeo(legS, h, legS, WOOD_TILE);
  const frontLegGeo = boxGeo(legS, seatH - seatT, legS, WOOD_TILE);
  place(group, backLegGeo, -hw, -hw + legS, 0, h, -hd, -hd + legS, frame);
  place(group, backLegGeo, hw - legS, hw, 0, h, -hd, -hd + legS, frame);
  place(group, frontLegGeo, -hw, -hw + legS, 0, seatH - seatT, hd - legS, hd, frame);
  place(group, frontLegGeo, hw - legS, hw, 0, seatH - seatT, hd - legS, hd, frame);

  addRounded(group, -hw, hw, seatH - seatT, seatH, -hd + legS, hd, seat, 1.2);
  addBox(group, -hw + legS, hw - legS, seatH - seatT, seatH, -hd, -hd + legS, seat);

  const stretcherGeo = boxGeo(2, 2.5, d - 2 * legS, WOOD_TILE);
  place(group, stretcherGeo, -hw + 1, -hw + 3, 14, 16.5, -hd + legS, hd - legS, frame);
  place(group, stretcherGeo, hw - 3, hw - 1, 14, 16.5, -hd + legS, hd - legS, frame);
  addBox(group, -hw + legS, hw - legS, 22, 24.5, hd - legS + 1, hd - 1, frame);

  const pad = createMaterial("fabric", ACCENT, 0.15);
  place(group, cushionGeo(w - 2 * legS - 2, 4, d - legS - 6, 1.6, 0.8), -hw + legS + 1, hw - legS - 1, seatH, seatH + 4, -hd + legS + 3, hd - 3, pad);

  const slatGeo = roundedGeo(w - 2 * legS, 11, legS - 1, 0.6);
  place(group, slatGeo, -hw + legS, hw - legS, h - 13, h - 2, -hd + 0.5, -hd + legS - 0.5, slat);
  place(group, slatGeo, -hw + legS, hw - legS, h - 30, h - 19, -hd + 0.5, -hd + legS - 0.5, slat);
}

function buildCoffeeTable(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const top = createMaterial("wood", color, 0.08);
  const leg = createMaterial("wood", color, -0.25);
  const shelf = createMaterial("wood", color, -0.06);
  const topT = 4;
  const legS = 5;
  const inset = 3;

  addLegs(group, hw, hd, inset, legS, h - topT, leg);
  addRounded(group, -hw + inset + legS, hw - inset - legS, 11, 13.5, -hd + inset, hd - inset, shelf, 0.7);
  addBookStack(group, -hw * 0.45, 13.5, 3, 0, seeded(w * 7 + d), bookMaterials());
  addRounded(group, -hw, hw, h - topT, h, -hd, hd, top, 1.4);
}

function buildShelf(group: THREE.Group, w: number, d: number, h: number, color: string, columns = 1) {
  const [hw, hd] = [w / 2, d / 2];
  const side = createMaterial("wood", color, -0.08);
  const shelf = createMaterial("wood", color, 0.08);
  const back = createMaterial("wood", color, -0.24);
  const sideT = 3;
  const backT = 1.5;
  const shelfT = 2.5;
  const count = columns > 1 ? 5 : 6;

  const sideGeo = boxGeo(sideT, h, d, WOOD_TILE);
  place(group, sideGeo, -hw, -hw + sideT, 0, h, -hd, hd, side);
  place(group, sideGeo, hw - sideT, hw, 0, h, -hd, hd, side);
  addBox(group, -hw + sideT, hw - sideT, 0, h, -hd, -hd + backT, back);

  const shelfGeo = roundedGeo(w - 2 * sideT, shelfT, d - backT, 0.5);
  const random = seeded(w * 31 + h);
  const books = bookMaterials();
  const step = (h - shelfT) / (count - 1);
  for (let i = 0; i < count; i++) {
    const y0 = i * step;
    place(group, shelfGeo, -hw + sideT, hw - sideT, y0, y0 + shelfT, -hd + backT, hd, shelf);
    if (i === count - 1) continue;
    const [x0, x1, top, depth] = [-hw + sideT, hw - sideT, y0 + shelfT, d - backT - 3];
    if (columns > 1) {
      const cell = (x1 - x0 - (columns - 1) * sideT) / columns;
      for (let c = 0; c < columns; c++) {
        const cx0 = x0 + c * (cell + sideT);
        if (c > 0) place(group, boxGeo(sideT, step - shelfT, d - backT), cx0 - sideT, cx0, top, top + step - shelfT, -hd + backT, hd, side);
        if ((i + c) % 2 === 0) addBookRow(group, cx0, cx0 + cell * 0.8, top, step - shelfT - 4, hd - 2, depth, random, books);
        else if (i % 3 === 0) addBookStack(group, cx0 + cell / 2, top, 3, -hd + backT + depth / 2 + 1, random, books);
      }
      continue;
    }
    if (i === 2) {
      addBookStack(group, x0 + (x1 - x0) * 0.3, top, 4, -hd + backT + depth / 2 + 1, random, books);
      addBookRow(group, x0 + (x1 - x0) * 0.6, x1, top, step - shelfT - 4, hd - 2, depth, random, books);
    } else {
      addBookRow(group, x0, i % 2 ? x1 - (x1 - x0) * 0.25 : x1, top, step - shelfT - 4, hd - 2, depth, random, books);
    }
  }
}

function buildDresser(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const top = createMaterial("wood", color, 0.1);
  const body = createMaterial("wood", color, -0.24);
  const drawer = createMaterial("wood", color, 0.05);
  const leg = createMaterial("wood", color, -0.38);
  const handle = createMaterial("metal", color, -0.5);
  const legH = 6;
  const topT = 3;
  const drawerD = 2.2;
  const handleD = 2.5;
  const frontZ = hd - handleD - drawerD;
  const gap = 2;
  const count = 3;
  const drawerH = (h - topT - legH - (count + 1) * gap) / count;

  const reveal = 1.2;

  addLegs(group, hw, hd, 2, 5, legH, leg, handleD + drawerD + 2);
  addBox(group, -hw, hw, legH, h - topT - reveal, -hd, frontZ, body);
  addBox(group, -hw + 1.5, hw - 1.5, h - topT - reveal, h - topT, -hd + 1.5, frontZ - 1.5, leg);

  const drawerGeo = roundedGeo(w - 2 * gap, drawerH, drawerD, 0.7);
  const handleGeo = roundedGeo(8, 2.2, handleD, 0.45);
  const hx = hw * 0.42;
  for (let i = 0; i < count; i++) {
    const y0 = legH + gap + i * (drawerH + gap);
    const y1 = y0 + drawerH;
    const ym = (y0 + y1) / 2;
    place(group, drawerGeo, -hw + gap, hw - gap, y0, y1, frontZ, hd - handleD, drawer);
    place(group, handleGeo, -hx - 4, -hx + 4, ym - 1.1, ym + 1.1, hd - handleD, hd, handle);
    place(group, handleGeo, hx - 4, hx + 4, ym - 1.1, ym + 1.1, hd - handleD, hd, handle);
  }
  addRounded(group, -hw, hw, h - topT, h, -hd, hd - handleD, top, 1.0);
}

function buildNightstand(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const top = createMaterial("wood", color, 0.1);
  const body = createMaterial("wood", color, -0.2);
  const drawer = createMaterial("wood", color, 0.06);
  const dark = createMaterial("wood", color, -0.38);
  const handle = createMaterial("metal", color, -0.5);
  const legH = 14;
  const topT = 2.5;
  const shelfT = 2.5;
  const wallT = 2.5;
  const cubbyTop = 30;
  const drawerD = 2.2;
  const handleD = 2.5;
  const frontZ = hd - handleD - drawerD;
  const ym = (cubbyTop + h - topT) / 2;

  addLegs(group, hw, hd, 1.5, 4, legH, dark, handleD + 1.5);
  addBox(group, -hw, hw, legH, legH + shelfT, -hd, hd - handleD, body);
  const wallGeo = boxGeo(wallT, cubbyTop - (legH + shelfT), d - handleD, WOOD_TILE);
  place(group, wallGeo, -hw, -hw + wallT, legH + shelfT, cubbyTop, -hd, hd - handleD, body);
  place(group, wallGeo, hw - wallT, hw, legH + shelfT, cubbyTop, -hd, hd - handleD, body);
  addBox(group, -hw + wallT, hw - wallT, legH + shelfT, cubbyTop, -hd, -hd + 2, dark);
  addBookStack(group, 0, legH + shelfT, 2, -1, seeded(w + d * 3), bookMaterials());
  addBox(group, -hw, hw, cubbyTop, h - topT, -hd, frontZ, dark);
  addRounded(group, -hw + 1.5, hw - 1.5, cubbyTop + 1.5, h - topT - 1.5, frontZ, hd - handleD, drawer, 0.6);
  addRounded(group, -3.5, 3.5, ym - 1.1, ym + 1.1, hd - handleD, hd, handle, 0.45);
  addRounded(group, -hw, hw, h - topT, h, -hd, hd - handleD, top, 0.8);
}

function buildDiningTable(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const top = createMaterial("wood", color, 0.06);
  const frame = createMaterial("wood", color, -0.22);
  const topT = 3.5;
  const legS = 6;
  const inset = 5;
  const apronT = 2.5;

  addLegs(group, hw, hd, inset, legS, h - topT, frame);
  const [ax0, ax1, az0, az1] = [-hw + inset + legS, hw - inset - legS, -hd + inset + legS, hd - inset - legS];
  const longGeo = boxGeo(ax1 - ax0, 9, apronT, WOOD_TILE);
  const shortGeo = boxGeo(apronT, 9, az1 - az0, WOOD_TILE);
  place(group, longGeo, ax0, ax1, h - topT - 9, h - topT, -hd + inset + 1, -hd + inset + 1 + apronT, frame);
  place(group, longGeo, ax0, ax1, h - topT - 9, h - topT, hd - inset - 1 - apronT, hd - inset - 1, frame);
  place(group, shortGeo, -hw + inset + 1, -hw + inset + 1 + apronT, h - topT - 9, h - topT, az0, az1, frame);
  place(group, shortGeo, hw - inset - 1 - apronT, hw - inset - 1, h - topT - 9, h - topT, az0, az1, frame);
  addRounded(group, -hw, hw, h - topT, h, -hd, hd, top, 1.4);
}

// Deux caissons à porte encadrant une niche ouverte.
function buildTvUnit(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const body = createMaterial("wood", color, -0.12);
  const door = createMaterial("wood", color, 0.08);
  const dark = createMaterial("wood", color, -0.42);
  const top = createMaterial("wood", color, 0.12);
  const handle = createMaterial("metal", color, -0.5);
  const legH = 10;
  const topT = 3;
  const doorD = 2;
  const handleD = 2;
  const frontZ = hd - handleD - doorD;
  const cab = w / 3;
  const gap = 1;
  const shelfT = 2.5;

  addLegs(group, hw, hd, 3, 4, legH, dark, handleD + doorD + 3);
  addBox(group, -hw, -hw + cab, legH, h - topT, -hd, frontZ, body);
  addBox(group, hw - cab, hw, legH, h - topT, -hd, frontZ, body);
  addBox(group, -hw + cab, hw - cab, legH, legH + shelfT, -hd, frontZ + doorD, body);
  addBox(group, -hw + cab, hw - cab, legH + shelfT, h - topT, -hd, -hd + 1.5, dark);
  addBookStack(group, -cab * 0.2, legH + shelfT, 3, 0, seeded(w + h * 5), bookMaterials());

  const doorGeo = roundedGeo(cab - 2 * gap, h - topT - legH - 2 * gap, doorD, 0.6);
  const handleGeo = roundedGeo(2, 12, handleD, 0.45);
  const ym = (legH + h - topT) / 2;
  place(group, doorGeo, -hw + gap, -hw + cab - gap, legH + gap, h - topT - gap, frontZ, hd - handleD, door);
  place(group, doorGeo, hw - cab + gap, hw - gap, legH + gap, h - topT - gap, frontZ, hd - handleD, door);
  place(group, handleGeo, -hw + cab - 7, -hw + cab - 5, ym - 6, ym + 6, hd - handleD, hd, handle);
  place(group, handleGeo, hw - cab + 5, hw - cab + 7, ym - 6, ym + 6, hd - handleD, hd, handle);
  addRounded(group, -hw, hw, h - topT, h, -hd, hd - handleD, top, 1.0);
}

// Produits réels : même volume que le meuble générique du même type.
const SAME_AS: Record<string, string> = {
  "malm-lit-160": "lit-double",
  "malm-lit-90": "lit-simple",
  "brimnes-armoire": "armoire",
  "kivik-canape-3": "canape",
  "klippan-canape-2": "canape-deux",
  "ekero-fauteuil": "fauteuil",
  "micke-bureau": "bureau",
  "stefan-chaise": "chaise",
  "lack-table-basse": "table-basse",
  "kallax-etagere": "etagere-cases",
  "billy-bibliotheque": "bibliotheque",
  "hemnes-commode": "commode",
  "lisabo-table": "table-manger",
  "besta-banc-tv": "meuble-tv",
};

export function buildFurniture(spec: FurnitureSpec, rotation: Placed["rotation"] = 0): THREE.Group {
  const group = new THREE.Group();
  const { width: w, depth: d, height: h, color } = spec;
  const id = SAME_AS[spec.id] ?? spec.id;

  if (id === "lit-double" || id === "lit-simple") buildBed(group, w, d, h, color);
  else if (id === "armoire") buildWardrobe(group, w, d, h, color);
  else if (id === "canape") buildSeat(group, w, d, h, color, 3);
  else if (id === "canape-deux") buildSeat(group, w, d, h, color, 2);
  else if (id === "table-manger") buildDiningTable(group, w, d, h, color);
  else if (id === "meuble-tv") buildTvUnit(group, w, d, h, color);
  else if (id === "fauteuil") buildSeat(group, w, d, h, color, 1);
  else if (id === "bureau") buildDesk(group, w, d, h, color);
  else if (id === "chaise") buildChair(group, w, d, h, color);
  else if (id === "table-basse") buildCoffeeTable(group, w, d, h, color);
  else if (id === "etagere" || id === "bibliotheque") buildShelf(group, w, d, h, color);
  else if (id === "etagere-cases") buildShelf(group, w, d, h, color, 2);
  else if (id === "commode") buildDresser(group, w, d, h, color);
  else if (id === "chevet") buildNightstand(group, w, d, h, color);
  else addRounded(group, -w / 2, w / 2, 0, h, -d / 2, d / 2, createMaterial("wood", color, 0), 1.5);

  // Sens horaire vu du dessus (x à droite, z vers le bas) : angle négatif autour de y.
  group.rotation.y = -THREE.MathUtils.degToRad(rotation);
  return group;
}
