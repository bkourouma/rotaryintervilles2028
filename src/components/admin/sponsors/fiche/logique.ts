// Logique d’affichage de la fiche d’une entreprise. Module pur, testé par
// tests/admin/sponsors/fiche*.test.ts. Le moteur reste seul juge : ici, on explique.
import { espacer } from "@/components/ui/Texte.typo";
import { formatFCFA } from "@/lib/format";
import type { VersementLu } from "@/server/sponsors/engagements";
import type { EtatVersement, TotauxSponsoring } from "@/server/sponsors/engagements/totaux";
import type { FicheEntreprise } from "@/server/sponsors/entreprises/lectures";
import {
  EXTENSIONS_LOGO,
  TAILLE_MAX_LOGO,
} from "@/server/sponsors/validation/affichage";

const IDENTIFIANT = /^[A-Za-z0-9_-]{1,64}$/;
export const estIdentifiant = (valeur: unknown): valeur is string =>
  typeof valeur === "string" && IDENTIFIANT.test(valeur);

/** Adresse du site à mettre dans un lien : `http` ou `https`, sinon `null`. */
export function siteSur(siteWeb: string | null): string | null {
  return siteWeb && /^https?:\/\//i.test(siteWeb) ? siteWeb : null;
}

// --- Affichage public ---

export type CleAffichage = "visible" | "non-confirme" | "sans-logo" | "retire";

export interface EtatAffichage {
  cle: CleAffichage;
  libelle: string;
  /** Ce qui manque, ou ce que voit le public. */
  detail: string;
}

type Affichable = Pick<FicheEntreprise, "etape" | "aUnLogo" | "masqueeDuSite">;

export const LIBELLES_AFFICHAGE: Record<CleAffichage, string> = {
  visible: "Visible sur le site",
  "non-confirme": "Masqué\u00A0: pas encore confirmé",
  "sans-logo": "Masqué\u00A0: pas de logo",
  retire: "Retiré de l’affichage",
};

/** Mêmes conditions que la lecture publique : confirmée, avec logo, non retirée. */
export function etatAffichage({ etape, aUnLogo, masqueeDuSite }: Affichable): EtatAffichage {
  const etat = (cle: CleAffichage, detail: string): EtatAffichage => ({
    cle,
    libelle: LIBELLES_AFFICHAGE[cle],
    detail,
  });
  const sansLogo = aUnLogo ? "" : " Il manque aussi un logo.";

  if (etape !== "CONFIRME") {
    if (masqueeDuSite) {
      return etat(
        "non-confirme",
        `Elle a aussi été retirée de l’affichage\u00A0: même confirmée, elle n’apparaîtra pas tant que vous ne l’y remettez pas.${sansLogo}`,
      );
    }
    return etat(
      "non-confirme",
      aUnLogo
        ? "Le public ne la voit pas. Dès qu’elle passera à «\u00A0Confirmé\u00A0», elle apparaîtra aussitôt sur le site."
        : "Le public ne la voit pas. Pour apparaître sur le site, elle doit être confirmée et avoir un logo.",
    );
  }
  if (masqueeDuSite) {
    return etat(
      "retire",
      `Elle est confirmée, mais un compte habilité l’a retirée du site.${sansLogo}`,
    );
  }
  if (!aUnLogo) {
    return etat(
      "sans-logo",
      "Elle est confirmée. Dès qu’un logo sera envoyé, elle apparaîtra aussitôt sur le site.",
    );
  }
  return etat("visible", "Le public voit son nom, son logo, son site et son format, sans aucun montant.");
}

export const estVisible = (entreprise: Affichable) => etatAffichage(entreprise).cle === "visible";

/** À dire AVANT le passage à « Confirmé » ; `null` : elle l’est déjà. */
export function avertissementConfirmation(entreprise: Affichable): string | null {
  if (entreprise.etape === "CONFIRME") return null;
  const debut = "Si vous passez cette entreprise à «\u00A0Confirmé\u00A0»";
  if (entreprise.masqueeDuSite) {
    return `${debut}, elle restera absente du site public, car elle a été retirée de l’affichage.`;
  }
  return entreprise.aUnLogo
    ? `${debut}, elle apparaîtra aussitôt sur le site public, avec son nom et son logo.`
    : `${debut}, elle apparaîtra sur le site public dès qu’elle aura un logo.`;
}

/** Conséquence publique de l’envoi d’un logo, à dire avant l’envoi ; `null` : aucune. */
export function consequenceLogo({ etape, masqueeDuSite, aUnLogo }: Affichable): string | null {
  if (etape !== "CONFIRME" || masqueeDuSite) return null;
  return aUnLogo
    ? "Cette entreprise est visible sur le site\u00A0: le nouveau logo y remplacera aussitôt l’ancien."
    : "Cette entreprise est confirmée\u00A0: dès l’envoi du logo, elle apparaîtra sur le site public.";
}

// --- Logo ---

/** Pourquoi ce fichier serait refusé, et quoi faire ; `null` s’il peut être envoyé. */
export function refusLogo(nom: string, taille: number): string | null {
  const extension = /\.([a-z0-9]+)$/i.exec(nom.trim())?.[1].toLowerCase() ?? "";
  if (!(EXTENSIONS_LOGO as readonly string[]).includes(extension)) {
    const conseil =
      extension === "svg" || extension === "pdf" || extension === "ai" || extension === "eps"
        ? " Demandez à l’entreprise une version PNG."
        : " Enregistrez l’image en PNG ou en JPEG.";
    return `Ce type de fichier n’est pas accepté. Formats admis\u00A0: JPEG, PNG ou WebP.${conseil}`;
  }
  if (taille === 0) return "Ce fichier est vide.";
  if (taille > TAILLE_MAX_LOGO) {
    return `Ce fichier dépasse ${TAILLE_MAX_LOGO / (1024 * 1024)}\u00A0Mo. Réduisez l’image, puis recommencez.`;
  }
  return null;
}

// --- Versements ---

export const LIBELLES_ETAT_VERSEMENT: Record<EtatVersement, string> = {
  ATTENDU: "Attendu",
  A_VALIDER: "Reçu, à valider",
  VALIDE: "Validé",
  ANNULE: "Annulé",
};

export function libelleVersement({ etat, enRetard }: Pick<VersementLu, "etat" | "enRetard">) {
  return enRetard ? "Attendu, en retard" : LIBELLES_ETAT_VERSEMENT[etat];
}

/** Montant qui fait foi dans cet état : reçu s’il est saisi, sinon attendu. */
export const montantAffiche = ({
  montantRecuFcfa,
  montantAttenduFcfa,
}: Pick<VersementLu, "montantRecuFcfa" | "montantAttenduFcfa">) =>
  montantRecuFcfa ?? montantAttenduFcfa;

type VersementControle = Pick<
  VersementLu,
  "etat" | "recuSaisiPar" | "justificatifs" | "permissions"
>;

export interface ControleValidation {
  /** Seule condition pour montrer « Valider ». */
  possible: boolean;
  /** Pourquoi ce compte ne peut pas valider ; `null` s’il le peut. */
  raison: string | null;
  /** Ce qu’il faut faire, ou éviter. */
  conseil: string | null;
}

const PERSONNE =
  "Aucun autre compte n’a accès aux sponsors pour l’instant\u00A0: un administrateur doit en habiliter un.";

/**
 * Double regard, tel que le moteur l’applique (`valider`, `permissions.validable`) :
 * `validable` écarte qui a touché à la réception ou aux justificatifs, mais ne dit pas s’il y
 * a un justificatif. `null` : versement validé ou annulé, il n’y a plus rien à contrôler.
 */
export function controleValidation(
  { etat, recuSaisiPar, justificatifs, permissions }: VersementControle,
  { seulCompte = false }: { seulCompte?: boolean } = {},
): ControleValidation | null {
  if (etat === "VALIDE" || etat === "ANNULE") return null;
  if (etat === "ATTENDU") {
    return {
      possible: false,
      raison: "Rien n’est à valider\u00A0: la réception n’est pas encore saisie.",
      conseil: null,
    };
  }
  const sansPiece = justificatifs.length === 0;
  if (recuSaisiPar === null) {
    return {
      possible: false,
      raison:
        "Personne ne peut valider ce versement\u00A0: on ne sait pas qui a saisi la réception.",
      conseil: "Demandez à un administrateur de l’annuler, puis planifiez-le de nouveau.",
    };
  }
  if (!permissions.validable) {
    const suite = [
      sansPiece
        ? "Joignez vous-même le justificatif\u00A0: si un autre compte le joint, il ne pourra pas valider non plus, et un troisième compte sera nécessaire."
        : null,
      seulCompte ? PERSONNE : null,
    ].filter(Boolean);
    return {
      possible: false,
      raison:
        "Vous ne pouvez pas valider ce versement\u00A0: vous avez saisi ou corrigé la réception, ou ajouté ou retiré un justificatif. Un autre compte habilité doit le valider.",
      conseil: suite.length > 0 ? suite.join(" ") : null,
    };
  }
  if (sansPiece) {
    return {
      possible: false,
      raison: "Vous ne pouvez pas encore valider ce versement\u00A0: il manque un justificatif.",
      conseil: `Demandez à ${recuSaisiPar}, qui a saisi la réception, de le joindre. Si vous le joignez vous-même, vous ne pourrez plus valider\u00A0: un troisième compte habilité sera nécessaire.`,
    };
  }
  return {
    possible: true,
    raison: null,
    conseil:
      "Ouvrez le justificatif et comparez-le à la réception. Si vous corrigez la réception ou touchez aux justificatifs, vous ne pourrez plus valider ce versement.",
  };
}

/** À dire AVANT de saisir ou de corriger une réception. */
export function consignesReception(
  versement: VersementControle,
  { seulCompte = false }: { seulCompte?: boolean } = {},
): string[] {
  const { etat, justificatifs, permissions } = versement;
  const consignes: string[] = [];
  if (etat === "A_VALIDER" && permissions.validable) {
    consignes.push(
      "Vous pourriez valider ce versement. Si vous corrigez sa réception, un autre compte devra le faire à votre place.",
    );
  } else {
    consignes.push(
      "Vous ne pourrez pas valider ce versement vous-même\u00A0: un autre compte habilité devra le faire.",
    );
  }
  if (justificatifs.length === 0) {
    consignes.push(
      "Joignez ensuite vous-même le justificatif, sinon un troisième compte sera nécessaire pour valider.",
    );
  } else if (etat === "ATTENDU") {
    const auteurs = [...new Set(justificatifs.map(({ deposeePar }) => deposeePar))].join(", ");
    consignes.push(
      `Un justificatif est déjà joint (${auteurs}). Si ce n’est pas vous qui l’avez joint, laissez cette personne saisir la réception\u00A0: sinon, un troisième compte sera nécessaire pour valider.`,
    );
  }
  if (seulCompte) consignes.push(PERSONNE);
  return consignes;
}

/** Versements que CE compte peut valider maintenant. */
export function aValiderParMoi<T extends VersementControle>(versements: readonly T[]): T[] {
  return versements.filter((versement) => controleValidation(versement)?.possible);
}

/** Tant qu’il en reste un, l’engagement ne se supprime pas et reste en numéraire. */
export const versementsOuverts = (versements: readonly Pick<VersementLu, "etat">[]) =>
  versements.filter(({ etat }) => etat !== "ANNULE").length;

/**
 * Ce que le compte a lu avant de confirmer : une différence suspend l’action, le moteur ne
 * vérifiant que l’état du versement.
 */
export function empreinteVersement({
  etat,
  montantAttenduFcfa,
  montantRecuFcfa,
  dateReception,
  moyen,
  justificatifs,
}: Pick<
  VersementLu,
  | "etat"
  | "montantAttenduFcfa"
  | "montantRecuFcfa"
  | "dateReception"
  | "moyen"
  | "justificatifs"
>): string {
  return JSON.stringify([
    etat,
    montantAttenduFcfa,
    montantRecuFcfa,
    dateReception,
    moyen,
    justificatifs.map(({ id }) => id),
  ]);
}

/** Totaux du moteur, dans l’ordre de lecture. Un reste négatif se dit « trop-perçu ». */
export function lignesTotaux({
  promisFcfa,
  encaisseFcfa,
  enAttenteFcfa,
  resteFcfa,
}: TotauxSponsoring): { terme: string; valeur: number }[] {
  return [
    { terme: "Promis", valeur: promisFcfa },
    { terme: "Encaissé", valeur: encaisseFcfa },
    { terme: "En attente de validation", valeur: enAttenteFcfa },
    resteFcfa < 0
      ? { terme: "Trop-perçu", valeur: -resteFcfa }
      : { terme: "Reste à encaisser", valeur: resteFcfa },
  ];
}

/** Ordre de lecture : ce qui demande une action d’abord ; l’ordre du serveur à état égal. */
const RANG_VERSEMENT: Record<EtatVersement, number> = {
  A_VALIDER: 0,
  ATTENDU: 1,
  VALIDE: 2,
  ANNULE: 3,
};

export const trierVersements = <T extends Pick<VersementLu, "etat">>(versements: readonly T[]) =>
  [...versements].sort((a, b) => RANG_VERSEMENT[a.etat] - RANG_VERSEMENT[b.etat]);

// --- Tête de la fiche ---

/** « Reçu X sur Y, reste Z » : les trois nombres sont ceux du serveur. */
export function phraseRecu({ encaisseFcfa, promisFcfa, resteFcfa }: TotauxSponsoring): string {
  const montant = (valeur: number) => espacer(formatFCFA(valeur));
  const suite =
    resteFcfa < 0 ? `trop-perçu ${montant(-resteFcfa)}` : `reste ${montant(resteFcfa)}`;
  return `Reçu ${montant(encaisseFcfa)} sur ${montant(promisFcfa)}, ${suite}.`;
}

// --- Porteur ---

/** Le porteur actuel reste proposé s’il a perdu l’accès : sans lui, enregistrer l’effacerait. */
export function optionsPorteur(
  porteurs: readonly { id: string; nom: string }[],
  actuel: FicheEntreprise["porteur"],
): { valeur: string; libelle: string }[] {
  const options = porteurs.map(({ id, nom }) => ({ valeur: id, libelle: nom }));
  if (!actuel || porteurs.some(({ id }) => id === actuel.id)) return options;
  return [{ valeur: actuel.id, libelle: `${actuel.nom} (n’a plus accès)` }, ...options];
}
