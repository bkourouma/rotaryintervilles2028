import Link from "next/link";

import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { espacer } from "@/components/ui/Texte.typo";
import { Titre } from "@/components/ui/Titre";
import {
  LIBELLE_NUMERO_INJOIGNABLE,
  NUMERO_INJOIGNABLE,
} from "@/server/communication/constantes";

import { BandeauResultat } from "../../BandeauResultat";
import { EnTetePage } from "../../EnTetePage";
import { EtatVide } from "../../EtatVide";
import { accorder, apostrophes, formatTelephone } from "../../format";
import { Pagination } from "../../Pagination";
import { CHEMINS } from "../commun/chemins";
import { StatutDeCampagne } from "../commun/marques";
import { Colonne } from "../commun/Colonne";
import { Progression } from "../commun/Progression";
import { DejaOuvert } from "./DejaOuvert";
import { EnvoiPersonne } from "./EnvoiPersonne";
import { adresseEcran, ANCRE_FILE, decouperFile, progressionDe } from "./file";
import { type Ecran, lireNomMarque } from "./lecture";
import { soumettreEnvoye, soumettreInjoignable } from "./soumissions";
import styles from "./Whatsapp.module.css";

const TITRE = "Envoyer par WhatsApp";

const versFiche = (id: string) => ({ href: CHEMINS.campagne(id), libelle: "Fiche de l’envoi" });

/**
 * Qui vient d’être marqué, la carte étant déjà passée à la suivante. Le nom est relu côté serveur
 * d’après l’identifiant de la ligne : il n’est ni dans l’adresse ni dans le témoin d’annonce.
 */
async function DerniereMarque({ campagneId, marque }: { campagneId: string; marque?: string }) {
  const nom = marque ? await lireNomMarque(campagneId, marque) : null;
  return nom ? <p>Dernière personne marquée comme envoyée&nbsp;: {espacer(nom)}.</p> : null;
}

/** Rien à envoyer d’ici : pourquoi, et la suite. */
export function EnvoiFerme({
  campagne,
  ferme,
  marque,
  personne,
}: Extract<Ecran, { vue: "fermee" }> & { marque?: string; personne?: string }) {
  const fiche = versFiche(campagne.id);
  return (
    <Colonne largeur={40}>
      <EnTetePage titre={TITRE} description={campagne.nom} parent={fiche}>
        <StatutDeCampagne statut={campagne.statut} />
      </EnTetePage>
      <BandeauResultat />
      <DerniereMarque campagneId={campagne.id} marque={marque} />
      {personne && (campagne.statut === "ANNULEE" || campagne.statut === "TERMINEE") ? (
        <DejaOuvert destinataireId={personne} />
      ) : null}
      <EtatVide
        titre={ferme.titre}
        actions={
          <>
            {ferme.action ? (
              <Capsule href={ferme.action.href}>{ferme.action.libelle}</Capsule>
            ) : null}
            <Capsule href={fiche.href} couleur={ferme.action ? "lilas" : "jaune"}>
              Voir la fiche
            </Capsule>
          </>
        }
      >
        {ferme.texte}
      </EtatVide>
    </Colonne>
  );
}

/** La personne du moment en tête, puis celles qui restent. */
export function EnvoiEnCours({
  campagne,
  file,
  courante,
  suivante,
  signalable,
  page,
  marque,
}: Extract<Ecran, { vue: "file" }> & { page?: number; marque?: string }) {
  const { ligne } = courante;
  const { faits, total, phrase } = progressionDe(campagne.parStatut);
  const liste = decouperFile(file, { page, personne: ligne.id });
  const lienSuivante = suivante ? adresseEcran(campagne.id, { personne: suivante }) : null;

  return (
    <Colonne largeur={40}>
      <EnTetePage titre={TITRE} description={campagne.nom} parent={versFiche(campagne.id)} />
      <BandeauResultat />
      <DerniereMarque campagneId={campagne.id} marque={marque} />
      <div className={styles.ecran}>
        <Progression faits={faits} total={total}>
          {phrase}
        </Progression>

        <section className={styles.personne} aria-labelledby="personne">
          <div className={styles.identite}>
            <Titre niveau={2} taille="m" id="personne">
              {ligne.nomAffiche}
            </Titre>
            {ligne.telephone ? <p>{formatTelephone(ligne.telephone)}</p> : null}
          </div>

          {courante.etat === "prete" ? (
            <EnvoiPersonne
              // L’état d’une personne (panneau ouvert, refus) ne passe jamais à la suivante.
              key={ligne.id}
              campagneId={campagne.id}
              destinataireId={ligne.id}
              nom={ligne.nomAffiche}
              lien={courante.lien}
              preparation={courante.preparation}
              suivante={suivante}
              retour={adresseEcran(campagne.id, { personne: ligne.id })}
              marquer={soumettreEnvoye}
              signaler={signalable ? soumettreInjoignable : undefined}
            />
          ) : (
            <Bandeau
              type={courante.etat === "bloquee" ? "erreur" : "information"}
              titre={
                courante.etat === "bloquee"
                  ? "Lien non préparé"
                  : ligne.statut === "MARQUE_ENVOYE"
                    ? "Déjà marqué comme envoyé"
                    : ligne.statut === "ECHEC" && ligne.erreur === NUMERO_INJOIGNABLE
                      ? LIBELLE_NUMERO_INJOIGNABLE
                      : "Message à ne pas envoyer"
              }
            >
              {apostrophes(courante.message)}
            </Bandeau>
          )}

          {courante.etat === "sortie" && ["ECARTE", "ANNULE"].includes(ligne.statut) ? (
            <DejaOuvert destinataireId={ligne.id} />
          ) : null}

          {courante.etat === "bloquee" ? (
            // Lien simple : la page est relue en entier.
            <a href={adresseEcran(campagne.id, { personne: ligne.id })} className={styles.lien}>
              Réessayer
            </a>
          ) : null}
          {lienSuivante && courante.etat === "prete" ? (
            <div className={styles.suite}>
              <p>
                {signalable ? "Pas maintenant" : "Numéro absent de WhatsApp, ou pas maintenant"}
                &nbsp;? Cette personne restera dans la liste.
              </p>
              <Link href={lienSuivante} prefetch={false} className={styles.lien}>
                Passer à la personne suivante
              </Link>
            </div>
          ) : lienSuivante ? (
            <div>
              <Capsule href={lienSuivante} prefetch={false}>
                Personne suivante
              </Capsule>
            </div>
          ) : courante.etat === "sortie" ? (
            <p>Il n’y a plus de message à envoyer.</p>
          ) : null}
        </section>

        {file.some(({ id }) => id !== ligne.id) ? (
          <section className={styles.file} id={ANCRE_FILE} aria-labelledby="titre-file">
            <div className={styles.identite}>
              <Titre niveau={2} taille="s" id="titre-file">
                Encore à envoyer
              </Titre>
              <p>{accorder(file.length, "personne")}</p>
            </div>
            <ul role="list" className={styles.lignes}>
              {liste.lignes.map(({ id, nomAffiche, telephone }) => (
                <li key={id}>
                  <Link
                    href={adresseEcran(campagne.id, { personne: id })}
                    prefetch={false}
                    aria-current={id === ligne.id ? "true" : undefined}
                    className={styles.ligne}
                  >
                    <span className={styles.nom}>{espacer(nomAffiche)}</span>
                    {telephone ? <span>{formatTelephone(telephone)}</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination
              page={liste.page}
              pages={liste.pages}
              lien={(numero) =>
                `${adresseEcran(campagne.id, { personne: ligne.id, page: numero })}#${ANCRE_FILE}`
              }
            />
          </section>
        ) : null}
      </div>
    </Colonne>
  );
}
