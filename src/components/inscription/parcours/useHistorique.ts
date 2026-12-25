"use client";

import { useEffect, useEffectEvent, useRef } from "react";

import type { Etape } from "./etat";
import { avecEntree, lireEntree, type Entree } from "./navigation";

/**
 * Une entrée d’historique par étape, à adresse constante : le bouton « retour » du téléphone
 * recule d’une étape. `surRetour` reçoit l’entrée atteinte et rend l’étape réellement montrée.
 */
export function useHistorique(
  etapeDepart: Etape,
  surRetour: (entree: Entree | null) => Etape,
) {
  const courante = useRef<Entree>({ etape: etapeDepart, rang: 0 });
  const socle = useRef<unknown>(null);

  function ecrire(mode: "pushState" | "replaceState", entree: Entree) {
    window.history[mode](avecEntree(socle.current, window.history.state, entree), "");
    courante.current = entree;
  }

  const demarrer = useEffectEvent(() => {
    socle.current = window.history.state;
    const trouvee = lireEntree(window.history.state);
    ecrire("replaceState", {
      rang: trouvee?.rang ?? 0,
      etape: etapeDepart,
      ...(trouvee?.etape === etapeDepart ? { depuis: trouvee.depuis } : {}),
    });
  });

  const reculer = useEffectEvent(() => {
    // Sans entrée lisible (lien d’évitement, état réécrit par Next), on reste sur place.
    const entree = lireEntree(window.history.state);
    const etape = surRetour(entree);
    ecrire("replaceState", {
      rang: entree?.rang ?? courante.current.rang,
      etape,
      ...(entree?.etape === etape ? { depuis: entree.depuis } : {}),
    });
  });

  useEffect(() => {
    const chemin = window.location.pathname;
    // Chaque étape se place elle-même : sinon le navigateur rétablit l’ancien défilement
    // de l’entrée atteinte, et le titre (ou la référence) reste hors de l’écran.
    const defilement = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    demarrer();
    const ecouter = () => {
      // En quittant la page, l’entrée atteinte n’est pas la nôtre.
      if (window.location.pathname === chemin) reculer();
    };
    window.addEventListener("popstate", ecouter);
    return () => {
      window.removeEventListener("popstate", ecouter);
      window.history.scrollRestoration = defilement;
    };
  }, []);

  return {
    aller(etape: Etape) {
      // Une action serveur peut avoir réécrit l’entrée quittée : on la marque à nouveau.
      ecrire("replaceState", courante.current);
      const { etape: depuis, rang } = courante.current;
      ecrire("pushState", { etape, rang: rang + 1, depuis });
    },
    remplacer(etape: Etape) {
      ecrire("replaceState", { etape, rang: courante.current.rang });
    },
    /** Recule d’une entrée si c’est bien cette étape ; sinon rend faux. */
    revenir(etape: Etape): boolean {
      if (courante.current.depuis !== etape) return false;
      window.history.back();
      return true;
    },
    /** Dossier créé : revient à la première entrée, pour que « retour » quitte le parcours. */
    replier() {
      const { rang } = courante.current;
      ecrire("replaceState", { etape: 6, rang });
      if (rang > 0) window.history.go(-rang);
    },
  };
}
