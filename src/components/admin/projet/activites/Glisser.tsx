"use client";

import { type DragEvent, type PointerEvent, type ReactNode, useRef, useSyncExternalStore } from "react";

import type { StatutActivite } from "@/server/projet/constantes";

import { depotDirect } from "./colonnes";
import styles from "./Tableau.module.css";

const GRAND_ECRAN = "(min-width: 64rem) and (hover: hover) and (pointer: fine)";

const suivreEcran = (prevenir: () => void) => {
  const requete = window.matchMedia(GRAND_ECRAN);
  requete.addEventListener("change", prevenir);
  return () => requete.removeEventListener("change", prevenir);
};

const element = (cible: EventTarget) => (cible instanceof Element ? cible : null);
const colonneDe = (cible: EventTarget) =>
  element(cible)?.closest<HTMLElement>("[data-colonne]") ?? null;
const statutDe = (colonne: HTMLElement) => colonne.dataset.colonne as StatutActivite;

/** Carte portant un contrôle de statut : les choix qu’il offre sont les seuls dépôts permis. */
const carteDe = (cible: EventTarget) => {
  const carte = element(cible)?.closest<HTMLElement>("li:has(input[name='statut'])") ?? null;
  return carte?.closest("[data-colonne]") ? carte : null;
};
const choixDe = (carte: HTMLElement, statut: StatutActivite) =>
  carte.querySelector<HTMLInputElement>(`input[name="statut"][value="${statut}"]`);

/**
 * Glisser une carte vers une autre colonne, à la souris et sur grand écran. Le dépôt remplit le
 * contrôle explicite de la carte et l’envoie : mêmes droits, même action, mêmes erreurs. Rien
 * n’est posé dans la page sans JavaScript, et un échec laisse ce contrôle utilisable.
 */
export function Glisser({ className, children }: { className?: string; children: ReactNode }) {
  const actif = useSyncExternalStore(
    suivreEcran,
    () => window.matchMedia(GRAND_ECRAN).matches,
    () => false,
  );
  const zone = useRef<HTMLDivElement>(null);
  const portee = useRef<HTMLElement | null>(null);

  // Saisir la carte par son texte, pas par son panneau ouvert, où l’on sélectionne et écrit.
  const preparer = ({ target }: PointerEvent) => {
    const carte = carteDe(target);
    if (carte) carte.draggable = !element(target)?.closest("details[open]");
  };

  const terminer = () => {
    portee.current?.removeAttribute("data-portee");
    portee.current = null;
    zone.current
      ?.querySelectorAll<HTMLElement>("[data-depot]")
      .forEach((colonne) => delete colonne.dataset.depot);
  };

  const commencer = (evenement: DragEvent) => {
    const carte = carteDe(evenement.target);
    const depart = carte && colonneDe(carte);
    if (!carte?.draggable || !depart) return;
    evenement.dataTransfer.effectAllowed = "move";
    // Firefox exige une donnée ; un type à soi ne se dépose dans aucun champ de texte.
    evenement.dataTransfer.setData("application/x-activite", "1");
    evenement.dataTransfer.setDragImage(carte, 24, 24);
    portee.current = carte;
    carte.dataset.portee = "";
    zone.current?.querySelectorAll<HTMLElement>("[data-colonne]").forEach((colonne) => {
      if (colonne === depart) return;
      colonne.dataset.depot = choixDe(carte, statutDe(colonne)) ? "permis" : "refuse";
    });
  };

  const survoler = (evenement: DragEvent) => {
    const colonne = colonneDe(evenement.target);
    zone.current
      ?.querySelectorAll<HTMLElement>("[data-depot='survol']")
      .forEach((autre) => {
        if (autre !== colonne) autre.dataset.depot = "permis";
      });
    if (!portee.current || !colonne || !["permis", "survol"].includes(colonne.dataset.depot ?? "")) {
      return;
    }
    evenement.preventDefault();
    evenement.dataTransfer.dropEffect = "move";
    colonne.dataset.depot = "survol";
  };

  const deposer = (evenement: DragEvent) => {
    const carte = portee.current;
    const depart = carte && colonneDe(carte);
    const arrivee = colonneDe(evenement.target);
    terminer();
    if (!carte || !depart || !arrivee || depart === arrivee) return;
    evenement.preventDefault();

    const choix = choixDe(carte, statutDe(arrivee));
    if (!choix?.form) return;
    choix.checked = true;
    if (depotDirect(statutDe(depart), statutDe(arrivee))) {
      choix.form.requestSubmit();
      return;
    }
    // Motif à écrire, ou clôture à confirmer : le contrôle explicite prend la suite.
    const volet = carte.querySelector("details");
    if (volet) volet.open = true;
    const suite = statutDe(arrivee) === "BLOQUEE" ? "textarea" : "[type='submit']";
    choix.form.querySelector<HTMLElement>(suite)?.focus();
  };

  return (
    <>
      {actif ? (
        <p className={styles.astuce}>
          À la souris, vous pouvez aussi faire glisser une carte vers une autre colonne.
        </p>
      ) : null}
      <div
        ref={zone}
        className={className}
        data-glisser={actif || undefined}
        {...(actif
          ? {
              onPointerDown: preparer,
              onDragStart: commencer,
              onDragOver: survoler,
              onDrop: deposer,
              onDragEnd: terminer,
            }
          : {})}
      >
        {children}
      </div>
    </>
  );
}
