import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { resumeIndicateurs } from "@/components/admin/projet/bord/affichage";
import { Avancement } from "@/components/admin/projet/bord/Avancement";
import styles from "@/components/admin/projet/bord/bord.module.css";
import {
  texteCommissionVide,
  texteResponsables,
} from "@/components/admin/projet/commissions/affichage";
import { Habilitations } from "@/components/admin/projet/commissions/Habilitations";
import { BandeauProjet } from "@/components/admin/projet/socle/BandeauProjet";
import { profilDeLaPage } from "@/components/admin/projet/socle/droits";
import { accorder } from "@/components/admin/projet/socle/formats";
import { CONNEXION_EXPIREE } from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import { lireCommissions, listerComptesProjet } from "@/server/projet/actions/appartenances";
import { lireTableauDeBord } from "@/server/projet/actions/lectures";
import { peutGererAppartenances, peutGererTresorerie } from "@/server/projet/droits";

export const metadata: Metadata = { title: "Commissions" };

const CHEMIN = "/admin/projet/commissions";

export default async function PageCommissions() {
  await exigerCompte();
  const profil = await profilDeLaPage();
  if (!profil) redirect(CONNEXION_EXPIREE);
  const gestion = peutGererAppartenances(profil) && peutGererTresorerie(profil);

  const [lues, tableau, comptes] = await Promise.all([
    lireCommissions(),
    lireTableauDeBord(),
    gestion ? listerComptesProjet() : null,
  ]);
  const { commissions } = exigerResultat(lues);
  const { poles } = exigerResultat(tableau);
  const miennes = new Set(profil.appartenances.map((a) => a.commission));

  return (
    <>
      <EnTetePage
        titre="Commissions"
        description={`${accorder(commissions.length, "commission")} en ${accorder(poles.length, "pôle")}.`}
      >
        {gestion ? (
          <Capsule href="#habilitations" couleur="lilas" taille="s">
            Trésorerie
          </Capsule>
        ) : null}
      </EnTetePage>
      <BandeauProjet />

      <div className={styles.page}>
        {poles.map((pole) => (
          <section key={pole.pole} aria-labelledby={`pole-${pole.pole}`} className={styles.section}>
            <Titre niveau={2} taille="m" id={`pole-${pole.pole}`}>
              {pole.nom}
            </Titre>
            <ul className={`${styles.liste} ${styles.fiches}`}>
              {pole.commissions.map((c) => {
                const membres = commissions.find((v) => v.id === c.commission)?.membres ?? null;
                const vide = texteCommissionVide(membres, c.total);
                return (
                  <li key={c.commission} className={styles.fiche}>
                    <Titre niveau={3} taille="s">
                      <Link
                        href={`${CHEMIN}/${c.commission}`}
                        prefetch={false}
                        className={styles.lien}
                      >
                        {c.nom}
                      </Link>
                    </Titre>
                    {miennes.has(c.commission) ? (
                      <p>
                        <strong>Votre commission</strong>
                      </p>
                    ) : null}
                    {vide ? (
                      <p>{vide}</p>
                    ) : (
                      <>
                        <p>{texteResponsables(membres)}</p>
                        {membres ? <p>{accorder(membres.length, "membre")}</p> : null}
                        <Avancement valeur={c.avancement} libelle={`de la commission ${c.nom}`} />
                        <p>{resumeIndicateurs(c)}</p>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {comptes ? (
          <Habilitations comptes={exigerResultat(comptes).comptes} retour={CHEMIN} />
        ) : null}
      </div>
    </>
  );
}
