import type { Metadata } from "next";
import { cookies } from "next/headers";

import { Colonne } from "@/components/admin/communication/commun/Colonne";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder } from "@/components/admin/format";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { redireFiltres } from "@/components/admin/profils/annuaire/affichage";
import styles from "@/components/admin/profils/annuaire/Annuaire.module.css";
import { BarreAnnuaire, EffacerFiltres } from "@/components/admin/profils/annuaire/BarreAnnuaire";
import { CarteMembre } from "@/components/admin/profils/annuaire/CarteMembre";
import { LienProfil } from "@/components/admin/profils/annuaire/LienProfil";
import {
  aDesFiltres,
  COOKIE_RECHERCHE_ANNUAIRE,
  lireFiltres,
} from "@/components/admin/profils/annuaire/memoire";
import { CHEMINS_PROFILS } from "@/components/admin/profils/commun/chemins";
import barre from "@/components/admin/recherche/BarreListe.module.css";
import { espacer } from "@/components/ui/Texte.typo";
import { lireAnnuaire } from "@/server/profils/actions/profils";
import { peutListerIncomplets, peutVoirAnnuaire } from "@/server/profils/droits";
import { profilConnecte } from "@/server/projet/profil";

export const metadata: Metadata = { title: "Annuaire" };

export default async function PageAnnuaire() {
  const { acteur } = await exigerCompte();
  const moi = await profilConnecte();
  if (!moi || !peutVoirAnnuaire(moi)) {
    return (
      <EtatVide niveau={1} titre="Page réservée">
        Votre compte ne donne pas accès à l’annuaire.
      </EtatVide>
    );
  }
  const filtres = lireFiltres((await cookies()).get(COOKIE_RECHERCHE_ANNUAIRE)?.value, acteur);
  const { profils } = exigerResultat(await lireAnnuaire(filtres));
  const filtre = aDesFiltres(filtres);

  return (
    <Colonne largeur={64}>
      <EnTetePage titre="Annuaire" description={accorder(profils.length, "membre")}>
        <div className={styles.commandes}>
          <LienProfil href={CHEMINS_PROFILS.monProfil} libelle="Mon profil" />
          {peutListerIncomplets(moi) ? (
            <LienProfil href={CHEMINS_PROFILS.gestion} libelle="Gérer les profils" />
          ) : null}
        </div>
      </EnTetePage>
      <BarreAnnuaire filtres={filtres} />
      {filtre ? (
        <div className={`${barre.enCours} ${styles.resume}`}>
          <p>{espacer(`Filtres actifs : ${redireFiltres(filtres)}.`)}</p>
          {profils.length > 0 ? <EffacerFiltres /> : null}
        </div>
      ) : null}
      {profils.length > 0 ? (
        <ul role="list" className={styles.liste}>
          {profils.map((fiche) => (
            <CarteMembre key={fiche.compteId} fiche={fiche} />
          ))}
        </ul>
      ) : filtre ? (
        <EtatVide titre="Aucun membre trouvé" actions={<EffacerFiltres />}>
          Aucun membre ne correspond à ces filtres. Effacez-les pour revoir tout l’annuaire.
        </EtatVide>
      ) : (
        <EtatVide titre="Annuaire vide">Aucun compte du comité n’est actif.</EtatVide>
      )}
    </Colonne>
  );
}
