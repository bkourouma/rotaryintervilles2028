// Les effectifs : participants par formule, dossiers et clubs par statut, encaissements.
import Link from "next/link";

import { espacer } from "@/components/ui/Texte.typo";
import type { Statistiques } from "@/server/admin/statistiques";
import { STATUTS_DOSSIER } from "@/server/validation/constantes";

import { StatutInscription } from "../Statut";
import { construireLien } from "../url";
import { Montant } from "../Valeurs";
import { lignesFormules, phraseAnnules } from "./calculs";
import styles from "./TableauDeBord.module.css";

export function Participants({ participants }: { participants: Statistiques["participants"] }) {
  const annules = phraseAnnules(participants);
  const lignes = [
    ...lignesFormules(participants),
    { code: "total", libelle: "Total", compte: participants },
  ];
  return (
    <section className={styles.section} aria-labelledby="participants">
      <h2 id="participants" className={styles.titre}>
        Participants inscrits
      </h2>
      <div className={styles.cadre} role="region" aria-labelledby="participants-tableau" tabIndex={0}>
        <table className={styles.croise}>
          <caption id="participants-tableau" className="lecteur-seul">
            Participants par formule et par statut du dossier
          </caption>
          <thead>
            <tr>
              <th scope="col">Formule</th>
              <th scope="col">En attente</th>
              <th scope="col">À vérifier</th>
              <th scope="col">Payés</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map(({ code, libelle, compte }) => (
              <tr key={code} className={code === "total" ? styles.total : undefined}>
                <th scope="row">{libelle}</th>
                <td>{compte.parStatut.EN_ATTENTE_PAIEMENT}</td>
                <td>{compte.parStatut.PAIEMENT_A_VERIFIER}</td>
                <td>{compte.parStatut.PAYE}</td>
                <td>{compte.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {annules ? <p className={styles.note}>{espacer(annules)}</p> : null}
    </section>
  );
}

export function Encaissements({ total, surAnnules }: { total: number; surAnnules: number }) {
  return (
    <section className={styles.encaisse} aria-labelledby="encaissements">
      <h2 id="encaissements" className={styles.titre}>
        Total encaissé
      </h2>
      <p className={styles.somme}>
        <Montant valeur={total} />
      </p>
      {surAnnules > 0 ? (
        <p className={styles.note}>
          Dont <Montant valeur={surAnnules} /> sur des inscriptions annulées.
        </p>
      ) : null}
    </section>
  );
}

export function ParStatut({
  dossiers,
  clubs,
}: Pick<Statistiques, "dossiers" | "clubs">) {
  const colonnes = [
    { titre: "Dossiers", chemin: "/admin/dossiers", compte: dossiers },
    { titre: "Clubs", chemin: "/admin/clubs", compte: clubs },
  ];
  return (
    <section className={styles.section} aria-labelledby="par-statut">
      <h2 id="par-statut" className={styles.titre}>
        Inscriptions par statut
      </h2>
      <table className={styles.croise}>
        <caption className="lecteur-seul">Nombre de dossiers et de clubs par statut</caption>
        <thead>
          <tr>
            <th scope="col">Statut</th>
            {colonnes.map(({ titre }) => (
              <th key={titre} scope="col">
                {titre}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {STATUTS_DOSSIER.map((statut) => (
            <tr key={statut}>
              <th scope="row">
                <StatutInscription statut={statut} />
              </th>
              {colonnes.map(({ titre, chemin, compte }) => (
                <td key={titre}>
                  <Link href={construireLien(chemin, { statut })} className={styles.compte}>
                    {compte.parStatut[statut]}
                    <span className="lecteur-seul">
                      {"\u00A0: voir la liste des "}
                      {titre.toLowerCase()}
                    </span>
                  </Link>
                </td>
              ))}
            </tr>
          ))}
          <tr className={styles.total}>
            <th scope="row">Total hors annulés</th>
            {colonnes.map(({ titre, compte }) => (
              <td key={titre}>
                <span className={styles.compte}>{compte.total}</span>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </section>
  );
}
