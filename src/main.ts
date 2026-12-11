import { parsePlan } from "./core/plan";
import example from "./example.json";
import { createScene } from "./scene";

const view = document.querySelector<HTMLElement>("#view")!;
const input = document.querySelector<HTMLInputElement>("#file")!;
const message = document.querySelector<HTMLElement>("#message")!;

window.addEventListener("error", (event) => {
  message.textContent = `Erreur : ${event.message}`;
});

const scene = createScene(view);
scene.showRoom(parsePlan(JSON.stringify(example)));

input.addEventListener("change", async () => {
  const file = input.files?.[0];
  if (!file) return;
  try {
    const room = parsePlan(await file.text());
    scene.showRoom(room);
    message.textContent = `Plan chargé : ${room.name}`;
  } catch (err) {
    message.textContent = (err as Error).message;
  }
  input.value = "";
});
