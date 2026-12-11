// Types minimaux de Node, faute de @types/node (dépendance à valider). À supprimer si elle est ajoutée.
declare module "node:http" {
  export interface IncomingMessage extends AsyncIterable<Uint8Array> {
    method?: string;
    url?: string;
    headers: Record<string, string | undefined>;
  }
  export interface ServerResponse {
    headersSent: boolean;
    writeHead(status: number, headers: Record<string, string>): void;
    end(data: string): void;
  }
  export interface Server {
    listen(port: number, host: string, callback?: () => void): Server;
    address(): { port: number } | string | null;
    close(): void;
  }
  export function createServer(listener: (req: IncomingMessage, res: ServerResponse) => void): Server;
}

declare module "node:net" {
  export interface Socket {
    write(data: string): void;
    destroy(): void;
    on(event: "data", listener: (chunk: Uint8Array) => void): Socket;
    on(event: "close" | "error", listener: () => void): Socket;
  }
  export function connect(port: number, host: string, listener?: () => void): Socket;
}

declare const process: {
  argv: string[];
  env: Record<string, string | undefined>;
  loadEnvFile(): void;
};

interface ImportMeta {
  filename: string;
}
