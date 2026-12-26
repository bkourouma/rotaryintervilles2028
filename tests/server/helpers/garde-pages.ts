// Analyse statique : une page passe-t-elle par la garde ? Soit elle appelle `exigerCompte()`,
// soit elle appelle une fonction importée dont le corps l'appelle. Commentaires et chaînes ne
// comptent pas : seuls les appels de l'arbre syntaxique sont lus.
import { posix } from "node:path";
import ts from "typescript";

const GARDE = "exigerCompte";

/** Source d'un fichier, chemin relatif à la racine du projet ; `undefined` s'il n'existe pas. */
export type Lire = (chemin: string) => string | undefined;

const analyser = (chemin: string, source: string) =>
  ts.createSourceFile(
    chemin,
    source,
    ts.ScriptTarget.Latest,
    true,
    chemin.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

function appels(noeud: ts.Node): ts.LeftHandSideExpression[] {
  const trouves: ts.LeftHandSideExpression[] = [];
  const visiter = (n: ts.Node) => {
    if (ts.isCallExpression(n)) trouves.push(n.expression);
    ts.forEachChild(n, visiter);
  };
  visiter(noeud);
  return trouves;
}

const appelleDirectement = (noeud: ts.Node) =>
  appels(noeud).some((e) => ts.isIdentifier(e) && e.text === GARDE);

/** Fichier désigné par un import `@/…` ou relatif ; un paquet n'est pas suivi. */
function resoudre(depuis: string, module: string, lire: Lire) {
  let base: string;
  if (module.startsWith("@/")) base = `src/${module.slice(2)}`;
  else if (module.startsWith(".")) base = posix.join(posix.dirname(depuis), module);
  else return undefined;
  for (const suite of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    const chemin = base + suite;
    if (!/\.tsx?$/.test(chemin)) continue;
    const source = lire(chemin);
    if (source !== undefined) return { chemin, source };
  }
  return undefined;
}

const aLeModificateur = (noeud: ts.HasModifiers, genre: ts.SyntaxKind) =>
  ts.getModifiers(noeud)?.some((m) => m.kind === genre) ?? false;

/** La fonction exportée sous ce nom (« default » compris) appelle-t-elle la garde ? */
function fonctionGardee(
  depuis: string,
  module: string,
  nom: string,
  lire: Lire,
  vus = new Set<string>(),
): boolean {
  const cible = resoudre(depuis, module, lire);
  if (!cible || vus.has(`${cible.chemin}#${nom}`)) return false;
  vus.add(`${cible.chemin}#${nom}`);
  const { statements } = analyser(cible.chemin, cible.source);

  const locale = (local: string): boolean =>
    statements.some((s) => {
      if (ts.isFunctionDeclaration(s)) {
        return s.name?.text === local && s.body !== undefined && appelleDirectement(s.body);
      }
      if (ts.isVariableStatement(s)) {
        return s.declarationList.declarations.some(
          (d) =>
            ts.isIdentifier(d.name) &&
            d.name.text === local &&
            d.initializer !== undefined &&
            (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer)) &&
            appelleDirectement(d.initializer.body),
        );
      }
      return false;
    });

  return statements.some((s) => {
    if (ts.isFunctionDeclaration(s) || ts.isVariableStatement(s)) {
      if (!aLeModificateur(s, ts.SyntaxKind.ExportKeyword)) return false;
      if (ts.isVariableStatement(s)) {
        return (
          s.declarationList.declarations.some(
            (d) => ts.isIdentifier(d.name) && d.name.text === nom,
          ) && locale(nom)
        );
      }
      const exporte = aLeModificateur(s, ts.SyntaxKind.DefaultKeyword) ? "default" : s.name?.text;
      return exporte === nom && s.body !== undefined && appelleDirectement(s.body);
    }
    if (ts.isExportAssignment(s)) {
      return nom === "default" && ts.isIdentifier(s.expression) && locale(s.expression.text);
    }
    if (ts.isExportDeclaration(s)) {
      const source =
        s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier)
          ? s.moduleSpecifier.text
          : undefined;
      if (!s.exportClause) {
        return source !== undefined && fonctionGardee(cible.chemin, source, nom, lire, vus);
      }
      if (!ts.isNamedExports(s.exportClause)) return false;
      return s.exportClause.elements.some((e) => {
        if (e.name.text !== nom) return false;
        const origine = (e.propertyName ?? e.name).text;
        return source === undefined
          ? locale(origine)
          : fonctionGardee(cible.chemin, source, origine, lire, vus);
      });
    }
    return false;
  });
}

export function passeParLaGarde(chemin: string, lire: Lire): boolean {
  const source = lire(chemin);
  if (source === undefined) return false;
  const arbre = analyser(chemin, source);
  if (appelleDirectement(arbre)) return true;

  /** Nom local → export d'origine ; `*` pour un import d'espace de noms. */
  const importes = new Map<string, { module: string; nom: string }>();
  for (const s of arbre.statements) {
    if (!ts.isImportDeclaration(s) || !ts.isStringLiteral(s.moduleSpecifier)) continue;
    const specificateur = s.moduleSpecifier.text;
    const clause = s.importClause;
    if (clause?.name) importes.set(clause.name.text, { module: specificateur, nom: "default" });
    const liaisons = clause?.namedBindings;
    if (liaisons && ts.isNamespaceImport(liaisons)) {
      importes.set(liaisons.name.text, { module: specificateur, nom: "*" });
    } else if (liaisons) {
      for (const e of liaisons.elements) {
        importes.set(e.name.text, { module: specificateur, nom: (e.propertyName ?? e.name).text });
      }
    }
  }

  return appels(arbre).some((appel) => {
    if (ts.isIdentifier(appel)) {
      const lu = importes.get(appel.text);
      return lu !== undefined && fonctionGardee(chemin, lu.module, lu.nom, lire);
    }
    if (ts.isPropertyAccessExpression(appel) && ts.isIdentifier(appel.expression)) {
      const lu = importes.get(appel.expression.text);
      return lu?.nom === "*" && fonctionGardee(chemin, lu.module, appel.name.text, lire);
    }
    return false;
  });
}
