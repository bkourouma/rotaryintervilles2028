// Modèle du fichier d’import des prévisions : l’en-tête seul, aucune ligne importable.
import { peutGererPrevisions } from "@/server/budget/droits";
import { profilConnecte } from "@/server/projet/profil";

export async function GET(): Promise<Response> {
  const profil = await profilConnecte();
  if (!profil || !peutGererPrevisions(profil)) {
    return new Response("Accès refusé.", {
      status: profil ? 403 : 401,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return new Response("\uFEFFtype;cible;libellé;montant prévu\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="modele-previsions.csv"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
