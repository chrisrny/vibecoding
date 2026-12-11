import { footprint, firstFreeSpot, isValid, rotate, snap, type CatalogItem, type Placed } from "./core/placement";
import { parsePlan, type Box, type Room } from "./core/plan";
import catalogData from "./catalog.json";
import example from "./example.json";
import { createScene } from "./scene";

const view = document.querySelector<HTMLElement>("#view")!;
const input = document.querySelector<HTMLInputElement>("#file")!;
const message = document.querySelector<HTMLElement>("#message")!;
const select = document.querySelector<HTMLSelectElement>("#catalog")!;
const addButton = document.querySelector<HTMLButtonElement>("#add")!;
const rotateButton = document.querySelector<HTMLButtonElement>("#rotate")!;
const removeButton = document.querySelector<HTMLButtonElement>("#remove")!;

window.addEventListener("error", (event) => {
  message.textContent = `Erreur : ${event.message}`;
});

const catalog: CatalogItem[] = catalogData;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
for (const item of catalog) select.append(new Option(`${item.name} (${euros.format(item.priceCents / 100)})`, item.id));

const scene = createScene(view);
let room: Room = parsePlan(JSON.stringify(example));
let items: Placed[] = [];
let selected: number | null = null;
scene.showRoom(room);

const catalogItem = (placed: Placed) => catalog.find((c) => c.id === placed.catalogId)!;
const boxes = (except: number | null = null): Box[] =>
  items.flatMap((placed, i) => (i === except ? [] : [footprint(catalogItem(placed), placed)]));

function refresh() {
  scene.showItems(
    items.map((placed) => ({ box: footprint(catalogItem(placed), placed), height: catalogItem(placed).height, color: catalogItem(placed).color })),
    selected,
  );
  rotateButton.disabled = removeButton.disabled = selected === null;
}

function add() {
  const item = catalog.find((c) => c.id === select.value)!;
  const spot = firstFreeSpot(item, room.points, boxes());
  if (!spot) {
    message.textContent = `Aucun emplacement libre pour ${item.name}.`;
    return;
  }
  items.push({ catalogId: item.id, ...spot, rotation: 0 });
  selected = items.length - 1;
  message.textContent = "";
  refresh();
}

function turn() {
  if (selected === null) return;
  const item = catalogItem(items[selected]);
  const turned = rotate(items[selected], item);
  if (!isValid(footprint(item, turned), room.points, boxes(selected))) {
    message.textContent = `Rotation refusée : ${item.name} sortirait de la pièce ou chevaucherait un autre meuble.`;
    return;
  }
  items[selected] = turned;
  message.textContent = "";
  refresh();
}

function remove() {
  if (selected === null) return;
  items.splice(selected, 1);
  selected = null;
  refresh();
}

addButton.addEventListener("click", add);
rotateButton.addEventListener("click", turn);
removeButton.addEventListener("click", remove);

window.addEventListener("keydown", (event) => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) return;
  if (event.key === "r" || event.key === "R") turn();
  else if (event.key === "Delete" || event.key === "Backspace") remove();
});

let drag: { offsetX: number; offsetZ: number; refused: boolean } | null = null;

scene.canvas.addEventListener("pointerdown", (event) => {
  selected = scene.pickItem(event);
  const point = scene.groundPoint(event);
  if (selected !== null && point) {
    scene.setControls(false);
    scene.canvas.setPointerCapture(event.pointerId);
    drag = { offsetX: point.x - items[selected].x, offsetZ: point.z - items[selected].z, refused: false };
  }
  refresh();
});

scene.canvas.addEventListener("pointermove", (event) => {
  if (!drag || selected === null) return;
  const point = scene.groundPoint(event);
  if (!point) return;
  const placed = items[selected];
  const item = catalogItem(placed);
  const raw = { ...footprint(item, placed), x: point.x - drag.offsetX, z: point.z - drag.offsetZ };
  const others = boxes(selected);
  const moved = { ...raw, ...snap(raw, room.points, others) };
  if (!isValid(moved, room.points, others)) {
    if (!drag.refused) message.textContent = `Déplacement refusé : ${item.name} sortirait de la pièce ou chevaucherait un autre meuble.`;
    drag.refused = true;
    return;
  }
  items[selected] = { ...placed, x: moved.x, z: moved.z };
  refresh();
});

function endDrag() {
  drag = null;
  scene.setControls(true);
}
scene.canvas.addEventListener("pointerup", endDrag);
scene.canvas.addEventListener("pointercancel", endDrag);

input.addEventListener("change", async () => {
  const file = input.files?.[0];
  if (!file) return;
  try {
    const next = parsePlan(await file.text());
    if (items.length > 0 && !confirm("Remplacer l'aménagement actuel ? Les meubles placés seront retirés.")) return;
    room = next;
    items = [];
    selected = null;
    scene.showRoom(room);
    refresh();
    message.textContent = `Plan chargé : ${room.name}`;
  } catch (err) {
    message.textContent = (err as Error).message;
  } finally {
    input.value = "";
  }
});
