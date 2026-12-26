import type { Metadata } from "next";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder, apostrophes } from "@/components/admin/format";
import { exigerCompte } from "@/components/admin/garde";
import { lireListe } from "@/components/admin/lecture";
import { CarteMessage } from "@/components/admin/messages/CarteMessage";
import { Pagination } from "@/components/admin/Pagination";
import {
  ACCUEIL_COMITE,
  construireLien,
  lirePage,
  type ParametresUrl,
} from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { listerDemandesPartenariat } from "@/server/actions/admin";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";
import {
  FORMATS_INTERET,
  type FormatInteret,
  LIBELLES_FORMAT_INTERET,
} from "@/server/validation/constantes";

import styles from "./page.module.css";

export const metadata: Metadata = { title: "Partenariats" };

const CHEMIN = "/admin/partenariats";
const PAR_PAGE = 15;

/** Libellé du format d’intérêt, ou `undefined` si la valeur n’appartient pas à la liste fermée. */
function libelleInteret(valeur: string): string | undefined {
  const connu: FormatInteret | undefined = FORMATS_INTERET.find((format) => format === valeur);
  return connu ? apostrophes(LIBELLES_FORMAT_INTERET[connu]) : undefined;
}

export default async function PagePartenariats({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const parametres = await searchParams;
  const demandee = lirePage(parametres);
  const lister = (page: number) => listerDemandesPartenariat({ page, parPage: PAR_PAGE });
  const reponse = await lister(demandee);
  if (!reponse.ok && reponse.erreurs._global?.includes(DROITS_INSUFFISANTS)) {
    return (
      <EtatVide
        niveau={1}
        titre="Page réservée"
        actions={<Capsule href={ACCUEIL_COMITE}>Tableau de bord</Capsule>}
      >
        Les demandes de partenariat reviennent aux administrateurs et aux comptes habilités au
        sponsoring.
      </EtatVide>
    );
  }
  const file = await lireListe(demandee, async (page) =>
    page === demandee ? reponse : lister(page),
  );
  const lien = (page: number) => construireLien(CHEMIN, { page });

  return (
    <>
      <EnTetePage
        titre="Partenariats"
        description={
          file.total > 0
            ? `${accorder(file.total, "demande de partenariat", "demandes de partenariat")}, de la plus récente à la plus ancienne.`
            : undefined
        }
      />
      {file.total === 0 ? (
        <EtatVide titre="Aucune demande de partenariat pour l’instant">
          Les demandes envoyées par le formulaire partenaires du site apparaîtront ici, de la plus
          récente à la plus ancienne.
        </EtatVide>
      ) : (
        <ol role="list" className={styles.file}>
          {file.elements.map((demande) => (
            <li key={demande.id}>
              <CarteMessage
                cle={demande.id}
                objet={`Votre demande de partenariat\u00A0: ${demande.organisation}`}
                titre={demande.organisation}
                expediteur={demande.nomContact}
                date={demande.createdAt}
                email={demande.email}
                telephone={demande.telephone}
                fonction={demande.fonction}
                interet={libelleInteret(demande.formatInteret)}
                texte={demande.message}
              />
            </li>
          ))}
        </ol>
      )}
      <Pagination page={file.page} pages={file.pages} lien={lien} />
    </>
  );
}
