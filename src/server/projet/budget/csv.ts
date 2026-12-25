// Lecture d'un CSV à point-virgule (guillemets d'Excel compris). Module pur.

export interface Enregistrement {
  /** Numéro, dans le fichier, de la ligne où l'enregistrement commence. */
  ligne: number;
  cellules: string[];
  /** Un guillemet ouvert n'est jamais refermé. */
  inacheve: boolean;
}

/** BOM, CRLF, CR et LF admis ; les enregistrements entièrement vides sont omis. */
export function lireCsv(contenu: string): Enregistrement[] {
  const texte = contenu.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const enregistrements: Enregistrement[] = [];
  let cellules: string[] = [];
  let cellule = "";
  let entreGuillemets = false;
  let ligne = 1;
  let debut = 1;

  const clore = () => {
    cellules.push(cellule.trim());
    if (cellules.some((c) => c !== "") || entreGuillemets) {
      enregistrements.push({ ligne: debut, cellules, inacheve: entreGuillemets });
    }
    cellules = [];
    cellule = "";
  };

  for (let i = 0; i < texte.length; i += 1) {
    const caractere = texte[i];
    if (caractere === "\n") ligne += 1;
    if (entreGuillemets) {
      if (caractere !== '"') cellule += caractere;
      else if (texte[i + 1] === '"') cellule += texte[(i += 1)];
      else entreGuillemets = false;
    } else if (caractere === '"' && cellule.trim() === "") {
      entreGuillemets = true;
      cellule = "";
    } else if (caractere === ";") {
      cellules.push(cellule.trim());
      cellule = "";
    } else if (caractere === "\n") {
      clore();
      debut = ligne;
    } else {
      cellule += caractere;
    }
  }
  clore();
  return enregistrements;
}
