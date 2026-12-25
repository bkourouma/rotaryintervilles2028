import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

// Environ 32 Mio par calcul (128 × N × r). Les paramètres sont inscrits dans
// l'empreinte : les relever n'invalide pas les mots de passe déjà enregistrés.
const PARAMETRES = { N: 2 ** 15, r: 8, p: 3 };
const MEMOIRE_MAX = 64 * 1024 * 1024;
const TAILLE = 32;
const FORMAT = /^scrypt\$(\d+)\$(\d+)\$(\d+)\$([\w-]{43})$/;

export interface MotDePasseHache {
  empreinteMotDePasse: string;
  sel: string;
}

function deriver(motDePasse: string, sel: string, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resoudre, rejeter) => {
    // NFC : un « é » composé ou décomposé selon le clavier reste le même caractère.
    scrypt(
      motDePasse.normalize("NFC"),
      Buffer.from(sel, "base64url"),
      TAILLE,
      { ...options, maxmem: MEMOIRE_MAX },
      (erreur, cle) => (erreur ? rejeter(erreur) : resoudre(cle)),
    );
  });
}

function composer(cle: Buffer): string {
  const { N, r, p } = PARAMETRES;
  return `scrypt$${N}$${r}$${p}$${cle.toString("base64url")}`;
}

/** Empreinte et sel neufs, à enregistrer tels quels dans le compte. */
export async function hacherMotDePasse(motDePasse: string): Promise<MotDePasseHache> {
  const sel = randomBytes(16).toString("base64url");
  return { empreinteMotDePasse: composer(await deriver(motDePasse, sel, PARAMETRES)), sel };
}

// Tirée au démarrage : elle ne correspond à aucun mot de passe.
const FACTICE: MotDePasseHache = {
  empreinteMotDePasse: composer(randomBytes(TAILLE)),
  sel: randomBytes(16).toString("base64url"),
};

/**
 * Compare à temps constant. Sans compte (`null`), le même calcul est fait en
 * pure perte : la durée de la réponse ne révèle pas l'existence d'un compte.
 */
export async function verifierMotDePasse(
  saisie: string,
  compte: MotDePasseHache | null,
): Promise<boolean> {
  const { empreinteMotDePasse, sel } = compte ?? FACTICE;
  const parties = FORMAT.exec(empreinteMotDePasse);
  if (!parties) throw new Error("Empreinte de mot de passe illisible.");
  const [N, r, p] = parties.slice(1, 4).map(Number);
  const obtenue = await deriver(saisie, sel, { N, r, p });
  const identique = timingSafeEqual(obtenue, Buffer.from(parties[4], "base64url"));
  return identique && compte !== null;
}
