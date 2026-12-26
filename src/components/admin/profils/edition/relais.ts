// Envoi d’une photo sans JavaScript : un formulaire natif ne lit pas la réponse JSON de la
// route du contrat. Même traitement, puis retour à la page. Le `relayer` des documents ne
// convient pas : la réponse des profils porte `photoId` et ses refus ne sont pas les siens.
import { apostrophes } from "@/components/admin/format";
import { poserTemoin } from "@/components/admin/temoin";
import { CONNEXION_EXPIREE } from "@/components/admin/url";
import { compteConnecte } from "@/server/auth/garde";
import { recevoirPhoto } from "@/server/profils/routes";

import { pageEdition } from "./chemins";
import { FAITS_EDITION } from "./faits";
import { faitApresEcriture } from "./suite";

// 303 : le navigateur relit la page en GET au lieu de renvoyer le formulaire.
const vers = (adresse: string) =>
  new Response(null, {
    status: 303,
    headers: { Location: adresse, "Cache-Control": "no-store" },
  });

export async function relayerPhoto(request: Request): Promise<Response> {
  const demande = new URL(request.url).searchParams.get("compteId") ?? "";
  const compteId = /^[A-Za-z0-9-]{1,64}$/.test(demande) ? demande : undefined;
  const reponse = await recevoirPhoto(request);
  if (reponse.status === 401) return vers(CONNEXION_EXPIREE);

  const compte = await compteConnecte();
  const corps = (await reponse.json()) as
    { ok: true; photoId: string } | { ok: false; erreurs: Record<string, string[]> };
  if (compte) {
    await poserTemoin(
      compte.acteur,
      corps.ok
        ? await faitApresEcriture("photo", compteId)
        : FAITS_EDITION["photo-refusee"](
            Object.values(corps.erreurs).flat().map(apostrophes).join(" "),
          ),
    );
  }
  return vers(pageEdition(compteId));
}
