import Link from "next/link";

import { exigerResultat } from "@/components/admin/garde";
import { Marque } from "@/components/admin/Statut";
import { lienEntreprise } from "@/components/admin/sponsors/chemins";
import { Titre } from "@/components/ui/Titre";
import { LIBELLES_PRIORITE_ACTIVITE, PRIORITES_ACTIVITE } from "@/server/projet/constantes";
import { aujourdhui, formaterJour } from "@/server/projet/dates";
import { peutCreerActivite } from "@/server/projet/droits";
import { profilSponsoringConnecte } from "@/server/sponsors/action";
import { listerEchangesSponsor } from "@/server/sponsors/actions/echanges";
import { LIBELLES_TYPE_ECHANGE, TYPES_ECHANGE } from "@/server/sponsors/constantes";
import { peutGererSponsors } from "@/server/sponsors/droits";
import { COMMISSION_SPONSORING, type EchangeLu } from "@/server/sponsors/echanges";
import type { FicheEntreprise } from "@/server/sponsors/entreprises/lectures";

import { creerActivite, ajouterEchange, declarerRelanceFaite, modifierEchange } from "./actions";
import { Formulaire, type SaisieSuivi } from "./Formulaire";
import { repereRelance, separerRecents } from "./logique";
import styles from "./suivi.module.css";

/** Tout le journal : le moteur le sert par pages de 100. */
export async function lireJournal(entrepriseId: string): Promise<EchangeLu[]> {
  const journal: EchangeLu[] = [];
  for (let page = 1; ; page += 1) {
    const { echanges, total } = exigerResultat(
      await listerEchangesSponsor({ entrepriseId, page, parPage: 100 }),
    );
    journal.push(...echanges);
    if (echanges.length === 0 || journal.length >= total) return journal;
  }
}

function saisies(jour: string, e?: EchangeLu): SaisieSuivi[] {
  return [
    {
      nom: "date",
      label: "Date de l’échange",
      type: "date",
      required: true,
      max: jour,
      initiale: e?.date ?? jour,
    },
    {
      genre: "liste",
      nom: "type",
      label: "Type",
      required: true,
      initiale: e?.type,
      options: TYPES_ECHANGE.map((valeur) => ({
        valeur,
        libelle: LIBELLES_TYPE_ECHANGE[valeur],
      })),
    },
    { genre: "zone", nom: "resume", label: "Résumé", required: true, initiale: e?.resume },
    {
      genre: "zone",
      nom: "prochaineAction",
      label: "Prochaine action",
      lignes: 2,
      maxLength: 500,
      initiale: e?.prochaineAction ?? "",
    },
    {
      nom: "relanceLe",
      label: "Date de relance",
      type: "date",
      initiale: e?.relanceLe ?? "",
      aide: e ? "Une nouvelle date rouvre la relance." : undefined,
    },
  ];
}

// Ni titre ni description préremplis : la commission les lit.
const SAISIES_ACTIVITE: readonly SaisieSuivi[] = [
  { nom: "titre", label: "Titre de l’activité", required: true },
  { genre: "zone", nom: "description", label: "Description" },
  { nom: "echeance", label: "Échéance", type: "date" },
  {
    genre: "liste",
    nom: "priorite",
    label: "Priorité",
    invite: "Normale",
    options: PRIORITES_ACTIVITE.filter((valeur) => valeur !== "NORMALE").map((valeur) => ({
      valeur,
      libelle: LIBELLES_PRIORITE_ACTIVITE[valeur],
    })),
  },
];

export async function SectionEchanges({ entreprise }: { entreprise: FicheEntreprise }) {
  const [profil, journal] = await Promise.all([
    profilSponsoringConnecte(),
    lireJournal(entreprise.id),
  ]);
  const gerer = profil !== null && peutGererSponsors(profil);
  const peutLier = gerer && peutCreerActivite(profil, COMMISSION_SPONSORING);
  const retour = lienEntreprise(entreprise.id);
  const jour = aujourdhui();
  const { recents, anciens } = separerRecents(journal);

  const article = (echange: EchangeLu) => {
    const titre = `${LIBELLES_TYPE_ECHANGE[echange.type]} du ${formaterJour(echange.date)}`;
    const relance = repereRelance(echange);
    const champs = { echangeId: echange.id };
    return (
      <li key={echange.id} id={`echange-${echange.id}`} className={styles.article}>
        <Titre niveau={3} taille="s">
          {titre}
        </Titre>
        {relance ? (
          <Marque ton={relance.ton} signe={relance.signe}>
            {relance.texte}
          </Marque>
        ) : null}
        <p className={styles.texte}>{echange.resume}</p>
        {echange.prochaineAction ? (
          <p className={styles.texte}>{`Prochaine action\u00A0: ${echange.prochaineAction}`}</p>
        ) : null}
        <p>{`Noté par ${echange.auteur.nom}.`}</p>
        {echange.activiteId ? (
          <Link href={`/admin/projet/activites/${echange.activiteId}`} className={styles.lien}>
            Voir l’activité liée<span className="lecteur-seul">{`, ${titre}`}</span>
          </Link>
        ) : null}
        {gerer ? (
          <div className={styles.commandes}>
            {echange.relanceLe && !echange.relanceFaite ? (
              <Formulaire
                ancre={`echange-relance-${echange.id}`}
                action={declarerRelanceFaite}
                retour={retour}
                champs={champs}
                envoyer="Relance faite"
              />
            ) : null}
            <Formulaire
              ancre={`echange-modifier-${echange.id}`}
              depliant={{ libelle: "Modifier", precision: `: ${titre}` }}
              action={modifierEchange}
              retour={retour}
              champs={champs}
              saisies={saisies(jour, echange)}
              envoyer="Enregistrer l’échange"
            />
            {peutLier && !echange.activiteId ? (
              <Formulaire
                ancre={`echange-activite-${echange.id}`}
                depliant={{ libelle: "Créer une activité", precision: `liée : ${titre}` }}
                action={creerActivite}
                retour={retour}
                champs={champs}
                saisies={SAISIES_ACTIVITE}
                envoyer="Créer l’activité"
              >
                <p>
                  Le titre et la description sont visibles de toute la commission Sponsoring
                  &amp; partenariats. N’y écrivez pas le nom de l’entreprise.
                </p>
              </Formulaire>
            ) : null}
          </div>
        ) : null}
      </li>
    );
  };

  return (
    <section id="echanges" className={styles.section} aria-labelledby="echanges-titre">
      <Titre niveau={2} taille="m" id="echanges-titre">
        Échanges
      </Titre>
      {gerer ? (
        <div className={styles.commandes}>
          <Formulaire
            ancre="echange-ajout"
            depliant={{ libelle: "Noter un échange", precision: "avec cette entreprise" }}
            action={ajouterEchange}
            retour={retour}
            champs={{ entrepriseId: entreprise.id }}
            saisies={saisies(jour)}
            envoyer="Ajouter l’échange"
          />
        </div>
      ) : null}
      {journal.length === 0 ? (
        <p>Aucun échange noté. Notez le premier appel, message ou rendez-vous.</p>
      ) : (
        <ol className={styles.liste}>{recents.map(article)}</ol>
      )}
      {anciens.length > 0 ? (
        /* Ouvert si la tête de la fiche y renvoie. */
        <details
          className={styles.anciens}
          open={anciens.some(({ relanceDue }) => relanceDue) || undefined}
        >
          <summary>{`Échanges plus anciens (${anciens.length})`}</summary>
          <ol className={styles.liste}>{anciens.map(article)}</ol>
        </details>
      ) : null}
    </section>
  );
}
