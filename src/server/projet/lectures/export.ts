// Export CSV des activités visibles, avec les mêmes filtres que la recherche.
import { composerCsv } from "@/server/admin/csv";
import { db } from "@/server/db";

import { LIBELLES_PRIORITE_ACTIVITE, LIBELLES_STATUT_ACTIVITE } from "../constantes";
import { exiger, peutExporterActivites, type Profil } from "../droits";
import { COMMISSIONS, POLES } from "../referentiel";
import type { FiltresActivites } from "../validation/lectures";
import { activitesFiltrees } from "./activites";

const ENTETES = [
  "Commission",
  "Pôle",
  "Titre",
  "Description",
  "Statut",
  "Motif de blocage",
  "Priorité",
  "Avancement (%)",
  "Responsable",
  "Participants",
  "Date de début",
  "Échéance",
  "En retard",
  "Étiquettes",
  "Jalon",
  "Sous-tâches faites",
  "Sous-tâches",
];

const jourCsv = (jour: string | null) => (jour ? jour.split("-").reverse().join("/") : "");

const nomPole = (commission: string) => {
  const pole = COMMISSIONS.find((c) => c.id === commission)?.pole;
  return POLES.find((p) => p.id === pole)?.nom ?? "";
};

export async function exporterActivites(
  profil: Profil,
  filtres: FiltresActivites,
): Promise<{ contenu: string; lignes: number }> {
  exiger(peutExporterActivites(profil));
  const activites = await activitesFiltrees(profil, filtres);
  // Une seule requête pour les colonnes absentes des résumés.
  const complements = new Map(
    (
      await db.activite.findMany({
        where: { id: { in: activites.map(({ id }) => id) } },
        select: { id: true, description: true, jalon: { select: { titre: true } } },
      })
    ).map((a) => [a.id, a]),
  );
  const lignes = activites.map((a) => [
    a.nomCommission,
    nomPole(a.commission),
    a.titre,
    complements.get(a.id)?.description,
    LIBELLES_STATUT_ACTIVITE[a.statut],
    a.motifBlocage,
    LIBELLES_PRIORITE_ACTIVITE[a.priorite],
    a.avancement,
    a.responsable?.nom,
    a.participants.map(({ nom }) => nom).join(", "),
    jourCsv(a.dateDebut),
    jourCsv(a.echeance),
    a.enRetard,
    a.etiquettes.map(({ libelle }) => libelle).join(", "),
    complements.get(a.id)?.jalon?.titre,
    a.sousTaches.faites,
    a.sousTaches.total,
  ]);
  return { contenu: composerCsv(ENTETES, lignes), lignes: lignes.length };
}
