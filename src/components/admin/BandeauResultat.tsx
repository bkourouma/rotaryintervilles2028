import type { ReactNode } from "react";

import { AnnonceFait } from "./AnnonceFait";
import { FAITS } from "./faits";
import { exigerCompte } from "./garde";
import { consommerTemoin } from "./temoin";
import type { ParametresUrl } from "./url";

interface PropsBandeauResultat {
  /** Sans effet : l’adresse ne prouve rien. Accepté pour les pages qui le passent encore. */
  parametres?: ParametresUrl;
}

/**
 * Résultat de l’action que ce compte vient de faire, d’après son témoin. À poser sous
 * l’en-tête, une seule fois par page : l’affichage consomme le témoin.
 */
export const BandeauResultat: (props: PropsBandeauResultat) => Promise<ReactNode> = async () => {
  const { acteur } = await exigerCompte();
  const annonce = await consommerTemoin(acteur);
  if (!annonce) return null;
  const { cle, code, reference } = annonce;
  return <AnnonceFait key={cle} cle={cle} fait={FAITS[code]} reference={reference} />;
};
