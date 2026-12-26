import { AnnonceFait } from "@/components/admin/AnnonceFait";
import { exigerCompte } from "@/components/admin/garde";
import { Bandeau } from "@/components/ui/Bandeau";

import { consommerAnnonce } from "./annonce";

/** Pendant de `BandeauResultat` pour ce lot : une seule fois par page, sous l’en-tête. */
export async function BandeauLot() {
  const { acteur } = await exigerCompte();
  const annonce = await consommerAnnonce(acteur);
  if (!annonce) return null;
  const { cle, type, titre, detail } = annonce;
  if (type === "erreur") {
    return (
      <Bandeau key={cle} type="erreur" titre={titre}>
        {detail}
      </Bandeau>
    );
  }
  return <AnnonceFait key={cle} cle={cle} fait={{ type, titre, detail }} />;
}
