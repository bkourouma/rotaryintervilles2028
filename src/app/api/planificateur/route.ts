// Toutes les tâches périodiques en un appel, par POST, avec l'en-tête
// `Authorization: Bearer <CRON_SECRET>`. Chacune est isolée : l'échec de l'une n'empêche pas
// les autres, donne un 500 et retire sa clé de la réponse. Celle-ci ne contient que des
// nombres. Voir la section « Exploitation » de `src/server/README.md`.
import { executerFile } from "@/server/communication/campagnes/lancement";
import { autorise, refuser, SANS_CACHE } from "@/server/planificateur";
import { executerRappels } from "@/server/projet/rappels";
import { emettreRelances } from "@/server/sponsors/echanges/relances";

/** Dans l'ordre d'exécution : la plus courte d'abord, les envois ensuite. */
const TACHES = {
  relances: () => emettreRelances(),
  rappels: () => executerRappels(),
  file: () => executerFile(),
};

export async function POST(request: Request): Promise<Response> {
  if (!autorise(request)) return refuser();
  const bilans: Record<string, unknown> = {};
  let echecs = 0;
  // L'une après l'autre : la base n'a qu'une connexion.
  for (const [nom, tache] of Object.entries(TACHES)) {
    try {
      bilans[nom] = await tache();
    } catch (erreur) {
      // Une erreur Prisma peut contenir des données : seul son type est consigné.
      const type = erreur instanceof Error ? erreur.name : typeof erreur;
      console.error(`[planificateur] Tâche « ${nom} » interrompue : ${type}`);
      echecs += 1;
    }
  }
  if (echecs === 0) return Response.json({ ok: true, ...bilans }, { headers: SANS_CACHE });
  return Response.json(
    {
      ok: false,
      erreurs: { _global: ["Une tâche planifiée au moins n’a pas pu être traitée."] },
      echecs,
      ...bilans,
    },
    { status: 500, headers: SANS_CACHE },
  );
}
