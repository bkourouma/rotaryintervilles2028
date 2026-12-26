import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { RappelMotDePasse } from "@/components/admin/comptes/RappelMotDePasse";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { formatDate } from "@/components/admin/format";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { ActionDuJour } from "@/components/admin/tableauDeBord/ActionDuJour";
import {
  Encaissements,
  Participants,
  ParStatut,
} from "@/components/admin/tableauDeBord/Inscriptions";
import {
  DernieresDemandes,
  DerniersClubs,
  DerniersDossiers,
  DerniersMessages,
} from "@/components/admin/tableauDeBord/Recents";
import { Singe } from "@/components/site/Illustrations";
import { Capsule } from "@/components/ui/Capsule";
import {
  listerDemandesPartenariat,
  listerDossiers,
  listerInscriptionsClub,
  listerMessagesContact,
  listerPaiementsAVerifier,
  statistiques,
} from "@/server/actions/admin";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";

import styles from "./page.module.css";

export const metadata: Metadata = { title: "Tableau de bord" };

/** Toute la file, page après page : la somme à vérifier porte sur chacun des paiements. */
async function lirePaiementsAVerifier() {
  const lire = async (page: number) =>
    exigerResultat(await listerPaiementsAVerifier({ page, parPage: 100 }));
  const premiere = await lire(1);
  const elements = [...premiere.elements];
  for (let page = 2; page <= premiere.pages; page += 1) {
    elements.push(...(await lire(page)).elements);
  }
  return elements;
}

/** `null` : ce compte ne voit pas les demandes de partenariat. Tout autre échec lève. */
async function lireDemandes() {
  const reponse = await listerDemandesPartenariat({ parPage: 3 });
  if (!reponse.ok && reponse.erreurs._global?.includes(DROITS_INSUFFISANTS)) return null;
  return exigerResultat(reponse);
}

export default async function PageTableauDeBord() {
  await exigerCompte();
  const [paiements, chiffres, dossiers, clubs, messages, demandes] = await Promise.all([
    lirePaiementsAVerifier(),
    statistiques().then(exigerResultat),
    listerDossiers({ parPage: 3 }).then(exigerResultat),
    listerInscriptionsClub({ parPage: 3 }).then(exigerResultat),
    listerMessagesContact({ parPage: 3 }).then(exigerResultat),
    lireDemandes(),
  ]);
  const maintenant = new Date();
  const aucuneInscription = dossiers.total === 0 && clubs.total === 0;
  const releves = (
    <>
      <DerniersMessages messages={messages.elements} total={messages.total} />
      {demandes && <DernieresDemandes demandes={demandes.elements} total={demandes.total} />}
    </>
  );

  return (
    <>
      <EnTetePage titre="Tableau de bord" description={`Situation au ${formatDate(maintenant)}.`} />
      <RappelMotDePasse />
      <BandeauResultat />
      <div className={styles.tableau}>
        {aucuneInscription ? (
          <>
            <EtatVide
              titre="Aucune inscription pour l’instant"
              illustration={<Singe />}
              actions={<Capsule href="/inscription">Voir la page d’inscription</Capsule>}
            >
              Dès qu’un participant ou un club s’inscrit sur le site, son dossier apparaît ici. Les
              paiements à vérifier s’afficheront en tête de cette page.
            </EtatVide>
            <div className={styles.releves}>{releves}</div>
          </>
        ) : (
          <>
            <ActionDuJour paiements={paiements} maintenant={maintenant} />
            <Encaissements
              total={chiffres.totalEncaisseFcfa}
              surAnnules={chiffres.dontEncaisseSurAnnulesFcfa}
            />
            <div className={styles.effectifs}>
              <Participants participants={chiffres.participants} />
              <ParStatut dossiers={chiffres.dossiers} clubs={chiffres.clubs} />
            </div>
            <DerniersDossiers dossiers={dossiers.elements} />
            <div className={styles.releves}>
              <DerniersClubs clubs={clubs.elements} total={clubs.total} />
              {releves}
            </div>
          </>
        )}
      </div>
    </>
  );
}
