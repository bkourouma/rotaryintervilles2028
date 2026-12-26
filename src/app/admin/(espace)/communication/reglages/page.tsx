import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { CHEMINS } from "@/components/admin/communication/commun/chemins";
import {
  soumettreHabilitation,
  soumettreRetrait,
} from "@/components/admin/communication/reglages/actions";
import { comptesAHabiliter } from "@/components/admin/communication/reglages/affichage";
import styles from "@/components/admin/communication/reglages/Reglages.module.css";
import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { Colonne } from "@/components/admin/communication/commun/Colonne";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { estAdministrateur, exigerCompte, exigerResultat } from "@/components/admin/garde";
import { ReserveAdministrateurs } from "@/components/admin/ReserveAdministrateurs";
import { LienCourriel } from "@/components/admin/Valeurs";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { Titre } from "@/components/ui/Titre";
import { listerComptes } from "@/server/actions/comptes";
import { listerHabilitesCommunication } from "@/server/communication/actions/habilitations";
import { LIBELLES_ROLE_COMITE } from "@/server/validation/constantes";

export const metadata: Metadata = { title: "Réglages des envois" };

export default async function PageReglages() {
  const moi = await exigerCompte();
  if (!estAdministrateur(moi)) return <ReserveAdministrateurs />;

  const habilites = exigerResultat(await listerHabilitesCommunication()).comptes;
  const candidats = comptesAHabiliter(exigerResultat(await listerComptes()).comptes, habilites);
  const retour = CHEMINS.reglages;

  return (
    <Colonne largeur={44}>
      <EnTetePage titre="Réglages des envois" parent={{ href: CHEMINS.envois, libelle: "Envois" }} />
      <BandeauResultat />
      <div className={styles.page}>
        <section className={styles.section} aria-labelledby="titre-droits">
          <Titre niveau={2} taille="s" id="titre-droits">
            L’habilitation « communication »
          </Titre>
          <p>
            Un compte habilité écrit aux inscrits et aux clubs, exporte les résultats de ces
            envois, gère les modèles et désabonne un contact à sa demande. Il voit donc des
            coordonnées.
          </p>
          <p>
            Appartenir à la commission communication ne la donne pas. Les administrateurs ont déjà
            ces droits, et eux seuls rétablissent un contact ou habilitent un compte.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="titre-habilites">
          <Titre niveau={2} taille="s" id="titre-habilites">
            Comptes habilités
          </Titre>
          {habilites.length === 0 ? (
            <p>Aucun compte habilité. Seuls les administrateurs écrivent aux inscrits.</p>
          ) : (
            <ul role="list" className={styles.liste}>
              {habilites.map((compte) => (
                <li key={compte.id} className={styles.ligne}>
                  <h3>{compte.nom}</h3>
                  <LienCourriel adresse={compte.email} />
                  <p>
                    {LIBELLES_ROLE_COMITE[compte.role]}
                    {compte.actif
                      ? null
                      : " · Compte désactivé : l’habilitation est sans effet"}
                  </p>
                  <ConfirmationAction
                    ancre={`retirer-${compte.id}`}
                    groupe="habilitations"
                    libelle="Retirer"
                    precision={`l’habilitation de ${compte.nom}`}
                    couleurLibelle="lilas"
                    action={soumettreRetrait}
                    retour={retour}
                    champs={{ compteId: compte.id }}
                    envoyer="Confirmer le retrait"
                    enCours="Retrait…"
                    couleur="corail"
                    icone="croix"
                  >
                    <p>
                      {compte.role === "ADMINISTRATEUR"
                        ? `${compte.nom} est administrateur et garde ces droits à ce titre.`
                        : `${compte.nom} ne pourra plus écrire aux inscrits et aux clubs, ni gérer les modèles et les désinscriptions.`}
                    </p>
                  </ConfirmationAction>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={styles.section} aria-labelledby="titre-habiliter">
          <Titre niveau={2} taille="s" id="titre-habiliter">
            Habiliter un compte
          </Titre>
          {candidats.length === 0 ? (
            <p>
              Aucun compte à habiliter : les comptes actifs le sont déjà ou sont administrateurs.
            </p>
          ) : (
            <div className={styles.commandes}>
              <ConfirmationAction
                ancre="habiliter"
                groupe="habilitations"
                libelle="Habiliter"
                precision="un compte"
                action={soumettreHabilitation}
                retour={retour}
                envoyer="Confirmer l’habilitation"
                enCours="Habilitation…"
              >
                <p>
                  Le compte choisi pourra écrire aux inscrits et aux clubs et verra leurs
                  coordonnées.
                </p>
                <ListeDeroulante
                  name="compteId"
                  label="Compte"
                  required
                  options={candidats.map(({ id, nom, email }) => ({
                    valeur: id,
                    libelle: `${nom} (${email})`,
                  }))}
                />
              </ConfirmationAction>
            </div>
          )}
        </section>
      </div>
    </Colonne>
  );
}
