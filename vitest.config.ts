import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Un dossier temporaire par lancement, supprimé à la fin.
    globalSetup: ["./tests/server/helpers/temporaire.ts"],
  },
});
