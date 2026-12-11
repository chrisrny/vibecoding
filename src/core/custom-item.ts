import { WALL_HEIGHT } from "./plan";
import type { CatalogItem } from "./placement";

export const MAX_CUSTOM_DIMENSION_CM = 1000;

export type CustomItemInput = {
  name: string;
  width: number;
  depth: number;
  height: number;
  priceCents: number;
  color: string;
};

export function parseEuroToCents(raw: string): number {
  const value = raw.trim();
  if (!value) throw new Error("Prix invalide : une valeur est requise");
  if (value.startsWith("-")) throw new Error("Prix invalide : le montant ne peut pas être négatif");
  const match = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(value);
  if (!match) throw new Error("Prix invalide : saisissez un montant avec au plus deux décimales");
  const euros = Number(match[1]);
  if (euros > 1_000_000) throw new Error("Prix invalide : le montant maximal est de 1 000 000 €");
  const cents = euros * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (cents > 100_000_000) throw new Error("Prix invalide : le montant maximal est de 1 000 000 €");
  return cents;
}

function reject(reason: string): never {
  throw new Error(`Meuble refusé : ${reason}`);
}

export function createCustomItem(input: CustomItemInput, existingCatalog: CatalogItem[]): CatalogItem {
  if (!input || typeof input.name !== "string") reject("nom invalide, texte attendu");
  const name = input.name.trim();
  if (!name) reject("nom vide");
  if (name.length > 60) reject("nom limité à 60 caractères");
  for (const [field, value] of [["largeur", input.width], ["profondeur", input.depth]] as const) {
    if (!Number.isInteger(value) || value < 1 || value > MAX_CUSTOM_DIMENSION_CM) {
      reject(`${field} invalide, entier entre 1 et ${MAX_CUSTOM_DIMENSION_CM} cm attendu`);
    }
  }
  if (!Number.isInteger(input.height) || input.height < 1 || input.height > WALL_HEIGHT) {
    reject(`hauteur invalide, entier entre 1 et ${WALL_HEIGHT} cm attendu`);
  }
  if (!Number.isInteger(input.priceCents) || input.priceCents < 0) reject("prix invalide, entier positif ou nul en centimes attendu");
  if (typeof input.color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(input.color)) reject("couleur invalide, format #RRGGBB attendu");

  const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "meuble";
  const baseId = `perso-${slug}`;
  const ids = new Set(existingCatalog.map(({ id }) => id));
  let id = baseId;
  for (let suffix = 2; ids.has(id); suffix++) id = `${baseId}-${suffix}`;
  return { id, name, width: input.width, depth: input.depth, height: input.height, priceCents: input.priceCents, color: input.color.toUpperCase() };
}
