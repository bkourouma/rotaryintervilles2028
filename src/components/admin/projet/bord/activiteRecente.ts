// Lecture seule de l’historique, faute de lecture dans le moteur (manque signalé).
// Côté serveur uniquement : jamais dans un fichier « use server ».
import { db } from "@/server/db";
import { commissionsVisibles } from "@/server/projet/droits";
import type { Profil } from "@/server/projet/profil";

import { phraseHistorique } from "./affichage";

export interface EntreeRecente {
  id: string;
  activiteId: string;
  phrase: string;
  le: Date;
}

/** Lignes lues avant fusion ; un compte de changements ne dépasse pas cette fenêtre. */
const LIGNES_LUES = 40;

/**
 * Derniers changements des activités que ce compte voit, du plus récent au plus ancien. Les
 * changements d’un même auteur sur le même champ d’une activité n’en font qu’un, le dernier.
 */
export async function lireActiviteRecente(profil: Profil, limite = 5): Promise<EntreeRecente[]> {
  const lignes = await db.historiqueActivite.findMany({
    where: { activite: { commission: { in: commissionsVisibles(profil) } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: LIGNES_LUES,
    select: {
      id: true,
      champ: true,
      apres: true,
      createdAt: true,
      auteurId: true,
      auteur: { select: { nom: true } },
      activite: { select: { id: true, titre: true } },
    },
  });
  const groupes = new Map<string, { derniere: (typeof lignes)[number]; nombre: number }>();
  for (const ligne of lignes) {
    const cle = JSON.stringify([ligne.auteurId, ligne.activite.id, ligne.champ]);
    const groupe = groupes.get(cle);
    if (groupe) groupe.nombre += 1;
    else groupes.set(cle, { derniere: ligne, nombre: 1 });
  }
  return [...groupes.values()].slice(0, limite).map(({ derniere, nombre }) => {
    const { id, champ, apres, createdAt, auteur, activite } = derniere;
    const phrase = phraseHistorique(auteur.nom, champ, apres, activite.titre);
    return {
      id,
      activiteId: activite.id,
      phrase: nombre > 1 ? `${phrase} (${nombre}\u00A0changements)` : phrase,
      le: createdAt,
    };
  });
}
