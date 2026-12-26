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
    // Sous charge (suite complète), certains tests dépassent les 5 s par défaut.
    testTimeout: 20_000,
    hookTimeout: 20_000,
    include: ["tests/**/*.test.ts"],
    // Un dossier temporaire par lancement, supprimé à la fin.
    globalSetup: ["./tests/server/helpers/temporaire.ts"],
  },
});
