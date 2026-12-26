import type { ReactNode } from "react";

import { Bandeau } from "@/components/ui/Bandeau";

import { AnnonceFait } from "./AnnonceFait";
import { exigerCompte } from "./garde";
import { consommerTemoin } from "./temoin";

/**
 * Résultat de l’action que ce compte vient de faire, d’après son témoin. À poser sous
 * l’en-tête, une seule fois par page : l’affichage consomme le témoin.
 */
export const BandeauResultat: () => Promise<ReactNode> = async () => {
  const { acteur } = await exigerCompte();
  const annonce = await consommerTemoin(acteur);
  if (!annonce) return null;
  const { cle, fait, reference } = annonce;
  // Une erreur est lue aussitôt (rôle `alert`) : elle ne prend pas le focus.
  if (fait.type === "erreur") {
    return (
      <Bandeau key={cle} type="erreur" titre={fait.titre}>
        {fait.detail}
      </Bandeau>
    );
  }
  return <AnnonceFait key={cle} cle={cle} fait={fait} reference={reference} />;
};
