import { clubsFiltres } from "@/server/admin/clubs";
import { type Cellule, composerCsv, dateCsv, telephoneCsv } from "@/server/admin/csv";
import { idsDossiers } from "@/server/admin/dossiers";
import { contient } from "@/server/admin/recherche";
import type { FiltresClubs, FiltresDossiers } from "@/server/admin/schemas";
import { db } from "@/server/db";
import {
  LIBELLES_CODE_FORMULE,
  LIBELLES_HEBERGEMENT,
  LIBELLES_JOUR_ARRIVEE,
  LIBELLES_MODE_TRANSPORT,
  LIBELLES_QUALITE,
  LIBELLES_STATUT_DOSSIER,
  LIBELLES_TAILLE_TSHIRT,
  LIBELLES_TYPE_DOSSIER,
} from "@/server/validation/constantes";

export interface Export {
  contenu: string;
  lignes: number;
}

const ENTETES_PARTICIPANTS = [
  "Référence du dossier",
  "Type d'inscription",
  "Statut du dossier",
  "Date d'inscription",
  "Nom",
  "Prénoms",
  "E-mail",
  "Téléphone",
  "Qualité",
  "Club",
  "Fonction au club",
  "Formule",
  "Tarif (FCFA)",
  "Taille de tee-shirt",
  "Restrictions alimentaires",
  "Jour d'arrivée",
  "Mode de transport",
  "Hébergement",
  "Navette",
  "Sortie agroforesterie",
  "Après-midi à Bogats Beach",
  "Nom du payeur",
  "Prénoms du payeur",
  "E-mail du payeur",
  "Téléphone du payeur",
];

/**
 * Une ligne par participant. Les filtres de formule et de club portent sur le
 * participant ; les autres sur son dossier.
 */
export async function exporterParticipants(
  filtres: Omit<FiltresDossiers, "page" | "parPage">,
): Promise<Export> {
  const retenus = new Set(await idsDossiers(filtres));
  const dossiers = await db.dossierInscription.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { participants: { orderBy: [{ nom: "asc" }, { prenoms: "asc" }] } },
  });
  const { formule, club } = filtres;
  const lignes = dossiers
    .filter((d) => retenus.has(d.id))
    .flatMap((d) =>
      d.participants
        .filter((p) => (!formule || p.formule === formule) && (!club || contient(p.club, club)))
        .map((p): Cellule[] => [
          d.reference,
          LIBELLES_TYPE_DOSSIER[d.type],
          LIBELLES_STATUT_DOSSIER[d.statut],
          dateCsv(d.createdAt),
          p.nom,
          p.prenoms,
          p.email,
          telephoneCsv(p.telephone),
          LIBELLES_QUALITE[p.qualite],
          p.club,
          p.fonctionClub,
          LIBELLES_CODE_FORMULE[p.formule],
          p.tarifFcfa,
          LIBELLES_TAILLE_TSHIRT[p.tailleTshirt],
          p.restrictionsAlimentaires,
          LIBELLES_JOUR_ARRIVEE[p.jourArrivee],
          LIBELLES_MODE_TRANSPORT[p.modeTransport],
          LIBELLES_HEBERGEMENT[p.hebergement],
          p.besoinNavette,
          p.sortieAgroforesterie,
          p.apresMidiBogats,
          d.payeurNom,
          d.payeurPrenoms,
          d.payeurEmail,
          telephoneCsv(d.payeurTelephone),
        ]),
    );
  return { contenu: composerCsv(ENTETES_PARTICIPANTS, lignes), lignes: lignes.length };
}

const ENTETES_CLUBS = [
  "Référence",
  "Statut",
  "Date d'inscription",
  "Club",
  "Ville",
  "Nom du contact",
  "Prénoms du contact",
  "Fonction du contact",
  "E-mail du contact",
  "Téléphone du contact",
  "Nombre de délégués",
  "Montant (FCFA)",
  "Date de paiement",
];

export async function exporterClubs(
  filtres: Omit<FiltresClubs, "page" | "parPage">,
): Promise<Export> {
  const clubs = await clubsFiltres(filtres);
  const lignes = clubs.reverse().map((c): Cellule[] => [
    c.reference,
    LIBELLES_STATUT_DOSSIER[c.statut],
    dateCsv(c.createdAt),
    c.nomClub,
    c.ville,
    c.contactNom,
    c.contactPrenoms,
    c.contactFonction,
    c.contactEmail,
    telephoneCsv(c.contactTelephone),
    c.nombreDelegues,
    c.montantFcfa,
    dateCsv(c.payeLe),
  ]);
  return { contenu: composerCsv(ENTETES_CLUBS, lignes), lignes: lignes.length };
}
