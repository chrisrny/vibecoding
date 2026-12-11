import * as THREE from "three";
import type { PassageAlert, WallDistance } from "./core/measure";
import type { Point } from "./core/plan";

const LINE_Y = 2;
const LABEL_Y = 12;
const TICK_HALF = 5;
const LABEL_WIDTH = 44;
const LABEL_HEIGHT = 16.5;

type MeasureStyle = {
  lineColor: string;
  background: string;
  border: string;
  textColor: string;
  lineOrder: number;
  labelOrder: number;
};

const WALL_STYLE: MeasureStyle = {
  lineColor: "#1d4ed8",
  background: "rgba(255, 255, 255, 0.92)",
  border: "#1d4ed8",
  textColor: "#1d4ed8",
  lineOrder: 10,
  labelOrder: 11,
};

const PASSAGE_STYLE: MeasureStyle = {
  lineColor: "#dc2626",
  background: "#fee2e2",
  border: "#dc2626",
  textColor: "#991b1b",
  lineOrder: 12,
  labelOrder: 13,
};

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createLabelSprite(text: string, style: MeasureStyle): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext("2d")!;

  drawRoundedRect(ctx, 6, 6, canvas.width - 12, canvas.height - 12, 18);
  ctx.fillStyle = style.background;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = style.border;
  ctx.stroke();

  ctx.fillStyle = style.textColor;
  ctx.font = "700 44px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(LABEL_WIDTH, LABEL_HEIGHT, 1);
  sprite.renderOrder = style.labelOrder;
  return sprite;
}

function addMeasure(group: THREE.Group, from: Point, to: Point, distance: number, style: MeasureStyle) {
  const horizontal = from[1] === to[1];
  const vertices: number[] = [
    from[0], LINE_Y, from[1],
    to[0], LINE_Y, to[1],
  ];
  if (horizontal) {
    vertices.push(
      from[0], LINE_Y, from[1] - TICK_HALF, from[0], LINE_Y, from[1] + TICK_HALF,
      to[0], LINE_Y, to[1] - TICK_HALF, to[0], LINE_Y, to[1] + TICK_HALF,
    );
  } else {
    vertices.push(
      from[0] - TICK_HALF, LINE_Y, from[1], from[0] + TICK_HALF, LINE_Y, from[1],
      to[0] - TICK_HALF, LINE_Y, to[1], to[0] + TICK_HALF, LINE_Y, to[1],
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  const material = new THREE.LineBasicMaterial({
    color: style.lineColor,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const line = new THREE.LineSegments(geometry, material);
  line.renderOrder = style.lineOrder;
  group.add(line);

  const label = createLabelSprite(`${distance} cm`, style);
  label.position.set((from[0] + to[0]) / 2, LABEL_Y, (from[1] + to[1]) / 2);
  group.add(label);
}

export function buildMeasuresGroup(distances: WallDistance[], passages: PassageAlert[]): THREE.Group {
  const group = new THREE.Group();
  for (const d of distances) {
    if (d.distance > 0) addMeasure(group, d.from, d.to, d.distance, WALL_STYLE);
  }
  for (const p of passages) {
    addMeasure(group, p.from, p.to, p.distance, PASSAGE_STYLE);
  }
  return group;
}

export function disposeMeasuresGroup(group: THREE.Group) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  group.traverse((child) => {
    if (child instanceof THREE.Line) {
      geometries.add(child.geometry);
      if (Array.isArray(child.material)) child.material.forEach((m) => materials.add(m));
      else materials.add(child.material);
    } else if (child instanceof THREE.Sprite) {
      if (child.material.map) textures.add(child.material.map);
      materials.add(child.material);
    }
  });
  geometries.forEach((g) => g.dispose());
  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
}
