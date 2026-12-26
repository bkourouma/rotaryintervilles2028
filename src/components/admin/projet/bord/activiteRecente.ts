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

/** Lignes lues par lot avant fusion. */
const LIGNES_PAR_LOT = 40;
/** Borne de lecture : au-delà, on montre ce qu’on a trouvé. */
const LOTS_MAX = 25;

function lireLot(profil: Profil, apresId?: string) {
  return db.historiqueActivite.findMany({
    where: { activite: { commission: { in: commissionsVisibles(profil) } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: LIGNES_PAR_LOT,
    ...(apresId && { cursor: { id: apresId }, skip: 1 }),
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
}

type Ligne = Awaited<ReturnType<typeof lireLot>>[number];

/**
 * Derniers changements des activités que ce compte voit, du plus récent au plus ancien. Les
 * changements d’un même auteur sur le même champ d’une activité n’en font qu’un, le dernier ;
 * leur nombre porte sur les lignes lues. On lit par lots jusqu’à `limite` entrées distinctes.
 */
export async function lireActiviteRecente(profil: Profil, limite = 5): Promise<EntreeRecente[]> {
  const groupes = new Map<string, { derniere: Ligne; nombre: number }>();
  let apresId: string | undefined;
  for (let lot = 0; lot < LOTS_MAX && groupes.size < limite; lot += 1) {
    const lignes = await lireLot(profil, apresId);
    for (const ligne of lignes) {
      const cle = JSON.stringify([ligne.auteurId, ligne.activite.id, ligne.champ]);
      const groupe = groupes.get(cle);
      if (groupe) groupe.nombre += 1;
      else groupes.set(cle, { derniere: ligne, nombre: 1 });
    }
    if (lignes.length < LIGNES_PAR_LOT) break;
    apresId = lignes[lignes.length - 1].id;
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
