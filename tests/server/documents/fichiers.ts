/**
 * Vrais fichiers et vraies requêtes pour les tests des documents : `STORAGE_DIR` est un
 * dossier temporaire, le dépôt passe par les routes. À importer après `./helpers`, qui
 * doit être simulé à la place de `next/headers`.
 */
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { GET as routeTelechargement } from "@/app/api/documents/[id]/route";
import { POST as routeVersion } from "@/app/api/documents/[id]/versions/route";
import { POST as routeDepot } from "@/app/api/documents/route";

const HOTE = "daloa.example.test";

export async function ouvrirStockage(): Promise<string> {
  const dossier = await mkdtemp(join(tmpdir(), "documents-"));
  process.env.STORAGE_DIR = dossier;
  return dossier;
}

export const fermerStockage = (dossier: string) =>
  rm(dossier, { recursive: true, force: true });

export const fichiersSurDisque = async () => (await readdir(process.env.STORAGE_DIR!)).sort();

export const contenuPdf = (marque = "a") => `%PDF-1.7\n% ${marque}\n%%EOF\n`;

type Champs = Record<string, string | string[]>;

function formulaire(champs: Champs, nom: string, contenu: string | Uint8Array<ArrayBuffer>) {
  const corps = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) {
    for (const v of [valeur].flat()) corps.append(cle, v);
  }
  corps.append("fichier", new File([contenu], nom));
  return corps;
}

interface Envoi {
  champs?: Champs;
  nom?: string;
  contenu?: string | Uint8Array<ArrayBuffer>;
  origine?: string;
}

function requete(
  chemin: string,
  { champs = {}, nom = "rapport.pdf", contenu = contenuPdf(), origine = HOTE }: Envoi,
) {
  return new Request(`https://${HOTE}${chemin}`, {
    method: "POST",
    headers: { host: HOTE, origin: `https://${origine}` },
    body: formulaire(champs, nom, contenu),
  });
}

const parametres = (id: string) => ({ params: Promise.resolve({ id }) });

export async function deposer(envoi: Envoi = {}) {
  const champs = { titre: "Rapport fictif", espace: "commun", ...envoi.champs };
  const reponse = await routeDepot(requete("/api/documents", { ...envoi, champs }));
  return { statut: reponse.status, corps: await reponse.json() };
}

export async function envoyerVersion(id: string, envoi: Envoi = {}) {
  const reponse = await routeVersion(
    requete(`/api/documents/${id}/versions`, envoi),
    parametres(id),
  );
  return { statut: reponse.status, corps: await reponse.json() };
}

export function telecharger(id: string, version?: string | number) {
  const suite = version === undefined ? "" : `?version=${version}`;
  return routeTelechargement(
    new Request(`https://${HOTE}/api/documents/${id}${suite}`),
    parametres(id),
  );
}
