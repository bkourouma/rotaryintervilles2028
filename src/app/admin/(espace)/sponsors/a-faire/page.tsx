import type { Metadata } from "next";
import Link from "next/link";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { estAdministrateur, exigerResultat } from "@/components/admin/garde";
import { Marque } from "@/components/admin/Statut";
import { exigerAccesSponsoring, ReserveSponsoring } from "@/components/admin/sponsors/acces";
import styles from "@/components/admin/sponsors/bord/Bord.module.css";
import {
  separerContreparties,
  separerRelances,
} from "@/components/admin/sponsors/bord/logique";
import { CHEMIN_A_FAIRE, lienEntreprise } from "@/components/admin/sponsors/chemins";
import { SousNavigationSponsors } from "@/components/admin/sponsors/SousNavigation";
import { declarerRelanceFaite } from "@/components/admin/sponsors/suivi/actions";
import { Formulaire } from "@/components/admin/sponsors/suivi/Formulaire";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { formaterJour } from "@/server/projet/dates";
import { lireTableauSponsoring } from "@/server/sponsors/actions/tableau";
import { peutGererSponsors } from "@/server/sponsors/droits";
import type { TableauSponsoring } from "@/server/sponsors/tableau";

export const metadata: Metadata = { title: "Sponsors : à faire" };

type Relance = TableauSponsoring["relancesDues"][number];
type Contrepartie = TableauSponsoring["contrepartiesEnRetard"][number];

function Relances({ relances, agir }: { relances: Relance[]; agir: boolean }) {
  return (
    <ul className={styles.liste}>
      {relances.map((relance) => (
        <li key={relance.echangeId} className={styles.fiche}>
          <Titre niveau={3} taille="s">
            {relance.entreprise.raisonSociale}
          </Titre>
          <Marque ton="corail" signe="attention">
            {`Relance prévue le ${formaterJour(relance.relanceLe)}`}
          </Marque>
          {relance.prochaineAction ? (
            <p className={styles.texte}>{`Prochaine action\u00A0: ${relance.prochaineAction}`}</p>
          ) : null}
          {agir ? null : <p>{`Porteur\u00A0: ${relance.porteur?.nom ?? "aucun"}.`}</p>}
          <Link href={`${lienEntreprise(relance.entreprise.id)}#echanges`} className={styles.lien}>
            Voir les échanges
            <span className="lecteur-seul">{` de ${relance.entreprise.raisonSociale}`}</span>
          </Link>
          {agir ? (
            <Formulaire
              ancre={`relance-${relance.echangeId}`}
              action={declarerRelanceFaite}
              retour={CHEMIN_A_FAIRE}
              champs={{ echangeId: relance.echangeId }}
              envoyer="Relance faite"
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function Contreparties({ contreparties }: { contreparties: Contrepartie[] }) {
  return (
    <ul className={styles.liste}>
      {contreparties.map((contrepartie) => (
        <li key={contrepartie.id} className={styles.fiche}>
          <Titre niveau={3} taille="s">
            {contrepartie.libelle}
          </Titre>
          <Marque ton="corail" signe="attention">
            {`Attendue le ${formaterJour(contrepartie.echeance)}`}
          </Marque>
          <p>{`Responsable\u00A0: ${contrepartie.responsable?.nom ?? "aucun"}.`}</p>
          <Link
            href={`${lienEntreprise(contrepartie.entreprise.id)}#contreparties`}
            className={styles.lien}
          >
            {contrepartie.entreprise.raisonSociale}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function PageAFaire() {
  const { compte, profil, habilite } = await exigerAccesSponsoring();
  if (!habilite || !profil) return <ReserveSponsoring />;

  const tableau = exigerResultat(await lireTableauSponsoring());
  const relances = separerRelances(tableau.relancesDues, profil.id);
  const retards = separerContreparties(tableau.contrepartiesEnRetard, profil.id);
  const contreparties = [...retards.miennes, ...retards.autres];
  const gerer = peutGererSponsors(profil);

  return (
    <>
      <EnTetePage titre="À faire" description="Relances à faire et contreparties en retard." />
      <SousNavigationSponsors courant="a-faire" administrateur={estAdministrateur(compte)} />
      <BandeauResultat />
      <div className={styles.page}>
        <Texte>
          Le titre d’une activité liée à un échange est visible de toute la commission&nbsp;: n’y
          écrivez pas de nom d’entreprise.
        </Texte>

        <section aria-labelledby="titre-miennes" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-miennes">
            Mes relances
          </Titre>
          {relances.miennes.length === 0 ? (
            <Texte>Aucune relance à faire pour vous.</Texte>
          ) : (
            <Relances relances={relances.miennes} agir={gerer} />
          )}
        </section>

        <section aria-labelledby="titre-autres" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-autres">
            Relances des autres et sans porteur
          </Titre>
          {relances.autres.length === 0 ? (
            <Texte>Aucune autre relance à faire.</Texte>
          ) : (
            <Relances relances={relances.autres} agir={false} />
          )}
        </section>

        <section aria-labelledby="titre-contreparties" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-contreparties">
            Contreparties en retard
          </Titre>
          {contreparties.length === 0 ? (
            <Texte>Aucune contrepartie en retard.</Texte>
          ) : (
            <Contreparties contreparties={contreparties} />
          )}
        </section>
      </div>
    </>
  );
}
