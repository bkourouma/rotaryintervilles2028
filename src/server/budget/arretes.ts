// Arrêté des comptes : copie du compte rendu à une date. Jamais modifié ni supprimé (un
// déclencheur SQL refuse aussi toute modification). Le détail du sponsoring y est conservé,
// et retiré à CHAQUE lecture selon le compte du moment.
import { createHash } from "node:crypto";
import type { z } from "zod";

import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { aujourdhui } from "@/server/projet/dates";
import { exiger } from "@/server/projet/droits";

import { composerCompteRendu, masquerDetail, type CompteRendu } from "./calcul/compte-rendu";
import { chargerDonnees } from "./calcul/donnees";
import {
  peutArreterComptes,
  peutVoirDetailSponsoring,
  peutVoirRapports,
  type ProfilSponsoring,
} from "./droits";
import { relireProfil } from "./recettes";
import type { arretSchema } from "./validation";

export const ARRETE_INTROUVABLE = "Arrêté introuvable.";
export const ARRETE_FUTUR = "La date d’un arrêté ne peut pas être dans le futur.";

export interface ResumeArrete {
  id: string;
  /** Dernier jour pris en compte. */
  date: string;
  /** Moment de l'arrêté. */
  le: Date;
  note: string | null;
  creePar: { id: string; nom: string };
  empreinte: string;
}

export interface Arrete extends ResumeArrete {
  compteRendu: CompteRendu;
  /** Faux si le contenu enregistré ne correspond plus à son empreinte. */
  integre: boolean;
}

const CHAMPS_RESUME = {
  id: true,
  date: true,
  createdAt: true,
  note: true,
  empreinte: true,
  creePar: { select: { id: true, nom: true } },
} as const;

const empreinteDe = (contenu: string) => createHash("sha256").update(contenu).digest("hex");

export async function arreter(
  profil: ProfilSponsoring,
  { date, note }: z.output<typeof arretSchema>,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const acteur = await relireProfil(tx, profil);
    exiger(peutArreterComptes(acteur));
    if (date > aujourdhui()) throw new ErreurMetier(ARRETE_FUTUR, "date");
    const contenu = JSON.stringify(composerCompteRendu(await chargerDonnees(tx), date));
    const { id } = await tx.arreteComptes.create({
      data: { date, note, contenu, empreinte: empreinteDe(contenu), creeParId: acteur.id },
      select: { id: true },
    });
    await journaliser({ acteur: acteur.id, action: "ARRETE_COMPTES", cible: id }, tx);
    return { id };
  });
}

export async function lister(profil: ProfilSponsoring): Promise<{ arretes: ResumeArrete[] }> {
  exiger(peutVoirRapports(profil));
  const arretes = await db.arreteComptes.findMany({
    select: CHAMPS_RESUME,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });
  return { arretes: arretes.map(({ createdAt, ...a }) => ({ ...a, le: createdAt })) };
}

export async function lire(profil: ProfilSponsoring, arreteId: string): Promise<Arrete> {
  exiger(peutVoirRapports(profil));
  const arrete = await db.arreteComptes.findUnique({
    where: { id: arreteId },
    select: { ...CHAMPS_RESUME, contenu: true },
  });
  if (!arrete) throw new ErreurMetier(ARRETE_INTROUVABLE, "arreteId");
  const { createdAt, contenu, ...champs } = arrete;
  return {
    ...champs,
    le: createdAt,
    compteRendu: masquerDetail(
      JSON.parse(contenu) as CompteRendu,
      peutVoirDetailSponsoring(profil),
    ),
    integre: empreinteDe(contenu) === arrete.empreinte,
  };
}
