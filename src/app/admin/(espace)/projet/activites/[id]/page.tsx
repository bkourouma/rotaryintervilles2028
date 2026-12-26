import type { Metadata } from "next";
import Link from "next/link";

import { Faits } from "@/components/admin/dossiers/Fiche";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { formatDateHeure } from "@/components/admin/format";
import {
  exigerCompte,
  exigerResultat,
  sessionRefusee,
} from "@/components/admin/garde";
import { Avancement } from "@/components/admin/projet/fiche/Avancement";
import { Commentaires } from "@/components/admin/projet/fiche/Commentaires";
import styles from "@/components/admin/projet/fiche/Fiche.module.css";
import { Historique } from "@/components/admin/projet/fiche/Historique";
import { SousTaches } from "@/components/admin/projet/fiche/SousTaches";
import { BandeauProjet } from "@/components/admin/projet/socle/BandeauProjet";
import { lienActivite } from "@/components/admin/projet/socle/CarteActivite";
import { ChangerStatut } from "@/components/admin/projet/socle/ChangerStatut";
import { profilDeLaPage } from "@/components/admin/projet/socle/droits";
import { Introuvable } from "@/components/admin/projet/socle/Etats";
import {
  jourAvecSemaine,
  jourEnLettres,
  texteEcheance,
} from "@/components/admin/projet/socle/formats";
import { lireOuRefuser } from "@/components/admin/projet/socle/lecture";
import {
  MarquePriorite,
  MarqueRetard,
  MarqueStatutActivite,
} from "@/components/admin/projet/socle/Marques";
import { PiecesJointes } from "@/components/admin/projet/socle/PiecesJointes";
import { Capsule } from "@/components/ui/Capsule";
import { Etiquette } from "@/components/ui/Etiquette";
import { Titre } from "@/components/ui/Titre";
import { documentsLies } from "@/server/documents/actions/lectures";
import {
  lireCommentaires,
  listerComptesMentionnables,
} from "@/server/projet/actions/commentaires";
import { lireActivite } from "@/server/projet/actions/lectures";
import { estClos } from "@/server/projet/constantes";
import { aujourdhui } from "@/server/projet/dates";

export const metadata: Metadata = { title: "Activité" };

const ACTIVITES = { href: "/admin/projet/activites", libelle: "Activités" };
const INTROUVABLE = (
  <Introuvable
    titre="Activité introuvable"
    retour={{ href: ACTIVITES.href, libelle: "Voir les activités" }}
  />
);

export default async function PageActivite({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await exigerCompte();
  const { id } = await params;

  const resultat = await lireActivite(id);
  // Un identifiant mal formé ne désigne rien non plus.
  if (!resultat.ok && !sessionRefusee(resultat) && resultat.erreurs.activiteId)
    return INTROUVABLE;
  const lecture = lireOuRefuser(resultat);
  if (lecture.acces !== "ok") return INTROUVABLE;
  const activite = lecture.donnees;
  const { droits, statut, echeance, jalon, compteRendu, responsable } =
    activite;

  const [{ commentaires, peutCommenter }, { documents }, profil] =
    await Promise.all([
      lireCommentaires(id).then(exigerResultat),
      documentsLies({ type: "activite", cibleId: id }).then(exigerResultat),
      profilDeLaPage(),
    ]);
  const comptes = peutCommenter
    ? exigerResultat(await listerComptesMentionnables(id)).comptes.filter(
        (c) => c.id !== profil?.id,
      )
    : [];

  const jour = aujourdhui();
  const retour = lienActivite(id);
  const permis = droits.statutsPermis.filter((s) => s !== statut);
  const { faites, total } = activite.sousTaches;

  return (
    <div className={styles.fiche}>
      <EnTetePage
        titre={activite.titre}
        description={activite.nomCommission}
        parent={ACTIVITES}
      />
      <BandeauProjet />

      <div className={styles.resume}>
        <div className={styles.marques}>
          {estClos(statut) ? null : (
            <MarqueRetard echeance={echeance} jour={jour} />
          )}
          <MarqueStatutActivite statut={statut} />
          <MarquePriorite priorite={activite.priorite} />
        </div>
        <p className={styles.echeance}>
          {echeance ? (
            <time dateTime={echeance}>{texteEcheance(echeance, jour)}</time>
          ) : (
            texteEcheance(echeance, jour)
          )}
        </p>
        {statut === "BLOQUEE" && activite.motifBlocage ? (
          <p>Blocage&nbsp;: {activite.motifBlocage}</p>
        ) : null}
        <div className={styles.avancement}>
          <progress
            max={100}
            value={activite.avancement}
            aria-label="Avancement"
          />
          <span>{activite.avancement}&nbsp;%</span>
        </div>
      </div>
      {permis.length > 0 || droits.modifierAvancement || droits.modifier ? (
        <div className={styles.commandes}>
          <ChangerStatut
            activite={{ id, titre: activite.titre, statut }}
            permis={permis}
            retour={retour}
          />
          {droits.modifierAvancement ? (
            <Avancement
              id={id}
              avancement={activite.avancement}
              retour={retour}
            />
          ) : null}
          {droits.modifier ? (
            <Capsule href={`${retour}/modifier`} couleur="jaune" taille="s">
              Modifier
            </Capsule>
          ) : null}
        </div>
      ) : null}

      {activite.description ? (
        <section className={styles.section} aria-labelledby="titre-description">
          <Titre niveau={2} taille="s" id="titre-description">
            Description
          </Titre>
          <p className={styles.texte}>{activite.description}</p>
        </section>
      ) : null}

      <div className={styles.colonnes}>
        <aside className={styles.section} aria-labelledby="titre-details">
          <Titre niveau={2} taille="s" id="titre-details">
            Détails
          </Titre>
          <Faits
            faits={[
              { terme: "Responsable", fait: responsable?.nom ?? "Personne" },
              {
                terme: "Participants",
                fait:
                  activite.participants.length > 0
                    ? activite.participants.map((p) => p.nom).join(", ")
                    : "Aucun",
                large: true,
              },
              {
                terme: "Début",
                fait: activite.dateDebut
                  ? jourEnLettres(activite.dateDebut)
                  : "Non fixé",
              },
              {
                terme: "Échéance",
                fait: echeance ? jourAvecSemaine(echeance) : "Non fixée",
              },
              ...(jalon
                ? [
                    {
                      terme: "Jalon",
                      fait: (
                        <>
                          <Link
                            href="/admin/projet/jalons"
                            prefetch={false}
                            className={styles.lien}
                          >
                            {jalon.titre}
                          </Link>
                          {jalon.libelleEcheance ? (
                            <p>{jalon.libelleEcheance}</p>
                          ) : null}
                        </>
                      ),
                      large: true,
                    },
                  ]
                : []),
              ...(compteRendu
                ? [
                    {
                      terme: "Décidée en réunion",
                      fait: (
                        <>
                          <Link
                            href={`/admin/projet/reunions/${encodeURIComponent(compteRendu.id)}`}
                            prefetch={false}
                            className={styles.lien}
                          >
                            {compteRendu.titre}
                          </Link>
                          <p>{jourEnLettres(compteRendu.date)}</p>
                        </>
                      ),
                      large: true,
                    },
                  ]
                : []),
              ...(activite.etiquettes.length > 0
                ? [
                    {
                      terme: "Étiquettes",
                      fait: (
                        <div className={styles.etiquettes}>
                          {activite.etiquettes.map((etiquette) => (
                            <Etiquette key={etiquette.cle} couleur="eau">
                              {etiquette.libelle}
                            </Etiquette>
                          ))}
                        </div>
                      ),
                      large: true,
                    },
                  ]
                : []),
              {
                terme: "Créée par",
                fait: `${activite.auteur.nom}, le ${formatDateHeure(activite.createdAt)}`,
                large: true,
              },
            ]}
          />
        </aside>

        <div>
          <section
            className={styles.section}
            aria-labelledby="titre-sous-taches"
          >
            <Titre niveau={2} taille="s" id="titre-sous-taches">
              Sous-tâches
            </Titre>
            {total > 0 ? (
              <p>
                {faites} sur {total} {faites > 1 ? "faites" : "faite"}
              </p>
            ) : null}
            <SousTaches
              activiteId={id}
              sousTaches={activite.listeSousTaches.map((t) => ({
                id: t.id,
                libelle: t.libelle,
                faite: t.faite,
                trace:
                  t.faite && t.faitePar && t.faiteLe
                    ? `Cochée par ${t.faitePar.nom} le ${formatDateHeure(t.faiteLe)}`
                    : null,
              }))}
              peutCocher={droits.cocherSousTaches}
              peutGerer={droits.gererSousTaches}
              retour={retour}
            />
          </section>

          <section className={styles.section} aria-labelledby="titre-pieces">
            <Titre niveau={2} taille="s" id="titre-pieces">
              Pièces jointes
            </Titre>
            <PiecesJointes
              parent={{ activiteId: id }}
              pieces={activite.piecesJointes}
              peutJoindre={droits.joindre}
              retour={retour}
            />
          </section>

          {documents.length > 0 ? (
            <section
              className={styles.section}
              aria-labelledby="titre-documents"
            >
              <Titre niveau={2} taille="s" id="titre-documents">
                Documents liés
              </Titre>
              <ul className={styles.liste}>
                {documents.map((document) => (
                  <li key={document.id}>
                    <Link
                      href={`/admin/documents/${encodeURIComponent(document.id)}`}
                      prefetch={false}
                      className={styles.lien}
                    >
                      {document.titre}
                    </Link>
                    <p className={styles.trace}>{document.espace.nom}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section
            className={styles.section}
            aria-labelledby="titre-commentaires"
          >
            <Titre niveau={2} taille="s" id="titre-commentaires">
              Commentaires
            </Titre>
            <Commentaires
              activiteId={id}
              commentaires={commentaires.map((c) => ({
                id: c.id,
                texte: c.texte,
                auteur: c.auteur.nom,
                le: formatDateHeure(c.createdAt),
                modifieLe: c.modifieLe ? formatDateHeure(c.modifieLe) : null,
                mentions: c.mentions,
                peutModifier: c.peutModifier,
                peutSupprimer: c.peutSupprimer,
              }))}
              peutCommenter={peutCommenter}
              comptes={comptes}
              retour={retour}
            />
          </section>

          <section
            className={styles.section}
            aria-labelledby="titre-historique"
          >
            <Titre niveau={2} taille="s" id="titre-historique">
              Historique
            </Titre>
            <Historique entrees={activite.historique} />
          </section>
        </div>
      </div>
    </div>
  );
}
