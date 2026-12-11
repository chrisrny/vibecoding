import { connect } from "node:net";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createIdeasServer, remoteProvider } from "../server/ideas";

const body = { room: { name: "Salon", points: [[0, 0], [300, 0], [300, 200], [0, 200]] }, catalog: [{ id: "a", name: "Lit", width: 100, depth: 50, height: 80, priceCents: 12345, color: "#888888" }], request: "plutôt près de la fenêtre" };
const reply = JSON.stringify({ items: [{ catalogId: "a", x: 0, z: 0, rotation: 0 }] });

let server: ReturnType<typeof createIdeasServer>;
afterEach(() => server?.close());

async function start(provider: ((prompt: string) => Promise<string>) | undefined) {
  server = createIdeasServer(provider);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return (server.address() as { port: number }).port;
}

async function post(provider: ((prompt: string) => Promise<string>) | undefined, payload: unknown = body, init: RequestInit = {}) {
  const port = await start(provider);
  const res = await fetch(`http://127.0.0.1:${port}/api/ideas`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
    ...init,
  });
  return { status: res.status, json: await res.json() };
}

// Requête brute, pour les en-têtes que fetch ne laisse pas maîtriser et les coupures en cours d'envoi.
function raw(port: number, text: string, keepOpen = false): Promise<string> {
  return new Promise((resolve) => {
    let out = "";
    const socket = connect(port, "127.0.0.1", () => {
      socket.write(text);
      if (keepOpen) setTimeout(() => socket.destroy(), 50);
    });
    socket.on("data", (chunk) => (out += new TextDecoder().decode(chunk)));
    socket.on("error", () => {});
    socket.on("close", () => resolve(out));
  });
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

  test("404 : mauvaise méthode ou mauvaise URL", async () => {
    const port = await start(async () => reply);
    expect((await fetch(`http://127.0.0.1:${port}/api/ideas`)).status).toBe(404);
    expect((await fetch(`http://127.0.0.1:${port}/autre`, { method: "POST" })).status).toBe(404);
  });

  test("JSON invalide : 400", async () => {
    expect((await post(async () => reply, "{pas du json")).status).toBe(400);
  });

  test("corps trop grand : 413, compté en octets", async () => {
    expect((await post(async () => reply, "x".repeat(100_001))).status).toBe(413);
    expect((await post(async () => reply, "é".repeat(60_000))).status).toBe(413);
  });

  test("le client coupe en plein envoi : le serveur survit", async () => {
    const port = await start(async () => reply);
    await raw(port, `POST /api/ideas HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nContent-Type: application/json\r\nContent-Length: 1000\r\n\r\n{"room"`, true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const res = await fetch(`http://127.0.0.1:${port}/api/ideas`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    expect(res.status).toBe(200);
  });

  test("Content-Type autre que application/json : 415, paramètres permis", async () => {
    const refused = await post(async () => reply, body, { headers: { "Content-Type": "text/plain" } });
    expect(refused.status).toBe(415);
    const accepted = await post(async () => reply, body, { headers: { "Content-Type": "application/json; charset=utf-8" } });
    expect(accepted.status).toBe(200);
  });

  test("OPTIONS : 404 sans CORS, Content-Type absent : 415, casse acceptée", async () => {
    const port = await start(async () => reply);
    const options = await fetch(`http://127.0.0.1:${port}/api/ideas`, { method: "OPTIONS" });
    expect(options.status).toBe(404);
    expect(options.headers.has("access-control-allow-origin")).toBe(false);
    const absent = await fetch(`http://127.0.0.1:${port}/api/ideas`, { method: "POST", body: JSON.stringify(body) });
    expect(absent.status).toBe(415);
    const accepted = await fetch(`http://127.0.0.1:${port}/api/ideas`, { method: "POST", headers: { "Content-Type": "Application/JSON" }, body: JSON.stringify(body) });
    expect(accepted.status).toBe(200);
  });

  test("Host absent en HTTP/1.0 ou IPv6 refusé", async () => {
    const port = await start(async () => reply);
    const content = JSON.stringify(body);
    const request = (host: string) => `POST /api/ideas HTTP/1.1\r\nHost: ${host}\r\nContent-Type: application/json\r\nContent-Length: ${new TextEncoder().encode(content).length}\r\nConnection: close\r\n\r\n${content}`;
    expect(await raw(port, `POST http://127.0.0.1:${port}/api/ideas HTTP/1.0\r\nContent-Type: application/json\r\nContent-Length: ${new TextEncoder().encode(content).length}\r\n\r\n${content}`)).toContain("403");
    expect(await raw(port, request("[::1]:5173")).then((response) => response)).toContain("403");
  });

  test("Host inconnu : 403 (DNS rebinding), fournisseur non appelé", async () => {
    let called = false;
    const port = await start(async () => { called = true; return reply; });
    const content = JSON.stringify(body);
    const head = (host: string) => `POST /api/ideas HTTP/1.1\r\nHost: ${host}\r\nContent-Type: application/json\r\nContent-Length: ${new TextEncoder().encode(content).length}\r\nConnection: close\r\n\r\n${content}`;
    expect(await raw(port, head("evil.example"))).toContain("403");
    expect(await raw(port, head("localhost:5173"))).toContain("200");
    expect(await raw(port, head(`localhost:${port}`))).toContain("200");
    expect(called).toBe(true);
  });

  test("room.points et catalog mal formés : 400, fournisseur non appelé", async () => {
    let called = false;
    const provider = async () => { called = true; return reply; };
    expect((await post(provider, { ...body, room: { points: [[0, 0], [1.5, 2]] } })).status).toBe(400);
    expect((await post(provider, { ...body, room: { points: [[0, 0, 1]] } })).status).toBe(400);
    expect((await post(provider, { ...body, room: { points: ["ab"] } })).status).toBe(400);
    expect((await post(provider, { ...body, catalog: [null] })).status).toBe(400);
    expect((await post(provider, { ...body, catalog: ["x"] })).status).toBe(400);
    expect(called).toBe(false);
  });

  test("échec du fournisseur : seul le nom de l'erreur est journalisé", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await post(async () => { throw new Error("secret-interne"); });
    expect(log).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret-interne");
    expect(log.mock.calls[0].join(" ")).toContain("Error");
    log.mockRestore();
  });

  test("le fournisseur rejette avec null ou undefined : 502, le serveur répond encore", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const value of [null, undefined]) {
      const port = await start(() => Promise.reject(value));
      const send = () => fetch(`http://127.0.0.1:${port}/api/ideas`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      expect((await send()).status).toBe(502);
      expect((await send()).status).toBe(502);
      server.close();
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    log.mockRestore();
  });

  test("exception imprévue : 500 générique, seul le nom journalisé, le serveur répond encore", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    log.mockImplementationOnce(() => { throw new TypeError("secret-interne"); });
    const port = await start(async () => { throw new Error("x"); });
    const send = () => fetch(`http://127.0.0.1:${port}/api/ideas`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const first = await send();
    expect(first.status).toBe(500);
    expect(JSON.stringify(await first.json())).not.toContain("secret-interne");
    expect((await send()).status).toBe(502);
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret-interne");
    log.mockRestore();
  });

  test("413 : Connection: close pour ne pas relire un corps énorme", async () => {
    const port = await start(async () => reply);
    const res = await fetch(`http://127.0.0.1:${port}/api/ideas`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "x".repeat(100_001) });
    expect(res.status).toBe(413);
    expect(res.headers.get("connection")).toBe("close");
  });
});

describe("remoteProvider", () => {
  afterEach(() => vi.unstubAllGlobals());

  test("clé dans x-api-key seulement, max_tokens et signal présents", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: "text", text: "ok" }] })));
    vi.stubGlobal("fetch", fetchMock);
    expect(await remoteProvider("cle-test")("prompt")).toBe("ok");
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit & { headers: Record<string, string> }];
    expect(init.headers["x-api-key"]).toBe("cle-test");
    expect(init.body as string).not.toContain("cle-test");
    expect(JSON.parse(init.body as string).max_tokens).toBe(1024);
    expect(init.signal).toBeDefined();
  });

  test("réponse non ok : erreur", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
    await expect(remoteProvider("cle-test")("prompt")).rejects.toThrow("HTTP 500");
  });
});
