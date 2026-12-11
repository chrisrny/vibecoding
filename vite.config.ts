import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  // Les worktrees des branches parallèles vivent dans le dépôt : leurs tests ne sont pas ceux de cette branche.
  test: { exclude: [...configDefaults.exclude, ".claude/worktrees/**"] },
});
