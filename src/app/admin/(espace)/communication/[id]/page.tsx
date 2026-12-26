import type { Metadata } from "next";
import Link from "next/link";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import {
  soumettreAnnulation,
  soumettreReprise,
} from "@/components/admin/communication/envois/actions";
import {
  commandesFiche,
  compteurs,
  dateParlante,
  decrireCible,
  decrireErreur,
  etatCanaux,
  EXPLICATIONS_CATEGORIE,
  type FiltresDestinataires,
  lienDestinataires,
  lireFiltresDestinataires,
  nomCanal,
  nomCategorie,
  nomMotif,
  progression,
} from "@/components/admin/communication/envois/affichage";
import styles from "@/components/admin/communication/envois/Envois.module.css";
import { CHEMINS } from "@/components/admin/communication/commun/chemins";
import { StatutDeCampagne, StatutDeLigne } from "@/components/admin/communication/commun/marques";
import { Progression } from "@/components/admin/communication/commun/Progression";
import { Faits, Section } from "@/components/admin/dossiers/Fiche";
import { Colonne } from "@/components/admin/communication/commun/Colonne";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder, apostrophes, formatDateHeure } from "@/components/admin/format";
import { exigerCompte, exigerResultat, sessionRefusee } from "@/components/admin/garde";
import { lireListe } from "@/components/admin/lecture";
import { Pagination } from "@/components/admin/Pagination";
import { lirePage, type ParametresUrl } from "@/components/admin/url";
import { LienCourriel, LienTelephone } from "@/components/admin/Valeurs";
import { Capsule } from "@/components/ui/Capsule";
import {
  lireCampagne,
  listerDestinatairesCampagne,
} from "@/server/communication/actions/campagnes";
import { courrielPossible } from "@/server/communication/campagnes/figer";
import type { DetailCampagne } from "@/server/communication/campagnes/lectures";
import { MESSAGES_CAMPAGNE } from "@/server/communication/campagnes/messages";
import {
  LIBELLES_STATUT_DESTINATAIRE,
  LIBELLES_STATUT_LIVRAISON,
  MOTIFS_ECART,
  STATUTS_DESTINATAIRE,
  STATUTS_LIVRAISON,
} from "@/server/communication/constantes";

export const metadata: Metadata = { title: "Fiche d’un envoi" };

const PAR_PAGE = 25;

export default async function PageEnvoi({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const resultat = await lireCampagne((await params).id);
  if (
    !resultat.ok &&
    !sessionRefusee(resultat) &&
    (resultat.erreurs.campagneId ||
      resultat.erreurs._global?.includes(MESSAGES_CAMPAGNE.INTROUVABLE))
  ) {
    return (
      <EtatVide
        niveau={1}
        titre="Envoi introuvable"
        actions={<Capsule href={CHEMINS.envois}>Tous les envois</Capsule>}
      >
        Cet envoi n’existe pas, ou votre compte ne permet pas de le voir.
      </EtatVide>
    );
  }
  const { campagne } = exigerResultat(resultat);
  const parametres = await searchParams;

  return (
    <Colonne largeur={56}>
      <EnTetePage titre={campagne.nom} parent={{ href: CHEMINS.envois, libelle: "Envois" }}>
        <StatutDeCampagne statut={campagne.statut} />
      </EnTetePage>
      <BandeauResultat />
      <div className={styles.fiche}>
        <Etat campagne={campagne} />
        <Contenu campagne={campagne} />
        <Ecartes campagne={campagne} />
        {campagne.droits.voirDestinataires && campagne.statistiques.total > 0 ? (
          <Destinataires
            campagne={campagne}
            filtres={lireFiltresDestinataires(parametres)}
            page={lirePage(parametres)}
          />
        ) : null}
        <Commandes campagne={campagne} />
      </div>
    </Colonne>
  );
}

/** Où en est l’envoi, et la suite à donner. */
function Etat({ campagne }: { campagne: DetailCampagne }) {
  const { statut, statistiques } = campagne;
  const commandes = commandesFiche(campagne);
  const jauge = progression(campagne);
  const nombres = compteurs(campagne);
  const courrielBloque =
    campagne.canal === "EMAIL" &&
    (statut === "PLANIFIEE" || statut === "EN_COURS") &&
    !courrielPossible();

  return (
    <div className={styles.etat}>
      <p>{dateParlante(campagne)}</p>
      {statut === "BROUILLON" ? <p>Rien n’est parti : ce message est encore un brouillon.</p> : null}
      {statut === "PLANIFIEE" ? (
        <p>La liste des destinataires sera établie au moment de l’envoi.</p>
      ) : null}
      {statut === "ANNULEE" ? (
        <p>
          {campagne.annuleePar ? `Annulé par ${campagne.annuleePar.nom}.` : "Annulé."}
          {campagne.motifAnnulation
            ? ` Motif\u00A0: ${apostrophes(campagne.motifAnnulation)}`
            : ""}
        </p>
      ) : null}
      {courrielBloque ? (
        <p>
          {
            etatCanaux({
              smtpConfigure: false,
              courrielPossible: false,
              whatsappAutomatique: false,
            })[0].texte
          }
        </p>
      ) : null}
      {jauge ? (
        <div className={styles.jauge}>
          <Progression faits={jauge.faits} total={jauge.total}>
            {jauge.phrase}
          </Progression>
        </div>
      ) : null}
      {nombres.length > 0 ? (
        <ul role="list" className={styles.compteurs}>
          {nombres.map(({ statut: cle, libelle, nombre }) => (
            <li key={cle}>
              {libelle}
              {"\u00A0: "}
              <strong>{nombre}</strong>
            </li>
          ))}
        </ul>
      ) : null}
      {Object.keys(statistiques.parLivraison).length > 0 ? (
        <p>
          Livraison WhatsApp
          {"\u00A0: "}
          {STATUTS_LIVRAISON.filter((cle) => statistiques.parLivraison[cle])
            .map(
              (cle) =>
                `${LIBELLES_STATUT_LIVRAISON[cle].toLowerCase()} ${statistiques.parLivraison[cle]}`,
            )
            .join(", ")}
        </p>
      ) : null}
      {statistiques.issuesInconnues > 0 ? (
        <p>
          {accorder(statistiques.issuesInconnues, "message")} au sort inconnu
          {"\u00A0: "}
          {statistiques.issuesInconnues < 2 ? "il est" : "ils sont"} peut-être parti
          {statistiques.issuesInconnues < 2 ? "" : "s"}.
        </p>
      ) : null}
      {commandes.whatsapp ? (
        <Capsule href={CHEMINS.whatsapp(campagne.id)} couleur="terre">
          Envoyer par WhatsApp
        </Capsule>
      ) : null}
      {commandes.reprendreBrouillon ? (
        <Capsule href={CHEMINS.reprendre(campagne.id)}>Reprendre le brouillon</Capsule>
      ) : null}
    </div>
  );
}

function Contenu({ campagne }: { campagne: DetailCampagne }) {
  return (
    <Section titre="Message">
      <Faits
        faits={[
          { terme: "Canal", fait: nomCanal(campagne) },
          {
            terme: "Catégorie",
            fait: `${nomCategorie(campagne.categorie)}. ${EXPLICATIONS_CATEGORIE[campagne.categorie]}`,
            large: true,
          },
          ...decrireCible(campagne.cible).map(({ terme, valeur }) => ({
            terme,
            fait: valeur,
            large: valeur.length > 24,
          })),
          { terme: "Auteur", fait: campagne.auteur.nom || "Compte inconnu" },
          ...(campagne.objet ? [{ terme: "Objet", fait: campagne.objet, large: true }] : []),
          ...(campagne.modeWhatsApp === "API" && campagne.modeleMetaNom
            ? [
                {
                  terme: "Modèle approuvé par Meta",
                  fait: `${campagne.modeleMetaNom} (${campagne.modeleMetaLangue ?? "?"})`,
                  large: true,
                },
              ]
            : []),
        ]}
      />
      <p className={styles.message}>{campagne.corps}</p>
      {campagne.corps.includes("{{") ? (
        <p>Les mentions entre accolades sont remplacées pour chaque destinataire.</p>
      ) : null}
    </Section>
  );
}

function Ecartes({ campagne }: { campagne: DetailCampagne }) {
  const { parMotif } = campagne.statistiques;
  const motifs = MOTIFS_ECART.filter((motif) => parMotif[motif]);
  if (motifs.length === 0) return null;
  return (
    <Section titre="Pourquoi des personnes sont écartées">
      <ul role="list" className={styles.motifs}>
        {motifs.map((motif) => {
          const texte = `${parMotif[motif]}\u00A0: ${nomMotif(motif)}`;
          return (
            <li key={motif}>
              {campagne.droits.voirDestinataires ? (
                <Link href={lienDestinataires(campagne.id, { statut: "ECARTE", motif })}>
                  {texte}
                </Link>
              ) : (
                texte
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

async function Destinataires({
  campagne,
  filtres,
  page,
}: {
  campagne: DetailCampagne;
  filtres: FiltresDestinataires;
  page: number;
}) {
  const liste = await lireListe(page, (demandee) =>
    listerDestinatairesCampagne({
      campagneId: campagne.id,
      statut: filtres.statut,
      motifEcart: filtres.motif,
      page: demandee,
      parPage: PAR_PAGE,
    }),
  );
  const choix = [
    {
      statut: undefined,
      libelle: "Tous",
      nombre: campagne.statistiques.total,
    },
    ...STATUTS_DESTINATAIRE.filter((statut) => campagne.parStatut[statut]).map((statut) => ({
      statut,
      // Par lien, seul un numéro injoignable met une ligne en échec.
      libelle:
        statut === "ECHEC" && campagne.modeWhatsApp === "LIEN"
          ? "Numéros injoignables"
          : LIBELLES_STATUT_DESTINATAIRE[statut],
      nombre: campagne.parStatut[statut],
    })),
  ];

  return (
    <div id="destinataires">
      <Section titre="Destinataires">
        <ul role="list" className={styles.filtresLignes} aria-label="Filtrer par statut">
          {choix.map(({ statut, libelle, nombre }) => (
            <li key={libelle}>
              <Link
                href={lienDestinataires(campagne.id, { statut })}
                aria-current={filtres.statut === statut && !filtres.motif ? "true" : undefined}
              >
                {libelle} ({nombre})
              </Link>
            </li>
          ))}
        </ul>
        {filtres.motif ? (
          <p>
            Écartés pour ce motif
            {"\u00A0: "}
            {nomMotif(filtres.motif)}.
          </p>
        ) : null}
        {liste.total === 0 ? (
          <p>Aucun destinataire ne correspond à ce filtre.</p>
        ) : (
          <ol role="list" className={styles.lignes}>
            {liste.elements.map((ligne) => (
              <li key={ligne.id} className={styles.ligne}>
                <h3>{ligne.nomAffiche}</h3>
                <StatutDeLigne statut={ligne.statut} erreur={ligne.erreur} />
                {campagne.canal === "EMAIL" && ligne.email ? (
                  <LienCourriel adresse={ligne.email} />
                ) : null}
                {campagne.canal === "WHATSAPP" && ligne.telephone ? (
                  <LienTelephone numero={ligne.telephone} />
                ) : null}
                {ligne.motifEcart ? <p>{nomMotif(ligne.motifEcart)}</p> : null}
                {ligne.envoyeLe ? <p>Envoyé le {formatDateHeure(ligne.envoyeLe)}</p> : null}
                {ligne.statutLivraison ? (
                  <p>
                    Livraison
                    {"\u00A0: "}
                    {LIBELLES_STATUT_LIVRAISON[ligne.statutLivraison].toLowerCase()}
                  </p>
                ) : null}
                {ligne.prochaineTentativeLe ? (
                  <p>Nouvelle tentative le {formatDateHeure(ligne.prochaineTentativeLe)}</p>
                ) : null}
                {ligne.erreur ? <p>{decrireErreur(ligne.erreur)}</p> : null}
              </li>
            ))}
          </ol>
        )}
        <Pagination
          page={liste.page}
          pages={liste.pages}
          lien={(autre) => lienDestinataires(campagne.id, filtres, autre)}
        />
      </Section>
    </div>
  );
}

/** Commandes secondaires. Aucune ne lance un envoi. */
function Commandes({ campagne }: { campagne: DetailCampagne }) {
  const { reprise, annuler, exporter } = commandesFiche(campagne);
  if (!reprise && !annuler && !exporter) return null;
  const retour = CHEMINS.campagne(campagne.id);
  const champs = { campagneId: campagne.id };

  return (
    <Section titre="Actions">
      <div className={styles.commandes}>
        {reprise ? (
          <ConfirmationAction
            ancre="reprise"
            groupe="actions"
            libelle="Reprendre les échecs"
            precision="de cet envoi"
            action={soumettreReprise}
            retour={retour}
            champs={champs}
            envoyer="Confirmer la reprise"
            enCours="Reprise…"
          >
            <div className={styles.confirmation}>
              <p>
                {reprise.sures > 0
                  ? `${accorder(reprise.sures, "message")} en échec ${reprise.sures < 2 ? "repassera" : "repasseront"} en attente, pour un nouvel essai.`
                  : "Aucun échec ne peut être repris sans risque de doublon."}
              </p>
              {reprise.inconnues > 0 ? (
                <>
                  <p>
                    Attention : pour {accorder(reprise.inconnues, "message")}, on ignore si
                    l’envoi a eu lieu. Les renvoyer peut faire recevoir le même message deux fois.
                  </p>
                  <label className={styles.case}>
                    <input type="checkbox" name="inclureIssuesInconnues" value="oui" />
                    Renvoyer aussi ces messages
                  </label>
                </>
              ) : null}
            </div>
          </ConfirmationAction>
        ) : null}
        {annuler ? (
          <ConfirmationAction
            ancre="annulation"
            groupe="actions"
            libelle={campagne.statut === "BROUILLON" ? "Annuler le brouillon" : "Annuler l’envoi"}
            precision={`«\u00A0${campagne.nom}\u00A0»`}
            couleurLibelle="lilas"
            couleur="corail"
            icone="croix"
            action={soumettreAnnulation}
            retour={retour}
            champs={champs}
            saisies={[
              {
                nom: "motif",
                label: "Motif (facultatif)",
                aide: "N’y écrivez ni nom ni coordonnée.",
                lignes: 2,
                maxLength: 300,
              },
            ]}
            envoyer="Confirmer l’annulation"
            enCours="Annulation…"
          >
            <p>
              {campagne.statut === "EN_COURS"
                ? "Les messages pas encore envoyés ne partiront plus. Ceux déjà partis le restent."
                : "Aucun message ne partira. L’annulation est définitive."}
            </p>
          </ConfirmationAction>
        ) : null}
        {exporter ? (
          // Lien natif : un préchargement déclencherait l’export, qui est journalisé.
          <a href={CHEMINS.export(campagne.id)} className={styles.export} download>
            Exporter les résultats (CSV, avec les coordonnées)
          </a>
        ) : null}
      </div>
    </Section>
  );
}
