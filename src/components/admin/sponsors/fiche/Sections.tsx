// Tête, identité, étape, engagement et affichage public d’une entreprise.
import Link from "next/link";

import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { Depliant } from "@/components/admin/documents/partage/Depliant";
import { type Fait, Faits } from "@/components/admin/dossiers/Fiche";
import { apostrophes, formatDate, formatDateHeure } from "@/components/admin/format";
import { Montant } from "@/components/admin/Valeurs";
import { ChangerEtape } from "@/components/admin/sponsors/entreprises/ChangerEtape";
import { MarqueEtape } from "@/components/admin/sponsors/entreprises/MarqueEtape";
import { Capsule } from "@/components/ui/Capsule";
import { espacer } from "@/components/ui/Texte.typo";
import { Titre } from "@/components/ui/Titre";
import { formatsPartenariat } from "@/content/partenariat";
import {
  LIBELLES_ETAPE_SPONSOR,
  LIBELLES_NATURE_ENGAGEMENT,
  LIBELLES_ORIGINE_ENTREPRISE,
} from "@/server/sponsors/constantes";
import type { EngagementLu, SuiviEngagement } from "@/server/sponsors/engagements";
import type { FicheEntreprise } from "@/server/sponsors/entreprises/lectures";
import { nomAffiche } from "@/server/sponsors/public/groupes";
import { LIBELLES_FORMAT_INTERET } from "@/server/validation/constantes";
import { formatFCFA } from "@/lib/format";
import type { ContrepartieLue } from "@/server/sponsors/contreparties";
import type { EchangeLu } from "@/server/sponsors/echanges";

import { lienEntreprise } from "../chemins";
import { repereRelance } from "../suivi/logique";
import { changerAffichage, confirmerLogo, retirerLeLogo, supprimerLEngagement } from "./actions";
import { EnvoiLogo } from "./EnvoiLogo";
import { MarqueAffichage } from "./etats";
import styles from "./Fiche.module.css";
import {
  aValiderParMoi,
  avertissementConfirmation,
  consequenceLogo,
  estVisible,
  etatAffichage,
  montantAffiche,
  phraseRecu,
  siteSur,
  versementsOuverts,
} from "./logique";
import { PlaqueLogo } from "./PlaqueLogo";

const SECTIONS = [
  { ancre: "identite", libelle: "Identité et logo" },
  { ancre: "contacts", libelle: "Contacts" },
  { ancre: "etape", libelle: "Étape" },
  { ancre: "engagement", libelle: "Engagement" },
  { ancre: "versements", libelle: "Versements" },
  { ancre: "echanges", libelle: "Échanges" },
  { ancre: "contreparties", libelle: "Contreparties" },
  { ancre: "affichage", libelle: "Affichage public" },
] as const;

/** Où en est l’entreprise, ce que ce compte doit y faire, et les sections de la fiche. */
export function TeteFiche({
  entreprise,
  suivi: { engagement, versements, totaux },
  echanges,
  contreparties,
}: {
  entreprise: FicheEntreprise;
  suivi: SuiviEngagement;
  echanges: readonly EchangeLu[];
  contreparties: readonly ContrepartieLue[];
}) {
  const miens = new Set(aValiderParMoi(versements).map(({ id }) => id));
  const attentes = [
    ...versements
      .filter(({ etat }) => etat === "A_VALIDER")
      .map((v) => {
        const montant = espacer(formatFCFA(montantAffiche(v)));
        return {
          ancre: `versement-${v.id}`,
          texte: miens.has(v.id)
            ? `Un versement de ${montant} attend votre validation`
            : `Un versement de ${montant} reste à valider`,
        };
      }),
    ...echanges.flatMap((echange) => {
      const relance = echange.relanceDue ? repereRelance(echange) : null;
      return relance ? [{ ancre: `echange-${echange.id}`, texte: relance.texte }] : [];
    }),
    ...contreparties
      .filter(({ enRetard }) => enRetard)
      .map((c) => ({
        ancre: `contrepartie-${c.id}`,
        texte: `Contrepartie en retard\u00A0: ${c.libelle}`,
      })),
  ];
  return (
    <>
      <div className={styles.resume}>
        <div className={styles.marques}>
          <MarqueEtape etape={entreprise.etape} />
          <MarqueAffichage cle={etatAffichage(entreprise).cle} />
        </div>
        <p>
          {entreprise.porteur
            ? `Dossier suivi par ${entreprise.porteur.nom}.`
            : "Personne ne suit encore ce dossier."}
        </p>
        {engagement?.nature === "NUMERAIRE" ? <p>{phraseRecu(totaux)}</p> : null}
        {attentes.length > 0 ? (
          <ul role="list" className={styles.attentes}>
            {attentes.map(({ ancre, texte }) => (
              <li key={ancre}>
                <a href={`#${ancre}`} className={styles.lien}>
                  {texte}
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <nav aria-label="Sections de la fiche">
        <ul role="list" className={styles.sommaire}>
          {SECTIONS.map(({ ancre, libelle }) => (
            <li key={ancre}>
              <a href={`#${ancre}`} className={styles.lien}>
                {libelle}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

function faitsIdentite(entreprise: FicheEntreprise): Fait[] {
  const { porteur } = entreprise;
  const site = siteSur(entreprise.siteWeb);
  return [
    { terme: "Nom public", fait: entreprise.nomPublic ?? "Le même que la raison sociale" },
    { terme: "Secteur", fait: entreprise.secteur ?? "Non précisé" },
    { terme: "Origine", fait: LIBELLES_ORIGINE_ENTREPRISE[entreprise.origine] },
    {
      terme: "Porteur du dossier",
      fait: porteur
        ? porteur.aAcces
          ? porteur.nom
          : `${porteur.nom} (n’a plus accès aux sponsors et ne reçoit plus les relances\u00A0: choisissez un autre porteur)`
        : "Personne pour l’instant",
      large: porteur?.aAcces === false,
    },
    {
      terme: "Site web",
      fait: site ? (
        <a href={site} className={styles.lien} target="_blank" rel="noopener noreferrer">
          {site}
          <span className="lecteur-seul"> (nouvel onglet)</span>
        </a>
      ) : (
        "Non précisé"
      ),
      large: true,
    },
    { terme: "Adresse", fait: entreprise.adresse ?? "Non précisée", large: true },
    ...(entreprise.notes
      ? [
          {
            terme: "Notes du comité",
            fait: <span className={styles.notes}>{entreprise.notes}</span>,
            large: true,
          },
        ]
      : []),
  ];
}

export function SectionIdentite({
  entreprise,
  logo,
}: {
  entreprise: FicheEntreprise;
  /** Adresse privée du logo, ou `null`. */
  logo: string | null;
}) {
  const chemin = lienEntreprise(entreprise.id);
  const envoi = (
    <EnvoiLogo
      route={`/api/sponsors/entreprises/${entreprise.id}/logo`}
      relais={`${chemin}/logo-envoi`}
      confirmer={confirmerLogo.bind(null, entreprise.id)}
      envoyer={entreprise.aUnLogo ? "Remplacer le logo" : "Envoyer le logo"}
      consequence={consequenceLogo(entreprise)}
    />
  );
  return (
    <section id="identite" className={styles.section} aria-labelledby="identite-titre">
      <Titre niveau={2} taille="m" id="identite-titre">
        Identité et logo
      </Titre>
      <Faits faits={faitsIdentite(entreprise)} />
      <Capsule href={`${chemin}/modifier`} couleur="lilas" taille="s">
        Modifier la fiche
      </Capsule>

      <div className={styles.sousSection}>
        <Titre niveau={3} taille="s">
          Logo
        </Titre>
        {logo ? (
          <>
            <figure className={styles.vignette}>
              <PlaqueLogo src={logo} alt={`Logo de ${entreprise.raisonSociale}`} />
              <figcaption>
                Aperçu sur fond blanc, comme sur le site. S’il est invisible ou à peine lisible,
                remplacez-le par une version foncée ou en couleurs.
              </figcaption>
            </figure>
            <div className={styles.actions}>
              <Depliant ancre="logo-remplacer" libelle="Remplacer le logo">
                {envoi}
              </Depliant>
              <ConfirmationAction
                ancre="logo-retirer"
                libelle="Retirer le logo"
                precision="de l’entreprise"
                couleurLibelle="lilas"
                action={retirerLeLogo}
                retour={chemin}
                champs={{ entrepriseId: entreprise.id }}
                envoyer="Confirmer le retrait"
                enCours="Retrait…"
                couleur="corail"
                icone="croix"
              >
                <p>
                  {estVisible(entreprise)
                    ? "L’entreprise disparaîtra aussitôt du site public, qui n’affiche aucun sponsor sans logo. "
                    : ""}
                  Le fichier sera effacé{"\u00A0"}: pour le remettre, il faudra l’envoyer de
                  nouveau.
                </p>
              </ConfirmationAction>
            </div>
          </>
        ) : (
          <>
            <p>Aucun logo. Sans logo, une entreprise n’apparaît pas sur le site public.</p>
            {envoi}
          </>
        )}
      </div>
    </section>
  );
}

const CHANGEMENTS_VISIBLES = 5;

function Changement({ changement }: { changement: FicheEntreprise["historique"][number] }) {
  const { avant, apres, auteur, le, motif } = changement;
  return (
    <li>
      <p>
        {avant
          ? `De «\u00A0${LIBELLES_ETAPE_SPONSOR[avant]}\u00A0» à «\u00A0${LIBELLES_ETAPE_SPONSOR[apres]}\u00A0»`
          : `Fiche créée à l’étape «\u00A0${LIBELLES_ETAPE_SPONSOR[apres]}\u00A0»`}
      </p>
      <p>{`Par ${auteur}, le ${formatDateHeure(le)}.`}</p>
      {motif ? <p className={styles.notes}>{`Motif\u00A0: ${motif}`}</p> : null}
    </li>
  );
}

export function SectionEtape({ entreprise }: { entreprise: FicheEntreprise }) {
  const { historique, demandes } = entreprise;
  const avertissement = avertissementConfirmation(entreprise);
  const anciens = historique.slice(CHANGEMENTS_VISIBLES);
  return (
    <section id="etape" className={styles.section} aria-labelledby="etape-titre">
      <Titre niveau={2} taille="m" id="etape-titre">
        Étape et historique
      </Titre>
      <div className={styles.marques}>
        <MarqueEtape etape={entreprise.etape} />
        <span>{`depuis le ${formatDate(entreprise.etapeLe)}`}</span>
      </div>
      {avertissement ? <p>{avertissement}</p> : null}
      <div className={styles.actions}>
        <ChangerEtape
          entrepriseId={entreprise.id}
          nom={entreprise.raisonSociale}
          etape={entreprise.etape}
          retour={lienEntreprise(entreprise.id)}
        />
      </div>

      <div className={styles.sousSection}>
        <Titre niveau={3} taille="s">
          Historique
        </Titre>
        {historique.length === 0 ? <p>Aucun changement d’étape enregistré.</p> : null}
        <ul role="list" className={styles.historique}>
          {historique.slice(0, CHANGEMENTS_VISIBLES).map((changement) => (
            <Changement key={changement.id} changement={changement} />
          ))}
        </ul>
        {anciens.length > 0 ? (
          <div className={styles.actions}>
            <Depliant
              ancre="historique-ancien"
              libelle={
                anciens.length === 1
                  ? "Voir le changement plus ancien"
                  : `Voir les ${anciens.length} changements plus anciens`
              }
            >
              <ul role="list" className={styles.historique}>
                {anciens.map((changement) => (
                  <Changement key={changement.id} changement={changement} />
                ))}
              </ul>
            </Depliant>
          </div>
        ) : null}
      </div>

      {demandes.length > 0 ? (
        <div className={styles.sousSection}>
          <Titre niveau={3} taille="s">
            Demandes reçues par le site
          </Titre>
          <ul role="list" className={styles.historique}>
            {demandes.map((demande) => (
              <li key={demande.demandeId}>
                <p>
                  {`${apostrophes(LIBELLES_FORMAT_INTERET[demande.formatInteret])}, demande reçue le ${formatDate(demande.recueLe)}.`}
                </p>
                <p className={styles.notes}>{demande.message}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function faitsEngagement(engagement: EngagementLu): Fait[] {
  const { format, libelleAutre, nature, montantPromisFcfa, description, valeurEstimeeFcfa } =
    engagement;
  const libelle = apostrophes(LIBELLES_FORMAT_INTERET[format]);
  return [
    { terme: "Format", fait: libelleAutre ? `${libelle}\u00A0: ${libelleAutre}` : libelle },
    { terme: "Nature", fait: LIBELLES_NATURE_ENGAGEMENT[nature] },
    ...(montantPromisFcfa === null
      ? []
      : [{ terme: "Montant promis", fait: <Montant valeur={montantPromisFcfa} /> }]),
    ...(valeurEstimeeFcfa === null
      ? []
      : [{ terme: "Valeur estimée", fait: <Montant valeur={valeurEstimeeFcfa} /> }]),
    ...(description === null
      ? []
      : [
          {
            terme: "Apport",
            fait: <span className={styles.notes}>{description}</span>,
            large: true,
          },
        ]),
  ];
}

export function SectionEngagement({
  entreprise,
  suivi: { engagement, versements },
}: {
  entreprise: FicheEntreprise;
  suivi: SuiviEngagement;
}) {
  const chemin = lienEntreprise(entreprise.id);
  const ouverts = versementsOuverts(versements);
  return (
    <section id="engagement" className={styles.section} aria-labelledby="engagement-titre">
      <Titre niveau={2} taille="m" id="engagement-titre">
        Engagement
      </Titre>
      {engagement ? (
        <>
          <Faits faits={faitsEngagement(engagement)} />
          <div className={styles.actions}>
            <Capsule href={`${chemin}/engagement`} couleur="lilas" taille="s">
              Modifier l’engagement
            </Capsule>
            {ouverts === 0 ? (
              <ConfirmationAction
                ancre="engagement-supprimer"
                libelle="Supprimer l’engagement"
                precision="de l’entreprise"
                couleurLibelle="lilas"
                action={supprimerLEngagement}
                retour={chemin}
                champs={{ entrepriseId: entreprise.id }}
                envoyer="Supprimer définitivement"
                enCours="Suppression…"
                couleur="corail"
                icone="croix"
              >
                <p>
                  Le format et la promesse de cette entreprise seront effacés. Elle garde son
                  étape, ses contacts et ses échanges.
                </p>
              </ConfirmationAction>
            ) : null}
          </div>
          {ouverts > 0 ? (
            <p>
              Des versements sont enregistrés{"\u00A0"}: pour supprimer cet engagement, il faut
              d’abord les supprimer ou les faire annuler par un administrateur.
            </p>
          ) : null}
        </>
      ) : (
        <>
          <p>
            Aucun engagement. Enregistrez ce que l’entreprise promet{"\u00A0"}: un montant en
            numéraire ou un apport en nature.
          </p>
          <Capsule href={`${chemin}/engagement`} taille="s">
            Définir l’engagement
          </Capsule>
        </>
      )}
    </section>
  );
}

export function SectionAffichage({
  entreprise,
  engagement,
  logo,
}: {
  entreprise: FicheEntreprise;
  engagement: EngagementLu | null;
  logo: string | null;
}) {
  const etat = etatAffichage(entreprise);
  const nom = nomAffiche(entreprise);
  const format = formatsPartenariat.find(({ code }) => code === engagement?.format);
  const visible = etat.cle === "visible";
  return (
    <section id="affichage" className={styles.section} aria-labelledby="affichage-titre">
      <Titre niveau={2} taille="m" id="affichage-titre">
        Affichage public
      </Titre>
      <MarqueAffichage cle={etat.cle} />
      <p>{etat.detail}</p>
      <figure className={styles.vignette}>
        <PlaqueLogo src={logo} alt={`Logo de ${nom}`} />
        <figcaption>
          <span className={styles.nomPublic}>{nom}</span>
          {format ? `Format affiché\u00A0: ${format.libelle}.` : "Aucun format affiché."}{" "}
          {visible
            ? "Voici ce que montre le site."
            : "Voici ce que montrerait le site, sans aucun montant."}
        </figcaption>
      </figure>
      {visible ? (
        <Link href="/partenaires" className={styles.lien}>
          Voir la page des partenaires
        </Link>
      ) : null}
      <div className={styles.actions}>
        {entreprise.masqueeDuSite ? (
          <ConfirmationAction
            key="remettre"
            ancre="affichage-changer"
            libelle="Remettre à l’affichage"
            precision="cette entreprise"
            couleurLibelle="lilas"
            action={changerAffichage}
            retour={lienEntreprise(entreprise.id)}
            champs={{ entrepriseId: entreprise.id, masquee: "non" }}
            envoyer="Confirmer la remise"
            enCours="Enregistrement…"
          >
            <p>
              {estVisible({ ...entreprise, masqueeDuSite: false })
                ? "Son nom et son logo seront aussitôt visibles de tous sur le site public."
                : "Elle apparaîtra sur le site public dès qu’elle sera confirmée et aura un logo."}
            </p>
          </ConfirmationAction>
        ) : (
          <ConfirmationAction
            key="retirer"
            ancre="affichage-changer"
            libelle="Retirer de l’affichage"
            precision="cette entreprise"
            couleurLibelle="lilas"
            action={changerAffichage}
            retour={lienEntreprise(entreprise.id)}
            champs={{ entrepriseId: entreprise.id, masquee: "oui" }}
            envoyer="Confirmer le retrait"
            enCours="Enregistrement…"
            couleur="corail"
            icone="croix"
          >
            <p>
              {visible
                ? "Elle disparaîtra aussitôt du site public. "
                : "Elle n’apparaîtra pas sur le site public, même confirmée et avec un logo. "}
              {espacer(
                "Son étape et ses versements ne changent pas, et vous pourrez la remettre à tout moment.",
              )}
            </p>
          </ConfirmationAction>
        )}
      </div>
    </section>
  );
}
