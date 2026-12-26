import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { CHEMINS } from "@/components/admin/communication/commun/chemins";
import {
  soumettreDesabonnement,
  soumettreRetablissement,
} from "@/components/admin/communication/desinscriptions/actions";
import {
  contactDe,
  droitsDesinscriptions,
} from "@/components/admin/communication/desinscriptions/affichage";
import { lier } from "@/components/admin/communication/commun/lier";
import styles from "@/components/admin/communication/desinscriptions/Desinscriptions.module.css";
import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { Colonne } from "@/components/admin/communication/commun/Colonne";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder } from "@/components/admin/format";
import { exigerCompte } from "@/components/admin/garde";
import { lireListe } from "@/components/admin/lecture";
import { Pagination } from "@/components/admin/Pagination";
import { PageReservee } from "@/components/admin/projet/socle/Etats";
import { construireLien, lirePage, type ParametresUrl } from "@/components/admin/url";
import { Horodatage } from "@/components/admin/Valeurs";
import { Titre } from "@/components/ui/Titre";
import { listerDesinscriptions } from "@/server/communication/actions/desinscriptions";
import { LONGUEUR_MAX_MOTIF_RETABLISSEMENT } from "@/server/communication/validation/desinscriptions";
import { profilConnecte } from "@/server/projet/profil";

export const metadata: Metadata = { title: "Désinscriptions" };

const PAR_PAGE = 25;

export default async function PageDesinscriptions({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const profil = await profilConnecte();
  const droits = profil && droitsDesinscriptions(profil);
  if (!droits?.voir) {
    return (
      <PageReservee
        texte="La liste des désinscriptions contient des coordonnées. Elle demande l’habilitation « communication », donnée par un administrateur."
        retour={{ href: CHEMINS.envois, libelle: "Voir les envois" }}
      />
    );
  }
  const liste = await lireListe(lirePage(await searchParams), (page) =>
    listerDesinscriptions({ page, parPage: PAR_PAGE }),
  );
  const lien = (page: number) => construireLien(CHEMINS.desinscriptions, { page });
  const retour = lien(liste.page);

  return (
    <Colonne largeur={44}>
      <EnTetePage
        titre="Désinscriptions"
        parent={{ href: CHEMINS.envois, libelle: "Envois" }}
        description="Les adresses et les numéros qui ne reçoivent plus les messages d’information."
      />
      <BandeauResultat />
      <div className={styles.page}>
        {droits.desabonner ? (
          <div className={styles.commandes}>
            <ConfirmationAction
              ancre="desabonner"
              libelle="Désabonner un contact"
              precision="à la demande de la personne"
              action={soumettreDesabonnement}
              retour={retour}
              saisies={[
                {
                  nom: "contact",
                  label: "Adresse e-mail ou numéro WhatsApp",
                  aide: "Une seule valeur à la fois.",
                  autoComplete: "off",
                  required: true,
                },
              ]}
              envoyer="Confirmer le désabonnement"
              enCours="Désabonnement…"
            >
              <p>
                {lier(
                  "À faire quand la personne le demande, par exemple après un « STOP » reçu sur WhatsApp. Ce contact ne recevra plus les messages d’information, par e-mail comme par WhatsApp. Les informations pratiques liées à une inscription sont maintenues.",
                )}
              </p>
            </ConfirmationAction>
          </div>
        ) : null}

        {liste.total === 0 ? (
          <EtatVide titre="Aucun contact désabonné">
            Les désabonnements faits par le lien d’un message, ou saisis ici, apparaîtront dans
            cette liste.
          </EtatVide>
        ) : (
          <>
            <Titre niveau={2} taille="s">
              {accorder(liste.total, "contact désabonné", "contacts désabonnés")}
            </Titre>
            {droits.retablir ? null : (
              <p>Seul un administrateur peut rétablir un contact.</p>
            )}
            <ul role="list" className={styles.liste}>
              {liste.elements.map((element, rang) => {
                const contact = contactDe(element);
                return (
                  <li key={contact.valeur} className={styles.ligne}>
                    <h3>{contact.lisible}</h3>
                    <p>
                      {contact.sorte}. Désabonnement le <Horodatage date={element.desabonneLe} />.
                    </p>
                    {droits.retablir ? (
                      <ConfirmationAction
                        // Le rang, jamais le contact : l’ancre passe dans l’adresse.
                        ancre={`retablir-${rang + 1}`}
                        groupe="retablir"
                        libelle="Rétablir"
                        precision={contact.lisible}
                        couleurLibelle="lilas"
                        action={soumettreRetablissement}
                        retour={retour}
                        champs={{ contact: contact.valeur }}
                        saisies={[
                          {
                            nom: "motif",
                            label: "Motif",
                            aide: "La demande de la personne, sans adresse ni numéro : ce texte est conservé dans le journal.",
                            lignes: 3,
                            minLength: 3,
                            maxLength: LONGUEUR_MAX_MOTIF_RETABLISSEMENT,
                            required: true,
                          },
                        ]}
                        envoyer="Confirmer le rétablissement"
                        enCours="Rétablissement…"
                      >
                        <p>
                          À faire seulement à la demande de la personne. Le rétablissement ne vaut que
                          pour {contact.cette} : après un désabonnement par WhatsApp, le numéro et l’adresse
                          font deux lignes.
                        </p>
                        <p>
                          Cela ne crée aucun accord. Et si un ancien lien de désabonnement est de
                          nouveau utilisé, le contact sera de nouveau désabonné.
                        </p>
                      </ConfirmationAction>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <Pagination page={liste.page} pages={liste.pages} lien={lien} />
          </>
        )}
      </div>
    </Colonne>
  );
}
