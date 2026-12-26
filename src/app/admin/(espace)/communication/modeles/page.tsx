import type { Metadata } from "next";
import Link from "next/link";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { CHEMINS } from "@/components/admin/communication/commun/chemins";
import {
  aCompleter,
  droitsModeles,
  parCanal,
} from "@/components/admin/communication/modeles/affichage";
import { CHEMINS_MODELES } from "@/components/admin/communication/modeles/chemins";
import styles from "@/components/admin/communication/modeles/Modeles.module.css";
import { Colonne } from "@/components/admin/communication/commun/Colonne";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder, apostrophes } from "@/components/admin/format";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { PageReservee } from "@/components/admin/projet/socle/Etats";
import { Marque } from "@/components/admin/Statut";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import { listerModeles } from "@/server/communication/actions/modeles";
import {
  LIBELLES_CANAL_MESSAGE,
  LIBELLES_CATEGORIE_MESSAGE,
} from "@/server/communication/constantes";
import { profilConnecte } from "@/server/projet/profil";

export const metadata: Metadata = { title: "Modèles" };

export default async function PageModeles() {
  await exigerCompte();
  const profil = await profilConnecte();
  const droits = profil && droitsModeles(profil);
  if (!droits?.lire) {
    return (
      <PageReservee
        texte="Les modèles servent à qui peut écrire un message. Pour y accéder, demandez à un administrateur du comité."
        retour={{ href: CHEMINS.envois, libelle: "Voir les envois" }}
      />
    );
  }
  const { modeles } = exigerResultat(await listerModeles());
  const nouveau = droits.gerer ? (
    <Capsule href={CHEMINS_MODELES.nouveau} couleur="jaune">
      Nouveau modèle
    </Capsule>
  ) : null;

  return (
    <Colonne largeur={44}>
      <EnTetePage titre="Modèles" description="Les textes prêts à reprendre pour un message." />
      <BandeauResultat />
      <div className={styles.page}>
        {modeles.length === 0 ? (
          <EtatVide titre="Aucun modèle" actions={nouveau}>
            Les modèles du comité apparaîtront ici.
          </EtatVide>
        ) : (
          <>
            {nouveau ? <div className={styles.commandes}>{nouveau}</div> : null}
            {parCanal(modeles).map((groupe) => (
              <section
                key={groupe.canal}
                className={styles.groupe}
                aria-labelledby={`modeles-${groupe.canal}`}
              >
                <Titre niveau={2} taille="s" id={`modeles-${groupe.canal}`}>
                  {LIBELLES_CANAL_MESSAGE[groupe.canal]}
                </Titre>
                <ul role="list" className={styles.liste}>
                  {groupe.modeles.map((modele) => {
                    const passages = aCompleter(modele).length;
                    return (
                      <li key={modele.id} className={styles.carte}>
                        <h3>
                          <Link href={CHEMINS_MODELES.fiche(modele.id)}>
                            {apostrophes(modele.nom)}
                          </Link>
                        </h3>
                        <p>
                          {apostrophes(LIBELLES_CATEGORIE_MESSAGE[modele.categorie])}
                          {modele.fourni ? " · Modèle fourni" : null}
                        </p>
                        {passages > 0 ? (
                          <Marque ton="jaune" signe="attention">
                            {accorder(passages, "passage à compléter", "passages à compléter")}
                          </Marque>
                        ) : null}
                        {droits.ecrire ? (
                          <Capsule
                            href={CHEMINS.depuisModele(modele.id)}
                            couleur="lilas"
                            taille="s"
                          >
                            Écrire avec ce modèle
                          </Capsule>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>
    </Colonne>
  );
}
