import * as THREE from "three";
import type { Placed } from "./core/placement";

export type FurnitureSpec = {
  id: string;
  width: number;
  depth: number;
  height: number;
  color: string;
};

const WHITE = new THREE.Color("#ffffff");
const BLACK = new THREE.Color("#000000");

function shade(hex: string, factor: number): THREE.MeshLambertMaterial {
  const color = new THREE.Color(hex);
  if (factor > 0) color.lerp(WHITE, factor);
  else if (factor < 0) color.lerp(BLACK, -factor);
  return new THREE.MeshLambertMaterial({ color });
}

function addPart(
  group: THREE.Group,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  material: THREE.MeshLambertMaterial,
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), material);
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  group.add(mesh);
}

function addLegs(
  group: THREE.Group,
  hw: number,
  hd: number,
  inset: number,
  size: number,
  height: number,
  material: THREE.MeshLambertMaterial,
  frontInset = inset,
) {
  for (const sx of [-1, 1]) {
    const x0 = sx < 0 ? -hw + inset : hw - inset - size;
    const zBack = -hd + inset;
    const zFront = hd - frontInset - size;
    addPart(group, x0, x0 + size, 0, height, zBack, zBack + size, material);
    addPart(group, x0, x0 + size, 0, height, zFront, zFront + size, material);
  }
}

function buildBed(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const frame = shade(color, 0);
  const dark = shade(color, -0.32);
  const mattress = shade(color, 0.72);
  const pillow = shade(color, 0.88);
  const headD = 8;
  const footH = 8;
  const frameTop = 20;
  const mattressTop = 32;

  addPart(group, -hw, hw, 0, h, -hd, -hd + headD, frame);
  addPart(group, -hw + 2, -hw + 10, 0, footH, hd - 10, hd - 2, dark);
  addPart(group, hw - 10, hw - 2, 0, footH, hd - 10, hd - 2, dark);
  addPart(group, -hw, hw, footH, frameTop, -hd + headD, hd, frame);
  addPart(group, -hw + 4, hw - 4, frameTop, mattressTop, -hd + headD + 2, hd - 4, mattress);
  addPart(group, -hw + 8, -4, mattressTop, mattressTop + 5, -hd + headD + 6, -hd + headD + 38, pillow);
  addPart(group, 4, hw - 8, mattressTop, mattressTop + 5, -hd + headD + 6, -hd + headD + 38, pillow);
}

function buildWardrobe(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const body = shade(color, -0.14);
  const door = shade(color, 0.08);
  const dark = shade(color, -0.42);
  const plinthH = 8;
  const doorD = 2.5;
  const handleD = 2.5;
  const frontZ = hd - handleD - doorD;
  const gap = 1.5;

  addPart(group, -hw, hw, 0, plinthH, -hd, frontZ - 2, dark);
  addPart(group, -hw, hw, plinthH, h, -hd, frontZ, body);
  addPart(group, -hw + gap, -gap / 2, plinthH + gap, h - gap, frontZ, hd - handleD, door);
  addPart(group, gap / 2, hw - gap, plinthH + gap, h - gap, frontZ, hd - handleD, door);
  addPart(group, -7, -4.5, h * 0.45, h * 0.56, hd - handleD, hd, dark);
  addPart(group, 4.5, 7, h * 0.45, h * 0.56, hd - handleD, hd, dark);
}

function buildSeat(group: THREE.Group, w: number, d: number, h: number, color: string, cushions: number) {
  const [hw, hd] = [w / 2, d / 2];
  const main = shade(color, 0);
  const base = shade(color, -0.18);
  const seatMat = shade(color, 0.16);
  const backMat = shade(color, 0.1);
  const leg = shade(color, -0.45);
  const legH = cushions > 1 ? 10 : 12;
  const baseTop = legH + 14;
  const seatTop = baseTop + 18;
  const armTop = baseTop + 36;
  const armW = cushions > 1 ? 18 : 12;
  const backD = 18;
  const backCushionD = 10;

  addLegs(group, hw, hd, 3, cushions > 1 ? 7 : 6, legH, leg);
  addPart(group, -hw, hw, legH, baseTop, -hd, hd, base);
  addPart(group, -hw, hw, baseTop, h, -hd, -hd + backD, main);
  addPart(group, -hw, -hw + armW, baseTop, armTop, -hd + backD, hd, main);
  addPart(group, hw - armW, hw, baseTop, armTop, -hd + backD, hd, main);

  const gap = cushions > 1 ? 2 : 1.5;
  const innerW = w - 2 * armW;
  const cushionW = (innerW - (cushions + 1) * gap) / cushions;
  for (let i = 0; i < cushions; i++) {
    const x0 = -hw + armW + gap + i * (cushionW + gap);
    const x1 = x0 + cushionW;
    addPart(group, x0, x1, baseTop, seatTop, -hd + backD, hd, seatMat);
    addPart(group, x0, x1, seatTop, h - 8, -hd + backD, -hd + backD + backCushionD, backMat);
  }
}

function buildDesk(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const top = shade(color, 0.1);
  const frame = shade(color, -0.2);
  const drawer = shade(color, 0.02);
  const handle = shade(color, -0.45);
  const topT = 4.5;
  const legS = 5;
  const inset = 2;

  addLegs(group, hw, hd, inset, legS, h - topT, frame);
  addPart(group, -hw + inset + legS, hw - inset - legS, h - topT - 20, h - topT, -hd + inset + 1, -hd + inset + 3.5, frame);
  addPart(group, hw - 42, hw - inset - legS, h - topT - 16, h - topT, -hd + inset + 3.5, hd - inset - 2, frame);
  addPart(group, hw - 41, hw - inset - legS - 1, h - topT - 14.5, h - topT - 1.5, hd - inset - 2, hd - inset, drawer);
  addPart(group, hw - 28, hw - 21, h - topT - 9, h - topT - 7, hd - inset, hd, handle);
  addPart(group, -hw, hw, h - topT, h, -hd, hd, top);
}

function buildChair(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const frame = shade(color, -0.22);
  const seat = shade(color, 0.1);
  const slat = shade(color, 0.04);
  const legS = 4;
  const seatH = 45;
  const seatT = 4;

  addPart(group, -hw, -hw + legS, 0, h, -hd, -hd + legS, frame);
  addPart(group, hw - legS, hw, 0, h, -hd, -hd + legS, frame);
  addPart(group, -hw, -hw + legS, 0, seatH - seatT, hd - legS, hd, frame);
  addPart(group, hw - legS, hw, 0, seatH - seatT, hd - legS, hd, frame);
  addPart(group, -hw, hw, seatH - seatT, seatH, -hd + legS, hd, seat);
  addPart(group, -hw + legS, hw - legS, seatH - seatT, seatH, -hd, -hd + legS, seat);
  addPart(group, -hw + legS, hw - legS, h - 14, h - 2, -hd + 0.5, -hd + legS - 0.5, slat);
  addPart(group, -hw + legS, hw - legS, h - 30, h - 20, -hd + 0.5, -hd + legS - 0.5, slat);
}

function buildCoffeeTable(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const top = shade(color, 0.08);
  const leg = shade(color, -0.25);
  const shelf = shade(color, -0.06);
  const topT = 4;
  const legS = 5;
  const inset = 3;

  addLegs(group, hw, hd, inset, legS, h - topT, leg);
  addPart(group, -hw + inset + legS, hw - inset - legS, 11, 13.5, -hd + inset, hd - inset, shelf);
  addPart(group, -hw, hw, h - topT, h, -hd, hd, top);
}

function buildShelf(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const side = shade(color, -0.08);
  const shelf = shade(color, 0.08);
  const back = shade(color, -0.24);
  const sideT = 3;
  const backT = 1.5;
  const shelfT = 2.5;
  const count = 6;

  addPart(group, -hw, -hw + sideT, 0, h, -hd, hd, side);
  addPart(group, hw - sideT, hw, 0, h, -hd, hd, side);
  addPart(group, -hw + sideT, hw - sideT, 0, h, -hd, -hd + backT, back);
  for (let i = 0; i < count; i++) {
    const y0 = (i * (h - shelfT)) / (count - 1);
    addPart(group, -hw + sideT, hw - sideT, y0, y0 + shelfT, -hd + backT, hd, shelf);
  }
}

function buildDresser(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const top = shade(color, 0.12);
  const body = shade(color, -0.14);
  const drawer = shade(color, 0.06);
  const dark = shade(color, -0.42);
  const legH = 6;
  const topT = 3;
  const drawerD = 2;
  const handleD = 2.5;
  const frontZ = hd - handleD - drawerD;
  const gap = 2;
  const count = 3;
  const drawerH = (h - topT - legH - (count + 1) * gap) / count;

  addLegs(group, hw, hd, 2, 5, legH, dark, handleD + drawerD + 2);
  addPart(group, -hw, hw, h - topT, h, -hd, hd - handleD, top);
  addPart(group, -hw, hw, legH, h - topT, -hd, frontZ, body);
  for (let i = 0; i < count; i++) {
    const y0 = legH + gap + i * (drawerH + gap);
    const y1 = y0 + drawerH;
    const ym = (y0 + y1) / 2;
    const hx = hw * 0.42;
    addPart(group, -hw + gap, hw - gap, y0, y1, frontZ, hd - handleD, drawer);
    addPart(group, -hx - 4, -hx + 4, ym - 1.2, ym + 1.2, hd - handleD, hd, dark);
    addPart(group, hx - 4, hx + 4, ym - 1.2, ym + 1.2, hd - handleD, hd, dark);
  }
}

function buildNightstand(group: THREE.Group, w: number, d: number, h: number, color: string) {
  const [hw, hd] = [w / 2, d / 2];
  const top = shade(color, 0.12);
  const body = shade(color, -0.14);
  const drawer = shade(color, 0.08);
  const dark = shade(color, -0.42);
  const legH = 14;
  const topT = 2.5;
  const shelfT = 2.5;
  const wallT = 2.5;
  const cubbyTop = 30;
  const drawerD = 2;
  const handleD = 2.5;
  const frontZ = hd - handleD - drawerD;
  const ym = (cubbyTop + h - topT) / 2;

  addLegs(group, hw, hd, 1.5, 4, legH, dark, handleD + 1.5);
  addPart(group, -hw, hw, legH, legH + shelfT, -hd, hd - handleD, body);
  addPart(group, -hw, -hw + wallT, legH + shelfT, cubbyTop, -hd, hd - handleD, body);
  addPart(group, hw - wallT, hw, legH + shelfT, cubbyTop, -hd, hd - handleD, body);
  addPart(group, -hw + wallT, hw - wallT, legH + shelfT, cubbyTop, -hd, -hd + 2, dark);
  addPart(group, -hw, hw, cubbyTop, h - topT, -hd, frontZ, body);
  addPart(group, -hw + 1.5, hw - 1.5, cubbyTop + 1.5, h - topT - 1.5, frontZ, hd - handleD, drawer);
  addPart(group, -3, 3, ym - 1.25, ym + 1.25, hd - handleD, hd, dark);
  addPart(group, -hw, hw, h - topT, h, -hd, hd - handleD, top);
}

export function buildFurniture(spec: FurnitureSpec, rotation: Placed["rotation"] = 0): THREE.Group {
  const group = new THREE.Group();
  const { id, width: w, depth: d, height: h, color } = spec;

  if (id === "lit-double") buildBed(group, w, d, h, color);
  else if (id === "armoire") buildWardrobe(group, w, d, h, color);
  else if (id === "canape") buildSeat(group, w, d, h, color, 3);
  else if (id === "fauteuil") buildSeat(group, w, d, h, color, 1);
  else if (id === "bureau") buildDesk(group, w, d, h, color);
  else if (id === "chaise") buildChair(group, w, d, h, color);
  else if (id === "table-basse") buildCoffeeTable(group, w, d, h, color);
  else if (id === "etagere") buildShelf(group, w, d, h, color);
  else if (id === "commode") buildDresser(group, w, d, h, color);
  else if (id === "chevet") buildNightstand(group, w, d, h, color);
  else addPart(group, -w / 2, w / 2, 0, h, -d / 2, d / 2, shade(color, 0));

  // Sens horaire vu du dessus (x à droite, z vers le bas) : angle négatif autour de y.
  group.rotation.y = -THREE.MathUtils.degToRad(rotation);
  return group;
}
