// Menu de l’espace du comité : ce fichier est le seul à modifier pour ajouter une entrée.
// À lire côté serveur : le navigateur ne reçoit que les liens permis au compte.
import { cache } from "react";

import type { RoleComite } from "@/server/validation/constantes";

import { ACCUEIL_COMITE } from "./url";

/** Groupes du menu, dans leur ordre d’affichage. Un groupe sans entrée permise n’apparaît pas. */
export const GROUPES = [
  { cle: "inscriptions", titre: "Inscriptions" },
  { cle: "organisation", titre: "Organisation" },
  { cle: "finances", titre: "Finances" },
  { cle: "communication", titre: "Communication" },
  { cle: "comite", titre: "Comité" },
] as const;

export type CleGroupe = (typeof GROUPES)[number]["cle"];

/** Nombres que la coque sait afficher en pastille (voir `Coque` et `pastilles.ts`). */
export type CleCompteur = "aVerifier" | "nonLues" | "aApprouver";

/** `null` : rien à montrer (lecture refusée, en échec, ou sans objet pour ce compte). */
export type NombresMenu = Record<CleCompteur, number | null>;

export interface LienComite {
  href: string;
  libelle: string;
  /** Pastille : le nombre à traiter. */
  compteur?: CleCompteur;
  /** Entrées permises placées sous celle-ci : elles lui prennent le surlignage. */
  couvertes?: string[];
  /** Onglet de la barre basse du téléphone, avec ce dessin. Trois au plus. */
  pictogramme?: "tableau" | "paiements" | "dossiers";
}

export interface EntreeMenu extends LienComite {
  /** Sans groupe : en tête du menu, sans titre. */
  groupe?: CleGroupe;
  /** Droit requis ; sans lui, tout membre connecté voit l’entrée. */
  role?: RoleComite;
  /** Habilitation requise en plus du rôle ; un administrateur l’a toujours. */
  droit?: "sponsoring";
}

/**
 * Habilitations du compte de la requête, posées par la mise en page : la coque ne transmet que
 * le rôle. Sans elles, l’entrée reste masquée.
 */
export const droitsDuCompte = cache((): { sponsoring: boolean } => ({ sponsoring: false }));

export const ENTREES: readonly EntreeMenu[] = [
  { href: ACCUEIL_COMITE, libelle: "Tableau de bord", pictogramme: "tableau" },
  { href: "/admin/notifications", libelle: "Notifications", compteur: "nonLues" },
  {
    href: "/admin/paiements",
    libelle: "Paiements",
    groupe: "inscriptions",
    pictogramme: "paiements",
    compteur: "aVerifier",
  },
  { href: "/admin/dossiers", libelle: "Dossiers", groupe: "inscriptions", pictogramme: "dossiers" },
  { href: "/admin/clubs", libelle: "Clubs", groupe: "inscriptions" },
  { href: "/admin/export", libelle: "Export", groupe: "inscriptions" },
  { href: "/admin/partenariats", libelle: "Partenariats", groupe: "organisation", droit: "sponsoring" },
  { href: "/admin/projet", libelle: "Projet", groupe: "organisation" },
  { href: "/admin/projet/activites", libelle: "Activités", groupe: "organisation" },
  { href: "/admin/projet/jalons", libelle: "Jalons", groupe: "organisation" },
  { href: "/admin/projet/reunions", libelle: "Réunions", groupe: "organisation" },
  { href: "/admin/projet/commissions", libelle: "Commissions", groupe: "organisation" },
  { href: "/admin/documents", libelle: "Documents", groupe: "organisation" },
  { href: "/admin/finances", libelle: "Budget", groupe: "finances" },
  {
    href: "/admin/finances/depenses",
    libelle: "Dépenses",
    groupe: "finances",
    compteur: "aApprouver",
  },
  { href: "/admin/finances/recettes", libelle: "Recettes", groupe: "finances" },
  { href: "/admin/finances/tresorerie", libelle: "Trésorerie", groupe: "finances" },
  { href: "/admin/finances/rapports", libelle: "Rapports", groupe: "finances" },
  { href: "/admin/sponsors", libelle: "Sponsors", groupe: "finances" },
  { href: "/admin/messages", libelle: "Messages reçus", groupe: "communication" },
  { href: "/admin/communication", libelle: "Envois", groupe: "communication" },
  { href: "/admin/communication/modeles", libelle: "Modèles", groupe: "communication" },
  { href: "/admin/mon-profil", libelle: "Mon profil", groupe: "comite" },
  { href: "/admin/annuaire", libelle: "Annuaire", groupe: "comite" },
  { href: "/admin/comptes", libelle: "Comptes", groupe: "comite", role: "ADMINISTRATEUR" },
];

export const MON_COMPTE = "/admin/mon-compte";

export interface GroupeMenu {
  cle: CleGroupe | "tete";
  titre: string | null;
  liens: LienComite[];
}

export interface NavigationComite {
  /** Barre basse du téléphone. */
  principaux: LienComite[];
  /** Le reste : panneau « Plus » du téléphone. */
  secondaires: LienComite[];
  /** Barre latérale : toutes les entrées permises, par groupe. */
  groupes: GroupeMenu[];
  /** Les mêmes sans les onglets de la barre basse, pour le panneau « Plus ». */
  groupesPlus: GroupeMenu[];
}

function grouper(liens: readonly (LienComite & Pick<EntreeMenu, "groupe">)[]): GroupeMenu[] {
  return [{ cle: "tete" as const, titre: null }, ...GROUPES]
    .map(({ cle, titre }) => ({
      cle,
      titre,
      liens: liens.filter((lien) => (lien.groupe ?? "tete") === cle).map(sansGroupe),
    }))
    .filter((groupe) => groupe.liens.length > 0);
}

// Ni le droit ni le groupe ne partent avec le lien.
function sansGroupe({ href, libelle, compteur, pictogramme, couvertes }: LienComite): LienComite {
  return { href, libelle, compteur, pictogramme, couvertes };
}

export function navigationPour(
  role: RoleComite,
  entrees: readonly EntreeMenu[] = ENTREES,
  droits = droitsDuCompte(),
): NavigationComite {
  const permises = entrees.filter(
    (entree) =>
      (!entree.role || entree.role === role) &&
      (!entree.droit || role === "ADMINISTRATEUR" || droits[entree.droit]),
  );
  const adresses = [...permises.map(({ href }) => href), MON_COMPTE];
  const liens = permises.map((entree) => {
    // L’accueil n’est courant que sur sa propre page : rien à lui retirer.
    const couvertes =
      entree.href === ACCUEIL_COMITE
        ? []
        : adresses.filter((href) => href.startsWith(`${entree.href}/`));
    return couvertes.length > 0 ? { ...entree, couvertes } : entree;
  });
  const secondaires = liens.filter((lien) => !lien.pictogramme);
  return {
    principaux: liens.filter((lien) => lien.pictogramme).map(sansGroupe),
    secondaires: secondaires.map(sansGroupe),
    groupes: grouper(liens),
    groupesPlus: grouper(secondaires),
  };
}
