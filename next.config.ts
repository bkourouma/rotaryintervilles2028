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
  // Le jeton de désabonnement est dans l'adresse. La balise <meta> de la page arrive après les
  // premières ressources demandées : cet en-tête les couvre. Pas « no-referrer », qui enverrait
  // `Origin: null` avec le formulaire sans JavaScript.
  headers: async () => [
    {
      source: "/desabonnement",
      headers: [{ key: "Referrer-Policy", value: "strict-origin" }],
    },
  ],
};

export default nextConfig;
