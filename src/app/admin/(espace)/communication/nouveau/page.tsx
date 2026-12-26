import type { Metadata } from "next";
import type { ReactNode } from "react";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { CHEMINS } from "@/components/admin/communication/commun/chemins";
import { StatutDeCampagne } from "@/components/admin/communication/commun/marques";
import { AnnonceVisible } from "@/components/admin/communication/nouveau/AnnonceVisible";
import { ciblesPermises } from "@/components/admin/communication/nouveau/cibles";
import type { EtatParcours } from "@/components/admin/communication/nouveau/etat";
import { LIMITE_MONTANT_DU } from "@/components/admin/communication/nouveau/etapes";
import { Parcours } from "@/components/admin/communication/nouveau/Parcours";
import { saisieDeModele } from "@/components/admin/communication/nouveau/saisie";
import {
  canauxPossibles,
  verifier,
} from "@/components/admin/communication/nouveau/verification";
import { VerificationMessage } from "@/components/admin/communication/nouveau/VerificationMessage";
import { Colonne } from "@/components/admin/communication/commun/Colonne";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte, exigerResultat, sessionRefusee } from "@/components/admin/garde";
import { Introuvable, PageReservee } from "@/components/admin/projet/socle/Etats";
import { lireTexte, type ParametresUrl } from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { lireModele, listerModeles } from "@/server/communication/actions/modeles";
import { MESSAGES_CAMPAGNE } from "@/server/communication/campagnes/messages";
import { profilConnecte } from "@/server/projet/profil";

export const metadata: Metadata = { title: "Nouveau message" };

const RETOUR = { href: CHEMINS.envois, libelle: "Envois" };
const DEPART: EtatParcours = { etape: 1, saisie: {}, tour: 0 };

// Un envoi refusé parce que les droits ou le brouillon ont changé arrive ici : il est annoncé.
const RESERVEE = (
  <>
    <BandeauResultat />
    <PageReservee
      texte="Votre compte ne permet d’écrire à personne. Les responsables écrivent à leur commission ; écrire aux inscrits et aux clubs demande l’habilitation « communication », donnée par un administrateur."
      retour={{ href: CHEMINS.envois, libelle: "Voir les envois" }}
    />
  </>
);

export default async function PageNouveauMessage({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const profil = await profilConnecte();
  const cibles = profil && ciblesPermises(profil);
  if (!cibles || cibles.types.length === 0) return RESERVEE;

  const parametres = await searchParams;
  const brouillon = lireTexte(parametres, "brouillon");
  const modeleId = lireTexte(parametres, "modele");

  let titre = "Nouveau message";
  let initial = DEPART;
  let adresse: string = CHEMINS.nouveau;
  let verification: ReactNode;

  if (brouillon) {
    const verifiee = await verifier(brouillon);
    if (!verifiee.ok) {
      const { campagneId, _global } = verifiee.erreurs;
      // Session coupée ou panne : connexion ou écran d’erreur, pas « introuvable ».
      if (!campagneId && !_global?.includes(MESSAGES_CAMPAGNE.INTROUVABLE)) {
        exigerResultat(verifiee);
      }
      return (
        <>
          <BandeauResultat />
          <Introuvable
            titre="Brouillon introuvable"
            retour={{ href: CHEMINS.envois, libelle: "Tous les envois" }}
          />
        </>
      );
    }
    const { campagne } = verifiee;
    if (!campagne.droits.gerer) return RESERVEE;
    if (campagne.statut !== "BROUILLON") {
      return (
        <>
          <BandeauResultat />
          <EtatVide
            niveau={1}
            titre="Ce message n’est plus un brouillon"
            actions={<Capsule href={CHEMINS.campagne(campagne.id)}>Voir cet envoi</Capsule>}
          >
            <StatutDeCampagne statut={campagne.statut} />
            <p>Il ne peut plus être modifié ni envoyé une seconde fois d’ici.</p>
          </EtatVide>
        </>
      );
    }
    titre = campagne.nom;
    adresse = CHEMINS.reprendre(campagne.id);
    initial = { etape: 4, saisie: {}, tour: 0, campagneId: campagne.id };
    verification = <VerificationMessage {...verifiee} />;
  } else if (modeleId) {
    const lu = await lireModele(modeleId);
    if (lu.ok) {
      const { saisie, limite } = saisieDeModele(lu.modele);
      adresse = CHEMINS.depuisModele(lu.modele.id);
      initial = {
        ...DEPART,
        saisie,
        note: `Modèle repris : « ${lu.modele.nom} ». Vérifiez son canal et sa catégorie.${
          lu.modele.categorie === "INFORMATION"
            ? " C’est un message d’information : son texte ne peut pas partir en message pratique."
            : ""
        }${
          limite ? ` ${LIMITE_MONTANT_DU}` : ""
        }`,
      };
    } else {
      if (sessionRefusee(lu)) exigerResultat(lu);
      initial = {
        ...DEPART,
        note: "Ce modèle n’existe plus. Vous pouvez en choisir un autre à l’étape « Message ».",
      };
    }
  }

  const { modeles } = exigerResultat(await listerModeles());
  return (
    <Colonne largeur={44}>
      <EnTetePage titre={titre} parent={RETOUR} />
      <AnnonceVisible>
        <BandeauResultat />
      </AnnonceVisible>
      <Parcours
        // Un autre brouillon ou un autre modèle repart de zéro.
        key={adresse}
        initial={initial}
        adresse={adresse}
        cibles={cibles}
        canaux={canauxPossibles()}
        modeles={modeles.map(({ id, nom, canal, categorie, objet, corps }) => ({
          id,
          nom,
          canal,
          categorie,
          objet,
          corps,
        }))}
        verification={verification}
      />
    </Colonne>
  );
}
