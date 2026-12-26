// Nombres des pastilles du menu, lus par la mise en page. Côté serveur.
// Une lecture refusée ou en échec donne `null` (pas de pastille) : elle ne casse pas la page
// et ne redirige pas, la garde de chaque page s’en charge.
import { unstable_rethrow } from "next/navigation";

import { listerPaiementsAVerifier } from "@/server/actions/admin";
import { listerDepenses } from "@/server/projet/actions/budget";
import { compterNotificationsNonLues } from "@/server/projet/actions/notifications";
import { peutValiderDepense, type DepenseDroits, type Profil } from "@/server/projet/droits";
import { profilConnecte } from "@/server/projet/profil";
import { IDS_COMMISSION } from "@/server/projet/referentiel";

import type { NombresMenu } from "./navigation";

async function sansEchec(lire: () => Promise<number | null>): Promise<number | null> {
  try {
    return await lire();
  } catch (erreur) {
    unstable_rethrow(erreur);
    return null;
  }
}

/**
 * Le compte pourrait-il approuver une dépense saisie par un autre, en première ou en seconde
 * approbation ? Demandé à `droits.ts`, pour suivre ses réglages sans les recopier.
 */
function peutApprouverUnJour(profil: Profil): boolean {
  return IDS_COMMISSION.some((commission) => {
    const depense: DepenseDroits = {
      statut: "ENGAGEE",
      saisieParId: "",
      modifieeParId: null,
      valideeParId: null,
      montantFcfa: 1,
      annuleeLe: null,
      approbations: [],
      ligne: { commission },
    };
    const seconde = { ...depense, approbations: [{ approbateurId: "", annuleeLe: null }] };
    return peutValiderDepense(profil, depense, null) || peutValiderDepense(profil, seconde, 0);
  });
}

async function compterAApprouver(): Promise<number | null> {
  const profil = await profilConnecte();
  if (!profil || !peutApprouverUnJour(profil)) return null;

  let nombre = 0;
  for (let page = 1, pages = 1; page <= pages; page += 1) {
    const lue = await listerDepenses({ enAttente: true, page, parPage: 100 });
    // Un total partiel serait faux : pas de pastille.
    if (!lue.ok) return null;
    nombre += lue.elements.filter(({ droits }) => droits.valider).length;
    pages = lue.pages;
  }
  return nombre;
}

export async function lireNombres(): Promise<NombresMenu> {
  const [aVerifier, nonLues, aApprouver] = await Promise.all([
    sansEchec(async () => {
      const file = await listerPaiementsAVerifier({ parPage: 1 });
      return file.ok ? file.total : null;
    }),
    sansEchec(async () => {
      const compte = await compterNotificationsNonLues();
      return compte.ok ? compte.nonLues : null;
    }),
    sansEchec(compterAApprouver),
  ]);
  return { aVerifier, nonLues, aApprouver };
}
