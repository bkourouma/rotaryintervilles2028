// Lecture des filtres mémorisés, pour les pages et les routes.
import { cookies } from "next/headers";

import { COOKIE_FILTRES_ENTREPRISES, relireFiltres } from "./memoire";

export async function filtresMemorises(acteur: string) {
  return relireFiltres(acteur, (await cookies()).get(COOKIE_FILTRES_ENTREPRISES)?.value);
}
