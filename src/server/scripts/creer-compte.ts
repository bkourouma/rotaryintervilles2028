// Création d'un compte du comité depuis le serveur :
//   npm run comite:creer-compte -- <email> "<nom>" [administrateur|membre]
// Le mot de passe est lu sur l'entrée standard, jamais en argument.
import "dotenv/config";
import { parseArgs } from "node:util";

import { creerCompte, MESSAGES_COMPTE } from "@/server/comptes";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { lireMotDePasse, SaisieError } from "@/server/scripts/saisie";
import { erreursZod } from "@/server/types";
import { identiteCompteSchema, nouveauMotDePasseSchema } from "@/server/validation/comptes";
import { LIBELLES_ROLE_COMITE } from "@/server/validation/constantes";

const ACTEUR = "script:creer-compte";
const USAGE = `Usage : npm run comite:creer-compte -- <email> "<nom>" [administrateur|membre]
Le mot de passe est demandé au terminal, ou lu dans un tube. Il ne se passe jamais en argument.`;

/** Erreur affichable telle quelle. */
class UsageError extends Error {}

function lireArguments() {
  let lus: string[];
  try {
    // Pas d'option `--role` : sous PowerShell, npm l'intercepterait.
    lus = parseArgs({ allowPositionals: true }).positionals;
  } catch {
    // Sans reprendre l'argument fautif : ce pourrait être un mot de passe.
    throw new UsageError(USAGE);
  }
  if (lus.length < 2 || lus.length > 3) throw new UsageError(USAGE);
  const [email, nom, role] = lus;
  const identite = identiteCompteSchema.safeParse({ email, nom, role: role?.toUpperCase() });
  if (!identite.success) {
    const lignes = Object.entries(erreursZod(identite.error)).map(
      ([champ, messages]) => `${champ} : ${messages.join(" ")}`,
    );
    throw new UsageError([...lignes, USAGE].join("\n"));
  }
  return identite.data;
}

async function principal(): Promise<void> {
  const identite = lireArguments();
  // Sans elle, le client ouvrirait `./dev.db` : le compte irait dans la mauvaise base.
  if (!process.env.DATABASE_URL) throw new UsageError("DATABASE_URL n'est pas renseignée.");

  // Vérifié avant la saisie : inutile de demander un mot de passe pour rien.
  const { email } = identite;
  if (await db.compteComite.findUnique({ where: { email }, select: { id: true } })) {
    throw new ErreurMetier(MESSAGES_COMPTE.EMAIL_UTILISE);
  }

  const motDePasse = nouveauMotDePasseSchema.safeParse(
    await lireMotDePasse(process.stdin, process.stderr),
  );
  if (!motDePasse.success) {
    throw new UsageError(motDePasse.error.issues.map(({ message }) => message).join("\n"));
  }

  const { role } = await creerCompte({ ...identite, motDePasse: motDePasse.data }, ACTEUR);
  console.log(`Compte créé : ${email}, rôle ${LIBELLES_ROLE_COMITE[role]}.`);
}

function expliquer(erreur: unknown): string {
  if (
    erreur instanceof UsageError ||
    erreur instanceof SaisieError ||
    erreur instanceof ErreurMetier
  ) {
    return erreur.message;
  }
  const code =
    typeof erreur === "object" && erreur !== null && "code" in erreur ? String(erreur.code) : "";
  if (code === "P2021") {
    return "La base n'est pas à jour. Appliquez les migrations : npx prisma migrate deploy";
  }
  // Ni message ni pile : une erreur Prisma peut reprendre les données saisies.
  return `Erreur inattendue : ${erreur instanceof Error ? erreur.name : typeof erreur} ${code}`;
}

try {
  await principal();
} catch (erreur) {
  console.error(expliquer(erreur).trimEnd());
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
