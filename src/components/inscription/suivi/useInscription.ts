"use client";

import { useCallback, useState } from "react";

import { appelerAction } from "@/components/inscription/commun/appel";
import { memoriserDossier } from "@/components/inscription/commun/memoire";
import { creerVerrou } from "@/components/inscription/paiement/logique";
import { retrouverInscription } from "@/server/actions/inscription";
import type { VueInscription } from "@/server/inscriptions/recherche";
import type { Erreurs } from "@/server/types";

import { montantDe, type Identifiants } from "./logique";

export interface Consultation extends Identifiants {
  vue: VueInscription;
}

function memoriser({ vue, email }: Consultation) {
  memoriserDossier({
    genre: vue.genre,
    reference: vue.reference,
    email,
    montantFcfa: montantDe(vue),
    statut: vue.statut,
    virementRequis: vue.virementRequis === true,
  });
}

/** L’inscription consultée : lecture, actualisation et reports des changements. */
export function useInscription() {
  const [consultation, setConsultation] = useState<Consultation | null>(null);
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [enCours, setEnCours] = useState(false);
  const [verrou] = useState(creerVerrou);

  const consulter = useCallback(
    async ({ reference, email }: Identifiants): Promise<VueInscription | null> => {
      if (!verrou.prendre()) return null;
      setEnCours(true);
      setErreurs({});
      const resultat = await appelerAction(() => retrouverInscription({ reference, email }));
      verrou.rendre();
      setEnCours(false);
      if (!resultat.ok) {
        setErreurs(resultat.erreurs);
        return null;
      }
      const suivante = { reference: resultat.reference, email, vue: resultat };
      memoriser(suivante);
      setConsultation(suivante);
      return resultat;
    },
    [verrou],
  );

  function remplacer(vue: VueInscription) {
    if (!consultation) return;
    const suivante = { ...consultation, vue };
    memoriser(suivante);
    setConsultation(suivante);
  }

  function fermer() {
    setConsultation(null);
    setErreurs({});
  }

  return { consultation, erreurs, setErreurs, enCours, consulter, remplacer, fermer };
}
