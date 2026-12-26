// Logo d'une entreprise : envoi, remplacement, retrait. Les droits sont vérifiés avant de
// lire le corps de la requête, puis de nouveau dans la transaction qui enregistre.
import { randomBytes } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { AccesRefuseError } from "@/server/erreurs";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exiger } from "@/server/projet/droits";
import { chargerProfil } from "@/server/projet/profil";
import { effacerFichier, obtenirStockage } from "@/server/projet/stockage";

import {
  peutGererSponsors,
  peutVoirSponsors,
  versProfilSponsoring,
  type ProfilSponsoring,
} from "../droits";
import { traiterLogo } from "../image";
import {
  CHAMPS_IMAGE_LOGO,
  choisirDeclinaison,
  imagePrivee,
  type ImageLogo,
} from "./adresses";

type Tx = Prisma.TransactionClient;

export const ENTREPRISE_INTROUVABLE = "Entreprise introuvable.";
export const LOGO_ABSENT = "Cette entreprise n’a pas de logo.";

/** Compte relu dans la transaction : il a pu perdre son habilitation entre-temps. */
export async function exigerGestion(tx: Tx, compteId: string): Promise<void> {
  const profil = await chargerProfil(compteId, tx);
  if (!profil?.actif) throw new AccesRefuseError();
  exiger(peutGererSponsors(versProfilSponsoring(profil)));
}

async function exigerEntreprise(client: Pick<Tx, "entreprise">, id: string): Promise<void> {
  if (!(await client.entreprise.findUnique({ where: { id }, select: { id: true } }))) {
    throw new ErreurMetier(ENTREPRISE_INTROUVABLE);
  }
}

/** À appeler avant de lire le corps de la requête. */
export async function verifierEnvoi(profil: ProfilSponsoring, entrepriseId: string) {
  exiger(peutGererSponsors(profil));
  await exigerEntreprise(db, entrepriseId);
}

/** Supprime l'enregistrement et rend les fichiers à effacer APRÈS la transaction. */
async function detacherLogo(tx: Tx, entrepriseId: string): Promise<string[]> {
  const ancien = await tx.logoSponsor.findUnique({
    where: { entrepriseId },
    select: { id: true, declinaisons: { select: { nomStockage: true } } },
  });
  if (!ancien) return [];
  await tx.logoSponsor.delete({ where: { id: ancien.id } });
  return ancien.declinaisons.map(({ nomStockage }) => nomStockage);
}

const effacer = (noms: string[]) => Promise.all(noms.map(effacerFichier));

/**
 * Contrôle et décline l'image, écrit les fichiers, puis remplace le logo. L'identifiant est
 * toujours neuf : l'ancienne adresse publique cesse de répondre. Si quoi que ce soit échoue,
 * les nouveaux fichiers sont effacés et l'ancien logo reste en place.
 */
export async function enregistrerLogo(
  profil: ProfilSponsoring,
  entrepriseId: string,
  recu: { nom: string; contenu: Uint8Array },
): Promise<{ logo: ImageLogo | null }> {
  await verifierEnvoi(profil, entrepriseId);
  const { declinaisons: images, tresClair } = await traiterLogo(recu);

  const ecrits: string[] = [];
  let resultat: { logo: ImageLogo | null; anciens: string[] };
  try {
    const declinaisons: Prisma.DeclinaisonLogoCreateWithoutLogoInput[] = [];
    for (const { contenu, ...image } of images) {
      const nomStockage = randomBytes(16).toString("hex");
      await obtenirStockage().ecrire(nomStockage, contenu);
      ecrits.push(nomStockage);
      declinaisons.push({ ...image, nomStockage, tailleOctets: contenu.byteLength });
    }
    resultat = await db.$transaction(async (tx) => {
      await exigerGestion(tx, profil.id);
      await exigerEntreprise(tx, entrepriseId);
      const anciens = await detacherLogo(tx, entrepriseId);
      const logo = await tx.logoSponsor.create({
        data: {
          id: randomBytes(16).toString("hex"),
          entrepriseId,
          tresClair,
          declinaisons: { create: declinaisons },
        },
        select: CHAMPS_IMAGE_LOGO,
      });
      await journaliser(
        {
          acteur: profil.id,
          action: anciens.length > 0 ? "SPONSOR_LOGO_REMPLACE" : "SPONSOR_LOGO_AJOUTE",
          cible: entrepriseId,
        },
        tx,
      );
      return { logo: imagePrivee(entrepriseId, logo), anciens };
    });
  } catch (erreur) {
    await effacer(ecrits);
    throw erreur;
  }
  await effacer(resultat.anciens);
  return { logo: resultat.logo };
}

/** Le sponsor quitte aussitôt le site public : sans logo, il n'y figure pas. */
export async function retirerLogo(profil: ProfilSponsoring, entrepriseId: string) {
  const anciens = await db.$transaction(async (tx) => {
    await exigerGestion(tx, profil.id);
    await exigerEntreprise(tx, entrepriseId);
    const noms = await detacherLogo(tx, entrepriseId);
    if (noms.length === 0) throw new ErreurMetier(LOGO_ABSENT);
    await journaliser(
      { acteur: profil.id, action: "SPONSOR_LOGO_RETIRE", cible: entrepriseId },
      tx,
    );
    return noms;
  });
  await effacer(anciens);
  return {};
}

/** Fichier du logo d'une entreprise, à toute étape, pour un habilité ; sinon `null`. */
export async function fichierPrive(
  profil: ProfilSponsoring,
  entrepriseId: string,
  taille: string | null,
): Promise<string | null> {
  exiger(peutVoirSponsors(profil));
  const logo = await db.logoSponsor.findUnique({
    where: { entrepriseId },
    select: { declinaisons: true },
  });
  return choisirDeclinaison(logo?.declinaisons ?? [], taille)?.nomStockage ?? null;
}
