// Parties de la fiche d’un document. Aucune commande n’est rendue sans le droit
// correspondant ; le moteur le revérifie à chaque action.
import Link from "next/link";

import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { formatDateHeure } from "@/components/admin/format";
import { Pagination } from "@/components/admin/Pagination";
import { construireLien } from "@/components/admin/url";
import { Etiquette } from "@/components/ui/Etiquette";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import type {
  DetailDocument,
  LienVisible,
} from "@/server/documents/lectures/documents";
import type { EntreeJournalDocument } from "@/server/documents/lectures/journal";
import type { Page } from "@/server/admin/pagination";

import { formatTaille } from "../partage/fichiers";
import { soumettreDeliaison, soumettreLien, soumettreReprise } from "./actions";
import {
  lienCible,
  lienFiche,
  type Option,
  traduireDetails,
} from "./affichage";
import { Telecharger } from "./Champs";
import styles from "./Fiche.module.css";

export function Versions({ document }: { document: DetailDocument }) {
  const retour = lienFiche(document.id);
  return (
    <ol role="list" reversed className={styles.liste}>
      {document.versions.map((version, rang) => (
        <li key={version.numero} className={styles.fiche}>
          <Titre niveau={3} taille="s">
            Version {version.numero}
          </Titre>
          {rang === 0 ? <Etiquette>Version courante</Etiquette> : null}
          <Texte serre>
            {version.auteur.nom}, le {formatDateHeure(version.le)}
          </Texte>
          <Texte serre>
            {version.nomFichier} · {version.libelleType} ·{" "}
            {formatTaille(version.tailleOctets)}
          </Texte>
          {version.restaureeDe !== null ? (
            <Texte serre>Reprise de la version {version.restaureeDe}.</Texte>
          ) : null}
          {version.note ? (
            <Texte serre>{`Note : ${version.note}`}</Texte>
          ) : null}
          <Telecharger
            url={version.url}
            libelle="Télécharger"
            precision={`la version ${version.numero}`}
          />
          {rang > 0 && document.droits.ajouterVersion ? (
            <ConfirmationAction
              ancre={`reprendre-${version.numero}`}
              groupe="reprise"
              libelle="Reprendre"
              precision={`la version ${version.numero}`}
              couleurLibelle="lilas"
              action={soumettreReprise}
              retour={retour}
              champs={{ id: document.id, numero: String(version.numero) }}
              envoyer="Reprendre cette version"
              enCours="Reprise…"
            >
              <Texte serre>
                Son fichier devient la version courante, sous un nouveau numéro.
                Les autres versions restent.
              </Texte>
            </ConfirmationAction>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

const TYPES_LIEN: Record<LienVisible["type"], string> = {
  activite: "Activité",
  compteRendu: "Compte rendu",
  depense: "Dépense",
};

export function Liens({
  document,
  depenses,
}: {
  document: DetailDocument;
  /** Dépenses non closes que ce compte peut lier, hors celles déjà liées. */
  depenses: Option[];
}) {
  const retour = lienFiche(document.id);
  return (
    <>
      {document.liens.length === 0 ? (
        <Texte>Ce document n’est lié à rien.</Texte>
      ) : (
        <ul role="list" className={styles.liste}>
          {document.liens.map((lien, rang) => (
            <li key={`${lien.type}-${lien.cibleId}`} className={styles.fiche}>
              <Texte serre>{TYPES_LIEN[lien.type]}</Texte>
              <Link
                href={lienCible(lien.type, lien.cibleId)}
                prefetch={false}
                className={styles.lien}
              >
                {lien.titre}
              </Link>
              <Texte serre>{lien.libelle}</Texte>
              {lien.droits.delier ? (
                <ConfirmationAction
                  ancre={`delier-${rang}`}
                  groupe="deliaison"
                  libelle="Retirer le lien"
                  precision={`vers ${lien.titre}`}
                  couleurLibelle="lilas"
                  action={soumettreDeliaison}
                  retour={retour}
                  champs={{
                    id: document.id,
                    type: lien.type,
                    cibleId: lien.cibleId,
                  }}
                  envoyer="Confirmer le retrait"
                  enCours="Retrait…"
                  couleur="corail"
                >
                  <Texte serre>
                    Le document et l’élément restent en place.
                  </Texte>
                </ConfirmationAction>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {depenses.length > 0 ? (
        <ConfirmationAction
          ancre="lier-depense"
          libelle="Lier à une dépense"
          precision="ce document"
          couleurLibelle="lilas"
          action={soumettreLien}
          retour={retour}
          champs={{ id: document.id, type: "depense" }}
          envoyer="Ajouter le lien"
          enCours="Ajout…"
        >
          <ListeDeroulante
            label="Dépense en cours"
            name="cibleId"
            required
            options={depenses}
            aide="Document de référence&nbsp;: il ne vaut pas justificatif."
          />
        </ConfirmationAction>
      ) : null}
    </>
  );
}

export function Journal({
  documentId,
  journal,
  noms,
}: {
  documentId: string;
  journal: Page<EntreeJournalDocument>;
  noms: Parameters<typeof traduireDetails>[1];
}) {
  return (
    <>
      <ol role="list" className={styles.liste}>
        {journal.elements.map((entree) => {
          const details = traduireDetails(entree.details, noms);
          return (
            <li key={entree.id} className={styles.fiche}>
              <Titre niveau={3} taille="s">
                {entree.libelle}
              </Titre>
              <Texte serre>
                {entree.acteur.nom}, le {formatDateHeure(entree.le)}
              </Texte>
              {details ? <Texte serre>{details}</Texte> : null}
            </li>
          );
        })}
      </ol>
      <Pagination
        page={journal.page}
        pages={journal.pages}
        lien={(page) =>
          `${construireLien(lienFiche(documentId), { page })}#journal`
        }
      />
    </>
  );
}
