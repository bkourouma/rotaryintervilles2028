import Link from "next/link";

import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { exigerResultat } from "@/components/admin/garde";
import { Marque } from "@/components/admin/Statut";
import { lienEntreprise } from "@/components/admin/sponsors/chemins";
import { PiecesSponsor } from "@/components/admin/sponsors/pieces/PiecesSponsor";
import { Titre } from "@/components/ui/Titre";
import { aujourdhui } from "@/server/projet/dates";
import { profilSponsoringConnecte } from "@/server/sponsors/action";
import { listerContreparties } from "@/server/sponsors/actions/contreparties";
import { listerPorteursSponsoring } from "@/server/sponsors/actions/entreprises";
import {
  LIBELLES_STATUT_CONTREPARTIE,
  STATUTS_CONTREPARTIE,
} from "@/server/sponsors/constantes";
import type { ContrepartieLue } from "@/server/sponsors/contreparties";
import { peutGererSponsors } from "@/server/sponsors/droits";
import type { FicheEntreprise } from "@/server/sponsors/entreprises/lectures";

import {
  creerContrepartie,
  creerContrepartiesTypes,
  enregistrerContrepartie,
  retirerContrepartie,
} from "./actions";
import { Formulaire, type SaisieSuivi } from "./Formulaire";
import { optionsResponsable, phraseEcheance, REPERES_CONTREPARTIE } from "./logique";
import styles from "./suivi.module.css";

type Porteurs = readonly { id: string; nom: string }[];

function saisies(porteurs: Porteurs, c?: ContrepartieLue): SaisieSuivi[] {
  return [
    {
      genre: "zone",
      nom: "libelle",
      label: "Contrepartie due",
      lignes: 2,
      maxLength: 200,
      required: true,
      initiale: c?.libelle,
    },
    { nom: "echeance", label: "Échéance", type: "date", initiale: c?.echeance ?? "" },
    {
      genre: "liste",
      nom: "responsableId",
      label: "Responsable",
      invite: "Personne pour l’instant",
      initiale: c?.responsable?.id,
      options: optionsResponsable(porteurs, c?.responsable),
    },
    ...(c
      ? [
          {
            genre: "liste" as const,
            nom: "statut",
            label: "Statut",
            invite: null,
            initiale: c.statut,
            options: STATUTS_CONTREPARTIE.map((valeur) => ({
              valeur,
              libelle: LIBELLES_STATUT_CONTREPARTIE[valeur],
            })),
          },
        ]
      : []),
  ];
}

export async function SectionContreparties({ entreprise }: { entreprise: FicheEntreprise }) {
  const [profil, lues, lesPorteurs] = await Promise.all([
    profilSponsoringConnecte(),
    listerContreparties(entreprise.id),
    listerPorteursSponsoring(),
  ]);
  const { contreparties, propositions } = exigerResultat(lues);
  const { porteurs } = exigerResultat(lesPorteurs);
  const gerer = profil !== null && peutGererSponsors(profil);
  const retour = lienEntreprise(entreprise.id);
  const jour = aujourdhui();

  return (
    <section
      id="contreparties"
      className={styles.section}
      aria-labelledby="contreparties-titre"
    >
      <Titre niveau={2} taille="m" id="contreparties-titre">
        Contreparties
      </Titre>
      {contreparties.length === 0 ? (
        <p>
          Aucune contrepartie enregistrée.
          {propositions.length === 0
            ? " Les contreparties types dépendent du format choisi dans l’engagement."
            : null}
        </p>
      ) : (
        <ul className={styles.liste}>
          {contreparties.map((c) => {
            const champs = { contrepartieId: c.id };
            return (
              <li key={c.id} id={`contrepartie-${c.id}`} className={styles.article}>
                <Titre niveau={3} taille="s">
                  {c.libelle}
                </Titre>
                <div className={styles.reperes}>
                  <Marque {...REPERES_CONTREPARTIE[c.statut]}>
                    {LIBELLES_STATUT_CONTREPARTIE[c.statut]}
                  </Marque>
                  {c.enRetard ? (
                    <Marque ton="corail" signe="attention">
                      En retard
                    </Marque>
                  ) : null}
                </div>
                <p>{phraseEcheance(c, jour)}</p>
                <p>
                  {c.responsable
                    ? `Responsable\u00A0: ${c.responsable.nom}.`
                    : "Aucun responsable."}
                </p>
                {c.reference ? (
                  <p>
                    {"Document cité (ne vaut pas preuve)\u00A0: "}
                    <Link
                      href={`/admin/documents/fiche/${c.reference.id}`}
                      className={styles.lien}
                    >
                      {c.reference.titre}
                    </Link>
                  </p>
                ) : c.referencePresente ? (
                  <p>Un document auquel vous n’avez pas accès est cité. Il ne vaut pas preuve.</p>
                ) : null}
                <PiecesSponsor
                  titre="Preuves"
                  entrepriseId={entreprise.id}
                  cible={{ contrepartieId: c.id }}
                  pieces={c.preuves}
                  modifiable={c.permissions.modifiable}
                />
                {c.permissions.modifiable && !c.permissions.supprimable ? (
                  <p>Une contrepartie qui a une preuve ne se supprime pas.</p>
                ) : null}
                {c.permissions.modifiable ? (
                  <div className={styles.commandes}>
                    <Formulaire
                      ancre={`contrepartie-modifier-${c.id}`}
                      depliant={{ libelle: "Modifier", precision: `: ${c.libelle}` }}
                      action={enregistrerContrepartie}
                      retour={retour}
                      champs={champs}
                      saisies={saisies(porteurs, c)}
                      envoyer="Enregistrer la contrepartie"
                    />
                    {c.permissions.supprimable ? (
                      <ConfirmationAction
                        ancre={`contrepartie-supprimer-${c.id}`}
                        libelle="Supprimer"
                        precision={`: ${c.libelle}`}
                        couleurLibelle="lilas"
                        action={retirerContrepartie}
                        retour={retour}
                        champs={champs}
                        envoyer="Supprimer définitivement"
                        enCours="Suppression…"
                        couleur="corail"
                        icone="croix"
                      >
                        <p>Cette contrepartie ne sera plus due. C’est définitif.</p>
                      </ConfirmationAction>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {gerer ? (
        <div className={styles.commandes}>
          {propositions.length > 0 ? (
            <Formulaire
              ancre="contrepartie-types"
              depliant={{
                libelle: "Contreparties proposées",
                precision: "selon le format de l’engagement",
              }}
              action={creerContrepartiesTypes}
              retour={retour}
              champs={{ entrepriseId: entreprise.id }}
              saisies={[
                {
                  genre: "cases",
                  nom: "libelles",
                  label: "Cochez les contreparties dues",
                  options: propositions,
                },
              ]}
              envoyer="Ajouter la sélection"
            />
          ) : null}
          <Formulaire
            ancre="contrepartie-ajout"
            depliant={{ libelle: "Ajouter une contrepartie", precision: "à la main" }}
            action={creerContrepartie}
            retour={retour}
            champs={{ entrepriseId: entreprise.id }}
            saisies={saisies(porteurs)}
            envoyer="Ajouter la contrepartie"
          />
        </div>
      ) : null}
    </section>
  );
}
