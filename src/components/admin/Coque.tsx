import Link from "next/link";
import type { ReactNode } from "react";

import { ID_CONTENU, LienEvitement } from "@/components/site/LienEvitement";
import { Capsule } from "@/components/ui/Capsule";
import { formes } from "@/components/ui/Rivage.formes";
import type { CompteConnecte } from "@/server/auth/garde";
import { LIBELLES_ROLE_COMITE } from "@/server/validation/constantes";

import { AnnonceAttente, Attente } from "./Attente";
import { seDeconnecter } from "./soumissionsSession";
import styles from "./Coque.module.css";
import { LienNavigation } from "./LienNavigation";
import { MenuPlus } from "./MenuPlus";
import {
  type CleCompteur,
  type GroupeMenu,
  type LienComite,
  MON_COMPTE,
  navigationPour,
  type NombresMenu,
} from "./navigation";
import { Pictogramme } from "./Pictogramme";
import { ACCUEIL_COMITE } from "./url";

interface PropsCoque {
  compte: Pick<CompteConnecte, "nom" | "role">;
  /** Nombres des pastilles (voir `lireNombres`). */
  nombres: NombresMenu;
  children: ReactNode;
}

/** Suite lue après le nombre, au singulier et au pluriel. */
const SUITES: Record<CleCompteur, readonly [string, string]> = {
  aVerifier: ["à vérifier", "à vérifier"],
  nonLues: ["notification non lue", "notifications non lues"],
  aApprouver: ["dépense à approuver", "dépenses à approuver"],
};

/** Suite de l’onglet « Plus », qui additionne des pastilles de natures différentes. */
const SUITE_PLUS = ["à traiter", "à traiter"] as const;

function Compteur({ nombre, suite }: { nombre: number; suite: readonly [string, string] }) {
  return (
    <span className={styles.compteur}>
      {nombre > 99 ? "99+" : nombre}
      <span className="lecteur-seul"> {suite[nombre > 1 ? 1 : 0]}</span>
    </span>
  );
}

interface PropsGroupes {
  groupes: GroupeMenu[];
  /** Préfixe des identifiants : le menu est écrit deux fois dans la page. */
  prefixe: string;
  pastille?: (lien: LienComite) => ReactNode;
}

function Groupes({ groupes, prefixe, pastille }: PropsGroupes) {
  return groupes.map(({ cle, titre, liens }) => {
    const id = `${prefixe}-${cle}`;
    return (
      <div key={cle} className={styles.groupe}>
        {titre ? (
          <p id={id} className={styles.titreGroupe}>
            {titre}
          </p>
        ) : null}
        <ul role="list" aria-labelledby={titre ? id : undefined} className={styles.liens}>
          {liens.map((lien) => (
            <li key={lien.href}>
              <LienNavigation
                href={lien.href}
                couvertes={lien.couvertes}
                className={styles.lien}
              >
                {lien.libelle}
                {pastille?.(lien)}
              </LienNavigation>
            </li>
          ))}
        </ul>
      </div>
    );
  });
}

function Deconnexion() {
  return (
    <form action={seDeconnecter}>
      <Capsule type="submit" couleur="eau" taille="s" className={styles.sortie}>
        Se déconnecter
      </Capsule>
    </form>
  );
}

/** Coque de l’espace : barre latérale dès 64rem, bandeau et barre basse en dessous. */
export function Coque({ compte, nombres, children }: PropsCoque) {
  const { principaux, secondaires, groupes, groupesPlus } = navigationPour(compte.role);
  const role = LIBELLES_ROLE_COMITE[compte.role];
  const compteur = (lien: LienComite) => {
    const nombre = lien.compteur ? nombres[lien.compteur] : null;
    return lien.compteur && nombre ? <Compteur suite={SUITES[lien.compteur]} nombre={nombre} /> : null;
  };

  // Les entrées rangées dans « Plus » : sans ce total, leurs pastilles restent cachées.
  const nombrePlus = secondaires.reduce(
    (total, lien) => total + (lien.compteur ? (nombres[lien.compteur] ?? 0) : 0),
    0,
  );

  return (
    <div className={styles.coque}>
      <LienEvitement />
      <AnnonceAttente />

      <header className={styles.bandeau}>
        <Link href={ACCUEIL_COMITE} className={styles.marque}>
          Espace du comité
          <Attente />
        </Link>
        <p className={styles.identite}>
          <span className={styles.nom}>{compte.nom}</span>
          <span>{role}</span>
        </p>
        <svg
          className={styles.riveBasse}
          viewBox={formes.menu.cadre.join(" ")}
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path d={formes.menu.plein} />
        </svg>
      </header>

      <div className={styles.lateral}>
        <div className={styles.defilant}>
          <Link href={ACCUEIL_COMITE} className={styles.marque}>
            Espace du comité
            <span className={styles.edition}>Intervilles, Daloa 2028</span>
            <Attente />
          </Link>
          <nav aria-label="Espace du comité" className={styles.menu}>
            <Groupes groupes={groupes} prefixe="menu" pastille={compteur} />
          </nav>
          <div className={styles.compte}>
            <p className={styles.identite}>
              <span className={styles.nom}>{compte.nom}</span>
              <span>{role}</span>
            </p>
            <LienNavigation href={MON_COMPTE} className={styles.lien}>
              Mon compte
            </LienNavigation>
            <Deconnexion />
          </div>
        </div>
        <svg
          className={styles.riveLaterale}
          viewBox="0 0 20 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M-1 0H9C19 7 20 17 12 27C4 37 5 46 13 55C20 64 18 74 9 82C4 87 5 95 10 100H-1Z" />
        </svg>
      </div>

      <main id={ID_CONTENU} tabIndex={-1} className={styles.contenu}>
        {children}
      </main>

      <nav aria-label="Espace du comité" className={styles.barre}>
        <ul role="list">
          {principaux.map((lien) => (
            <li key={lien.href}>
              <LienNavigation
                href={lien.href}
                couvertes={lien.couvertes}
                className={styles.onglet}
              >
                <span className={styles.repere}>
                  {lien.pictogramme ? <Pictogramme nom={lien.pictogramme} /> : null}
                  {compteur(lien)}
                </span>
                {lien.libelle}
              </LienNavigation>
            </li>
          ))}
          <li>
            <MenuPlus
              liens={[...secondaires, { href: MON_COMPTE }]}
              className={styles.plus}
              onglet={
                <>
                  <span className={styles.repere}>
                    <Pictogramme nom="plus" />
                    {nombrePlus ? <Compteur suite={SUITE_PLUS} nombre={nombrePlus} /> : null}
                  </span>
                  Plus
                </>
              }
            >
              <nav aria-label="Autres rubriques" className={styles.menu}>
                <Groupes groupes={groupesPlus} prefixe="plus" pastille={compteur} />
              </nav>
              <div className={styles.pied}>
                <LienNavigation href={MON_COMPTE} className={styles.lien}>
                  Mon compte
                </LienNavigation>
                <Deconnexion />
              </div>
            </MenuPlus>
          </li>
        </ul>
      </nav>
    </div>
  );
}
