import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { FormulaireConnexion } from "@/components/admin/comptes/FormulaireConnexion";
import { ACCUEIL_COMITE, lireTexte, type ParametresUrl } from "@/components/admin/url";
import { Singe } from "@/components/site/Illustrations";
import { formes } from "@/components/ui/Rivage.formes";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { compteConnecte } from "@/server/auth/garde";

import styles from "./page.module.css";

export const metadata: Metadata = { title: "Connexion" };

async function dejaConnecte(): Promise<boolean> {
  try {
    return (await compteConnecte()) !== null;
  } catch (erreur) {
    // Base indisponible : le formulaire reste affiché, et la connexion le dira.
    console.error(
      `Session du comité illisible : ${erreur instanceof Error ? erreur.name : typeof erreur}`,
    );
    return false;
  }
}

export default async function PageConnexion({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  const parametres = await searchParams;
  if (await dejaConnecte()) redirect(ACCUEIL_COMITE);

  return (
    <main className={styles.page}>
      <header className={styles.enseigne}>
        <Titre niveau={1}>Espace du comité</Titre>
        <Texte>
          45<sup>e</sup> Réunion Intervilles, Daloa 2028
        </Texte>
        <Singe className={styles.singe} />
        <svg
          className={styles.riveBasse}
          viewBox={formes.menu.cadre.join(" ")}
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path d={formes.menu.plein} />
        </svg>
        <svg
          className={styles.riveLaterale}
          viewBox="0 0 20 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M-1 0H9C19 7 20 17 12 27C4 37 5 46 13 55C20 64 18 74 9 82C4 87 5 95 10 100H-1Z" />
        </svg>
      </header>

      <div className={styles.saisie}>
        <FormulaireConnexion expiree={lireTexte(parametres, "motif") === "expiree"} />
        <Texte>Mot de passe oublié ? Demandez à un administrateur du comité.</Texte>
        <Link href="/" className={styles.retour}>
          Retour au site public
        </Link>
      </div>
    </main>
  );
}
