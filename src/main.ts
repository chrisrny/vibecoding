import { formatEuros, totalCents } from "./core/budget";
import { canRedo, canUndo, createHistory, pushHistory, redoHistory, undoHistory } from "./core/history";
import { parseLayout, serializeLayout } from "./core/layout";
import { MIN_PASSAGE_CM, tightPassages, wallDistances } from "./core/measure";
import { createCustomItem, parseEuroToCents } from "./core/custom-item";
import { footprint, firstFreeSpot, isValid, rotate, snap, type CatalogItem, type Placed } from "./core/placement";
import { parsePlan, type Box, type Room } from "./core/plan";
import { buildRoom, type RoomShape } from "./core/room-editor";
import { formatShoppingCsv, formatShoppingText } from "./core/shopping";
import catalogData from "./catalog.json";
import example from "./example.json";
import { createScene, type ViewMode } from "./scene";

const view = document.querySelector<HTMLElement>("#view")!;
const input = document.querySelector<HTMLInputElement>("#file")!;
const message = document.querySelector<HTMLElement>("#message")!;
const select = document.querySelector<HTMLSelectElement>("#catalog")!;
const addButton = document.querySelector<HTMLButtonElement>("#add")!;
const rotateButton = document.querySelector<HTMLButtonElement>("#rotate")!;
const removeButton = document.querySelector<HTMLButtonElement>("#remove")!;
const undoButton = document.querySelector<HTMLButtonElement>("#undo")!;
const redoButton = document.querySelector<HTMLButtonElement>("#redo")!;
const saveButton = document.querySelector<HTMLButtonElement>("#save")!;
const viewModeButton = document.querySelector<HTMLButtonElement>("#view-mode")!;
const measuresToggleButton = document.querySelector<HTMLButtonElement>("#measures-toggle")!;
const budget = document.querySelector<HTMLElement>("#budget")!;
const passagesBadge = document.querySelector<HTMLElement>("#passages")!;
const placedList = document.querySelector<HTMLOListElement>("#placed-list")!;
const customForm = document.querySelector<HTMLFormElement>("#custom-form")!;
const roomForm = document.querySelector<HTMLFormElement>("#room-form")!;
const shoppingCsvButton = document.querySelector<HTMLButtonElement>("#shopping-csv")!;
const shoppingCopyButton = document.querySelector<HTMLButtonElement>("#shopping-copy")!;

window.addEventListener("error", (event) => {
  message.textContent = `Erreur : ${event.message}`;
});

const catalog: CatalogItem[] = [...catalogData];
const customItems = () => catalog.slice(catalogData.length);

function download(content: string, type: string, name: string) {
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([content], { type })), download: name });
  link.click();
  // Révoquée plus tard : Safari peut lire l'URL après le clic.
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  message.textContent = `Téléchargement de ${name} lancé.`;
}

function refreshCatalog() {
  select.replaceChildren(...catalog.map((item) => new Option(`${item.name} (${formatEuros(item.priceCents)})`, item.id)));
}
refreshCatalog();

const scene = createScene(view);
let room: Room = parsePlan(JSON.stringify(example));
let items: Placed[] = [];
const cloneItems = (placedItems: Placed[]) => placedItems.map((placed) => ({ ...placed }));
const snapshot = () => ({ room, items: cloneItems(items) });
let history = createHistory(snapshot());
let selected: number | null = null;
let viewMode: ViewMode = "3d";
let showMeasures = true;
scene.showRoom(room);

const catalogItem = (placed: Placed) => catalog.find((c) => c.id === placed.catalogId)!;
const boxes = (except: number | null = null): Box[] =>
  items.flatMap((placed, i) => (i === except ? [] : [footprint(catalogItem(placed), placed)]));

function refresh() {
  const allBoxes = boxes();
  scene.showItems(
    items.map((placed, i) => {
      const item = catalogItem(placed);
      return { catalogId: placed.catalogId, box: allBoxes[i], height: item.height, color: item.color, rotation: placed.rotation };
    }),
    selected,
  );
  const passages = tightPassages(allBoxes, room.points);
  const alerted = new Set(passages.map((p) => `${p.from}|${p.to}`));
  const distances = selected === null ? [] : wallDistances(allBoxes[selected], room.points).filter((d) => !alerted.has(`${d.from}|${d.to}`));
  scene.showMeasures(showMeasures ? distances : [], showMeasures ? passages : []);
  if (items.length === 0) {
    passagesBadge.textContent = "";
    passagesBadge.classList.remove("alert");
  } else if (passages.length === 0) {
    passagesBadge.textContent = "Passages : OK";
    passagesBadge.classList.remove("alert");
  } else {
    passagesBadge.textContent = `${passages.length} passage${passages.length > 1 ? "s" : ""} < ${MIN_PASSAGE_CM} cm`;
    passagesBadge.classList.add("alert");
  }
  rotateButton.disabled = removeButton.disabled = selected === null;
  undoButton.disabled = !canUndo(history);
  redoButton.disabled = !canRedo(history);
  budget.textContent = `Budget : ${formatEuros(totalCents(items, catalog))}`;
  placedList.replaceChildren(...items.map((placed, index) => {
    const item = catalogItem(placed);
    const row = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = `placed-item${selected === index ? " selected" : ""}`;
    button.setAttribute("aria-pressed", String(selected === index));
    button.textContent = `${item.name} · ${item.width} × ${item.depth} × ${item.height} cm · ${formatEuros(item.priceCents)}`;
    button.addEventListener("click", () => {
      selected = index;
      refresh();
    });
    row.append(button);
    return row;
  }));
}

function commitItems(nextItems: Placed[]) {
  items = cloneItems(nextItems);
  history = pushHistory(history, snapshot());
}

function add() {
  const item = catalog.find((c) => c.id === select.value)!;
  const spot = firstFreeSpot(item, room.points, boxes());
  if (!spot) {
    message.textContent = `Aucun emplacement libre pour ${item.name}.`;
    return;
  }
  commitItems([...items, { catalogId: item.id, ...spot, rotation: 0 }]);
  selected = items.length - 1;
  message.textContent = "";
  refresh();
}

const refusal = (box: Box) => (isValid(box, room.points, []) ? "chevaucherait un autre meuble" : "sortirait de la pièce");

function turn() {
  if (selected === null) return;
  const item = catalogItem(items[selected]);
  const turned = rotate(items[selected], item);
  const box = footprint(item, turned);
  if (!isValid(box, room.points, boxes(selected))) {
    message.textContent = `Rotation refusée : ${item.name} ${refusal(box)}.`;
    return;
  }
  const nextItems = cloneItems(items);
  nextItems[selected] = turned;
  commitItems(nextItems);
  message.textContent = "";
  refresh();
}

function remove() {
  if (selected === null) return;
  const nextItems = cloneItems(items);
  nextItems.splice(selected, 1);
  commitItems(nextItems);
  selected = null;
  message.textContent = "";
  refresh();
}

addButton.addEventListener("click", add);
customForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(customForm);
  try {
    const item = createCustomItem({
      name: String(form.get("name")),
      width: Number(form.get("width")),
      depth: Number(form.get("depth")),
      height: Number(form.get("height")),
      priceCents: parseEuroToCents(String(form.get("price"))),
      color: String(form.get("color")),
    }, catalog);
    catalog.push(item);
    refreshCatalog();
    select.value = item.id;
    customForm.reset();
    message.textContent = `Meuble personnalisé ajouté : ${item.name}.`;
  } catch (err) {
    message.textContent = (err as Error).message;
  }
});
const roomShape = roomForm.querySelector<HTMLSelectElement>("select")!;
roomShape.addEventListener("change", () => {
  roomForm.querySelectorAll<HTMLElement>(".notch").forEach((field) => (field.hidden = roomShape.value !== "L"));
});
roomForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(roomForm);
  try {
    const next = buildRoom(room.name, {
      shape: form.get("shape") as RoomShape["shape"],
      width: Number(form.get("width")),
      depth: Number(form.get("depth")),
      notchWidth: Number(form.get("notchWidth")),
      notchDepth: Number(form.get("notchDepth")),
    });
    const misfits = items.filter((placed) => !isValid(footprint(catalogItem(placed), placed), next.points, []));
    if (misfits.length > 0) {
      message.textContent = `Pièce refusée : ne tiendraient plus : ${misfits.map((placed) => catalogItem(placed).name).join(", ")}.`;
      return;
    }
    room = next;
    commitItems(items);
    scene.showRoom(room);
    refresh();
    message.textContent = `Pièce modifiée : ${next.points.length} sommets.`;
  } catch (err) {
    message.textContent = (err as Error).message;
  }
});
shoppingCsvButton.addEventListener("click", () => {
  // Le BOM fait lire l'UTF-8 (accents) à Excel.
  download(`\uFEFF${formatShoppingCsv(items, catalog, room.name)}`, "text/csv;charset=utf-8", "liste-de-courses.csv");
});
shoppingCopyButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(formatShoppingText(items, catalog, room.name));
    message.textContent = "Liste de courses copiée dans le presse-papiers.";
  } catch (err) {
    message.textContent = `Copie impossible : ${(err as Error).message}`;
  }
});
rotateButton.addEventListener("click", turn);
removeButton.addEventListener("click", remove);
viewModeButton.addEventListener("click", () => {
  viewMode = viewMode === "3d" ? "2d" : "3d";
  scene.setViewMode(viewMode);
  viewModeButton.textContent = viewMode === "3d" ? "Vue 2D" : "Vue 3D";
});
measuresToggleButton.addEventListener("click", () => {
  showMeasures = !showMeasures;
  measuresToggleButton.textContent = showMeasures ? "Masquer cotes" : "Afficher cotes";
  refresh();
});
undoButton.addEventListener("click", undo);
redoButton.addEventListener("click", redo);

function restoreHistory(nextHistory: typeof history) {
  if (nextHistory === history) return;
  // Un ajout ou une suppression décale les index : garder la sélection viserait un autre meuble.
  if (nextHistory.present.items.length !== items.length) selected = null;
  history = nextHistory;
  if (history.present.room !== room) {
    room = history.present.room;
    scene.showRoom(room);
  }
  items = cloneItems(history.present.items);
  message.textContent = "";
  refresh();
}

function undo() {
  restoreHistory(undoHistory(history));
}

function redo() {
  restoreHistory(redoHistory(history));
}

window.addEventListener("keydown", (event) => {
  if (press?.onItem) return;
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) return;
  const key = event.key.toLowerCase();
  if ((event.metaKey || event.ctrlKey) && !event.altKey) {
    if (key === "z" && !event.shiftKey) {
      event.preventDefault();
      undo();
    } else if ((key === "z" && event.shiftKey) || (event.ctrlKey && !event.metaKey && key === "y")) {
      event.preventDefault();
      redo();
    }
    return;
  }
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (key === "r") turn();
  else if (event.key === "Delete" || event.key === "Backspace") remove();
});

// Seuil en pixels : un clic qui tremble ne doit ni déplacer un meuble (il le réaimanterait) ni désélectionner pendant qu'on tourne la vue.
const CLICK_TOLERANCE = 4;
let press: { x: number; y: number; onItem: boolean; dragging: boolean; refused: boolean; offsetX: number; offsetZ: number; beforeDrag: Placed[] | null } | null = null;

scene.canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  const picked = scene.pickItem(event);
  const point = scene.groundPoint(event);
  press = { x: event.clientX, y: event.clientY, onItem: false, dragging: false, refused: false, offsetX: 0, offsetZ: 0, beforeDrag: null };
  if (picked === null || !point) return;
  selected = picked;
  Object.assign(press, { onItem: true, offsetX: point.x - items[picked].x, offsetZ: point.z - items[picked].z, beforeDrag: cloneItems(items) });
  scene.setControls(false);
  scene.canvas.setPointerCapture(event.pointerId);
  refresh();
});

scene.canvas.addEventListener("pointermove", (event) => {
  if (!press?.onItem || selected === null) return;
  if (!press.dragging && Math.hypot(event.clientX - press.x, event.clientY - press.y) < CLICK_TOLERANCE) return;
  press.dragging = true;
  const point = scene.groundPoint(event);
  if (!point) return;
  const placed = items[selected];
  const item = catalogItem(placed);
  const raw = { ...footprint(item, placed), x: point.x - press.offsetX, z: point.z - press.offsetZ };
  const others = boxes(selected);
  const moved = { ...raw, ...snap(raw, room.points, others) };
  if (!isValid(moved, room.points, others)) {
    if (!press.refused) message.textContent = `Déplacement refusé : ${item.name} ${refusal(moved)}.`;
    press.refused = true;
    return;
  }
  if (press.refused) message.textContent = "";
  press.refused = false;
  if (moved.x === placed.x && moved.z === placed.z) return;
  items[selected] = { ...placed, x: moved.x, z: moved.z };
  refresh();
});

function endPress(event: PointerEvent) {
  if (press?.dragging && selected !== null && press.beforeDrag &&
    (items[selected].x !== press.beforeDrag[selected].x || items[selected].z !== press.beforeDrag[selected].z)) {
    history = pushHistory(history, snapshot());
  }
  if (press && !press.onItem && Math.hypot(event.clientX - press.x, event.clientY - press.y) < CLICK_TOLERANCE) {
    selected = null;
    refresh();
  }
  press = null;
  scene.setControls(true);
}
scene.canvas.addEventListener("pointerup", endPress);
scene.canvas.addEventListener("pointercancel", endPress);

input.addEventListener("change", async () => {
  const file = input.files?.[0];
  if (!file) return;
  try {
    const next = parseLayout(await file.text(), catalogData);
    if ((items.length > 0 || customItems().length > 0) && !confirm("Remplacer l'aménagement actuel ? Les meubles placés et les meubles personnalisés seront remplacés par ceux du fichier.")) {
      message.textContent = "Ouverture annulée, aménagement conservé.";
      return;
    }
    ({ room, items } = next);
    catalog.splice(catalogData.length, catalog.length - catalogData.length, ...next.customItems);
    refreshCatalog();
    history = createHistory(snapshot());
    selected = null;
    scene.showRoom(room);
    refresh();
    message.textContent = `Plan chargé : ${room.name} (${items.length} meuble${items.length > 1 ? "s" : ""})`;
  } catch (err) {
    message.textContent = (err as Error).message;
  } finally {
    input.value = "";
  }
});

saveButton.addEventListener("click", () => {
  download(JSON.stringify(serializeLayout(room, items, customItems()), null, 2), "application/json", "amenagement.json");
});

refresh();
