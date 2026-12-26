import type { Metadata } from "next";
import Link from "next/link";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { estAdministrateur, exigerCompte, exigerResultat } from "@/components/admin/garde";
import { FormulaireChamps } from "@/components/admin/finances/budget/FormulaireChamps";
import { ReserveAdministrateurs } from "@/components/admin/ReserveAdministrateurs";
import { Marque } from "@/components/admin/Statut";
import {
  accorderHabilitation,
  deplacerSponsor,
  enregistrerObjectif,
  retirerHabilitation,
} from "@/components/admin/sponsors/bord/actions";
import styles from "@/components/admin/sponsors/bord/Bord.module.css";
import {
  empreinteOrdre,
  etatSponsorConfirme,
  SENS,
} from "@/components/admin/sponsors/bord/logique";
import { CHEMIN_REGLAGES_SPONSORS, lienEntreprise } from "@/components/admin/sponsors/chemins";
import { MarqueAffichage } from "@/components/admin/sponsors/fiche/etats";
import { SousNavigationSponsors } from "@/components/admin/sponsors/SousNavigation";
import { Capsule } from "@/components/ui/Capsule";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { lireAffichagePublic } from "@/server/sponsors/actions/affichage";
import { listerHabilitationsSponsoring } from "@/server/sponsors/actions/habilitations";
import { lireTableauSponsoring } from "@/server/sponsors/actions/tableau";

export const metadata: Metadata = { title: "Réglages des sponsors" };

export default async function PageReglagesSponsors() {
  const moi = await exigerCompte();
  if (!estAdministrateur(moi)) return <ReserveAdministrateurs />;

  const { objectifFcfa } = exigerResultat(await lireTableauSponsoring());
  const { comptes } = exigerResultat(await listerHabilitationsSponsoring());
  const { groupes } = exigerResultat(await lireAffichagePublic());
  // Un compte désactivé ne figure que s’il garde une habilitation à retirer.
  const affiches = comptes.filter((compte) => compte.actif || compte.sponsoring);

  return (
    <>
      <EnTetePage
        titre="Réglages des sponsors"
        description="Objectif, comptes habilités et ordre d’affichage sur le site."
      />
      <SousNavigationSponsors courant="reglages" administrateur />
      <BandeauResultat />
      <div className={styles.page}>
        <section aria-labelledby="titre-objectif" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-objectif">
            Objectif global
          </Titre>
          <Texte>
            Le pourcentage atteint est visible de tous les comptes du comité. Le montant de
            l’objectif reste réservé.
          </Texte>
          <FormulaireChamps
            action={enregistrerObjectif}
            retour={CHEMIN_REGLAGES_SPONSORS}
            saisies={[
              {
                nom: "objectifFcfa",
                label: "Objectif (FCFA)",
                aide: "Laissez vide pour n’avoir aucun objectif.",
                inputMode: "numeric",
                initiale: objectifFcfa === null ? "" : String(objectifFcfa),
              },
            ]}
            envoyer="Enregistrer l’objectif"
          />
        </section>

        <section aria-labelledby="titre-habilites" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-habilites">
            Comptes habilités « sponsoring »
          </Titre>
          <Texte>
            Un compte habilité voit et modifie les entreprises, les contacts et les montants. Un
            administrateur y a déjà accès.
          </Texte>
          <ul className={styles.liste}>
            {affiches.map((compte) => (
              <li key={compte.compteId} className={styles.fiche}>
                <Titre niveau={3} taille="s">
                  {compte.nom}
                </Titre>
                <div className={styles.reperes}>
                  {compte.role === "ADMINISTRATEUR" ? <span>Administrateur</span> : null}
                  {compte.actif ? null : (
                    <Marque ton="barre" signe="barre">
                      Désactivé
                    </Marque>
                  )}
                  {compte.sponsoring ? (
                    <Marque ton="terre" signe="coche">
                      Habilité
                    </Marque>
                  ) : null}
                </div>
                {compte.sponsoring ? (
                  <ConfirmationAction
                    ancre={`retirer-${compte.compteId}`}
                    libelle="Retirer l’habilitation"
                    precision={`à ${compte.nom}`}
                    couleurLibelle="lilas"
                    action={retirerHabilitation}
                    retour={CHEMIN_REGLAGES_SPONSORS}
                    champs={{ compteId: compte.compteId }}
                    envoyer="Confirmer le retrait"
                    enCours="Retrait"
                    couleur="corail"
                  >
                    <p>
                      {compte.role === "ADMINISTRATEUR"
                        ? "Ce compte garde l’accès par son rôle d’administrateur."
                        : "Ce compte ne verra plus les entreprises ni les montants. Ses dossiers restent à son nom\u00A0: pensez à changer de porteur."}
                    </p>
                  </ConfirmationAction>
                ) : compte.role === "ADMINISTRATEUR" ? null : (
                  <ConfirmationAction
                    ancre={`accorder-${compte.compteId}`}
                    libelle="Accorder l’habilitation"
                    precision={`à ${compte.nom}`}
                    couleurLibelle="lilas"
                    action={accorderHabilitation}
                    retour={CHEMIN_REGLAGES_SPONSORS}
                    champs={{ compteId: compte.compteId }}
                    envoyer="Confirmer l’habilitation"
                    enCours="Habilitation"
                  >
                    <p>
                      Ce compte verra et modifiera les entreprises, les contacts, les échanges et
                      les montants.
                    </p>
                  </ConfirmationAction>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="titre-affichage" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-affichage">
            Ordre d’affichage sur le site
          </Titre>
          {groupes.length === 0 ? (
            <Texte>Aucun sponsor confirmé pour l’instant.</Texte>
          ) : (
            <Texte>
              Seuls les sponsors marqués « Visible sur le site » sont affichés au
              public. Pour retirer ou remettre un sponsor, ouvrez sa fiche.
            </Texte>
          )}
          {groupes.map(({ format, sponsors }) => {
            const vu = empreinteOrdre(sponsors.map(({ entrepriseId }) => entrepriseId));
            const titre = format?.libelle ?? "Sans format";
            return (
              <div key={format?.code ?? "sans"} className={styles.section}>
                <Titre niveau={3} taille="s">
                  {titre}
                </Titre>
                <ol className={styles.liste}>
                  {sponsors.map((sponsor, rang) => (
                    <li key={sponsor.entrepriseId} className={styles.fiche}>
                      <Link href={lienEntreprise(sponsor.entrepriseId)} className={styles.lien}>
                        {sponsor.nom}
                      </Link>
                      <MarqueAffichage cle={etatSponsorConfirme(sponsor)} />
                      <div className={styles.commandes}>
                        {SENS.filter((sens) =>
                          sens === "monter" ? rang > 0 : rang < sponsors.length - 1,
                        ).map((sens) => (
                          <form key={sens} action={deplacerSponsor}>
                            <input type="hidden" name="entrepriseId" value={sponsor.entrepriseId} />
                            <input type="hidden" name="sens" value={sens} />
                            <input type="hidden" name="vu" value={vu} />
                            <Capsule type="submit" couleur="lilas" taille="s" icone="point">
                              {sens === "monter" ? "Monter" : "Descendre"}
                              <span className="lecteur-seul">{` ${sponsor.nom}`}</span>
                            </Capsule>
                          </form>
                        ))}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </section>
      </div>
    </>
  );
}
