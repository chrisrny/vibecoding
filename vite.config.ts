import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  server: { strictPort: true, proxy: { "/api": "http://127.0.0.1:8787" } },
  // Les worktrees des branches parallèles vivent dans le dépôt : leurs tests ne sont pas ceux de cette branche.
  test: { exclude: [...configDefaults.exclude, ".claude/worktrees/**"] },
});
