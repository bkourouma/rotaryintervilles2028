import type { Metadata } from "next";
import Link from "next/link";

import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { lireActivitesDesJalons } from "@/components/admin/projet/jalons/activites";
import { ChangerStatutJalon, FormulaireJalon } from "@/components/admin/projet/jalons/Formulaires";
import styles from "@/components/admin/projet/jalons/Jalons.module.css";
import {
  autresStatutsJalon,
  grouperParJalon,
  texteRattachees,
} from "@/components/admin/projet/jalons/saisies";
import { soumettreSuppressionJalon } from "@/components/admin/projet/jalons/soumissions";
import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { lienActivite } from "@/components/admin/projet/socle/CarteActivite";
import { profilDeLaPage } from "@/components/admin/projet/socle/droits";
import { MarqueStatutActivite, MarqueStatutJalon } from "@/components/admin/projet/socle/Marques";
import { Titre } from "@/components/ui/Titre";
import { lireJalons } from "@/server/projet/actions/lectures";
import { peutGererJalon } from "@/server/projet/droits";
import { IDS_COMMISSION, LIBELLE_TRANSVERSAL, nomCommission } from "@/server/projet/referentiel";

export const metadata: Metadata = { title: "Jalons" };

const CHEMIN = "/admin/projet/jalons";

export default async function PageJalons() {
  await exigerCompte();
  // La lecture crée elle-même les jalons manquants de la feuille de route : rien à initialiser.
  const { jalons } = exigerResultat(await lireJalons());
  const profil = await profilDeLaPage();
  const activites = grouperParJalon(profil ? await lireActivitesDesJalons(profil) : []);
  const commissions = profil
    ? [
        ...(peutGererJalon(profil, { commission: null })
          ? [{ valeur: "", libelle: LIBELLE_TRANSVERSAL }]
          : []),
        ...IDS_COMMISSION.filter((c) => peutGererJalon(profil, { commission: c })).map((c) => ({
          valeur: c,
          libelle: nomCommission(c),
        })),
      ]
    : [];

  return (
    <>
      <EnTetePage titre="Jalons" description="La feuille de route jusqu’à février 2028." />
      <BandeauResultat />
      {commissions.length > 0 ? (
        <div className={styles.nouveau}>
          <FormulaireJalon
            key={jalons.length}
            commissions={commissions}
            initial={{
              titre: "",
              description: "",
              commission: commissions[0].valeur,
              precision: "JOUR",
              jour: "",
              mois: "",
              periode: "",
            }}
          />
        </div>
      ) : null}

      {jalons.length === 0 ? (
        <EtatVide titre="Aucun jalon">Les étapes de la feuille de route apparaîtront ici.</EtatVide>
      ) : (
        <ol className={styles.frise}>
          {jalons.map((jalon) => {
            const rattachees = activites.get(jalon.id) ?? [];
            return (
              <li
                key={jalon.id}
                className={styles.etape}
                data-statut={jalon.statut}
                data-depasse={jalon.depasse || undefined}
              >
                <p>
                  {jalon.precision === "SANS_DATE" ? (
                    jalon.libelleEcheance
                  ) : (
                    <time dateTime={jalon.echeance ?? undefined}>{jalon.libelleEcheance}</time>
                  )}
                </p>
                <Titre niveau={2} taille="s">
                  {jalon.titre}
                </Titre>
                <div className={styles.marques}>
                  <MarqueStatutJalon statut={jalon.statut} depasse={jalon.depasse} />
                  <span>{jalon.nomCommission}</span>
                </div>
                {jalon.description ? <p className={styles.libre}>{jalon.description}</p> : null}
                <p>{texteRattachees(jalon.nombreActivites, rattachees.length)}</p>
                {rattachees.length > 0 ? (
                  <ul className={styles.activites}>
                    {rattachees.map((a) => (
                      <li key={a.id}>
                        <Link href={lienActivite(a.id)} className={styles.lien} prefetch={false}>
                          {a.titre}
                        </Link>
                        <MarqueStatutActivite statut={a.statut} />
                      </li>
                    ))}
                  </ul>
                ) : null}
                {jalon.droits.gerer ? (
                  <div className={styles.commandes}>
                    <FormulaireJalon
                      // Remonté après un enregistrement : le dépliant se referme à jour.
                      key={[
                        jalon.titre,
                        jalon.description,
                        jalon.commission,
                        jalon.libelleEcheance,
                      ].join("|")}
                      id={jalon.id}
                      commissions={commissions}
                      initial={{
                        titre: jalon.titre,
                        description: jalon.description ?? "",
                        commission: jalon.commission ?? "",
                        precision: jalon.precision,
                        jour: jalon.precision === "JOUR" ? (jalon.echeance ?? "") : "",
                        mois: jalon.precision === "MOIS" ? (jalon.echeance ?? "") : "",
                        periode: jalon.periode ?? "",
                      }}
                    />
                    <ChangerStatutJalon
                      id={jalon.id}
                      titre={jalon.titre}
                      permis={autresStatutsJalon(jalon.statut)}
                    />
                    {jalon.droits.supprimer ? (
                      <ConfirmationAction
                        ancre={`supprimer-${jalon.id}`}
                        groupe="jalons"
                        libelle="Supprimer"
                        precision={`le jalon « ${jalon.titre} »`}
                        couleurLibelle="lilas"
                        action={soumettreSuppressionJalon}
                        retour={CHEMIN}
                        champs={{ jalonId: jalon.id }}
                        envoyer="Supprimer le jalon"
                        enCours="Suppression…"
                        couleur="corail"
                        icone="croix"
                      >
                        <p>«&nbsp;{jalon.titre}&nbsp;» est effacé de la feuille de route pour de bon.</p>
                      </ConfirmationAction>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
