import type { Metadata } from "next";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { formatDateHeure } from "@/components/admin/format";
import {
  exigerCompte,
  exigerResultat,
  sessionRefusee,
} from "@/components/admin/garde";
import { lireListe } from "@/components/admin/lecture";
import {
  lirePage,
  lireTexte,
  type ParametresUrl,
} from "@/components/admin/url";
import {
  CHEMIN_DOCUMENTS,
  lienEspace,
  lienFiche,
  nomEspace,
  type Option,
  optionsDossiers,
  valeurDestination,
} from "@/components/admin/documents/fiche/affichage";
import { confirmerVersion } from "@/components/admin/documents/fiche/actions";
import { Telecharger } from "@/components/admin/documents/fiche/Champs";
import styles from "@/components/admin/documents/fiche/Fiche.module.css";
import { FormulaireInfos } from "@/components/admin/documents/fiche/FormulaireInfos";
import {
  Commandes,
  type Destination,
} from "@/components/admin/documents/fiche/Gestion";
import {
  Journal,
  Liens,
  Versions,
} from "@/components/admin/documents/fiche/Sections";
import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { Depliant } from "@/components/admin/documents/partage/Depliant";
import { EnvoiFichier } from "@/components/admin/documents/partage/EnvoiFichier";
import { Marque } from "@/components/admin/Statut";
import { Capsule } from "@/components/ui/Capsule";
import { ListeFaits } from "@/components/ui/ListeFaits";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { ZoneTexte } from "@/components/ui/ZoneTexte";
import {
  arborescenceDossiers,
  comptesNommables,
  detailDocument,
  espacesDocuments,
  journalDocument,
} from "@/server/documents/actions/lectures";
import type { DetailDocument } from "@/server/documents/lectures/documents";
import { listerDepenses } from "@/server/projet/actions/budget";
import { formaterJour } from "@/server/projet/dates";
import { TAILLE_MAX_DOCUMENT } from "@/server/projet/stockage/types";
import {
  LONGUEUR_MAX_TEXTE_LONG,
  LONGUEUR_MAX_TITRE,
} from "@/server/projet/validation/commun";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<ParametresUrl>;
}

const INTROUVABLE = "Document introuvable";

/** `null` : absent ou invisible, sans distinction. */
async function lireDocument(id: string): Promise<DetailDocument | null> {
  const resultat = await detailDocument(id);
  if (!resultat.ok && !sessionRefusee(resultat)) {
    const { _global, documentId } = resultat.erreurs;
    if (documentId || _global?.includes(`${INTROUVABLE}.`)) return null;
  }
  return exigerResultat(resultat).document;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await exigerCompte();
  const document = await lireDocument((await params).id);
  return { title: document?.titre ?? INTROUVABLE };
}

/** Destinations d’un déplacement, avec leurs dossiers. */
async function lireDestinations(
  document: DetailDocument,
): Promise<Destination[]> {
  return Promise.all(
    document.destinations.map(async ({ commission, nom }) => {
      const arbre = await arborescenceDossiers({
        espace: commission ?? "commun",
      });
      const dossiers = arbre.ok ? optionsDossiers(arbre.dossiers) : [];
      return {
        nom,
        options: [
          {
            valeur: valeurDestination(commission),
            libelle: `${nom}, hors dossier`,
          },
          ...dossiers.map((d) => ({
            valeur: valeurDestination(commission, d.valeur),
            libelle: d.libelle,
          })),
        ],
      };
    }),
  );
}

/** Dépenses encore ouvertes que ce compte peut lier. */
async function lireDepenses(document: DetailDocument): Promise<Option[]> {
  const deja = new Set(document.liens.map((l) => l.cibleId));
  const options: Option[] = [];
  let pages = 1;
  for (let page = 1; page <= pages; page += 1) {
    const lues = await listerDepenses({ enAttente: true, page, parPage: 100 });
    if (!lues.ok) break;
    pages = lues.pages;
    for (const d of lues.elements) {
      // Lier demande le même droit que modifier la dépense.
      if (!d.droits.modifier || deja.has(d.id)) continue;
      options.push({
        valeur: d.id,
        libelle: `${d.libelle} (${d.commissionNom}, ${formaterJour(d.date)})`,
      });
    }
  }
  return options;
}

export default async function PageFiche({ params, searchParams }: Props) {
  await exigerCompte();
  const document = await lireDocument((await params).id);
  if (!document) {
    // Le bandeau reste : déplacer un document peut faire perdre l’accès à son auteur.
    return (
      <>
        <EtatVide
          niveau={1}
          titre={INTROUVABLE}
          actions={<Capsule href={CHEMIN_DOCUMENTS}>Bibliothèque</Capsule>}
        >
          Ce document n’existe pas, ou votre compte ne permet pas de le
          consulter.
        </EtatVide>
        <BandeauResultat />
      </>
    );
  }

  const { id, droits, versionCourante, espace } = document;
  const retour = lienFiche(id);
  const parametres = await searchParams;
  const page = lirePage(parametres);
  // Posé par `versions-envoi` après un refus sans JavaScript.
  const envoiRefuse = lireTexte(parametres, "envoi") === "refuse";
  const destinations = droits.deplacer ? await lireDestinations(document) : [];

  const nommables = droits.changerVisibilite
    ? await comptesNommables({ espace: espace.commission ?? "commun" })
    : null;
  // Un compte déjà désigné reste proposé, même désactivé : il ne disparaît pas en silence.
  const comptes = [...(nommables?.ok ? nommables.comptes : [])];
  for (const personne of document.acces ?? []) {
    if (!comptes.some((c) => c.id === personne.id)) comptes.push(personne);
  }

  // Un document ouvert à tout le comité peut être rangé dans un espace que ce compte ne
  // parcourt pas : le retour mène alors à la bibliothèque, pas à « Page réservée ».
  const parcourt = exigerResultat(await espacesDocuments()).espaces.some(
    (e) => e.commission === espace.commission,
  );
  const depenses = await lireDepenses(document);
  const journal = droits.voirJournal
    ? await lireListe(page, (p) =>
        journalDocument({ documentId: id, page: p, parPage: 10 }),
      )
    : null;
  const noms = {
    comptes: new Map(
      [...comptes, ...document.versions.map((v) => v.auteur)].map((c) => [
        c.id,
        c.nom,
      ]),
    ),
    dossiers: new Map(
      document.dossier ? [[document.dossier.id, document.dossier.nom]] : [],
    ),
  };

  return (
    <>
      <div className={styles.entete}>
        <EnTetePage
          titre={document.titre}
          description={`${nomEspace(espace.commission)}${document.dossier ? ` · ${document.dossier.nom}` : ""}`}
          parent={
            parcourt
              ? {
                  href: lienEspace(espace.commission, document.dossier?.id),
                  libelle:
                    document.dossier?.nom ?? nomEspace(espace.commission),
                }
              : { href: CHEMIN_DOCUMENTS, libelle: "Documents" }
          }
        />
      </div>
      <BandeauResultat />
      <div className={styles.page}>
        <section aria-labelledby="titre-document" className={styles.section}>
          <h2 id="titre-document" className="lecteur-seul">
            Le document
          </h2>
          <div className={styles.resume}>
            <Marque
              ton={
                document.statut === "VALIDE"
                  ? "terre"
                  : document.statut === "ARCHIVE"
                    ? "barre"
                    : "eau"
              }
              signe={
                document.statut === "VALIDE"
                  ? "coche"
                  : document.statut === "ARCHIVE"
                    ? "barre"
                    : "horloge"
              }
            >
              {document.libelleStatut}
            </Marque>
            <span>{document.libelleVisibilite}</span>
          </div>
          {versionCourante ? (
            <Telecharger
              url={versionCourante.url}
              libelle="Télécharger"
              precision={`la version courante de ${document.titre}`}
              couleur="terre"
            />
          ) : null}
          <ListeFaits
            faits={[
              ...(document.description
                ? [{ terme: "Description", fait: document.description }]
                : []),
              {
                terme: "Déposé par",
                fait: `${document.auteur.nom}, le ${formatDateHeure(document.creeLe)}`,
              },
              {
                terme: "Modifié",
                fait: `le ${formatDateHeure(document.modifieLe)}`,
              },
              ...(versionCourante
                ? [{ terme: "Fichier", fait: versionCourante.nomFichier }]
                : []),
              ...(document.etiquettes.length
                ? [
                    {
                      terme: "Étiquettes",
                      fait: document.etiquettes.join(", "),
                    },
                  ]
                : []),
              ...(document.acces && document.visibilite === "RESTREINT"
                ? [
                    {
                      terme: "Personnes désignées",
                      fait:
                        document.acces.map((p) => p.nom).join(", ") || "Aucune",
                    },
                  ]
                : []),
            ]}
          />
          <Commandes
            document={document}
            destinations={destinations}
            comptes={comptes}
          />
        </section>

        <section aria-labelledby="versions" className={styles.section}>
          <Titre niveau={2} taille="m" id="versions">
            Versions
          </Titre>
          <Versions document={document} />
          {droits.ajouterVersion || droits.modifier ? (
            <div className={styles.commandes}>
              {droits.ajouterVersion ? (
                // Une version ajoutée change la clé : le dépliant revient replié.
                <Depliant
                  key={versionCourante?.numero}
                  ancre="ajouter-version"
                  libelle="Ajouter une version"
                  ouvert={envoiRefuse}
                >
                  <div className={styles.champs}>
                    <Texte serre>
                      La nouvelle version devient la version courante. Les
                      anciennes restent.
                    </Texte>
                    <EnvoiFichier
                      route={`/api/documents/${encodeURIComponent(id)}/versions`}
                      relais={`${retour}/versions-envoi`}
                      tailleMax={TAILLE_MAX_DOCUMENT}
                      confirmer={confirmerVersion.bind(null, id)}
                      envoyer="Ajouter la version"
                      libelleFichier="Fichier de la nouvelle version"
                      libelles={{ note: "Note", fichier: "Fichier" }}
                    >
                      <ZoneTexte
                        name="note"
                        label="Note sur cette version"
                        rows={2}
                        maxLength={500}
                      />
                    </EnvoiFichier>
                  </div>
                </Depliant>
              ) : null}
              {droits.modifier ? (
                <FormulaireInfos
                  key={document.modifieLe.toISOString()}
                  id={id}
                  titre={document.titre}
                  description={document.description ?? ""}
                  retour={retour}
                  maxTitre={LONGUEUR_MAX_TITRE}
                  maxDescription={LONGUEUR_MAX_TEXTE_LONG}
                />
              ) : null}
            </div>
          ) : null}
        </section>

        <section aria-labelledby="liens" className={styles.section}>
          <Titre niveau={2} taille="m" id="liens">
            Liens
          </Titre>
          <Liens document={document} depenses={depenses} />
        </section>

        {journal ? (
          <section aria-labelledby="journal" className={styles.section}>
            <Titre niveau={2} taille="m" id="journal">
              Journal
            </Titre>
            <Journal documentId={id} journal={journal} noms={noms} />
          </section>
        ) : null}
      </div>
    </>
  );
}
