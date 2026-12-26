import type { Metadata } from "next";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { exigerCompte, exigerResultat, sessionRefusee } from "@/components/admin/garde";
import { ChoixCommission } from "@/components/admin/projet/fiche/ChoixCommission";
import styles from "@/components/admin/projet/fiche/Fiche.module.css";
import { FormulaireActivite } from "@/components/admin/projet/fiche/FormulaireActivite";
import { comptesProposes, jalonsProposes } from "@/components/admin/projet/fiche/saisie";
import { lienActivite } from "@/components/admin/projet/socle/CarteActivite";
import { Introuvable, PageReservee } from "@/components/admin/projet/socle/Etats";
import { listerNoms } from "@/components/admin/projet/socle/formats";
import { lireOuRefuser } from "@/components/admin/projet/socle/lecture";
import { Bandeau } from "@/components/ui/Bandeau";
import {
  lireActivite,
  lireJalons,
  listerComptesAffectables,
} from "@/server/projet/actions/lectures";
import { type CommissionId, estCommission, nomCommission } from "@/server/projet/referentiel";

export const metadata: Metadata = { title: "Modifier l’activité" };

const INTROUVABLE = (
  <Introuvable
    titre="Activité introuvable"
    retour={{ href: "/admin/projet/activites", libelle: "Voir les activités" }}
  />
);

export default async function PageModifierActivite({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ commission?: string | string[] }>;
}) {
  await exigerCompte();
  const { id } = await params;

  const resultat = await lireActivite(id);
  if (!resultat.ok && !sessionRefusee(resultat) && resultat.erreurs.activiteId) return INTROUVABLE;
  const lecture = lireOuRefuser(resultat);
  if (lecture.acces !== "ok") return INTROUVABLE;
  const activite = lecture.donnees;

  const fiche = lienActivite(id);
  const refus = (
    <PageReservee
      texte="La modification de cette activité est réservée aux administrateurs et aux responsables de sa commission."
      retour={{ href: fiche, libelle: "Revenir à l’activité" }}
    />
  );
  if (!activite.droits.modifier) return refus;

  const actuelle = activite.commission as CommissionId;
  const { deplacerVers } = activite.droits;
  const { commission: recue } = await searchParams;
  const demandee = typeof recue === "string" && estCommission(recue) ? recue : actuelle;
  if (demandee !== actuelle && !deplacerVers.includes(demandee)) return refus;
  const deplacement = demandee !== actuelle;

  const [{ comptes: affectables }, { jalons }] = await Promise.all([
    listerComptesAffectables(demandee).then(exigerResultat),
    lireJalons().then(exigerResultat),
  ]);
  const { responsable, participants, jalon } = activite;
  const affectes = [...(responsable ? [responsable] : []), ...participants];
  const { comptes, ecartes } = comptesProposes(affectables, affectes, !deplacement);
  const proposes = new Set(comptes.map((c) => c.id));
  const jalonsDe = jalonsProposes(jalons, demandee, jalon?.id);
  const jalonGarde = jalonsDe.some((j) => j.valeur === jalon?.id);

  return (
    <div className={styles.fiche}>
      <EnTetePage
        titre="Modifier l’activité"
        description={`${activite.titre} (${nomCommission(demandee)})`}
        parent={{ href: fiche, libelle: "Fiche de l’activité" }}
      />

      {deplacerVers.length > 0 ? (
        <details className={styles.mentions} open={deplacement || undefined}>
          <summary>Changer de commission</summary>
          <p>
            La page est relue avec les personnes et les jalons de la commission choisie. Les
            saisies non enregistrées sont perdues.
          </p>
          <ChoixCommission
            action={`${fiche}/modifier`}
            commissions={[actuelle, ...deplacerVers]}
            choisie={demandee}
            envoyer="Utiliser cette commission"
          />
        </details>
      ) : null}

      {deplacement ? (
        <Bandeau type="information" titre={`Vers la commission ${nomCommission(demandee)}`}>
          <p>L’activité ne sera déplacée qu’à l’enregistrement.</p>
          {ecartes.length > 0 ? (
            <p>
              Ne pourront plus être affectés&nbsp;: {listerNoms(ecartes)}. Ils seront retirés de
              l’activité.
            </p>
          ) : null}
          {jalon && !jalonGarde ? (
            <p>Le jalon «&nbsp;{jalon.titre}&nbsp;» appartient à une autre commission&nbsp;: il sera retiré.</p>
          ) : null}
        </Bandeau>
      ) : null}

      <div className={styles.section}>
        <FormulaireActivite
          key={demandee}
          id={id}
          commission={demandee}
          comptes={comptes}
          jalons={jalonsDe}
          initiales={{
            titre: activite.titre,
            description: activite.description ?? "",
            responsableId:
              responsable && proposes.has(responsable.id) ? responsable.id : "",
            participantIds: participants.map((p) => p.id).filter((c) => proposes.has(c)),
            priorite: activite.priorite,
            dateDebut: activite.dateDebut ?? "",
            echeance: activite.echeance ?? "",
            jalonId: jalon && jalonGarde ? jalon.id : "",
            etiquettes: activite.etiquettes.map((e) => e.libelle).join(", "),
          }}
          adresse={deplacement ? `${fiche}/modifier?commission=${demandee}` : `${fiche}/modifier`}
          retour={fiche}
        />
      </div>
    </div>
  );
}
