import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, test } from "vitest";
import { createIdeasServer } from "../server/ideas";

const body = { room: { name: "Salon", points: [[0, 0], [300, 0], [300, 200], [0, 200]] }, catalog: [{ id: "a", name: "Lit", width: 100, depth: 50, height: 80, priceCents: 12345, color: "#888888" }], request: "plutôt près de la fenêtre" };
const reply = JSON.stringify({ items: [{ catalogId: "a", x: 0, z: 0, rotation: 0 }] });

let server: ReturnType<typeof createIdeasServer>;
afterEach(() => server?.close());

async function post(provider: ((prompt: string) => Promise<string>) | undefined, payload: unknown = body) {
  server = createIdeasServer(provider);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const res = await fetch(`http://127.0.0.1:${port}/api/ideas`, { method: "POST", body: JSON.stringify(payload) });
  return { status: res.status, json: await res.json() };
}

describe("serveur des idées", () => {
  test("renvoie les meubles du fournisseur, JSON extrait d'un bloc de code", async () => {
    const { status, json } = await post(async () => "Voici :\n```json\n" + reply + "\n```");
    expect(status).toBe(200);
    expect(json).toEqual({ items: [{ catalogId: "a", x: 0, z: 0, rotation: 0 }] });
  });

  test("délai dépassé : 504 avec message", async () => {
    const { status, json } = await post(async () => { throw new DOMException("timeout", "TimeoutError"); });
    expect(status).toBe(504);
    expect(json).toEqual({ error: "L'IA n'a pas répondu en 15 s." });
  });

  test("sans clé : 503 IA non configurée", async () => {
    const { status, json } = await post(undefined);
    expect(status).toBe(503);
    expect(json).toEqual({ error: "IA non configurée" });
  });

  test("le prompt contient la demande, les sommets et le catalogue, sans prix", async () => {
    let prompt = "";
    await post(async (p) => { prompt = p; return reply; });
    expect(prompt).toContain("plutôt près de la fenêtre");
    expect(prompt).toContain("[300,200]");
    expect(prompt).toContain('"id":"a"');
    expect(prompt).not.toContain("12345");
    expect(prompt).not.toContain("Salon");
  });

  test("réponse illisible ou erreur du fournisseur : erreur claire, sans détail", async () => {
    expect((await post(async () => "pas du json")).status).toBe(502);
    const failed = await post(async () => { throw new Error("secret-interne"); });
    expect(failed.status).toBe(502);
    expect(JSON.stringify(failed.json)).not.toContain("secret-interne");
  });

  test("entrée invalide : 400, fournisseur non appelé", async () => {
    let called = false;
    const provider = async () => { called = true; return reply; };
    expect((await post(provider, { ...body, request: "x".repeat(501) })).status).toBe(400);
    expect((await post(provider, { catalog: [] })).status).toBe(400);
    expect(called).toBe(false);
  });
});
