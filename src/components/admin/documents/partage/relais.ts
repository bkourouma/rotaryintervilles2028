// Envoi d’un fichier sans JavaScript : un formulaire natif ne sait pas lire la réponse JSON de
// la route du contrat. Une route de l’écran appelle le même traitement, puis renvoie à la page.
// Avec JavaScript, `EnvoiFichier` s’adresse directement à la route du contrat.
import { apostrophes } from "@/components/admin/format";
import { CONNEXION_EXPIREE } from "@/components/admin/url";
import { compteConnecte } from "@/server/auth/garde";

import { type Annonce, poserAnnonce } from "./annonce";
import { CONSEIL_FORMATS, refusDeType } from "./fichiers";

interface Relais {
  /** Le traitement de la route du contrat : origine, session et droits y sont vérifiés. */
  traiter: (request: Request) => Promise<Response>;
  /** Page du formulaire, où revenir après un refus. */
  retour: string;
  succes: (id: string) => { destination: string; annonce: Annonce };
}

// 303 : le navigateur relit la page en GET au lieu de renvoyer le formulaire.
const vers = (adresse: string) =>
  new Response(null, {
    status: 303,
    headers: { Location: adresse, "Cache-Control": "no-store" },
  });

export async function relayer(
  request: Request,
  { traiter, retour, succes }: Relais,
): Promise<Response> {
  const reponse = await traiter(request);
  if (reponse.status === 401) return vers(CONNEXION_EXPIREE);

  const compte = await compteConnecte();
  const corps = (await reponse.json()) as
    | { ok: true; id: string }
    | { ok: false; erreurs: Record<string, string[]> };

  if (corps.ok) {
    const { destination, annonce } = succes(corps.id);
    if (compte) await poserAnnonce(compte.acteur, annonce);
    return vers(destination);
  }
  const messages = Object.values(corps.erreurs).flat().map(apostrophes);
  if (refusDeType(corps.erreurs.fichier)) messages.push(CONSEIL_FORMATS);
  if (compte) {
    await poserAnnonce(compte.acteur, {
      type: "erreur",
      titre: "L’envoi n’a pas été fait",
      detail: messages.join(" "),
    });
  }
  return vers(retour);
}
