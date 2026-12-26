import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import budget from "@/components/admin/finances/budget/Budget.module.css";
import {
  groupesHorsTresorerie,
  groupesRecettes,
  totalRecettes,
} from "@/components/admin/finances/rapports/presentation";
import { TableauMontants } from "@/components/admin/finances/rapports/TableauMontants";
import { ListeRecettes } from "@/components/admin/finances/recettes/ListeRecettes";
import {
  CHEMIN_BUDGET,
  CHEMIN_NOUVELLE,
  CHEMIN_PREVISIONS,
  CHEMIN_RECETTES,
  LIBELLES_STATUT_RECETTE,
} from "@/components/admin/finances/recettes/logique";
import styles from "@/components/admin/finances/recettes/Recettes.module.css";
import { Pagination } from "@/components/admin/Pagination";
import {
  construireLien,
  lireChoix,
  lirePage,
  type ParametresUrl,
} from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import { lireCompteRenduFinancier } from "@/server/budget/actions/rapports";
import { listerRecettes } from "@/server/budget/actions/recettes";
import { peutSaisirRecette } from "@/server/budget/droits";
import { STATUTS_RECETTE } from "@/server/budget/validation";
import { profilConnecte } from "@/server/projet/profil";

export const metadata: Metadata = { title: "Recettes" };

export default async function PageRecettes({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const parametres = await searchParams;
  const statut = lireChoix(parametres, "statut", STATUTS_RECETTE);
  const page = lirePage(parametres);
  const { compteRendu } = exigerResultat(await lireCompteRenduFinancier());
  const liste = exigerResultat(await listerRecettes({ statut, page }));
  const profil = await profilConnecte();
  const gere = profil !== null && peutSaisirRecette(profil);
  const retour = construireLien(CHEMIN_RECETTES, { statut, page });

  const saisir = gere ? (
    <Capsule href={CHEMIN_NOUVELLE} couleur="terre" taille="s">
      Saisir une recette
    </Capsule>
  ) : null;

  return (
    <>
      <EnTetePage
        titre="Recettes"
        description="Prévu et réalisé, catégorie par catégorie."
        parent={{ href: CHEMIN_BUDGET, libelle: "Budget" }}
      />
      <BandeauResultat />
      <div className={budget.page}>
        <nav aria-label="Actions sur les recettes" className={budget.commandes}>
          {saisir}
          <Capsule href={CHEMIN_PREVISIONS} couleur="lilas" taille="s">
            Recettes prévues
          </Capsule>
        </nav>

        <section
          aria-labelledby="titre-saisies"
          className={budget.section}
          id="saisies"
        >
          <Titre niveau={2} taille="s" id="titre-saisies">
            Recettes saisies
          </Titre>
          <nav aria-label="Filtrer par état">
            <ul role="list" className={styles.statuts}>
              {[undefined, ...STATUTS_RECETTE].map((valeur) => (
                <li key={valeur ?? "toutes"}>
                  <Capsule
                    href={construireLien(CHEMIN_RECETTES, { statut: valeur })}
                    couleur={valeur === statut ? "jaune" : "lilas"}
                    taille="s"
                    icone="point"
                    actif={valeur === statut}
                    aria-current={valeur === statut ? "page" : undefined}
                  >
                    {valeur ? LIBELLES_STATUT_RECETTE[valeur] : "Toutes"}
                  </Capsule>
                </li>
              ))}
            </ul>
          </nav>
          {liste.elements.length > 0 ? (
            <ListeRecettes
              recettes={liste.elements}
              gere={gere}
              retour={retour}
            />
          ) : (
            <EtatVide
              titre={
                statut || page > 1
                  ? "Aucune recette ici"
                  : "Aucune recette saisie"
              }
              actions={saisir}
            >
              Saisissez ici les dons, subventions, ventes et remboursements reçus.
            </EtatVide>
          )}
          <Pagination
            page={liste.page}
            pages={liste.pages}
            lien={(numero) =>
              construireLien(CHEMIN_RECETTES, { statut, page: numero })
            }
          />
        </section>
        <section aria-labelledby="titre-categories" className={budget.section}>
          <Titre niveau={2} taille="s" id="titre-categories">
            Par catégorie
          </Titre>
          <TableauMontants
            titreId="titre-categories"
            colonnes={["Recette", "Prévu", "Réalisé", "Taux"]}
            groupes={groupesRecettes(compteRendu)}
            total={totalRecettes(compteRendu)}
          />
          <p className={budget.note}>
            Les inscriptions, les cotisations et le sponsoring sont comptés
            automatiquement. Une recette saisie ne compte qu’une fois validée.
          </p>
        </section>

        <section aria-labelledby="titre-a-part" className={budget.section}>
          <Titre niveau={2} taille="s" id="titre-a-part">
            Comptés à part, hors recettes
          </Titre>
          <TableauMontants
            titreId="titre-a-part"
            colonnes={["Nature", "Montant"]}
            groupes={groupesHorsTresorerie(compteRendu)}
          />
        </section>

      </div>
    </>
  );
}
