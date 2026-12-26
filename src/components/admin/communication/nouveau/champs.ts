// Lecture d’un champ de l’état : valeur saisie et message d’erreur du moteur.
import type { Erreurs } from "@/server/types";

import { neutraliser } from "../../format";

export const erreurDe = (erreurs: Erreurs | undefined, champ: string): string | undefined =>
  erreurs?.[champ]?.map(neutraliser).join(" ") || undefined;
