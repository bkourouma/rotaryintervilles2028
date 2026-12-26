// Envoi du logo sans JavaScript : un formulaire natif ne sait pas lire la réponse JSON de la
// route du contrat. Celle-ci fait tout le travail (origine, session, droits, contrôle de
// l’image) ; on revient ensuite à la fiche, qui annonce le résultat.
import { POST as recevoir } from "@/app/api/sponsors/entreprises/[id]/logo/route";
import { apostrophes } from "@/components/admin/format";
import { lienEntreprise } from "@/components/admin/sponsors/chemins";
import { FAITS_FICHE } from "@/components/admin/sponsors/fiche/faits";
import { estIdentifiant, estVisible } from "@/components/admin/sponsors/fiche/logique";
import { poserTemoin } from "@/components/admin/temoin";
import { CONNEXION_EXPIREE } from "@/components/admin/url";
import { compteConnecte } from "@/server/auth/garde";
import { lireEntreprise } from "@/server/sponsors/actions/entreprises";

// 303 : le navigateur relit la fiche en GET au lieu de renvoyer le formulaire.
const vers = (adresse: string) =>
  new Response(null, {
    status: 303,
    headers: { Location: adresse, "Cache-Control": "no-store" },
  });

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  if (!estIdentifiant(id)) return new Response(null, { status: 404 });

  const reponse = await recevoir(request, { params });
  if (reponse.status === 401) return vers(CONNEXION_EXPIREE);

  const corps = (await reponse.json()) as
    { ok: true } | { ok: false; erreurs: Record<string, string[]> };
  const compte = await compteConnecte();
  if (compte) {
    if (corps.ok) {
      const lue = await lireEntreprise(id);
      await poserTemoin(
        compte.acteur,
        FAITS_FICHE["logo-envoye"](lue.ok && estVisible(lue.entreprise)),
      );
    } else {
      const messages = Object.values(corps.erreurs).flat().map(apostrophes);
      await poserTemoin(compte.acteur, FAITS_FICHE["logo-refuse"](messages.join(" ")));
    }
  }
  return vers(lienEntreprise(id));
}
