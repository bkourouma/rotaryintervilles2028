import type { Metadata } from "next";
import { cookies } from "next/headers";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder } from "@/components/admin/format";
import { exigerCompte } from "@/components/admin/garde";
import { lireListe } from "@/components/admin/lecture";
import { HorsFiche, ListeDense } from "@/components/admin/ListeDense";
import { effacerRechercheClubs, rechercherClubs } from "@/components/admin/recherche/actions";
import { BarreListe, EffacerRecherche } from "@/components/admin/recherche/BarreListe";
import {
  filtresConserves,
  lienListe,
  lireFiltresClubs,
} from "@/components/admin/recherche/filtres";
import { COOKIES_RECHERCHE, lireTermes } from "@/components/admin/recherche/memoire";
import { StatutInscription } from "@/components/admin/Statut";
import type { ParametresUrl } from "@/components/admin/url";
import { Double, Horodatage, LienReference, Montant } from "@/components/admin/Valeurs";
import { Capsule } from "@/components/ui/Capsule";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { listerInscriptionsClub } from "@/server/actions/admin";
import { LIBELLES_STATUT_DOSSIER, STATUTS_DOSSIER } from "@/server/validation/constantes";

export const metadata: Metadata = { title: "Clubs" };

const PAR_PAGE = 20;

export default async function PageClubs({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const parametres = await searchParams;
  const { statut, page } = lireFiltresClubs(parametres);
  const termes = lireTermes((await cookies()).get(COOKIES_RECHERCHE.clubs)?.value);
  const conserves = filtresConserves("clubs", parametres);
  const liste = await lireListe(page, (rang) =>
    listerInscriptionsClub({
      statut,
      recherche: termes.recherche || undefined,
      club: termes.club || undefined,
      page: rang,
      parPage: PAR_PAGE,
    }),
  );
  const cherche = Boolean(termes.recherche || termes.club);

  const lignes = liste.elements.map((club) => ({
    cle: club.id,
    cellules: {
      reference: (
        <Double
          principal={<LienReference reference={club.reference} />}
          second={<Horodatage date={club.createdAt} sansHeure />}
        />
      ),
      club: <Double principal={club.nomClub} second={<HorsFiche>{club.ville}</HorsFiche>} />,
      contact: (
        <Double
          principal={`${club.contactNom} ${club.contactPrenoms}`}
          second={<HorsFiche>{club.contactFonction}</HorsFiche>}
        />
      ),
      cotisation: <Montant valeur={club.montantFcfa} />,
      statut: <StatutInscription statut={club.statut} />,
    },
  }));

  return (
    <>
      <EnTetePage
        titre="Clubs"
        description={
          liste.total > 0
            ? `${accorder(liste.total, "inscription")} de club${cherche || statut ? " pour cette sélection" : ""}.`
            : undefined
        }
      />
      <BandeauResultat parametres={parametres} />
      <BarreListe
        rubrique="clubs"
        termes={termes}
        conserves={conserves}
        rechercher={rechercherClubs}
        effacer={effacerRechercheClubs}
      >
        <ListeDeroulante
          label="Statut"
          name="statut"
          invite="Tous les statuts"
          defaultValue={statut ?? ""}
          options={STATUTS_DOSSIER.map((valeur) => ({
            valeur,
            libelle: LIBELLES_STATUT_DOSSIER[valeur],
          }))}
        />
      </BarreListe>
      <ListeDense
        legende="Inscriptions de club"
        colonnes={[
          { cle: "reference", titre: "Référence" },
          { cle: "club", titre: "Club" },
          { cle: "contact", titre: "Contact" },
          { cle: "cotisation", titre: "Cotisation", nombre: true },
          { cle: "statut", titre: "Statut" },
        ]}
        lignes={lignes}
        pagination={{
          page: liste.page,
          pages: liste.pages,
          lien: (rang) => lienListe("clubs", conserves, rang),
        }}
        vide={
          cherche || statut ? (
            <EtatVide
              titre="Aucun club ne correspond"
              actions={
                <>
                  {cherche ? (
                    <EffacerRecherche action={effacerRechercheClubs} conserves={conserves} />
                  ) : null}
                  {statut ? (
                    <Capsule href={lienListe("clubs", {})} couleur="lilas">
                      Retirer les filtres
                    </Capsule>
                  ) : null}
                </>
              }
            >
              Essayez une partie du nom du club, la ville ou la référence.
            </EtatVide>
          ) : (
            <EtatVide
              titre="Aucune inscription pour l’instant"
              actions={
                <Capsule href="/inscription/club">Voir le formulaire des clubs</Capsule>
              }
            >
              Chaque club inscrit depuis le site apparaîtra ici, avec sa cotisation et son statut.
            </EtatVide>
          )
        }
      />
    </>
  );
}
