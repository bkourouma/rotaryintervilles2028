// Les derniers arrivés : dossiers, clubs, messages et demandes de partenariat.
import Link from "next/link";
import type { ReactNode } from "react";

import { Capsule } from "@/components/ui/Capsule";
import { espacer } from "@/components/ui/Texte.typo";
import type { ClubResume } from "@/server/admin/clubs";
import type { DossierResume } from "@/server/admin/dossiers";
import type { DemandePartenariat, MessageContact } from "@/server/admin/messages";
import { LIBELLES_FORMAT_INTERET } from "@/server/validation/constantes";

import { accorder, apostrophes } from "../format";
import { ListeDense } from "../ListeDense";
import { StatutInscription } from "../Statut";
import { lienInscription } from "../url";
import { Double, Horodatage, LienReference, Montant } from "../Valeurs";
import styles from "./TableauDeBord.module.css";

export function DerniersDossiers({ dossiers }: { dossiers: readonly DossierResume[] }) {
  return (
    <section className={styles.section} aria-labelledby="derniers-dossiers">
      <h2 id="derniers-dossiers" className={styles.titre}>
        Derniers dossiers
      </h2>
      <ListeDense
        legende="Les derniers dossiers déposés"
        colonnes={[
          { cle: "reference", titre: "Référence" },
          { cle: "payeur", titre: "Payeur" },
          { cle: "participants", titre: "Participants" },
          { cle: "montant", titre: "Montant", nombre: true },
          { cle: "statut", titre: "Statut" },
        ]}
        lignes={dossiers.map((d) => ({
          cle: d.id,
          cellules: {
            reference: (
              <Double
                principal={<LienReference reference={d.reference} />}
                second={<Horodatage date={d.createdAt} sansHeure />}
              />
            ),
            payeur: `${d.payeurNom} ${d.payeurPrenoms}`,
            participants: accorder(d.nombreParticipants, "participant"),
            montant: <Montant valeur={d.montantTotalFcfa} />,
            statut: <StatutInscription statut={d.statut} />,
          },
        }))}
        vide={<p>Aucun dossier individuel ou de groupe pour l’instant.</p>}
      />
      {dossiers.length > 0 ? (
        <Capsule href="/admin/dossiers" couleur="lilas" taille="s" className={styles.suite}>
          Tous les dossiers
        </Capsule>
      ) : null}
    </section>
  );
}

interface Entree {
  cle: string;
  titre: string;
  /** Adresse où mène toute la ligne. */
  href: string;
  /** Repère placé près du titre. */
  repere?: ReactNode;
  detail: ReactNode;
  complement?: ReactNode;
}

function Releve({
  id,
  titre,
  compte,
  entrees,
  vide,
  lien,
}: {
  id: string;
  titre: string;
  compte: string;
  entrees: readonly Entree[];
  vide: string;
  lien: { href: string; libelle: string };
}) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.titre}>
        {titre}
      </h2>
      {entrees.length === 0 ? (
        <p>{vide}</p>
      ) : (
        <>
          <p className={styles.note}>{compte}</p>
          <ul role="list" className={styles.releve}>
            {entrees.map((e) => (
              <li key={e.cle}>
                <span className={styles.tete}>
                  <Link href={e.href} className={styles.nom}>
                    {e.titre}
                  </Link>
                  {e.repere}
                </span>
                <span className={styles.pied}>
                  <span className={styles.note}>{e.detail}</span>
                  {e.complement}
                </span>
              </li>
            ))}
          </ul>
          <Capsule href={lien.href} couleur="lilas" taille="s" className={styles.suite}>
            {lien.libelle}
          </Capsule>
        </>
      )}
    </section>
  );
}

export function DerniersClubs({ clubs, total }: { clubs: readonly ClubResume[]; total: number }) {
  return (
    <Releve
      id="derniers-clubs"
      titre="Clubs inscrits"
      compte={espacer(`${accorder(total, "inscription")} de club, annulées comprises.`)}
      vide="Aucun club inscrit pour l’instant."
      lien={{ href: "/admin/clubs", libelle: "Tous les clubs" }}
      entrees={clubs.map((c) => ({
        cle: c.id,
        titre: c.nomClub,
        href: lienInscription(c.reference),
        repere: <span className={styles.note}>{c.reference}</span>,
        detail: (
          <>
            {c.ville}
            <span className={styles.date}>
              , <Horodatage date={c.createdAt} sansHeure />
            </span>
          </>
        ),
        complement: <StatutInscription statut={c.statut} />,
      }))}
    />
  );
}

export function DerniersMessages({
  messages,
  total,
}: {
  messages: readonly MessageContact[];
  total: number;
}) {
  return (
    <Releve
      id="derniers-messages"
      titre="Messages de contact"
      compte={`${accorder(total, "message reçu", "messages reçus")} au total.`}
      vide="Aucun message reçu pour l’instant."
      lien={{ href: "/admin/messages", libelle: "Lire les messages" }}
      entrees={messages.map((m) => ({
        cle: m.id,
        titre: `${m.nom} ${m.prenoms}`,
        href: `/admin/messages#message-${m.id}`,
        repere: (
          <span className={styles.note}>
            <Horodatage date={m.createdAt} sansHeure />
          </span>
        ),
        detail: m.sujet,
      }))}
    />
  );
}

export function DernieresDemandes({
  demandes,
  total,
}: {
  demandes: readonly DemandePartenariat[];
  total: number;
}) {
  return (
    <Releve
      id="dernieres-demandes"
      titre="Partenariats"
      compte={`${accorder(total, "demande reçue", "demandes reçues")} au total.`}
      vide="Aucune demande de partenariat pour l’instant."
      lien={{ href: "/admin/partenariats", libelle: "Lire les demandes" }}
      entrees={demandes.map((d) => ({
        cle: d.id,
        titre: d.organisation,
        href: `/admin/partenariats#message-${d.id}`,
        repere: (
          <span className={styles.note}>
            <Horodatage date={d.createdAt} sansHeure />
          </span>
        ),
        detail: apostrophes(LIBELLES_FORMAT_INTERET[d.formatInteret]),
      }))}
    />
  );
}
