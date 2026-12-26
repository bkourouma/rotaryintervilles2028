import Link from "next/link";
import type { ReactNode } from "react";

import { estClos } from "@/server/projet/constantes";
import type { ResumeActivite } from "@/server/projet/lectures/vues";

import styles from "./CarteActivite.module.css";
import { listerNoms, texteEcheance } from "./formats";
import { MarquePriorite, MarqueRetard, MarqueStatutActivite } from "./Marques";

export const lienActivite = (id: string) => `/admin/projet/activites/${encodeURIComponent(id)}`;

interface PropsCarteActivite {
  activite: ResumeActivite;
  /** Aujourd’hui, `aujourdhui()`. */
  jour: string;
  /** Niveau du titre, selon la place dans la page. */
  niveau?: 2 | 3 | 4;
  masquerCommission?: boolean;
  /** Colonne du tableau par statut : sans les participants ni le statut, dit par son titre. */
  compacte?: boolean;
  /** Commandes sous la carte (`ChangerStatut`…). */
  children?: ReactNode;
}

export function CarteActivite({
  activite,
  jour,
  niveau = 3,
  masquerCommission,
  compacte,
  children,
}: PropsCarteActivite) {
  const { id, titre, statut, priorite, echeance, avancement, sousTaches, responsable } = activite;
  const Titre = `h${niveau}` as const;
  const autres = activite.participants.filter((p) => p.id !== responsable?.id).map((p) => p.nom);

  return (
    <article className={styles.carte} data-compacte={compacte || undefined}>
      <header>
        <Titre className={styles.titre}>
          <Link href={lienActivite(id)} prefetch={false}>
            {titre}
          </Link>
        </Titre>
        {masquerCommission ? null : <p>{activite.nomCommission}</p>}
      </header>

      {/* Vide, la rangée n’est pas affichée (`:empty`). */}
      <div className={styles.marques}>
        {estClos(statut) ? null : <MarqueRetard echeance={echeance} jour={jour} />}
        {compacte ? null : <MarqueStatutActivite statut={statut} />}
        {priorite === "HAUTE" || priorite === "CRITIQUE" ? (
          <MarquePriorite priorite={priorite} />
        ) : null}
      </div>

      <p>
        {echeance ? (
          <time dateTime={echeance}>{texteEcheance(echeance, jour)}</time>
        ) : (
          texteEcheance(echeance, jour)
        )}
      </p>

      {statut === "BLOQUEE" && activite.motifBlocage ? (
        <p className={styles.motif}>Blocage&nbsp;: {activite.motifBlocage}</p>
      ) : null}

      <div>
        <p>{responsable ? <>Responsable&nbsp;: {responsable.nom}</> : "Sans responsable"}</p>
        {!compacte && autres.length > 0 ? <p>Avec {listerNoms(autres, 1)}</p> : null}
      </div>

      {avancement > 0 ? (
        <div className={styles.avancement}>
          <progress max={100} value={avancement} aria-label={`Avancement de « ${titre} »`} />
          <span>{avancement}&nbsp;%</span>
        </div>
      ) : null}
      {sousTaches.total > 0 ? (
        <p>
          {sousTaches.total > 1 ? "Sous-tâches faites" : "Sous-tâche faite"}&nbsp;:{" "}
          {sousTaches.faites} sur {sousTaches.total}
        </p>
      ) : null}

      {children ? <div className={styles.actions}>{children}</div> : null}
    </article>
  );
}

interface PropsListeActivites extends Omit<PropsCarteActivite, "activite" | "children"> {
  activites: readonly ResumeActivite[];
  /** Nom de la liste pour les lecteurs d’écran. */
  legende?: string;
  actions?: (activite: ResumeActivite) => ReactNode;
}

/** Liste de cartes, une colonne sur téléphone. Rien si elle est vide : l’état vide est à la page. */
export function ListeActivites({ activites, legende, actions, ...carte }: PropsListeActivites) {
  if (activites.length === 0) return null;
  return (
    <ul className={styles.liste} aria-label={legende}>
      {activites.map((activite) => (
        <li key={activite.id}>
          <CarteActivite {...carte} activite={activite}>
            {actions?.(activite)}
          </CarteActivite>
        </li>
      ))}
    </ul>
  );
}
