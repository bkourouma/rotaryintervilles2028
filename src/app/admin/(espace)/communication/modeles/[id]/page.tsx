import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { CHEMINS } from "@/components/admin/communication/commun/chemins";
import { soumettreSuppression } from "@/components/admin/communication/modeles/actions";
import {
  aCompleter,
  apercuModele,
  compteur,
  droitsModeles,
  NOM_EXEMPLE,
  saisieDe,
} from "@/components/admin/communication/modeles/affichage";
import { CHEMINS_MODELES } from "@/components/admin/communication/modeles/chemins";
import { FormulaireModele } from "@/components/admin/communication/modeles/FormulaireModele";
import styles from "@/components/admin/communication/modeles/Modeles.module.css";
import { phrasePassages } from "@/components/admin/communication/nouveau/message";
import { MessageRendu } from "@/components/admin/communication/nouveau/MessageRendu";
import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { Colonne } from "@/components/admin/communication/commun/Colonne";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { apostrophes } from "@/components/admin/format";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { Introuvable, PageReservee } from "@/components/admin/projet/socle/Etats";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import { lireModele } from "@/server/communication/actions/modeles";
import {
  LIBELLES_CANAL_MESSAGE,
  LIBELLES_CATEGORIE_MESSAGE,
} from "@/server/communication/constantes";
import { LONGUEUR_MAX_CORPS } from "@/server/communication/validation/modeles";
import { profilConnecte } from "@/server/projet/profil";

export const metadata: Metadata = { title: "Modèle" };

const RETOUR = { href: CHEMINS_MODELES.liste, libelle: "Modèles" };

export default async function PageModele({ params }: { params: Promise<{ id: string }> }) {
  await exigerCompte();
  const profil = await profilConnecte();
  const droits = profil && droitsModeles(profil);
  if (!droits?.lire) {
    return <PageReservee retour={{ href: CHEMINS.envois, libelle: "Voir les envois" }} />;
  }
  const lu = await lireModele((await params).id);
  if (!lu.ok) {
    if (!lu.erreurs.id) exigerResultat(lu);
    return (
      <Introuvable
        titre="Modèle introuvable"
        retour={{ href: CHEMINS_MODELES.liste, libelle: "Tous les modèles" }}
      />
    );
  }
  const { modele } = lu;
  const passages = aCompleter(modele);
  const chemin = CHEMINS_MODELES.fiche(modele.id);

  return (
    <Colonne largeur={44}>
      <EnTetePage
        titre={apostrophes(modele.nom)}
        parent={RETOUR}
        description={`${LIBELLES_CANAL_MESSAGE[modele.canal]} · ${apostrophes(
          LIBELLES_CATEGORIE_MESSAGE[modele.categorie],
        )}${modele.fourni ? " · Modèle fourni" : ""}`}
      />
      <BandeauResultat />
      <div className={styles.page}>
        {droits.ecrire || droits.gerer ? (
          <div className={styles.commandes}>
            {droits.ecrire ? (
              <Capsule href={CHEMINS.depuisModele(modele.id)} couleur="jaune">
                Écrire avec ce modèle
              </Capsule>
            ) : null}
            {droits.gerer ? (
              <Capsule href={CHEMINS_MODELES.copie(modele.id)} couleur="lilas">
                Dupliquer
              </Capsule>
            ) : null}
          </div>
        ) : null}

        {passages.length > 0 ? (
          <p className={styles.avis}>
            {phrasePassages(passages)} Un envoi qui garde ces passages est refusé.
          </p>
        ) : null}

        <section className={styles.apercu} aria-labelledby="titre-apercu">
          <Titre niveau={2} taille="s" id="titre-apercu">
            Aperçu
          </Titre>
          <p>Avec des valeurs d’exemple, toutes fictives.</p>
          <MessageRendu nom={NOM_EXEMPLE} rendu={apercuModele(modele)} />
          <p>Texte du modèle : {compteur(modele.corps.length, LONGUEUR_MAX_CORPS)}.</p>
        </section>

        {droits.gerer ? (
          <>
            <FormulaireModele
              key={modele.majLe.getTime()}
              id={modele.id}
              initiale={saisieDe(modele)}
              retour={chemin}
            />
            {modele.fourni ? (
              <p>Ce modèle est fourni avec le site : il se modifie, mais ne se supprime pas.</p>
            ) : (
              <div className={styles.commandes}>
                <ConfirmationAction
                  ancre="supprimer"
                  libelle="Supprimer"
                  precision="ce modèle"
                  couleurLibelle="lilas"
                  action={soumettreSuppression}
                  retour={chemin}
                  champs={{ id: modele.id }}
                  envoyer="Confirmer la suppression"
                  enCours="Suppression…"
                  couleur="corail"
                  icone="croix"
                >
                  <p>
                    Le modèle sera supprimé définitivement. Les envois déjà préparés gardent leur
                    texte.
                  </p>
                </ConfirmationAction>
              </div>
            )}
          </>
        ) : null}
      </div>
    </Colonne>
  );
}
