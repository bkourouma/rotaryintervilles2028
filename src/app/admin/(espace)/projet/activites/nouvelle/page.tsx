import type { Metadata } from "next";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { commissionsCreables } from "@/components/admin/projet/fiche/acces";
import { ChoixCommission } from "@/components/admin/projet/fiche/ChoixCommission";
import styles from "@/components/admin/projet/fiche/Fiche.module.css";
import { FormulaireActivite } from "@/components/admin/projet/fiche/FormulaireActivite";
import { jalonsProposes } from "@/components/admin/projet/fiche/saisie";
import { profilDeLaPage } from "@/components/admin/projet/socle/droits";
import { PageReservee } from "@/components/admin/projet/socle/Etats";
import { Capsule } from "@/components/ui/Capsule";
import { lireJalons, listerComptesAffectables } from "@/server/projet/actions/lectures";
import { estCommission, nomCommission } from "@/server/projet/referentiel";

export const metadata: Metadata = { title: "Nouvelle activité" };

const ADRESSE = "/admin/projet/activites/nouvelle";
const ACTIVITES = { href: "/admin/projet/activites", libelle: "Activités" };
const REFUS = (
  <PageReservee
    texte="La création d’une activité est réservée aux administrateurs et aux responsables de la commission concernée."
    retour={{ href: ACTIVITES.href, libelle: "Voir les activités" }}
  />
);

export default async function PageNouvelleActivite({
  searchParams,
}: {
  searchParams: Promise<{ commission?: string | string[] }>;
}) {
  await exigerCompte();
  const creables = commissionsCreables(await profilDeLaPage());
  if (creables.length === 0) return REFUS;

  const { commission: recue } = await searchParams;
  const demandee = typeof recue === "string" && estCommission(recue) ? recue : undefined;
  if (demandee && !creables.includes(demandee)) return REFUS;
  const commission = demandee ?? (creables.length === 1 ? creables[0] : undefined);

  if (!commission) {
    return (
      <div className={styles.fiche}>
        <EnTetePage
          titre="Nouvelle activité"
          description="Choisissez d’abord la commission : les personnes et les jalons proposés en dépendent."
          parent={ACTIVITES}
        />
        <ChoixCommission action={ADRESSE} commissions={creables} envoyer="Continuer" />
      </div>
    );
  }

  const [{ comptes }, { jalons }] = await Promise.all([
    listerComptesAffectables(commission).then(exigerResultat),
    lireJalons().then(exigerResultat),
  ]);

  return (
    <div className={styles.fiche}>
      <EnTetePage
        titre="Nouvelle activité"
        description={`Commission\u00A0: ${nomCommission(commission)}. Les sous-tâches et les pièces jointes s’ajoutent ensuite, sur la fiche.`}
        parent={ACTIVITES}
      >
        {creables.length > 1 ? (
          <Capsule href={ADRESSE} couleur="lilas" taille="s">
            Changer de commission
          </Capsule>
        ) : null}
      </EnTetePage>
      <FormulaireActivite
        key={commission}
        commission={commission}
        comptes={comptes}
        jalons={jalonsProposes(jalons, commission)}
        initiales={{
          titre: "",
          description: "",
          responsableId: "",
          participantIds: [],
          priorite: "NORMALE",
          dateDebut: "",
          echeance: "",
          jalonId: "",
          etiquettes: "",
        }}
        adresse={`${ADRESSE}?commission=${commission}`}
        retour={ACTIVITES.href}
      />
    </div>
  );
}
