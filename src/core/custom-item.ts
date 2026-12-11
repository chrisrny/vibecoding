import { WALL_HEIGHT } from "./plan";
import type { CatalogItem } from "./placement";

export type CustomItemInput = Omit<CatalogItem, "id">;

export function parseEuroToCents(raw: string): number {
  const match = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(raw.trim());
  if (!match) throw new Error("Prix invalide : un montant positif avec au plus deux décimales est attendu (ex. 49,99)");
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) throw new Error("Prix invalide : montant trop grand");
  return cents;
}

function reject(reason: string): never {
  throw new Error(`Meuble refusé : ${reason}`);
}

export function createCustomItem(input: CustomItemInput, existingCatalog: CatalogItem[]): CatalogItem {
  if (typeof input.name !== "string") reject("nom invalide");
  const name = input.name.trim();
  if (!name) reject("nom vide");
  for (const [field, value] of [["largeur", input.width], ["profondeur", input.depth]] as const) {
    if (!Number.isSafeInteger(value) || value < 1) reject(`${field} invalide, entier strictement positif en cm attendu`);
  }
  if (!Number.isInteger(input.height) || input.height < 1 || input.height > WALL_HEIGHT) {
    reject(`hauteur invalide, entier entre 1 et ${WALL_HEIGHT} cm attendu`);
  }
  if (!Number.isSafeInteger(input.priceCents) || input.priceCents < 0) reject("prix invalide, entier positif ou nul en centimes attendu");
  if (!/^#[0-9a-fA-F]{6}$/.test(input.color)) reject("couleur invalide, format #RRGGBB attendu");

  const slug = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "meuble";
  const ids = new Set(existingCatalog.map(({ id }) => id));
  let id = `perso-${slug}`;
  for (let suffix = 2; ids.has(id); suffix++) id = `perso-${slug}-${suffix}`;
  return { id, name, width: input.width, depth: input.depth, height: input.height, priceCents: input.priceCents, color: input.color.toUpperCase() };
}
