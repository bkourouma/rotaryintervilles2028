// Lecture seule, côté serveur : le moteur n’a aucune lecture des activités par jalon
// (manque signalé). Limitée aux commissions que le compte voit, comme les autres lectures.
import { db } from "@/server/db";
import { commissionsVisibles, type Profil } from "@/server/projet/droits";

export function lireActivitesDesJalons(profil: Profil) {
  return db.activite.findMany({
    where: { jalonId: { not: null }, commission: { in: commissionsVisibles(profil) } },
    select: { id: true, titre: true, statut: true, jalonId: true },
    orderBy: [{ titre: "asc" }, { id: "asc" }],
  });
}
