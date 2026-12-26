import type { Metadata } from "next";
import Link from "next/link";

import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { estAdministrateur, exigerCompte, exigerResultat } from "@/components/admin/garde";
import { CHEMIN_ARRETES, lienArrete } from "@/components/admin/finances/arretes/chemins";
import { auteurArrete, titreArrete } from "@/components/admin/finances/arretes/logique";
import budget from "@/components/admin/finances/budget/Budget.module.css";
import { SousNavigationRapports } from "@/components/admin/finances/rapports/SousNavigation";
import { Capsule } from "@/components/ui/Capsule";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { listerArretes } from "@/server/budget/actions/arretes";

import { arreter } from "./actions";

const TITRE = "Arrêtés des comptes";

export const metadata: Metadata = { title: TITRE };

export default async function PageArretes() {
  const moi = await exigerCompte();
  const { arretes } = exigerResultat(await listerArretes());
  const administrateur = estAdministrateur(moi);

  return (
    <>
      <EnTetePage
        titre={TITRE}
        description="Une copie du compte rendu financier à une date, qui ne change plus ensuite."
      />
      <SousNavigationRapports courant="arretes" />
      <div className={budget.page}>
        {administrateur ? (
          <section aria-labelledby="titre-arreter" className={budget.section}>
            <Titre niveau={2} taille="s" id="titre-arreter">
              Arrêter les comptes
            </Titre>
            <div className={budget.commandes}>
              <ConfirmationAction
                ancre="arreter-les-comptes"
                libelle="Arrêter les comptes"
                precision="à une date"
                action={arreter}
                retour={CHEMIN_ARRETES}
                saisies={[
                  { nom: "date", label: "Date de l’arrêté", type: "date", required: true,
                    aide: "Aujourd’hui ou un jour passé. Les opérations jusqu’à ce jour inclus sont prises." },
                  { nom: "note", label: "Note (facultative)", lignes: 3, maxLength: 1000,
                    aide: "Lue par tout le comité\u00A0: n’y écrivez pas de nom d’entreprise sponsor." },
                ]}
                envoyer="Confirmer l’arrêté"
                enCours="Arrêté en cours"
              >
                <p>
                  Un arrêté ne se modifie pas et ne se supprime pas. Vérifiez la date avant de
                  confirmer. Les saisies restent possibles ensuite, sans changer l’arrêté.
                </p>
              </ConfirmationAction>
            </div>
          </section>
        ) : null}

        {arretes.length === 0 ? (
          <EtatVide
            titre="Aucun arrêté pour l’instant"
            actions={
              <Capsule href="/admin/finances/rapports" couleur="lilas" taille="s">
                Voir le compte rendu
              </Capsule>
            }
          >
            {administrateur
              ? "Vérifiez le compte rendu, puis arrêtez les comptes à la date voulue."
              : "Seul un administrateur arrête les comptes. Les arrêtés apparaîtront ici."}
          </EtatVide>
        ) : (
          <section aria-labelledby="titre-liste" className={budget.section}>
            <Titre niveau={2} taille="s" id="titre-liste">
              Arrêtés enregistrés
            </Titre>
            <ul role="list" className={budget.liste}>
              {arretes.map((arrete) => (
                <li key={arrete.id} className={budget.fiche}>
                  <Titre niveau={3} taille="s">
                    <Link href={lienArrete(arrete.id)} className={budget.lien}>
                      {titreArrete(arrete)}
                    </Link>
                  </Titre>
                  <Texte>{auteurArrete(arrete)}</Texte>
                  {arrete.note ? <p className={budget.note}>{arrete.note}</p> : null}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
