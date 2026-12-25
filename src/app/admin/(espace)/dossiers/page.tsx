import type { Metadata } from "next";
import { cookies } from "next/headers";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { decouper, PLAFOND_TRI, rassembler, trier } from "@/components/admin/dossiers/tri";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder } from "@/components/admin/format";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { lireListe } from "@/components/admin/lecture";
import { DeuxLignes, HorsFiche, ListeDense } from "@/components/admin/ListeDense";
import {
  effacerRechercheDossiers,
  rechercherDossiers,
} from "@/components/admin/recherche/actions";
import { BarreListe, EffacerRecherche } from "@/components/admin/recherche/BarreListe";
import {
  filtresConserves,
  LIBELLES_TRI,
  lienListe,
  lireFiltresDossiers,
  TRIS,
} from "@/components/admin/recherche/filtres";
import { COOKIES_RECHERCHE, lireTermes } from "@/components/admin/recherche/memoire";
import { StatutInscription } from "@/components/admin/Statut";
import type { ParametresUrl } from "@/components/admin/url";
import { Double, Horodatage, LienReference, Montant } from "@/components/admin/Valeurs";
import { Capsule } from "@/components/ui/Capsule";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { Texte } from "@/components/ui/Texte";
import { listerDossiers } from "@/server/actions/admin";
import {
  CODES_FORMULE,
  LIBELLES_CODE_FORMULE,
  LIBELLES_STATUT_DOSSIER,
  LIBELLES_TYPE_DOSSIER,
  type TypeDossier,
  STATUTS_DOSSIER,
  TYPES_DOSSIER,
} from "@/server/validation/constantes";

export const metadata: Metadata = { title: "Dossiers" };

const PAR_PAGE = 20;

/** Forme courte pour la liste ; le filtre garde le libellé complet. */
const TYPE_COURT: Record<TypeDossier, string> = { INDIVIDUELLE: "Individuelle", GROUPE: "Groupe" };

const options = <T extends string>(valeurs: readonly T[], libelles: Record<T, string>) =>
  valeurs.map((valeur) => ({ valeur, libelle: libelles[valeur] }));

export default async function PageDossiers({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const parametres = await searchParams;
  const { statut, formule, typeDossier, tri, page } = lireFiltresDossiers(parametres);
  const termes = lireTermes((await cookies()).get(COOKIES_RECHERCHE.dossiers)?.value);
  const conserves = filtresConserves("dossiers", parametres);
  const filtres = {
    statut,
    formule,
    typeDossier,
    recherche: termes.recherche || undefined,
    club: termes.club || undefined,
  };

  let liste;
  let tronque = false;
  if (tri === "recents") {
    liste = await lireListe(page, (rang) =>
      listerDossiers({ ...filtres, page: rang, parPage: PAR_PAGE }),
    );
  } else {
    const tous = await rassembler(async (rang, parPage) =>
      exigerResultat(await listerDossiers({ ...filtres, page: rang, parPage })),
    );
    tronque = tous.tronque;
    liste = decouper(trier(tous.elements, tri), page, PAR_PAGE);
  }

  const cherche = Boolean(termes.recherche || termes.club);
  const filtre = Boolean(statut || formule || typeDossier);

  const lignes = liste.elements.map((dossier) => ({
    cle: dossier.id,
    cellules: {
      reference: (
        <Double
          principal={<LienReference reference={dossier.reference} />}
          second={<Horodatage date={dossier.createdAt} sansHeure />}
        />
      ),
      payeur: (
        <Double
          principal={`${dossier.payeurNom} ${dossier.payeurPrenoms}`}
          second={<HorsFiche>{TYPE_COURT[dossier.type]}</HorsFiche>}
        />
      ),
      participants: (
        <Double
          principal={accorder(dossier.nombreParticipants, "participant")}
          second={
            <HorsFiche>
              <DeuxLignes>{dossier.clubs.join(", ")}</DeuxLignes>
            </HorsFiche>
          }
        />
      ),
      montant: <Montant valeur={dossier.montantTotalFcfa} />,
      statut: <StatutInscription statut={dossier.statut} />,
    },
  }));

  return (
    <>
      <EnTetePage
        titre="Dossiers"
        description={
          liste.total > 0
            ? `${accorder(liste.total, "dossier")}${cherche || filtre ? " pour cette sélection" : ""}.`
            : undefined
        }
      />
      <BandeauResultat parametres={parametres} />
      <BarreListe
        rubrique="dossiers"
        termes={termes}
        conserves={conserves}
        rechercher={rechercherDossiers}
        effacer={effacerRechercheDossiers}
      >
        <ListeDeroulante
          label="Statut"
          name="statut"
          invite="Tous les statuts"
          defaultValue={statut ?? ""}
          options={options(STATUTS_DOSSIER, LIBELLES_STATUT_DOSSIER)}
        />
        <ListeDeroulante
          label="Formule"
          name="formule"
          invite="Toutes les formules"
          defaultValue={formule ?? ""}
          options={options(CODES_FORMULE, LIBELLES_CODE_FORMULE)}
        />
        <ListeDeroulante
          label="Type de dossier"
          name="typeDossier"
          invite="Tous les types"
          defaultValue={typeDossier ?? ""}
          options={options(TYPES_DOSSIER, LIBELLES_TYPE_DOSSIER)}
        />
        <ListeDeroulante
          label="Trier par"
          name="tri"
          invite={null}
          defaultValue={tri}
          options={options(TRIS, LIBELLES_TRI)}
        />
      </BarreListe>
      {tronque ? (
        <Texte>
          {`Le tri ne porte que sur les ${PLAFOND_TRI} dossiers les plus récents de cette sélection. Affinez les filtres pour voir les autres.`}
        </Texte>
      ) : null}
      <ListeDense
        legende="Dossiers d’inscription"
        colonnes={[
          { cle: "reference", titre: "Référence" },
          { cle: "payeur", titre: "Payeur" },
          { cle: "participants", titre: "Participants" },
          { cle: "montant", titre: "Montant", nombre: true },
          { cle: "statut", titre: "Statut" },
        ]}
        lignes={lignes}
        pagination={{
          page: liste.page,
          pages: liste.pages,
          lien: (rang) => lienListe("dossiers", conserves, rang),
        }}
        vide={
          cherche || filtre ? (
            <EtatVide
              titre="Aucun dossier ne correspond"
              actions={
                <>
                  {cherche ? (
                    <EffacerRecherche action={effacerRechercheDossiers} conserves={conserves} />
                  ) : null}
                  {filtre ? (
                    <Capsule href={lienListe("dossiers", {})} couleur="lilas">
                      Retirer les filtres
                    </Capsule>
                  ) : null}
                </>
              }
            >
              Essayez une partie du nom, la référence ou un numéro de téléphone.
            </EtatVide>
          ) : (
            <EtatVide
              titre="Aucune inscription pour l’instant"
              actions={<Capsule href="/inscription">Voir le formulaire d’inscription</Capsule>}
            >
              Chaque dossier envoyé depuis le site apparaîtra ici, avec son montant et son statut.
            </EtatVide>
          )
        }
      />
    </>
  );
}
