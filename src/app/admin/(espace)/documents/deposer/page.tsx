import type { Metadata } from "next";

import { confirmerDepot } from "@/components/admin/documents/fiche/actions";
import {
  CHEMIN_DEPOT,
  CHEMIN_DOCUMENTS,
  descriptionVisibilite,
  optionsDossiers,
  optionsVisibilite,
} from "@/components/admin/documents/fiche/affichage";
import { Case } from "@/components/admin/documents/fiche/Champs";
import styles from "@/components/admin/documents/fiche/Fiche.module.css";
import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnvoiFichier } from "@/components/admin/documents/partage/EnvoiFichier";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import {
  construireLien,
  lireTexte,
  type ParametresUrl,
} from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { Titre } from "@/components/ui/Titre";
import { ZoneTexte } from "@/components/ui/ZoneTexte";
import {
  arborescenceDossiers,
  comptesNommables,
  espacesDocuments,
} from "@/server/documents/actions/lectures";
import type { VisibiliteDocument } from "@/server/documents/constantes";
import { TAILLE_MAX_DOCUMENT } from "@/server/projet/stockage/types";
import { profilConnecte } from "@/server/projet/profil";
import {
  LONGUEUR_MAX_TEXTE_LONG,
  LONGUEUR_MAX_TITRE,
} from "@/server/projet/validation/commun";

export const metadata: Metadata = { title: "Déposer un document" };

export default async function PageDeposer({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const parametres = await searchParams;
  const { espaces } = exigerResultat(await espacesDocuments());
  const ouverts = espaces
    .filter((e) => e.droits.deposer)
    .map((e) => ({
      valeur: e.commission ?? "commun",
      libelle: e.nom,
      commission: e.commission,
    }));
  const profil = await profilConnecte();

  const entete = (
    <>
      <EnTetePage
        titre="Déposer un document"
        parent={{ href: CHEMIN_DOCUMENTS, libelle: "Documents" }}
      />
      <BandeauResultat />
    </>
  );
  if (!profil || ouverts.length === 0) {
    return (
      <>
        {entete}
        <EtatVide
          titre="Page réservée"
          actions={<Capsule href={CHEMIN_DOCUMENTS}>Bibliothèque</Capsule>}
        >
          Votre compte ne permet de déposer dans aucun espace.
        </EtatVide>
      </>
    );
  }

  const choisi = ouverts.find(
    (e) => e.valeur === lireTexte(parametres, "espace"),
  );
  const choixEspace = (
    <form action={CHEMIN_DEPOT} method="get" className={styles.section}>
      <ListeDeroulante
        label="Espace"
        name="espace"
        required
        options={ouverts}
        defaultValue={choisi?.valeur ?? ""}
      />
      <Capsule
        type="submit"
        couleur={choisi ? "lilas" : "terre"}
        className={styles.bouton}
      >
        {choisi ? "Changer d’espace" : "Continuer"}
      </Capsule>
    </form>
  );
  if (!choisi) {
    return (
      <>
        {entete}
        <div className={styles.page}>{choixEspace}</div>
      </>
    );
  }

  const { commission } = choisi;
  const arbre = exigerResultat(
    await arborescenceDossiers({ espace: choisi.valeur }),
  );
  const dossiers = optionsDossiers(arbre.dossiers);
  const dossier = dossiers.find(
    (d) => d.valeur === lireTexte(parametres, "dossier"),
  )?.valeur;
  const visibilites = optionsVisibilite(profil, commission);
  const restreint = visibilites.some((v) => v.valeur === "RESTREINT");
  const comptes = restreint
    ? exigerResultat(await comptesNommables({ espace: choisi.valeur })).comptes
    : [];

  return (
    <>
      {entete}
      <div className={styles.page}>
        {choixEspace}
        <section aria-labelledby="le-document" className={styles.section}>
          <Titre niveau={2} taille="m" id="le-document">
            {`Le document : ${choisi.libelle}`}
          </Titre>
          <EnvoiFichier
            key={choisi.valeur}
            route="/api/documents"
            relais={construireLien(`${CHEMIN_DEPOT}/envoi`, {
              espace: choisi.valeur,
              dossier,
            })}
            tailleMax={TAILLE_MAX_DOCUMENT}
            confirmer={confirmerDepot}
            envoyer="Déposer le document"
            libelles={{
              titre: "Titre",
              description: "Description",
              dossierId: "Dossier",
              visibilite: "Visibilité",
              acces: "Personnes désignées",
              note: "Note",
              fichier: "Fichier",
            }}
          >
            <input type="hidden" name="espace" value={choisi.valeur} />
            <ListeDeroulante
              label="Dossier"
              name="dossierId"
              invite="Hors dossier"
              options={dossiers}
              defaultValue={dossier ?? ""}
            />
            <Champ
              name="titre"
              label="Titre"
              required
              maxLength={LONGUEUR_MAX_TITRE}
            />
            <ZoneTexte
              name="description"
              label="Description"
              rows={3}
              maxLength={LONGUEUR_MAX_TEXTE_LONG}
            />
            <ChoixCapsules
              legende="Qui voit ce document"
              name="visibilite"
              empile
              defaultValue={visibilites.find((v) => v.parDefaut)?.valeur}
              options={visibilites.map((v) => ({
                valeur: v.valeur,
                libelle: `${v.libelle} : ${descriptionVisibilite(v.valeur as VisibiliteDocument, commission)}`,
              }))}
            />
            {restreint && comptes.length > 0 ? (
              <fieldset className={`${styles.champs} ${styles.designes}`}>
                <legend>Personnes désignées</legend>
                {comptes.map((compte) => (
                  <Case
                    key={compte.id}
                    nom="acces"
                    valeur={compte.id}
                    libelle={compte.nom}
                  />
                ))}
              </fieldset>
            ) : null}
            <ZoneTexte
              name="note"
              label="Note sur cette version"
              rows={2}
              maxLength={500}
            />
          </EnvoiFichier>
        </section>
      </div>
    </>
  );
}
