"use server";

import { quotasConnexion } from "@/server/auth/appelant";
import { lireConfiguration } from "@/server/auth/configuration";
import { compteConnecte, type CompteConnecte } from "@/server/auth/garde";
import { verifierMotDePasse } from "@/server/auth/motDePasse";
import { fermerSession, ouvrirSession } from "@/server/auth/session";
import { reserverTentative } from "@/server/auth/tentatives";
import { db } from "@/server/db";
import { journaliser } from "@/server/journal";
import { echec, erreursZod, type Resultat } from "@/server/types";
import { connexionSchema } from "@/server/validation/comptes";

const CIBLE = "espace-comite";
const ANONYME = "anonyme";
const INDISPONIBLE =
  "La connexion à l’espace du comité est momentanément indisponible. Contactez l’administrateur du site.";
const TROP_DE_TENTATIVES =
  "Trop de tentatives de connexion. Patientez 15 minutes avant de réessayer.";
// Même réponse que le compte soit inconnu, désactivé ou le mot de passe faux.
const IDENTIFIANTS_INCORRECTS = "Adresse e-mail ou mot de passe incorrect.";

/** Vrai une seule fois par fenêtre, pour qu'une attaque ne noie pas le journal. */
async function premierSignalement(sujet: string): Promise<boolean> {
  const { accordee } = await reserverTentative([
    { cle: `signalement:${sujet}`, maximum: 1 },
  ]);
  return accordee;
}

export async function connecterComite(entree: unknown): Promise<Resultat> {
  const saisie = connexionSchema.safeParse(entree);
  if (!saisie.success) return { ok: false, erreurs: erreursZod(saisie.error) };
  const { email, motDePasse } = saisie.data;

  try {
    const configuration = lireConfiguration();
    if (!configuration.valide) {
      if (await premierSignalement("configuration")) {
        console.error(`Connexion du comité refusée : ${configuration.motif}.`);
        await journaliser({
          acteur: ANONYME,
          action: "connexion.indisponible",
          cible: CIBLE,
          details: configuration.motif,
        });
      }
      return echec(INDISPONIBLE);
    }

    const compte = await db.compteComite.findUnique({ where: { email } });
    const quotas = await quotasConnexion(configuration.cle, email, compte);
    const client = quotas[0].cle;
    const reservation = await reserverTentative(quotas);
    if (!reservation.accordee) {
      if (await premierSignalement(reservation.cle)) {
        await journaliser({
          acteur: ANONYME,
          action: "connexion.bloquee",
          cible: CIBLE,
          details: `Limite atteinte (${reservation.cle})`,
        });
      }
      return echec(TROP_DE_TENTATIVES);
    }

    // Aucun retour avant ce calcul : sa durée trahirait un compte inconnu ou désactivé.
    const motDePasseExact = await verifierMotDePasse(motDePasse, compte);
    if (!compte?.actif || !motDePasseExact) {
      // L'adresse saisie n'est pas recopiée : ce peut être un mot de passe égaré.
      const motif = motDePasseExact ? "Compte désactivé" : "Identifiants incorrects";
      await journaliser({
        acteur: ANONYME,
        action: "connexion.echouee",
        cible: compte?.id ?? CIBLE,
        details: `${motif} (${client})`,
      });
      return echec(IDENTIFIANTS_INCORRECTS);
    }

    // Seule cette tentative est rendue : les échecs précédents restent comptés.
    await reservation.liberer();
    await db.compteComite.update({
      where: { id: compte.id },
      data: { derniereConnexionLe: new Date() },
    });
    await journaliser({
      acteur: compte.id,
      action: "connexion.reussie",
      cible: CIBLE,
      details: `Session ouverte (${client})`,
    });
    // Jeton lié à la version lue AVANT la vérification : si le compte a changé
    // entre-temps, la session naît déjà révoquée.
    await ouvrirSession(compte);
    return { ok: true };
  } catch (erreur) {
    // Base indisponible, par exemple : aucun accès n'est accordé.
    // Ni message ni pile : une erreur Prisma peut reprendre les données saisies.
    console.error(
      `Échec de la connexion du comité : ${erreur instanceof Error ? erreur.name : typeof erreur}`,
    );
    return echec(INDISPONIBLE);
  }
}

export async function deconnecterComite(): Promise<Resultat> {
  let compte: CompteConnecte | null = null;
  try {
    compte = await compteConnecte();
  } catch {
    // Base indisponible : la session est tout de même fermée.
  }
  await fermerSession();
  if (compte) {
    try {
      await journaliser({ acteur: compte.acteur, action: "deconnexion", cible: CIBLE });
    } catch (erreur) {
      // La session est déjà fermée : un journal indisponible n'y change rien.
      console.error("Déconnexion du comité non journalisée :", erreur);
    }
  }
  return { ok: true };
}
