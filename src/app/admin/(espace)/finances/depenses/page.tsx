import type { Metadata } from "next";
import Link from "next/link";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder } from "@/components/admin/format";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { decouper, rassembler } from "@/components/admin/dossiers/tri";
import { DeuxLignes, ListeDense } from "@/components/admin/ListeDense";
import { lirePage, type ParametresUrl } from "@/components/admin/url";
import { Double, Montant } from "@/components/admin/Valeurs";
import { BandeauResultat } from "@/components/admin/BandeauResultat";
import {
  ETATS_DEPENSE,
  etatDepense,
  LIBELLES_ETAT_DEPENSE,
  MarqueDepense,
} from "@/components/admin/finances/etat";
import styles from "@/components/admin/finances/depenses/depenses.module.css";
import { lireLignes } from "@/components/admin/finances/depenses/lecture";
import {
  auteursDe,
  CHEMIN_DEPENSES,
  filtrerDepenses,
  lienDepense,
  lienListeDepenses,
  lireFiltres,
  nombreFiltres,
} from "@/components/admin/finances/depenses/logique";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { Texte } from "@/components/ui/Texte";
import { listerDepenses } from "@/server/projet/actions/budget";
import { formaterJour } from "@/server/projet/dates";
import { profilConnecte } from "@/server/projet/profil";

export const metadata: Metadata = { title: "Dépenses" };

const PAR_PAGE = 25;

export default async function PageDepenses({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const parametres = await searchParams;
  const filtres = lireFiltres(parametres);
  const [profil, { commissions, ouvertes }] = await Promise.all([
    profilConnecte(),
    lireLignes(),
  ]);
  const approbateur = Boolean(
    profil && (profil.tresorerie || profil.role === "ADMINISTRATEUR"),
  );

  // Le moteur ne filtre que la commission, la ligne, le statut et l’attente : le reste se
  // filtre ici, sur toutes les pages lues.
  const enAttente =
    filtres.aMoi || filtres.etat === "attente" || filtres.etat === "seconde";
  const lues = await rassembler(async (page, parPage) =>
    exigerResultat(
      await listerDepenses({
        commission: filtres.commission || undefined,
        ligneId: filtres.ligne || undefined,
        statut: filtres.etat === "payee" ? "PAYEE" : undefined,
        enAttente: enAttente ? "on" : undefined,
        page,
        parPage,
      }),
    ),
  );
  const retenues = filtrerDepenses(lues.elements, filtres);
  const liste = decouper(retenues, lirePage(parametres), PAR_PAGE);
  const actifs = nombreFiltres(filtres);

  const auteurs = auteursDe(lues.elements);
  if (
    filtres.auteur &&
    !auteurs.some(({ valeur }) => valeur === filtres.auteur)
  ) {
    auteurs.push({ valeur: filtres.auteur, libelle: "Auteur choisi" });
  }

  const lignes = liste.elements.map((depense) => {
    const etat = etatDepense(depense);
    return {
      cle: depense.id,
      cellules: {
        depense: (
          <Double
            principal={
              <Link href={lienDepense(depense.id)} className={styles.lien}>
                {depense.libelle}
              </Link>
            }
            second={formaterJour(depense.date)}
          />
        ),
        ligne: (
          <Double
            principal={<DeuxLignes>{depense.ligneLibelle}</DeuxLignes>}
            second={<span className={styles.precision}>{depense.commissionNom}</span>}
          />
        ),
        saisie: (
          <Double
            principal={
              <>
                <span className={styles.prefixe}>{"Saisie par "}</span>
                {depense.saisiePar.nom}
              </>
            }
            second={
              <span className={styles.precision}>
                {depense.beneficiaire ? (
                  <>
                    <span className={styles.prefixe}>
                      {"Bénéficiaire\u00A0: "}
                    </span>
                    {depense.beneficiaire}
                  </>
                ) : (
                  "Sans bénéficiaire"
                )}
              </span>
            }
          />
        ),
        montant:
          etat === "annulee" ? (
            <s className={styles.barre}>
              <span className="lecteur-seul">{"Montant annulé\u00A0: "}</span>
              <Montant valeur={depense.montantFcfa} />
            </s>
          ) : (
            <Montant valeur={depense.montantFcfa} />
          ),
        statut: <MarqueDepense etat={etat} court />,
      },
    };
  });

  return (
    <>
      <EnTetePage
        titre="Dépenses"
        description={
          retenues.length > 0
            ? `${accorder(retenues.length, "dépense")}${actifs > 0 ? " pour cette sélection" : ""}, de la plus récente à la plus ancienne.`
            : undefined
        }
      />
      <BandeauResultat />

      <div className={styles.tete}>
        {ouvertes.length > 0 ? (
          <Capsule href={`${CHEMIN_DEPENSES}/nouvelle`} couleur="terre">
            Saisir une dépense
          </Capsule>
        ) : null}
        {approbateur && !filtres.aMoi ? (
          <Capsule href={lienListeDepenses({ aMoi: true })} couleur="jaune">
            À approuver par moi
          </Capsule>
        ) : null}
      </div>

      <details className={styles.filtres}>
        <summary>
          Filtres
          {actifs > 0
            ? ` (${actifs}\u00A0${actifs > 1 ? "actifs" : "actif"})`
            : ""}
        </summary>
        <form
          key={lienListeDepenses(filtres)}
          action={CHEMIN_DEPENSES}
          method="get"
          className={styles.grille}
        >
          <ListeDeroulante
            label="Commission"
            name="commission"
            invite="Toutes les commissions"
            defaultValue={filtres.commission}
            options={commissions.map(({ commission, nom }) => ({
              valeur: commission,
              libelle: nom,
            }))}
          />
          <ListeDeroulante
            label="Ligne de budget"
            name="ligne"
            invite="Toutes les lignes"
            defaultValue={filtres.ligne}
          >
            {commissions
              .filter((commission) => commission.lignes.length > 0)
              .map((commission) => (
                <optgroup key={commission.commission} label={commission.nom}>
                  {commission.lignes.map(({ id, libelle }) => (
                    <option key={id} value={id}>
                      {libelle}
                    </option>
                  ))}
                </optgroup>
              ))}
          </ListeDeroulante>
          <ListeDeroulante
            label="État"
            name="etat"
            invite="Tous les états"
            defaultValue={filtres.etat}
            options={ETATS_DEPENSE.map((valeur) => ({
              valeur,
              libelle: LIBELLES_ETAT_DEPENSE[valeur],
            }))}
          />
          <Champ label="Du" name="du" type="date" defaultValue={filtres.du} />
          <Champ label="Au" name="au" type="date" defaultValue={filtres.au} />
          <ListeDeroulante
            label="Saisie par"
            name="auteur"
            invite="Tous les comptes"
            defaultValue={filtres.auteur}
            options={auteurs}
          />
          {approbateur ? (
            <label className={styles.case}>
              <input
                type="checkbox"
                name="approuver"
                value="moi"
                defaultChecked={filtres.aMoi}
              />
              À approuver par moi
            </label>
          ) : null}
          <div className={styles.commandes}>
            <Capsule type="submit">Appliquer</Capsule>
            {actifs > 0 ? (
              <Capsule href={CHEMIN_DEPENSES} couleur="lilas" icone="croix">
                Retirer les filtres
              </Capsule>
            ) : null}
          </div>
        </form>
      </details>

      {lues.tronque ? (
        <Texte>
          {`La liste ne porte que sur les ${lues.elements.length} dépenses les plus récentes. Choisissez une commission ou une ligne pour voir les autres.`}
        </Texte>
      ) : null}

      <div className={styles.liste}>
        <ListeDense
          legende="Dépenses"
          statutSouple
          colonnes={[
            { cle: "depense", titre: "Dépense" },
            { cle: "ligne", titre: "Ligne de budget" },
            { cle: "saisie", titre: "Saisie par" },
            { cle: "montant", titre: "Montant", nombre: true },
            { cle: "statut", titre: "État" },
          ]}
          lignes={lignes}
          pagination={{
            page: liste.page,
            pages: liste.pages,
            lien: (rang) => lienListeDepenses(filtres, rang),
          }}
          vide={
            actifs > 0 ? (
              <EtatVide
                titre="Aucune dépense ne correspond"
                actions={
                  <Capsule href={CHEMIN_DEPENSES} couleur="lilas">
                    Retirer les filtres
                  </Capsule>
                }
              >
                {filtres.du && filtres.au && filtres.du > filtres.au
                  ? "La date de fin précède la date de début. Corrigez la période."
                  : "Élargissez la période ou retirez un filtre."}
              </EtatVide>
            ) : (
              <EtatVide
                titre="Aucune dépense pour l’instant"
                actions={
                  <Capsule href="/admin/finances">Voir le budget</Capsule>
                }
              >
                {ouvertes.length > 0
                  ? "Saisissez la première dépense sur une ligne de budget\u00A0: elle apparaîtra ici avec son état."
                  : "Les dépenses saisies par la trésorerie et les responsables de commission apparaîtront ici."}
              </EtatVide>
            )
          }
        />
      </div>
    </>
  );
}
