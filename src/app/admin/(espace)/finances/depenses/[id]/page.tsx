import type { Metadata } from "next";
import Link from "next/link";

import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { Faits } from "@/components/admin/dossiers/Fiche";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { formatDateHeure } from "@/components/admin/format";
import { Montant } from "@/components/admin/Valeurs";
import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnvoiFichier } from "@/components/admin/documents/partage/EnvoiFichier";
import { formatTaille } from "@/components/admin/documents/partage/fichiers";
import { etatDepense, MarqueDepense } from "@/components/admin/finances/etat";
import {
  annulerLaDepense,
  approuverDepense,
  confirmerJustificatif,
  payerDepense,
  retirerJustificatif,
  supprimerLaDepense,
} from "@/components/admin/finances/depenses/actions";
import styles from "@/components/admin/finances/depenses/depenses.module.css";
import {
  DepenseIntrouvable,
  lireDepense,
} from "@/components/admin/finances/depenses/lecture";
import {
  attendApprobation,
  avertissementModification,
  CHEMIN_DEPENSES,
  empreinteDepense,
  lienDepense,
  parcoursApprobation,
  raisonNonApprobation,
} from "@/components/admin/finances/depenses/logique";
import { Capsule } from "@/components/ui/Capsule";
import { espacer } from "@/components/ui/Texte.typo";
import { Titre } from "@/components/ui/Titre";
import { formatFCFA } from "@/lib/format";
import { documentsLies } from "@/server/documents/actions/lectures";
import { lireSeuilApprobation } from "@/server/projet/actions/budget";
import { lirePiecesJointes } from "@/server/projet/actions/pieces-jointes";
import { formaterJour } from "@/server/projet/dates";
import { peutVoirPieceJointe } from "@/server/projet/droits";
import { profilConnecte } from "@/server/projet/profil";
import {
  libelleTypeFichier,
  TAILLE_MAX_PIECE_JOINTE,
} from "@/server/projet/stockage/types";

export const metadata: Metadata = { title: "Dépense" };

export default async function PageDepense({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await exigerCompte();
  const { id } = await params;
  const depense = await lireDepense(id);
  if (!depense) return <DepenseIntrouvable />;

  const [profil, seuil, joints, references] = await Promise.all([
    profilConnecte(),
    lireSeuilApprobation(),
    lirePiecesJointes({ depenseId: depense.id }),
    documentsLies({ type: "depense", cibleId: depense.id }),
  ]);
  const { seuilFcfa } = exigerResultat(seuil);
  const { pieces, peutJoindre } = exigerResultat(joints);
  const { documents } = exigerResultat(references);

  const chemin = lienDepense(depense.id);
  const etat = etatDepense(depense);
  const montant = formatFCFA(depense.montantFcfa);
  const parcours = parcoursApprobation(depense, seuilFcfa);
  const raison = profil ? raisonNonApprobation(depense, profil) : null;
  const avertissement = avertissementModification(depense);
  // Peut-il voir les justificatifs des autres ? Sinon la liste ne montre que les siens.
  const voitJustificatifs = Boolean(
    profil &&
    peutVoirPieceJointe(profil, {
      auteurId: "",
      supprimeeLe: null,
      depense: {
        statut: depense.statut,
        saisieParId: depense.saisiePar.id,
        modifieeParId: depense.modifieePar?.id ?? null,
        valideeParId: depense.valideePar?.id ?? null,
        montantFcfa: depense.montantFcfa,
        annuleeLe: depense.annulation?.le ?? null,
        approbations: [],
        ligne: { commission: depense.commission },
      },
    }),
  );
  const { droits } = depense;
  const supprimable = droits.supprimer && pieces.length === 0;
  const champs = { depenseId: depense.id };

  return (
    <>
      <EnTetePage
        titre={depense.libelle}
        parent={{ href: CHEMIN_DEPENSES, libelle: "Dépenses" }}
      />
      <BandeauResultat />

      <div className={styles.fiche}>
        {/* Ce qu’il faut pour décider tient sur le premier écran : état, montant, actions. */}
        <section className={styles.decision} aria-label="État et actions">
          <div className={styles.resume}>
            <MarqueDepense etat={etat} />
            <p
              className={
                depense.annulation
                  ? `${styles.montant} ${styles.ancienne}`
                  : styles.montant
              }
            >
              <span className="lecteur-seul">
                {depense.annulation
                  ? "Montant annulé\u00A0: "
                  : "Montant\u00A0: "}
              </span>
              <Montant valeur={depense.montantFcfa} />
            </p>
            <p>
              <Link
                href={`/admin/finances/commissions/${depense.commission}`}
                className={styles.lien}
              >
                {depense.commissionNom}
              </Link>
              {`, ${depense.ligneLibelle}`}
            </p>
          </div>
          {depense.annulation ? (
            <p>
              {`Annulée par ${depense.annulation.par.nom} le ${formatDateHeure(depense.annulation.le)}. Elle ne compte plus dans les totaux. Motif\u00A0: ${depense.annulation.motif}`}
            </p>
          ) : null}
          {parcours.attente ? <p>{parcours.attente}</p> : null}
          {raison ? (
            <p>
              {espacer(`Vous ne pouvez pas approuver cette dépense. ${raison}`)}
            </p>
          ) : null}
          <div className={styles.actions}>
            {droits.valider && attendApprobation(depense) ? (
              <ConfirmationAction
                ancre="approuver"
                groupe="actions"
                libelle="Approuver"
                precision={`la dépense de ${montant}`}
                couleurLibelle="jaune"
                action={approuverDepense}
                retour={chemin}
                champs={{
                  ...champs,
                  empreinte: empreinteDepense(depense, pieces),
                }}
                envoyer="Confirmer l’approbation"
                enCours="Approbation…"
              >
                <p>
                  {espacer(
                    `Vous approuvez ${montant} sur la ligne « ${depense.ligneLibelle} » (${depense.commissionNom}).`,
                  )}
                </p>
              </ConfirmationAction>
            ) : null}
            {droits.payer ? (
              <ConfirmationAction
                ancre="payer"
                groupe="actions"
                libelle="Marquer payée"
                precision={`la dépense de ${montant}`}
                couleurLibelle="jaune"
                action={payerDepense}
                retour={chemin}
                champs={champs}
                envoyer="Confirmer le paiement"
                enCours="Enregistrement…"
              >
                <p>{espacer(`Vous confirmez que ${montant} ont été payés.`)}</p>
              </ConfirmationAction>
            ) : null}
            {droits.modifier ? (
              <Capsule href={`${chemin}/modifier`} couleur="lilas" taille="s">
                Modifier
              </Capsule>
            ) : null}
            {droits.annuler ? (
              <ConfirmationAction
                ancre="annuler"
                groupe="actions"
                libelle="Annuler la dépense"
                precision={`de ${montant}`}
                couleurLibelle="corail"
                action={annulerLaDepense}
                retour={chemin}
                champs={champs}
                saisies={[
                  {
                    nom: "motif",
                    label: "Motif de l’annulation",
                    lignes: 3,
                    required: true,
                    minLength: 3,
                    maxLength: 500,
                  },
                ]}
                envoyer="Annuler définitivement"
                enCours="Annulation…"
                couleur="corail"
                icone="croix"
              >
                <p>
                  {espacer(
                    `C’est définitif. La dépense de ${montant} reste visible avec son motif, mais ne compte plus dans les totaux et ne peut plus être modifiée, approuvée ni payée.`,
                  )}
                </p>
              </ConfirmationAction>
            ) : null}
            {supprimable ? (
              <ConfirmationAction
                ancre="supprimer"
                groupe="actions"
                libelle="Supprimer"
                precision="la dépense"
                couleurLibelle="corail"
                action={supprimerLaDepense}
                retour={chemin}
                champs={champs}
                envoyer="Supprimer définitivement"
                enCours="Suppression…"
                couleur="corail"
                icone="croix"
              >
                <p>
                  {espacer(
                    `La dépense de ${montant} sera effacée de la liste. Cette action est définitive.`,
                  )}
                </p>
              </ConfirmationAction>
            ) : null}
          </div>
        </section>

        <section className={styles.section} aria-label="La dépense">
          <Faits
            faits={[
              { terme: "Date", fait: formaterJour(depense.date) },
              {
                terme: "Bénéficiaire",
                fait: depense.beneficiaire ?? "Non précisé",
              },
              {
                terme: "Saisie par",
                fait: `${depense.saisiePar.nom}, le ${formatDateHeure(depense.createdAt)}`,
                large: true,
              },
              ...(depense.modifieePar
                ? [
                    {
                      terme: "Dernière modification par",
                      fait: depense.modifieePar.nom,
                      large: true,
                    },
                  ]
                : []),
              ...(depense.payeeLe && depense.payeePar
                ? [
                    {
                      terme: "Marquée payée par",
                      fait: `${depense.payeePar.nom}, le ${formatDateHeure(depense.payeeLe)}`,
                      large: true,
                    },
                  ]
                : []),
            ]}
          />
        </section>

        <section className={styles.section} aria-labelledby="approbation">
          <Titre niveau={2} taille="m" id="approbation">
            Approbation
          </Titre>
          <p>{espacer(parcours.seconde)}</p>
          {parcours.etapes.length > 0 ? (
            <ol className={styles.etapes}>
              {parcours.etapes.map(({ texte, annulee }) => (
                <li key={texte}>
                  {annulee ? (
                    <span className="lecteur-seul">Annulée. </span>
                  ) : null}
                  {texte}
                </li>
              ))}
            </ol>
          ) : (
            <p>Aucune approbation enregistrée.</p>
          )}
        </section>

        <section className={styles.section} aria-labelledby="justificatifs">
          <Titre niveau={2} taille="m" id="justificatifs">
            Justificatifs
          </Titre>
          {!voitJustificatifs ? (
            <p>
              Les justificatifs sont réservés à la trésorerie, aux
              administrateurs, au responsable de la commission et à la personne
              qui les a déposés.
            </p>
          ) : null}
          {peutJoindre && avertissement ? (
            <p>
              {espacer(
                `Toucher aux justificatifs annule l’approbation. ${avertissement}`,
              )}
            </p>
          ) : null}
          {pieces.length > 0 ? (
            <ul className={styles.pieces}>
              {pieces.map((piece) => (
                <li key={piece.id}>
                  <div>
                    <a
                      href={`/api/projet/pieces-jointes/${piece.id}`}
                      className={styles.lien}
                      download
                    >
                      <span className="lecteur-seul">Télécharger </span>
                      {piece.nomOrigine}
                    </a>
                    <p>
                      {`${libelleTypeFichier(piece.typeMime)}, ${formatTaille(piece.tailleOctets)}. Déposé par ${piece.auteur.nom} le ${formatDateHeure(piece.createdAt)}.`}
                    </p>
                  </div>
                  {piece.peutSupprimer ? (
                    <ConfirmationAction
                      ancre={`retirer-${piece.id}`}
                      groupe="actions"
                      libelle="Retirer"
                      precision={`le justificatif ${piece.nomOrigine}`}
                      couleurLibelle="corail"
                      action={retirerJustificatif}
                      retour={chemin}
                      champs={{ ...champs, pieceId: piece.id }}
                      envoyer="Confirmer le retrait"
                      enCours="Retrait…"
                      couleur="corail"
                      icone="croix"
                    >
                      <p>
                        {espacer(
                          "Le justificatif ne sera plus joint à la dépense. Les approbations en cours seront annulées.",
                        )}
                      </p>
                    </ConfirmationAction>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : voitJustificatifs ? (
            <p>Aucun justificatif joint.</p>
          ) : null}
          {peutJoindre ? (
            <EnvoiFichier
              route={`/api/projet/pieces-jointes?depenseId=${depense.id}`}
              relais={`${chemin}/justificatif`}
              tailleMax={TAILLE_MAX_PIECE_JOINTE}
              confirmer={confirmerJustificatif.bind(null, depense.id)}
              envoyer="Ajouter le justificatif"
              libelleFichier="Ajouter un justificatif"
            />
          ) : null}
        </section>

        {documents.length > 0 ? (
          <section className={styles.section} aria-labelledby="references">
            <Titre niveau={2} taille="m" id="references">
              Documents de référence
            </Titre>
            <p>
              {espacer(
                "Un document de référence ne vaut pas justificatif : il ne compte pas pour l’approbation.",
              )}
            </p>
            <ul className={styles.pieces}>
              {documents.map((document) => (
                <li key={document.id}>
                  <Link
                    href={`/admin/documents/fiche/${document.id}`}
                    className={styles.lien}
                  >
                    {document.titre}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
