// Export CSV des entreprises retenues par les filtres. Aucun montant.
import { composerCsv, dateCsv, telephoneCsv } from "@/server/admin/csv";
import { exiger } from "@/server/projet/droits";
import { LIBELLES_FORMAT_INTERET } from "@/server/validation/constantes";

import { LIBELLES_ETAPE_SPONSOR, LIBELLES_ORIGINE_ENTREPRISE } from "../constantes";
import { peutExporterSponsors, type ProfilSponsoring } from "../droits";
import type { FiltresExport } from "../validation/entreprises";
import { COLONNES_IMPORT } from "./import";
import { chercherEntreprises } from "./lectures";

const ENTETES = [
  ...COLONNES_IMPORT,
  "Étape",
  "Étape depuis",
  "Porteur",
  "Format de partenariat",
  "Relance due",
];

export async function exporterEntreprises(
  filtres: FiltresExport,
  profil: ProfilSponsoring,
): Promise<{ contenu: string; lignes: number }> {
  exiger(peutExporterSponsors(profil));
  const lignes = (await chercherEntreprises(filtres, profil)).map((e) => {
    // Le contact principal, sinon le plus ancien.
    const contact = e.contacts[0];
    return [
      e.raisonSociale,
      e.nomPublic,
      e.secteur,
      e.siteWeb,
      e.adresse,
      LIBELLES_ORIGINE_ENTREPRISE[e.origine],
      e.notes,
      contact?.nom,
      contact?.prenoms,
      contact?.fonction,
      contact?.email,
      contact?.telephone ? telephoneCsv(contact.telephone) : "",
      LIBELLES_ETAPE_SPONSOR[e.etape],
      dateCsv(e.etapeLe),
      e.porteur?.nom,
      e.engagement ? LIBELLES_FORMAT_INTERET[e.engagement.format] : "",
      e._count.echanges > 0,
    ];
  });
  return { contenu: composerCsv(ENTETES, lignes), lignes: lignes.length };
}
