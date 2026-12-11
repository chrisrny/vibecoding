import { totalCents } from "./core/budget";
import { parseLayout, serializeLayout } from "./core/layout";
import { parseProposal } from "./core/proposal";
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
const saveButton = document.querySelector<HTMLButtonElement>("#save")!;
const budget = document.querySelector<HTMLElement>("#budget")!;
const requestInput = document.querySelector<HTMLInputElement>("#request")!;
const ideasButton = document.querySelector<HTMLButtonElement>("#ideas")!;
const applyButton = document.querySelector<HTMLButtonElement>("#apply")!;
const cancelButton = document.querySelector<HTMLButtonElement>("#cancel")!;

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
let preview: Placed[] | null = null;
let pending = false;
scene.showRoom(room);

const catalogItem = (placed: Placed) => catalog.find((c) => c.id === placed.catalogId)!;
const boxes = (except: number | null = null): Box[] =>
  items.flatMap((placed, i) => (i === except ? [] : [footprint(catalogItem(placed), placed)]));

function refresh() {
  const shown = preview ?? items;
  scene.showItems(
    shown.map((placed) => ({ box: footprint(catalogItem(placed), placed), height: catalogItem(placed).height, color: catalogItem(placed).color })),
    preview ? null : selected,
    preview !== null,
  );
  addButton.disabled = select.disabled = saveButton.disabled = pending || preview !== null;
  rotateButton.disabled = removeButton.disabled = pending || selected === null || preview !== null;
  applyButton.hidden = cancelButton.hidden = preview === null;
  ideasButton.disabled = preview !== null || pending;
  budget.textContent = `Budget : ${euros.format(totalCents(shown, catalog) / 100)}${preview ? " (aperçu)" : ""}`;
}

function previewing() {
  if (preview) message.textContent = "Aperçu en cours : Appliquer ou Annuler d'abord.";
  return preview !== null;
}

function editingLocked() {
  if (pending) message.textContent = "Idées en cours : patiente un instant.";
  return pending;
}

function add() {
  if (editingLocked()) return;
  if (previewing()) return;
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

const refusal = (box: Box) => (isValid(box, room.points, []) ? "chevaucherait un autre meuble" : "sortirait de la pièce");

function turn() {
  if (editingLocked()) return;
  if (selected === null || previewing()) return;
  const item = catalogItem(items[selected]);
  const turned = rotate(items[selected], item);
  const box = footprint(item, turned);
  if (!isValid(box, room.points, boxes(selected))) {
    message.textContent = `Rotation refusée : ${item.name} ${refusal(box)}.`;
    return;
  }
  items[selected] = turned;
  message.textContent = "";
  refresh();
}

function remove() {
  if (editingLocked()) return;
  if (selected === null || previewing()) return;
  items.splice(selected, 1);
  selected = null;
  message.textContent = "";
  refresh();
}

addButton.addEventListener("click", add);
rotateButton.addEventListener("click", turn);
removeButton.addEventListener("click", remove);

window.addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) return;
  if (event.key === "r" || event.key === "R") turn();
  else if (event.key === "Delete" || event.key === "Backspace") remove();
});

// Seuil en pixels : un clic qui tremble ne doit ni déplacer un meuble (il le réaimanterait) ni désélectionner pendant qu'on tourne la vue.
const CLICK_TOLERANCE = 4;
let press: { x: number; y: number; onItem: boolean; dragging: boolean; refused: boolean; offsetX: number; offsetZ: number } | null = null;

scene.canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || preview || pending) return;
  const picked = scene.pickItem(event);
  const point = scene.groundPoint(event);
  press = { x: event.clientX, y: event.clientY, onItem: false, dragging: false, refused: false, offsetX: 0, offsetZ: 0 };
  if (picked === null || !point) return;
  selected = picked;
  Object.assign(press, { onItem: true, offsetX: point.x - items[picked].x, offsetZ: point.z - items[picked].z });
  scene.setControls(false);
  scene.canvas.setPointerCapture(event.pointerId);
  refresh();
});

scene.canvas.addEventListener("pointermove", (event) => {
  if (pending || !press?.onItem || selected === null) return;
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
    if (previewing()) return;
    if (editingLocked()) return;
    const next = parseLayout(await file.text(), catalog);
    if (items.length > 0 && !confirm("Remplacer l'aménagement actuel ? Les meubles placés seront remplacés.")) {
      message.textContent = "Ouverture annulée, aménagement conservé.";
      return;
    }
    ({ room, items } = next);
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
  if (editingLocked()) return;
  if (previewing()) return;
  const blob = new Blob([JSON.stringify(serializeLayout(room, items), null, 2)], { type: "application/json" });
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "amenagement.json" });
  link.click();
  // Révoquée plus tard : Safari peut lire l'URL après le clic.
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  message.textContent = "Téléchargement de amenagement.json lancé.";
});

// Sans serveur local ou sans clé, tout le reste de l'app marche : seul ce bouton répond "IA non configurée".
ideasButton.addEventListener("click", async () => {
  pending = true;
  refresh();
  message.textContent = "Idées en cours...";
  try {
    let res: Response;
    try {
      res = await fetch("/api/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room: { points: room.points }, catalog, request: requestInput.value }),
      });
    } catch {
      message.textContent = "IA non configurée";
      return;
    }
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      message.textContent = data?.error ?? "IA non configurée";
      return;
    }
    preview = parseProposal(JSON.stringify({ items: data.items }), room, catalog);
    message.textContent = `Proposition de ${preview.length} meuble${preview.length > 1 ? "s" : ""} en aperçu.`;
  } catch (err) {
    message.textContent = (err as Error).message;
  } finally {
    pending = false;
    refresh();
  }
});

applyButton.addEventListener("click", () => {
  if (!preview) return;
  items = preview;
  preview = null;
  selected = null;
  message.textContent = "Proposition appliquée.";
  refresh();
});

cancelButton.addEventListener("click", () => {
  preview = null;
  message.textContent = "Proposition annulée, aménagement conservé.";
  refresh();
});

refresh();
