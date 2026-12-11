// Types minimaux de Node, faute de @types/node (dépendance à valider). À supprimer si elle est ajoutée.
declare module "node:http" {
  export interface IncomingMessage extends AsyncIterable<string> {
    method?: string;
    url?: string;
  }
  export interface ServerResponse {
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

declare const process: {
  argv: string[];
  env: Record<string, string | undefined>;
  loadEnvFile(): void;
};

interface ImportMeta {
  filename: string;
}
