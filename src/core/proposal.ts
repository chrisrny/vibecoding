import { parseItems } from "./layout";
import type { CatalogItem, Placed } from "./placement";
import { type Room, refuse } from "./plan";

// La réponse du modèle est une entrée non fiable : mêmes contrôles que le chargement d'un fichier.
export function parseProposal(text: string, room: Room, catalog: CatalogItem[]): Placed[] {
  try {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      refuse("JSON invalide");
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) refuse("objet attendu");
    return parseItems((parsed as Record<string, unknown>).items, room, catalog);
  } catch (error) {
    throw new Error((error as Error).message.replace(/^Plan refusé/, "Proposition refusée"));
  }
}
