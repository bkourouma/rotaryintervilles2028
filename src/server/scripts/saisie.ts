// Lecture d'un mot de passe sur l'entrée standard, sans jamais l'afficher.
import { createInterface } from "node:readline/promises";
import type { Readable, Writable } from "node:stream";
import { Writable as FluxSortant } from "node:stream";

export class SaisieError extends Error {}

type Entree = Readable & { isTTY?: boolean };

/** Saisie au clavier, en double : le terminal n'affiche rien de ce qui est tapé. */
async function demander(entree: Entree, sortie: Writable): Promise<string> {
  const muet = new FluxSortant({ write: (_morceau, _encodage, fini) => fini() });
  const lecteur = createInterface({
    input: entree,
    output: muet,
    // Mode brut : le terminal n'affiche pas les touches, et `muet` avale l'écho.
    terminal: true,
    historySize: 0,
  });
  const interruption = new AbortController();
  // Ctrl+C et Ctrl+D ferment le lecteur sans répondre à la question en cours.
  lecteur.on("close", () => interruption.abort());

  const question = async (invite: string) => {
    sortie.write(invite);
    try {
      return await lecteur.question("", { signal: interruption.signal });
    } catch {
      throw new SaisieError("Saisie interrompue : aucun compte n'a été créé.");
    } finally {
      sortie.write("\n");
    }
  };

  try {
    const premier = await question("Mot de passe (12 caractères au moins, rien ne s'affiche) : ");
    const second = await question("Confirmez le mot de passe : ");
    if (premier !== second) {
      throw new SaisieError("Les deux saisies diffèrent : aucun compte n'a été créé.");
    }
    return premier;
  } finally {
    lecteur.close();
  }
}

/** Lit tout le tube ; seul le saut de ligne final est retiré. */
async function lireTube(entree: Entree): Promise<string> {
  const morceaux: Buffer[] = [];
  for await (const morceau of entree) morceaux.push(Buffer.from(morceau));
  // La marque d'ordre des octets est ajoutée par certains tubes PowerShell.
  const texte = Buffer.concat(morceaux)
    .toString("utf8")
    .replace(/^\uFEFF/, "")
    .replace(/\r?\n$/, "");
  if (/[\r\n]/.test(texte)) {
    throw new SaisieError("L'entrée standard doit contenir une seule ligne : le mot de passe.");
  }
  return texte;
}

export function lireMotDePasse(entree: Entree, sortie: Writable): Promise<string> {
  if (entree.isTTY) return demander(entree, sortie);
  sortie.write(
    "Mot de passe lu sur l'entrée standard (aucun terminal détecté). " +
      "Ne le tapez pas au clavier ici : il s'afficherait.\n",
  );
  return lireTube(entree);
}
