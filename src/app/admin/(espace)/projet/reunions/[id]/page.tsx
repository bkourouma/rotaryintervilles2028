import type { Metadata } from "next";
import Link from "next/link";

import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { DocumentsLies } from "@/components/admin/projet/fiche/DocumentsLies";
import { ConvertirAction } from "@/components/admin/projet/reunions/ConvertirAction";
import { lireFiche } from "@/components/admin/projet/reunions/lire";
import styles from "@/components/admin/projet/reunions/Reunions.module.css";
import { completerComptes, texteDestinataires } from "@/components/admin/projet/reunions/saisies";
import {
  soumettrePublication,
  soumettreReouverture,
  soumettreSuppression,
} from "@/components/admin/projet/reunions/soumissions";
import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { lienActivite } from "@/components/admin/projet/socle/CarteActivite";
import { profilDeLaPage } from "@/components/admin/projet/socle/droits";
import { Introuvable } from "@/components/admin/projet/socle/Etats";
import {
  formatDate,
  jourAvecSemaine,
  jourEnLettres,
} from "@/components/admin/projet/socle/formats";
import {
  MarqueStatutActivite,
  MarqueStatutCompteRendu,
} from "@/components/admin/projet/socle/Marques";
import { PiecesJointes } from "@/components/admin/projet/socle/PiecesJointes";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import { documentsLies } from "@/server/documents/actions/lectures";
import { lirePiecesJointes } from "@/server/projet/actions/pieces-jointes";
import { listerComptesPresentables } from "@/server/projet/actions/reunions";
import { peutConvertirAction } from "@/server/projet/droits";
import { IDS_COMMISSION, LIBELLE_PLENIERE, nomCommission } from "@/server/projet/referentiel";

export const metadata: Metadata = { title: "Compte rendu" };

const CHEMIN = "/admin/projet/reunions";

export default async function PageCompteRendu({ params }: { params: Promise<{ id: string }> }) {
  await exigerCompte();
  const { id } = await params;
  const compteRendu = await lireFiche(id);
  if (!compteRendu) {
    return <Introuvable retour={{ href: CHEMIN, libelle: "Revenir aux réunions" }} />;
  }
  const { droits, statut, commission, presents, decisions, actions } = compteRendu;
  const fiche = `${CHEMIN}/${compteRendu.id}`;
  const { pieces, peutJoindre } = exigerResultat(
    await lirePiecesJointes({ compteRenduId: compteRendu.id }),
  );
  const { documents } = exigerResultat(
    await documentsLies({ type: "compteRendu", cibleId: compteRendu.id }),
  );

  // Conversion : commissions ouvertes à ce compte, et personnes à charger.
  const profil = await profilDeLaPage();
  const commissionsDeConversion = profil
    ? IDS_COMMISSION.filter((c) => peutConvertirAction(profil, compteRendu, c))
    : [];
  const aConvertir = actions.some((a) => a.peutConvertir);
  const comptes = aConvertir
    ? completerComptes(
        exigerResultat(await listerComptesPresentables(commission ? { commission } : {})).comptes,
        actions.map((a) => a.responsable),
      ).map((c) => ({ valeur: c.id, libelle: c.nom }))
    : [];

  return (
    <>
      <EnTetePage
        titre={compteRendu.titre}
        description={commission ? nomCommission(commission) : LIBELLE_PLENIERE}
        parent={{ href: CHEMIN, libelle: "Réunions" }}
      >
        <MarqueStatutCompteRendu statut={statut} />
      </EnTetePage>
      <BandeauResultat />

      <div className={styles.commandes}>
        {droits.modifier ? (
          <Capsule href={`${fiche}/modifier`} couleur="lilas" taille="s">
            Modifier
          </Capsule>
        ) : null}
        {droits.valider ? (
          <ConfirmationAction
            ancre="publier"
            groupe="compte-rendu"
            libelle="Publier"
            precision="le compte rendu"
            action={soumettrePublication}
            retour={fiche}
            champs={{ id: compteRendu.id }}
            envoyer="Publier le compte rendu"
            enCours="Publication…"
          >
            <p>{texteDestinataires(commission)}</p>
            <p>
              Le contenu et les pièces jointes sont alors figés. Seul un administrateur peut le
              repasser en brouillon.
            </p>
          </ConfirmationAction>
        ) : null}
        {droits.rouvrir ? (
          <ConfirmationAction
            ancre="rouvrir"
            groupe="compte-rendu"
            libelle="Repasser en brouillon"
            precision="le compte rendu"
            couleurLibelle="lilas"
            action={soumettreReouverture}
            retour={fiche}
            champs={{ id: compteRendu.id }}
            envoyer="Repasser en brouillon"
            enCours="Enregistrement…"
          >
            <p>
              Le compte rendu n’est plus publié et redevient modifiable. Les activités déjà créées
              ne changent pas.
            </p>
          </ConfirmationAction>
        ) : null}
        {droits.supprimer ? (
          <ConfirmationAction
            ancre="supprimer"
            groupe="compte-rendu"
            libelle="Supprimer"
            precision="le compte rendu"
            couleurLibelle="lilas"
            action={soumettreSuppression}
            retour={fiche}
            champs={{ id: compteRendu.id }}
            envoyer="Supprimer le compte rendu"
            enCours="Suppression…"
            couleur="corail"
            icone="croix"
          >
            <p>
              Le compte rendu, ses décisions et ses actions sont effacés pour de bon. C’est refusé
              s’il a eu une pièce jointe ou si une action est devenue une activité.
            </p>
          </ConfirmationAction>
        ) : null}
      </div>

      <div className={styles.sections}>
        <section className={styles.section} aria-label="Informations">
          <p>
            <time dateTime={compteRendu.date}>{jourAvecSemaine(compteRendu.date)}</time>
          </p>
          {compteRendu.lieu ? <p>Lieu&nbsp;: {compteRendu.lieu}</p> : null}
          {compteRendu.lienVisio ? (
            <p>
              <a href={compteRendu.lienVisio} className={styles.lien} rel="noreferrer">
                Rejoindre la visioconférence
              </a>
            </p>
          ) : null}
          <p>
            Rédigé par {compteRendu.auteur.nom}.
            {compteRendu.valideLe ? (
              <>
                {" "}
                Publié le {formatDate(compteRendu.valideLe)}
                {compteRendu.validePar ? ` par ${compteRendu.validePar.nom}` : ""}.
              </>
            ) : null}
          </p>
        </section>

        <section className={styles.section}>
          <Titre niveau={2} taille="s">
            Ordre du jour
          </Titre>
          <p className={styles.libre}>{compteRendu.ordreDuJour ?? "Non renseigné."}</p>
        </section>

        <section className={styles.section}>
          <Titre niveau={2} taille="s">
            Présents et invités
          </Titre>
          {presents.comptes.length + presents.invites.length === 0 ? (
            <p>Personne n’est encore noté.</p>
          ) : null}
          {presents.comptes.length > 0 ? (
            <ul>
              {presents.comptes.map((p) => (
                <li key={p.id}>{p.nom}</li>
              ))}
            </ul>
          ) : null}
          {presents.invites.length > 0 ? (
            <>
              <Titre niveau={3} taille="s">
                Invités
              </Titre>
              <ul>
                {presents.invites.map((nom) => (
                  <li key={nom}>{nom}</li>
                ))}
              </ul>
            </>
          ) : null}
        </section>

        <section className={styles.section}>
          <Titre niveau={2} taille="s">
            Décisions
          </Titre>
          {decisions.length === 0 ? (
            <p>Aucune décision notée.</p>
          ) : (
            <ol>
              {decisions.map((d) => (
                <li key={d.id} className={styles.libre}>
                  {d.texte}
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className={styles.section}>
          <Titre niveau={2} taille="s">
            Actions décidées
          </Titre>
          {actions.length === 0 ? <p>Aucune action décidée.</p> : null}
          {statut === "BROUILLON" && actions.some((a) => !a.convertie) ? (
            <p>Publiez le compte rendu pour transformer les actions en activités.</p>
          ) : null}
          {actions.length > 0 ? (
            <ul className={styles.liste}>
              {actions.map((action) => (
                <li key={action.id} className={styles.carte}>
                  <h3>{action.libelle}</h3>
                  <p>
                    {action.commission ? `${nomCommission(action.commission)}. ` : ""}
                    {action.responsable
                      ? `Responsable\u00A0: ${action.responsable.nom}.`
                      : "Sans responsable."}{" "}
                    {action.echeance
                      ? `Échéance le ${jourEnLettres(action.echeance)}.`
                      : "Sans échéance."}
                  </p>
                  {action.activite ? (
                    <div className={styles.marques}>
                      <MarqueStatutActivite statut={action.activite.statut} />
                      <Link href={lienActivite(action.activite.id)} className={styles.lien}>
                        Voir l’activité «&nbsp;{action.activite.titre}&nbsp;»
                      </Link>
                    </div>
                  ) : action.convertie ? (
                    <p>Devenue une activité que votre compte ne peut pas voir.</p>
                  ) : null}
                  {action.peutConvertir ? (
                    <div className={styles.marques}>
                      <ConvertirAction
                        retour={fiche}
                        comptes={comptes}
                        commissions={commissionsDeConversion.map((c) => ({
                          valeur: c,
                          libelle: nomCommission(c),
                        }))}
                        action={{
                          id: action.id,
                          libelle: action.libelle,
                          commission: action.commission ?? commission ?? "",
                          responsable: action.responsable?.id ?? "",
                          echeance: action.echeance ?? "",
                        }}
                      />
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className={styles.section}>
          <Titre niveau={2} taille="s">
            Pièces jointes
          </Titre>
          <PiecesJointes
            parent={{ compteRenduId: compteRendu.id }}
            pieces={pieces}
            peutJoindre={peutJoindre}
            retour={fiche}
          />
        </section>

        {documents.length > 0 ? (
          <section className={styles.section}>
            <Titre niveau={2} taille="s">
              Documents liés
            </Titre>
            <DocumentsLies documents={documents} />
          </section>
        ) : null}
      </div>
    </>
  );
}
