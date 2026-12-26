// Ce que l’annuaire et la fiche d’un membre affichent. Module pur. L’adresse de connexion n’y
// figure jamais : la lecture du moteur ne la donne pas.
import { LIBELLES_CIVILITE } from "@/server/profils/constantes";
import type { FicheProfil } from "@/server/profils/lectures";
import { LIBELLES_ROLE_COMMISSION } from "@/server/projet/constantes";
import { nomCommission } from "@/server/projet/referentiel";

import { formatTelephone } from "../../format";
import type { FiltresRecherche } from "./memoire";

export type Moyen = "appeler" | "ecrire" | "whatsapp";

export interface Coordonnee {
  moyen: Moyen;
  terme: string;
  valeur: string;
  /** Libellé de la commande. */
  action: string;
  href: string;
}

type Coordonnees = Pick<FicheProfil, "telephone" | "emailContact" | "whatsapp">;

/** Les seules coordonnées renseignées : aucun lien pour une coordonnée absente. */
export function coordonnees({ telephone, emailContact, whatsapp }: Coordonnees): Coordonnee[] {
  const liste: Coordonnee[] = [];
  if (telephone) {
    liste.push({
      moyen: "appeler",
      terme: "Téléphone",
      valeur: formatTelephone(telephone),
      action: "Appeler",
      href: `tel:${telephone}`,
    });
  }
  if (emailContact) {
    liste.push({
      moyen: "ecrire",
      terme: "E-mail",
      valeur: emailContact,
      action: "Écrire",
      // Une adresse peut contenir « ? », « & » ou « # » : sans échappement, ils ajouteraient
      // un objet ou un destinataire au message.
      href: `mailto:${encodeURIComponent(emailContact).replaceAll("%40", "@")}`,
    });
  }
  const chiffres = whatsapp?.replace(/\D/g, "");
  if (whatsapp && chiffres) {
    liste.push({
      moyen: "whatsapp",
      terme: "WhatsApp",
      valeur: formatTelephone(whatsapp),
      action: "WhatsApp",
      href: `https://wa.me/${chiffres}`,
    });
  }
  return liste;
}

/** « Finances (Responsable) ». */
export function commissionsEnClair(commissions: FicheProfil["commissions"]): string[] {
  return commissions.map(({ nom, role }) => `${nom} (${LIBELLES_ROLE_COMMISSION[role]})`);
}

/** Les filtres actifs en toutes lettres. */
export function redireFiltres({ nom, commission, club }: FiltresRecherche): string {
  return [
    nom && `nom « ${nom} »`,
    commission && `commission « ${nomCommission(commission)} »`,
    club && `club « ${club} »`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Rubrique « Rotary » de la fiche : seulement ce qui est renseigné. */
export function faitsRotary(fiche: FicheProfil): { terme: string; fait: string }[] {
  return (
    [
      ["Civilité", fiche.civilite && LIBELLES_CIVILITE[fiche.civilite]],
      ["Club", fiche.clubRotary],
      ["Fonction au club", fiche.fonctionClub],
      ["Classification", fiche.classification],
      ["Ville", fiche.ville],
      ["Membre du Rotary depuis", fiche.anneeEntreeRotary?.toString()],
      ["Distinctions", fiche.distinctions],
    ] as const
  ).flatMap(([terme, fait]) => (fait ? [{ terme, fait }] : []));
}
