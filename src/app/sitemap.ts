import type { MetadataRoute } from "next";

const CHEMINS = [
  "/",
  "/programme",
  "/daloa",
  "/hebergement",
  "/partenaires",
  "/comite",
  "/contact",
  "/mentions-legales",
  "/confidentialite",
  "/inscription",
  "/inscription/club",
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.SITE_URL || "http://localhost:3000";
  return CHEMINS.map((chemin) => ({ url: new URL(chemin, base).toString() }));
}
