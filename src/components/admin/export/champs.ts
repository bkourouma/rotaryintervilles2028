// Champs des formulaires d’export. Les noms sont les paramètres de `GET /api/admin/export`.
// Les formulaires postent : le champ « Club », libre, ne doit pas finir dans une adresse.
// Aucun champ de recherche libre.
import {
  CODES_FORMULE,
  LIBELLES_CODE_FORMULE,
  LIBELLES_STATUT_DOSSIER,
  LIBELLES_TYPE_DOSSIER,
  STATUTS_DOSSIER,
  TYPES_DOSSIER,
} from "@/server/validation/constantes";

export const ROUTE_EXPORT = "/api/admin/export";
/** Cible des formulaires : relaie vers `ROUTE_EXPORT` sans rien mettre dans l’adresse. */
export const ROUTE_TELECHARGEMENT = "/admin/export/telecharger";
/** Seul code d’erreur que la page d’export lit dans son adresse (`?erreur=`). */
export const ERREUR_FILTRES = "filtres";

export interface ChoixExport {
  nom: "statut" | "formule" | "typeDossier";
  libelle: string;
  /** Ligne sans filtre, de valeur vide. */
  tous: string;
  options: { valeur: string; libelle: string }[];
}

function options<T extends string>(valeurs: readonly T[], libelles: Record<T, string>) {
  return valeurs.map((valeur) => ({ valeur, libelle: libelles[valeur] }));
}

const STATUT: ChoixExport = {
  nom: "statut",
  libelle: "Statut",
  tous: "Tous, annulés compris",
  options: options(STATUTS_DOSSIER, LIBELLES_STATUT_DOSSIER),
};

export interface FichierExport {
  type: "participants" | "clubs";
  titre: string;
  contenu: string;
  choix: ChoixExport[];
  aideClub: string;
  commande: string;
}

export const FICHIERS: readonly FichierExport[] = [
  {
    type: "participants",
    titre: "Participants",
    contenu:
      "Une ligne par participant : coordonnées, formule, tee-shirt, restrictions alimentaires, arrivée, transport, hébergement et payeur.",
    choix: [
      { ...STATUT, libelle: "Statut du dossier" },
      {
        nom: "formule",
        libelle: "Formule",
        tous: "Toutes les formules",
        options: options(CODES_FORMULE, LIBELLES_CODE_FORMULE),
      },
      {
        nom: "typeDossier",
        libelle: "Type d’inscription",
        tous: "Individuelles et groupes",
        options: options(TYPES_DOSSIER, LIBELLES_TYPE_DOSSIER),
      },
    ],
    aideClub: "Facultatif. Le club du participant, en entier ou en partie.",
    commande: "Télécharger",
  },
  {
    type: "clubs",
    titre: "Clubs",
    contenu:
      "Une ligne par inscription de club : ville, contact, nombre de délégués, montant et date de paiement.",
    choix: [STATUT],
    aideClub: "Facultatif. Le nom du club, en entier ou en partie.",
    commande: "Télécharger",
  },
];
