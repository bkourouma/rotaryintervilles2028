// Comptes du comité. Ce module ne vérifie AUCUN droit : l'appelant doit l'avoir
// fait. Ne jamais y ajouter "use server". Un compte n'est jamais supprimé : le
// journal d'audit et `Paiement.validePar` portent son identifiant.
import type { Prisma } from "@/generated/prisma/client";
import type { Porteur } from "@/server/auth/jetons";
import { hacherMotDePasse, verifierMotDePasse } from "@/server/auth/motDePasse";
import { reserverTentative } from "@/server/auth/tentatives";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { estCollisionUnicite } from "@/server/reference";
import type { ChangementMotDePasse, CreationCompte } from "@/server/validation/comptes";
import type { RoleComite } from "@/server/validation/constantes";

export const MAX_CHANGEMENTS = 5;

export const MESSAGES_COMPTE = {
  EMAIL_UTILISE: "Un compte utilise déjà cette adresse e-mail.",
  INTROUVABLE: "Compte introuvable.",
  DEJA_DESACTIVE: "Ce compte est déjà désactivé.",
  DEJA_ACTIF: "Ce compte est déjà actif.",
  DERNIER_ADMINISTRATEUR:
    "Ce compte est le dernier administrateur actif\u00A0: il ne peut pas être désactivé.",
  SON_PROPRE_COMPTE:
    "Pour votre propre compte, utilisez le changement de mot de passe, qui demande l’ancien.",
  ANCIEN_INCORRECT: "L’ancien mot de passe est incorrect.",
  IDENTIQUE: "Choisissez un mot de passe différent de l’ancien.",
  TROP_DE_CHANGEMENTS: "Trop de tentatives. Patientez 15 minutes avant de réessayer.",
  MODIFIE_ENTRE_TEMPS: "Votre compte vient d’être modifié. Reconnectez-vous.",
} as const;

// Ni empreinte ni sel : ils ne quittent jamais ce module et la connexion.
const VUE = {
  id: true,
  email: true,
  nom: true,
  role: true,
  actif: true,
  derniereConnexionLe: true,
  createdAt: true,
} satisfies Prisma.CompteComiteSelect;

export type CompteVue = Prisma.CompteComiteGetPayload<{ select: typeof VUE }>;

export function listerComptes(): Promise<CompteVue[]> {
  return db.compteComite.findMany({
    orderBy: [{ actif: "desc" }, { nom: "asc" }, { id: "asc" }],
    select: VUE,
  });
}

/** Nom de chaque compte par identifiant, comptes désactivés compris. */
export async function nomsDesComptes(ids?: string[]): Promise<Record<string, string>> {
  const comptes = await db.compteComite.findMany({
    where: ids && { id: { in: ids } },
    select: { id: true, nom: true },
  });
  return Object.fromEntries(comptes.map(({ id, nom }) => [id, nom]));
}

/** Crée un compte. Le tout premier est toujours ADMINISTRATEUR ; sinon MEMBRE par défaut. */
export async function creerCompte(
  { email, nom, role = "MEMBRE", motDePasse }: CreationCompte,
  acteur: string,
): Promise<{ id: string; role: RoleComite }> {
  const secret = await hacherMotDePasse(motDePasse);
  try {
    return await db.$transaction(async (tx) => {
      // L'écriture vient en premier : elle verrouille la base, donc le décompte
      // qui suit tient compte de toute création concurrente.
      const { id } = await tx.compteComite.create({ data: { email, nom, role, ...secret } });
      const premier = (await tx.compteComite.count()) === 1;
      const retenu = premier ? "ADMINISTRATEUR" : role;
      if (retenu !== role) {
        await tx.compteComite.update({ where: { id }, data: { role: retenu } });
      }
      await journaliser(
        { acteur, action: "COMPTE_CREE", cible: id, details: `rôle ${retenu}` },
        tx,
      );
      return { id, role: retenu };
    });
  } catch (erreur) {
    if (estCollisionUnicite(erreur)) {
      throw new ErreurMetier(MESSAGES_COMPTE.EMAIL_UTILISE, "email");
    }
    throw erreur;
  }
}

async function basculer(
  id: string,
  actif: boolean,
  acteur: string,
  dejaFait: string,
): Promise<void> {
  await db.$transaction(async (tx) => {
    // Écriture d'abord, contrôle ensuite : deux désactivations simultanées se
    // suivent, et la seconde voit la première.
    const { count } = await tx.compteComite.updateMany({
      where: { id, actif: !actif },
      // Une réactivation ne doit pas faire revivre les anciennes sessions.
      data: { actif, versionSession: { increment: 1 } },
    });
    if (count === 0) {
      const existe = await tx.compteComite.count({ where: { id } });
      throw new ErreurMetier(existe ? dejaFait : MESSAGES_COMPTE.INTROUVABLE);
    }
    if (!actif) {
      const administrateurs = await tx.compteComite.count({
        where: { role: "ADMINISTRATEUR", actif: true },
      });
      if (administrateurs === 0) {
        throw new ErreurMetier(MESSAGES_COMPTE.DERNIER_ADMINISTRATEUR);
      }
    }
    const action = actif ? "COMPTE_REACTIVE" : "COMPTE_DESACTIVE";
    await journaliser({ acteur, action, cible: id }, tx);
  });
}

/** Coupe aussitôt toutes les sessions du compte. */
export function desactiverCompte(id: string, acteur: string): Promise<void> {
  return basculer(id, false, acteur, MESSAGES_COMPTE.DEJA_DESACTIVE);
}

export function reactiverCompte(id: string, acteur: string): Promise<void> {
  return basculer(id, true, acteur, MESSAGES_COMPTE.DEJA_ACTIF);
}

/** Remplace le mot de passe d'un AUTRE compte et coupe toutes ses sessions. */
export async function reinitialiserMotDePasse(
  id: string,
  motDePasse: string,
  acteur: string,
): Promise<void> {
  // Sinon une session détournée suffirait à s'approprier le compte.
  if (id === acteur) throw new ErreurMetier(MESSAGES_COMPTE.SON_PROPRE_COMPTE);
  const secret = await hacherMotDePasse(motDePasse);
  await db.$transaction(async (tx) => {
    const { count } = await tx.compteComite.updateMany({
      where: { id },
      data: { ...secret, versionSession: { increment: 1 } },
    });
    if (count === 0) throw new ErreurMetier(MESSAGES_COMPTE.INTROUVABLE);
    await journaliser({ acteur, action: "COMPTE_MOT_DE_PASSE_REINITIALISE", cible: id }, tx);
  });
}

/**
 * Change le mot de passe de son propre compte et révoque toutes ses sessions.
 * Renvoie de quoi rouvrir la session en cours.
 */
export async function changerMotDePasse(
  id: string,
  { ancienMotDePasse, nouveauMotDePasse }: ChangementMotDePasse,
): Promise<Porteur> {
  const reservation = await reserverTentative([
    { cle: `changement:${id}`, maximum: MAX_CHANGEMENTS },
  ]);
  if (!reservation.accordee) throw new ErreurMetier(MESSAGES_COMPTE.TROP_DE_CHANGEMENTS);

  const compte = await db.compteComite.findUniqueOrThrow({ where: { id } });
  if (!(await verifierMotDePasse(ancienMotDePasse, compte))) {
    await journaliser({ acteur: id, action: "COMPTE_ANCIEN_MOT_DE_PASSE_REFUSE", cible: id });
    throw new ErreurMetier(MESSAGES_COMPTE.ANCIEN_INCORRECT, "ancienMotDePasse");
  }
  await reservation.liberer();
  if (nouveauMotDePasse.normalize("NFC") === ancienMotDePasse.normalize("NFC")) {
    throw new ErreurMetier(MESSAGES_COMPTE.IDENTIQUE, "nouveauMotDePasse");
  }

  const secret = await hacherMotDePasse(nouveauMotDePasse);
  const { versionSession } = compte;
  await db.$transaction(async (tx) => {
    // Rien n'est écrit si le compte a été désactivé ou réinitialisé entre-temps.
    const { count } = await tx.compteComite.updateMany({
      where: { id, actif: true, versionSession },
      data: { ...secret, versionSession: { increment: 1 } },
    });
    if (count === 0) throw new ErreurMetier(MESSAGES_COMPTE.MODIFIE_ENTRE_TEMPS);
    await journaliser({ acteur: id, action: "COMPTE_MOT_DE_PASSE_CHANGE", cible: id }, tx);
  });
  return { id, versionSession: versionSession + 1 };
}
