import { createServer, type ServerResponse, type Server } from "node:http";

type Provider = (prompt: string) => Promise<string>;

const MAX_REQUEST = 500;
const MAX_BODY = 100_000;
const TIMEOUT_MS = 15_000;

const send = (res: ServerResponse, status: number, data: unknown) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
};

export function buildPrompt(points: unknown, catalog: any[], request: string): string {
  const furniture = catalog.map(({ id, name, width, depth, height }) => ({ id, name, width, depth, height }));
  return [
    "Propose un aménagement de pièce. Longueurs en centimètres entiers, repère vu du dessus (x vers la droite, z vers le bas).",
    `Sommets de la pièce, dans l'ordre (angles droits) : ${JSON.stringify(points)}`,
    "Catalogue (width selon x et depth selon z à rotation 0) :",
    ...furniture.map((f) => JSON.stringify(f)),
    "Un meuble placé : catalogId (du catalogue uniquement), x et z (coin min de l'emprise, entiers), rotation parmi 0, 90, 180, 270.",
    "Les meubles restent dans la pièce et ne se chevauchent pas.",
    request ? `Demande : ${request}` : "",
    'Réponds uniquement par un objet JSON {"items": [{"catalogId": "...", "x": 0, "z": 0, "rotation": 0}]}.',
  ].filter(Boolean).join("\n");
}

// Le modèle entoure parfois le JSON de texte ou d'un bloc de code.
function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("pas de JSON");
  return JSON.parse(text.slice(start, end + 1));
}

export function createIdeasServer(provider: Provider | undefined): Server {
  return createServer(async (req, res) => {
    if (req.method !== "POST" || req.url !== "/api/ideas") return send(res, 404, { error: "Route inconnue." });
    if (!provider) return send(res, 503, { error: "IA non configurée" });
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > MAX_BODY) return send(res, 413, { error: "Requête trop grande." });
    }
    let input: any;
    try {
      input = JSON.parse(raw);
    } catch {
      return send(res, 400, { error: "JSON invalide." });
    }
    const { room, catalog, request = "" } = input ?? {};
    if (!Array.isArray(room?.points) || !Array.isArray(catalog) || typeof request !== "string") {
      return send(res, 400, { error: "Requête invalide : room, catalog et request attendus." });
    }
    if (request.length > MAX_REQUEST) return send(res, 400, { error: `Demande trop longue (${MAX_REQUEST} caractères au plus).` });
    try {
      const items = (extractJson(await provider(buildPrompt(room.points, catalog, request))) as any)?.items;
      if (!Array.isArray(items)) throw new Error("pas d'items");
      send(res, 200, { items });
    } catch (error) {
      if ((error as Error).name === "TimeoutError") return send(res, 504, { error: "L'IA n'a pas répondu en 15 s." });
      send(res, 502, { error: "L'IA a échoué ou sa réponse est illisible." });
    }
  });
}

// Un seul appel par requête, aucune relance.
export function remoteProvider(apiKey: string): Provider {
  return async (prompt) => {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: "claude-haiku-5-5",
        max_tokens: 1024,
        thinking: { type: "disabled" },
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { content: { type: string; text?: string }[] };
    return data.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  };
}

if (import.meta.filename === process.argv[1]) {
  try {
    process.loadEnvFile();
  } catch {}
  const key = process.env.AI_API_KEY;
  createIdeasServer(key ? remoteProvider(key) : undefined).listen(8787, "127.0.0.1", () => {
    console.log(`Serveur des idées sur http://localhost:8787 (${key ? "clé présente" : "IA non configurée"})`);
  });
}
