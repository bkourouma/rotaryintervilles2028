import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Empêche Next de créer ou modifier AGENTS.md et CLAUDE.md.
  agentRules: false,
  // Désactive aussi les consignes de mise à niveau écrites dans AGENTS.md (actif par défaut).
  experimental: {
    agentUpgrade: false,
  },
  // Racine explicite : évite qu'un lockfile d'un dossier parent soit pris en compte.
  turbopack: {
    root: import.meta.dirname,
  },
};

export default nextConfig;
