import type { ReactNode } from "react";

import { AnnonceFait } from "../../AnnonceFait";
import { exigerCompte } from "../../garde";
import { FAITS_PROJET } from "./faits";
import { consommerTemoinProjet } from "./temoin";

/**
 * Réussite de l’action que ce compte vient de faire. À poser sous l’en-tête, une seule fois
 * par page, dans toute page dont une action finit par `conclureProjet`.
 */
export const BandeauProjet: () => Promise<ReactNode> = async () => {
  const { acteur } = await exigerCompte();
  const annonce = await consommerTemoinProjet(acteur);
  if (!annonce) return null;
  const { cle, code } = annonce;
  return <AnnonceFait key={cle} cle={cle} fait={FAITS_PROJET[code]} />;
};
