import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import {
  commandesAccueil,
  compteurs,
  dateParlante,
  etatCanaux,
  type FiltresEnvois,
  lienEnvois,
  lireFiltresEnvois,
  nomCanal,
  nomCategorie,
  nomCible,
  typesVisibles,
} from "@/components/admin/communication/envois/affichage";
import { lier } from "@/components/admin/communication/commun/lier";
import styles from "@/components/admin/communication/envois/Envois.module.css";
import { CHEMINS } from "@/components/admin/communication/commun/chemins";
import { StatutDeCampagne } from "@/components/admin/communication/commun/marques";
import { Colonne } from "@/components/admin/communication/commun/Colonne";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder, apostrophes } from "@/components/admin/format";
import { exigerCompte } from "@/components/admin/garde";
import { lireListe } from "@/components/admin/lecture";
import { Pagination } from "@/components/admin/Pagination";
import { Marque } from "@/components/admin/Statut";
import { CONNEXION_EXPIREE, lirePage, type ParametresUrl } from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { listerCampagnes } from "@/server/communication/actions/campagnes";
import { courrielPossible } from "@/server/communication/campagnes/figer";
import {
  CANAUX_MESSAGE,
  LIBELLES_CANAL_MESSAGE,
  LIBELLES_STATUT_CAMPAGNE,
  LIBELLES_TYPE_CIBLE,
  STATUTS_CAMPAGNE,
  type TypeCible,
} from "@/server/communication/constantes";
import type { ResumeCampagne } from "@/server/communication/campagnes/lectures";
import { obtenirWhatsApp } from "@/server/communication/whatsapp";
import { lireConfigurationSmtp } from "@/server/courriels/smtp";
import { profilConnecte } from "@/server/projet/profil";

export const metadata: Metadata = { title: "Envois" };

const PAR_PAGE = 15;

export default async function PageEnvois({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const profil = await profilConnecte();
  if (!profil) redirect(CONNEXION_EXPIREE);

  const commandes = commandesAccueil(profil);
  const types = typesVisibles(profil);
  const parametres = await searchParams;
  const filtres = lireFiltresEnvois(parametres, types);
  const filtre = Object.values(filtres).some(Boolean);
  const liste = await lireListe(lirePage(parametres), (page) =>
    listerCampagnes({ ...filtres, page, parPage: PAR_PAGE }),
  );
  const canaux = etatCanaux({
    smtpConfigure: lireConfigurationSmtp(process.env) !== null,
    courrielPossible: courrielPossible(),
    whatsappAutomatique: obtenirWhatsApp() !== null,
  });
  const nouveau = commandes.nouveau ? (
    <Capsule href={CHEMINS.nouveau} couleur="jaune">
      Nouveau message
    </Capsule>
  ) : null;

  return (
    <Colonne largeur={56}>
      <EnTetePage
        titre="Envois"
        description={lier("Les messages envoyés par e-mail et par WhatsApp, du plus récent au plus ancien.")}
      />
      <BandeauResultat />
      <div className={styles.accueil}>
        {((liste.total > 0 || filtre) && nouveau) ||
        commandes.desinscriptions ||
        commandes.reglages ? (
          <div className={styles.commandes}>
            {/* Liste vraiment vide : l’état vide porte déjà cette action. */}
            {liste.total > 0 || filtre ? nouveau : null}
            {commandes.desinscriptions ? (
              <Capsule href={CHEMINS.desinscriptions} couleur="lilas">
                Désinscriptions
              </Capsule>
            ) : null}
            {commandes.reglages ? (
              <Capsule href={CHEMINS.reglages} couleur="lilas">
                Réglages
              </Capsule>
            ) : null}
          </div>
        ) : null}

        <dl className={styles.canaux} aria-label="État des canaux d’envoi">
          {canaux.map(({ nom, pret, texte }) => (
            <div key={nom}>
              <dt>
                <Marque ton={pret ? "terre" : "jaune"} signe={pret ? "coche" : "attention"}>
                  {nom}
                </Marque>
              </dt>
              <dd>{lier(texte)}</dd>
            </div>
          ))}
        </dl>

        {liste.total > 0 || filtre ? <Filtres filtres={filtres} types={types} /> : null}

        {liste.total === 0 ? (
          filtre ? (
            <EtatVide
              titre="Aucun envoi ne correspond"
              actions={<Capsule href={CHEMINS.envois}>Effacer les filtres</Capsule>}
            >
              Changez un filtre, ou effacez-les pour revoir tous les envois.
            </EtatVide>
          ) : (
            <EtatVide titre="Aucun envoi pour l’instant" actions={nouveau}>
              {nouveau
                ? "Préparez un premier message : vous choisirez les destinataires, puis vous vérifierez avant d’envoyer."
                : "Les messages que le comité enverra apparaîtront ici."}
            </EtatVide>
          )
        ) : (
          <>
            <p>{accorder(liste.total, "envoi")}</p>
            <ol role="list" className={styles.liste}>
              {liste.elements.map((campagne) => (
                <li key={campagne.id}>
                  <Carte campagne={campagne} />
                </li>
              ))}
            </ol>
          </>
        )}
        <Pagination
          page={liste.page}
          pages={liste.pages}
          lien={(page) => lienEnvois(filtres, page)}
        />
      </div>
    </Colonne>
  );
}

function Carte({ campagne }: { campagne: ResumeCampagne }) {
  const nombres = compteurs(campagne);
  return (
    <article className={styles.carte}>
      <h2>
        <Link href={CHEMINS.campagne(campagne.id)}>{campagne.nom}</Link>
      </h2>
      <StatutDeCampagne statut={campagne.statut} />
      <p className={styles.mentions}>
        {nomCanal(campagne)} · {nomCategorie(campagne.categorie)} · {nomCible(campagne)}
      </p>
      <p className={styles.mentions}>{dateParlante(campagne)}</p>
      {nombres.length > 0 ? (
        <ul role="list" className={styles.compteurs}>
          {nombres.map(({ statut, libelle, nombre }) => (
            <li key={statut}>
              {libelle}
              {"\u00A0: "}
              <strong>{nombre}</strong>
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}

/** Formulaire GET : sans JavaScript, et seules des valeurs fermées vont dans l’adresse. */
function Filtres({ filtres, types }: { filtres: FiltresEnvois; types: readonly TypeCible[] }) {
  return (
    <details className={styles.filtres} open={Object.values(filtres).some(Boolean)}>
      <summary>Filtrer les envois</summary>
      <form action={CHEMINS.envois}>
        <ListeDeroulante
          name="statut"
          label="État"
          invite="Tous les états"
          defaultValue={filtres.statut ?? ""}
          options={STATUTS_CAMPAGNE.map((valeur) => ({
            valeur,
            libelle: apostrophes(LIBELLES_STATUT_CAMPAGNE[valeur]),
          }))}
        />
        <ListeDeroulante
          name="canal"
          label="Canal"
          invite="Tous les canaux"
          defaultValue={filtres.canal ?? ""}
          options={CANAUX_MESSAGE.map((valeur) => ({
            valeur,
            libelle: LIBELLES_CANAL_MESSAGE[valeur],
          }))}
        />
        {types.length > 1 ? (
          <ListeDeroulante
            name="type"
            label="Destinataires"
            invite="Tous les destinataires"
            defaultValue={filtres.typeCible ?? ""}
            options={types.map((valeur) => ({ valeur, libelle: LIBELLES_TYPE_CIBLE[valeur] }))}
          />
        ) : null}
        <div>
          <Capsule type="submit" couleur="lilas">
            Filtrer
          </Capsule>
          {Object.values(filtres).some(Boolean) ? (
            <Link href={CHEMINS.envois} className={styles.export}>
              Effacer les filtres
            </Link>
          ) : null}
        </div>
      </form>
    </details>
  );
}
