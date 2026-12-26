import type { Metadata } from "next";
import Link from "next/link";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder, apostrophes, formatDate } from "@/components/admin/format";
import { estAdministrateur, exigerResultat } from "@/components/admin/garde";
import { Pagination } from "@/components/admin/Pagination";
import { exigerAccesSponsoring, ReserveSponsoring } from "@/components/admin/sponsors/acces";
import { convertirDemande } from "@/components/admin/sponsors/bord/actions";
import styles from "@/components/admin/sponsors/bord/Bord.module.css";
import { CHEMIN_DEMANDES, lienEntreprise } from "@/components/admin/sponsors/chemins";
import { SousNavigationSponsors } from "@/components/admin/sponsors/SousNavigation";
import { Formulaire } from "@/components/admin/sponsors/suivi/Formulaire";
import { construireLien, lirePage, type ParametresUrl } from "@/components/admin/url";
import { LienCourriel, LienTelephone } from "@/components/admin/Valeurs";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import {
  listerDemandesNonConverties,
  listerEntreprises,
  listerPorteursSponsoring,
} from "@/server/sponsors/actions/entreprises";
import { peutGererSponsors } from "@/server/sponsors/droits";
import { LIBELLES_FORMAT_INTERET } from "@/server/validation/constantes";

export const metadata: Metadata = { title: "Demandes de partenariat" };

/** Toutes les entreprises, pour un rattachement : le moteur les sert par pages de 100. */
async function lireEntreprises() {
  const toutes: { valeur: string; libelle: string }[] = [];
  for (let page = 1; ; page += 1) {
    const { elements, total } = exigerResultat(await listerEntreprises({ page, parPage: 100 }));
    toutes.push(...elements.map((e) => ({ valeur: e.id, libelle: e.raisonSociale })));
    if (elements.length === 0 || toutes.length >= total) return toutes;
  }
}

export default async function PageDemandes({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  const { compte, profil, habilite } = await exigerAccesSponsoring();
  if (!habilite || !profil) return <ReserveSponsoring />;

  const page = lirePage(await searchParams);
  const { elements, total, parPage } = exigerResultat(
    await listerDemandesNonConverties({ page }),
  );
  const gerer = peutGererSponsors(profil);
  const porteurs =
    gerer && elements.length > 0
      ? exigerResultat(await listerPorteursSponsoring()).porteurs
      : [];
  const entreprises = gerer && elements.length > 0 ? await lireEntreprises() : [];
  const retour = construireLien(CHEMIN_DEMANDES, { page });

  return (
    <>
      <EnTetePage
        titre="Demandes reçues"
        description={
          total === 0
            ? "Formulaire « Devenir partenaire » du site."
            : `${accorder(total, "demande", "demandes")} du formulaire « Devenir partenaire » à traiter.`
        }
      />
      <SousNavigationSponsors courant="demandes" administrateur={estAdministrateur(compte)} />
      <BandeauResultat />
      <div className={styles.page}>
        {total === 0 ? (
          <EtatVide titre="Aucune demande à traiter">
            Les demandes envoyées depuis la page Partenaires du site apparaîtront ici.
          </EtatVide>
        ) : elements.length === 0 ? (
          <EtatVide
            titre="Page vide"
            actions={<Capsule href={CHEMIN_DEMANDES}>Revenir au début</Capsule>}
          >
            La liste ne va pas jusqu’à cette page.
          </EtatVide>
        ) : (
          <ul className={styles.liste}>
            {elements.map((demande) => {
              const existante = demande.entrepriseExistante;
              return (
                <li key={demande.id} className={styles.fiche}>
                  <Titre niveau={2} taille="s">
                    {demande.organisation}
                  </Titre>
                  <p>
                    {`Reçue le ${formatDate(demande.createdAt)}. ${apostrophes(LIBELLES_FORMAT_INTERET[demande.formatInteret])}.`}
                  </p>
                  <p>
                    {demande.nomContact}
                    {demande.fonction ? `, ${demande.fonction}` : ""}
                  </p>
                  <div className={styles.reperes}>
                    <LienCourriel adresse={demande.email} />
                    <LienTelephone numero={demande.telephone} />
                  </div>
                  <p className={styles.texte}>{demande.message}</p>
                  {existante ? (
                    <>
                      <p>Une entreprise porte déjà ce nom.</p>
                      <Link href={lienEntreprise(existante.id)} className={styles.lien}>
                        {`Voir la fiche de ${existante.raisonSociale}`}
                      </Link>
                    </>
                  ) : null}
                  {gerer ? (
                    <div className={styles.commandes}>
                      <Formulaire
                        ancre={`conversion-${demande.id}`}
                        depliant={{
                          libelle: existante ? "Rattacher" : "Convertir",
                          precision: `la demande de ${demande.organisation}`,
                        }}
                        action={convertirDemande}
                        retour={retour}
                        champs={
                          existante
                            ? { demandeId: demande.id, entrepriseId: existante.id }
                            : { demandeId: demande.id }
                        }
                        saisies={
                          existante
                            ? []
                            : [
                                {
                                  genre: "liste",
                                  nom: "entrepriseId",
                                  label: "Entreprise",
                                  aide: "Si elle figure déjà sous un autre nom, choisissez-la.",
                                  invite: "Créer une nouvelle entreprise",
                                  options: entreprises,
                                },
                                {
                                  genre: "liste",
                                  nom: "porteurId",
                                  label: "Porteur (facultatif)",
                                  aide: "Pour une nouvelle entreprise seulement.",
                                  invite: "Aucun",
                                  options: porteurs.map((p) => ({ valeur: p.id, libelle: p.nom })),
                                },
                              ]
                        }
                        envoyer={
                          existante ? "Rattacher à cette entreprise" : "Enregistrer le contact"
                        }
                      >
                        <p>
                          {existante
                            ? `La demande et son contact seront ajoutés à la fiche de ${existante.raisonSociale}.`
                            : "La demande devient un contact, sur une nouvelle entreprise ou sur celle choisie."}
                        </p>
                      </Formulaire>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        <Pagination
          page={page}
          pages={Math.ceil(total / parPage)}
          lien={(numero) => construireLien(CHEMIN_DEMANDES, { page: numero })}
        />
      </div>
    </>
  );
}
