// Ce que les écrans d’édition d’un profil affichent et envoient. Module pur, importable côté
// navigateur : les droits et la publication restent décidés par le serveur.
import { formatTelephone } from "@/components/admin/format";
import type { FicheProfil } from "@/server/profils/lectures";
import { manquesProfil } from "@/server/profils/completude";
import {
  ELEMENTS_REQUIS,
  LIBELLES_ELEMENT_REQUIS,
  LONGUEUR_MIN_BIOGRAPHIE,
  LONGUEURS_MAX,
  TAILLE_MAX_PHOTO,
  type ElementRequis,
} from "@/server/profils/constantes";
import { nettoyerTexte } from "@/server/profils/validation";

/** Champs du formulaire, tous affichés, donc tous envoyés (absent = inchangé, vide = effacé). */
export const CHAMPS_PROFIL = [
  "nom",
  "prenoms",
  "fonctionComite",
  "clubRotary",
  "biographie",
  "civilite",
  "fonctionClub",
  "classification",
  "ville",
  "anneeEntreeRotary",
  "distinctions",
  "telephone",
  "emailContact",
  "whatsapp",
] as const;
export type ChampProfil = (typeof CHAMPS_PROFIL)[number];
export type ValeursProfil = Partial<Record<ChampProfil, string>>;

/** Saisies d’un formulaire envoyé : les seuls champs connus qui y figurent. */
export function lireFormulaire(formulaire: FormData): ValeursProfil {
  const saisies: ValeursProfil = {};
  for (const champ of CHAMPS_PROFIL) {
    const valeur = formulaire.get(champ);
    if (typeof valeur === "string") saisies[champ] = valeur;
  }
  return saisies;
}

export function valeursDeFiche(fiche: FicheProfil): Record<ChampProfil, string> {
  return Object.fromEntries(
    CHAMPS_PROFIL.map((champ) => {
      const valeur = String(fiche[champ] ?? "");
      // Numéros groupés comme ailleurs, avec des espaces simples : le serveur les retire.
      const numero = champ === "telephone" || champ === "whatsapp";
      return [champ, numero ? formatTelephone(valeur).replaceAll("\u00A0", " ") : valeur];
    }),
  ) as Record<ChampProfil, string>;
}

export function nomAffiche(fiche: Pick<FicheProfil, "nom" | "prenoms" | "nomCompte">): string {
  return [fiche.prenoms, fiche.nom].filter(Boolean).join(" ") || fiche.nomCompte;
}

/** La carte de la page « Comité » : ces cinq éléments, et aucun autre. */
export function carteApercu(fiche: FicheProfil) {
  return {
    photoId: fiche.photoId,
    nom: [fiche.prenoms, fiche.nom].filter(Boolean).join(" "),
    fonction: fiche.fonctionComite,
    club: fiche.clubRotary,
    biographie: fiche.biographie,
  };
}

export function completude(manques: readonly ElementRequis[]) {
  return {
    faits: ELEMENTS_REQUIS.length - manques.length,
    total: ELEMENTS_REQUIS.length,
    manques: manques.map((element) => LIBELLES_ELEMENT_REQUIS[element]),
  };
}

export type CleEtat = "public" | "incomplet" | "masque" | "desactive";

type Publication = Pick<FicheProfil, "actif" | "masque" | "public">;

export function etatPublication({ actif, masque, public: visible }: Publication): CleEtat {
  if (visible) return "public";
  if (!actif) return "desactive";
  return masque ? "masque" : "incomplet";
}

export const APPARENCES_ETAT = {
  public: { libelle: "Public", ton: "terre", signe: "coche" },
  incomplet: { libelle: "Incomplet", ton: "jaune", signe: "attention" },
  masque: { libelle: "Masqué", ton: "barre", signe: "barre" },
  desactive: { libelle: "Compte désactivé", ton: "barre", signe: "barre" },
} as const;

/** Longueur de la biographie telle que le serveur la compte : nettoyée, par caractères. */
export function longueurBiographie(texte: string): number {
  return [...nettoyerTexte(texte, true)].length;
}

export function compteurBiographie(texte: string): string {
  const n = longueurBiographie(texte);
  const max = LONGUEURS_MAX.biographie;
  const base = `${n} / ${max} caractères`;
  if (n < LONGUEUR_MIN_BIOGRAPHIE) return `${base}. Encore ${LONGUEUR_MIN_BIOGRAPHIE - n} au moins.`;
  if (n > max) return `${base}. ${n - max} de trop.`;
  return `${base}.`;
}

export const ELEMENTS_PUBLICS = "photo, nom, fonction, club et biographie";

/** Éléments manquants cités au fil d’une phrase : sans majuscule initiale. */
export const enPhrase = (libelles: readonly string[]): string =>
  libelles.map((libelle) => libelle.charAt(0).toLowerCase() + libelle.slice(1)).join(", ");

const liste = (manques: readonly ElementRequis[]) =>
  enPhrase(manques.map((element) => LIBELLES_ELEMENT_REQUIS[element]));

export interface Avertissement {
  titre: string;
  texte: string;
}

/**
 * Ce que l’enregistrement des textes changera sur le site, d’après les valeurs du formulaire.
 * Sans JavaScript, ce sont les valeurs enregistrées : la phrase reste alors conditionnelle.
 * Le serveur ne garde pas l’historique des publications : tout passage de « non public » à
 * « public » est annoncé comme un premier.
 */
export function avertissementEnregistrement(
  fiche: Publication & Pick<FicheProfil, "photoId">,
  valeurs: ValeursProfil,
): Avertissement | null {
  if (!fiche.actif || fiche.masque || !fiche.photoId) return null;
  const texte = (champ: ChampProfil) => nettoyerTexte(valeurs[champ] ?? "", champ === "biographie");
  const manques = manquesProfil({
    nom: texte("nom"),
    prenoms: texte("prenoms"),
    fonctionComite: texte("fonctionComite"),
    biographie: texte("biographie"),
    photoId: fiche.photoId,
  });
  if (fiche.public) {
    return manques.length === 0
      ? null
      : {
          titre: "Cet enregistrement retire le profil du site",
          texte: `Sans ces éléments, il disparaît de la page « Comité » : ${liste(manques)}.`,
        };
  }
  if (manques.length === 0) {
    return {
      titre: "Cet enregistrement rend le profil public",
      texte: `La page « Comité » affichera aussitôt : ${ELEMENTS_PUBLICS}.`,
    };
  }
  return {
    titre: "Un profil complet est aussitôt public",
    texte: `L’enregistrement qui le complète affiche sur la page « Comité » : ${ELEMENTS_PUBLICS}. Il manque encore : ${liste(manques)}.`,
  };
}

/** Avant l’envoi d’une photo, quand elle seule manque pour publier le profil. */
export function avertissementPhoto(
  fiche: Publication & Pick<FicheProfil, "manques">,
): Avertissement | null {
  const seule = fiche.manques.length === 1 && fiche.manques[0] === "photo";
  if (!seule || !fiche.actif || fiche.masque) return null;
  return {
    titre: "Envoyer cette photo rend le profil public",
    texte: `La page « Comité » affichera aussitôt : ${ELEMENTS_PUBLICS}.`,
  };
}

export const TYPES_PHOTO = ["image/jpeg", "image/png", "image/webp"] as const;

/** Pourquoi la photo serait refusée ; `null` si elle peut partir. Le serveur reste seul juge. */
export function refusPhoto(fichier: { name: string; type: string; size: number }): string | null {
  if (/\.(heic|heif)$/i.test(fichier.name)) {
    return "Les photos HEIC sont refusées. Enregistrez la photo en JPEG, puis choisissez ce nouveau fichier.";
  }
  const admise = fichier.type
    ? (TYPES_PHOTO as readonly string[]).includes(fichier.type)
    : /\.(jpe?g|png|webp)$/i.test(fichier.name);
  if (!admise) return "Choisissez une image JPEG, PNG ou WebP.";
  if (fichier.size === 0) return "Ce fichier est vide.";
  if (fichier.size > TAILLE_MAX_PHOTO) {
    return "Cette photo dépasse 8 Mo. Choisissez-en une plus légère.";
  }
  return null;
}
