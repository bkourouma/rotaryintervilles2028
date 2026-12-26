"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import {
  CHAMP_RETOUR,
  ETAT_INITIAL,
  erreursHorsChamps,
  type EtatFormulaire,
} from "@/components/admin/etatFormulaire";
import { apostrophes } from "@/components/admin/format";
import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { Champ, type PropsChamp } from "@/components/ui/Champ";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { espacer } from "@/components/ui/Texte.typo";
import { ZoneTexte } from "@/components/ui/ZoneTexte";
import { CIVILITES, LIBELLES_CIVILITE, LONGUEURS_MAX } from "@/server/profils/constantes";
import type { FicheProfil } from "@/server/profils/lectures";

import { enregistrerProfil } from "./actions";
import {
  avertissementEnregistrement,
  CHAMPS_PROFIL,
  type ChampProfil,
  compteurBiographie,
  lireFormulaire,
  valeursDeFiche,
  type ValeursProfil,
} from "./affichage";
import { pageEdition } from "./chemins";
import { lier } from "@/components/admin/communication/commun/lier";
import styles from "./Edition.module.css";

interface PropsFormulaireProfil {
  fiche: FicheProfil;
  /** Correction par un administrateur : compte visé. */
  compteId?: string;
}

export function FormulaireProfil({ fiche, compteId }: PropsFormulaireProfil) {
  const retour = pageEdition(compteId);
  const [etat, soumettre, attente] = useActionState(enregistrerProfil, ETAT_INITIAL, retour);
  const enregistrees = valeursDeFiche(fiche);
  const depart: ValeursProfil = { ...enregistrees, ...etat.valeurs };
  // Saisie en cours, pour le compteur et l’avertissement ; oubliée à chaque réponse.
  const [saisie, setSaisie] = useState<{ etat: EtatFormulaire; valeurs: ValeursProfil } | null>(
    null,
  );
  const valeurs = saisie?.etat === etat ? saisie.valeurs : depart;
  const avertissement = avertissementEnregistrement(fiche, valeurs);
  const bandeau = useRef<HTMLDivElement>(null);
  const generales = erreursHorsChamps(etat, CHAMPS_PROFIL);

  useEffect(() => {
    if (etat.erreurs) bandeau.current?.focus();
  }, [etat]);

  const communs = (nom: ChampProfil) => ({
    name: nom,
    defaultValue: depart[nom],
    erreur: etat.erreurs?.[nom]?.map(apostrophes).join(" "),
  });
  // Un administrateur ne doit pas se voir proposer ses propres données.
  const remplir = (valeur: string): PropsChamp["autoComplete"] => (compteId ? "off" : valeur);

  return (
    <form
      action={soumettre}
      onInput={({ currentTarget }) =>
        setSaisie({ etat, valeurs: lireFormulaire(new FormData(currentTarget)) })
      }
      // Au clavier, le navigateur ne défile pas pour un champ déjà visible en partie : la zone
      // « Biographie » pouvait rester sous la barre basse. `scroll-padding` tient compte d’elle.
      onKeyUp={({ key, target }) => {
        if (key === "Tab") (target as HTMLElement).scrollIntoView({ block: "nearest" });
      }}
      className={styles.formulaire}
      aria-busy={attente || undefined}
    >
      <input type="hidden" name={CHAMP_RETOUR} value={retour} />
      {compteId ? <input type="hidden" name="compteId" value={compteId} /> : null}
      {etat.erreurs ? (
        <Bandeau ref={bandeau} tabIndex={-1} type="erreur" titre="Le profil n’a pas été enregistré">
          {generales.length > 0
            ? generales.map((message) => <p key={message}>{espacer(apostrophes(message))}</p>)
            : "Corrigez le champ signalé ci-dessous, puis recommencez. Vos saisies sont gardées."}
        </Bandeau>
      ) : null}

      <fieldset className={styles.section}>
        <legend>Affiché sur le site public</legend>
        <Champ {...communs("nom")} label="Nom" maxLength={LONGUEURS_MAX.nom} autoComplete={remplir("family-name")} />
        <Champ {...communs("prenoms")} label="Prénoms" maxLength={LONGUEURS_MAX.prenoms} autoComplete={remplir("given-name")} />
        <Champ {...communs("fonctionComite")} label="Fonction au comité" maxLength={LONGUEURS_MAX.fonctionComite} />
        <Champ {...communs("clubRotary")} label="Club Rotary ou Rotaract" maxLength={LONGUEURS_MAX.clubRotary} />
        <div>
          {/* Sans `maxLength` : un texte collé ne doit pas être coupé en silence. */}
          <ZoneTexte
            {...communs("biographie")}
            label="Biographie"
            aide={lier("N’indiquez ni téléphone ni adresse e-mail. De 80 à 1200 caractères.")}
            aria-describedby="compteur-biographie"
            rows={8}
          />
          <p id="compteur-biographie" className={styles.compteur}>
            {compteurBiographie(valeurs.biographie ?? "")}
          </p>
        </div>
      </fieldset>

      <fieldset className={styles.section}>
        <legend>Pour l’annuaire interne seulement</legend>
        <ListeDeroulante
          {...communs("civilite")}
          label="Civilité"
          invite="Non précisée"
          options={CIVILITES.map((valeur) => ({ valeur, libelle: LIBELLES_CIVILITE[valeur] }))}
        />
        <Champ {...communs("fonctionClub")} label="Fonction au club" maxLength={LONGUEURS_MAX.fonctionClub} />
        <Champ {...communs("classification")} label="Classification" maxLength={LONGUEURS_MAX.classification} />
        <Champ {...communs("ville")} label="Ville" maxLength={LONGUEURS_MAX.ville} autoComplete={remplir("address-level2")} />
        <Champ {...communs("anneeEntreeRotary")} label="Année d’entrée au Rotary" inputMode="numeric" maxLength={4} autoComplete="off" />
        <ZoneTexte {...communs("distinctions")} label="Distinctions" maxLength={LONGUEURS_MAX.distinctions} rows={3} />
      </fieldset>

      <fieldset className={styles.section}>
        <legend>Coordonnées, jamais publiques</legend>
        <p className={styles.note}>Visibles des seuls comptes du comité, dans l’annuaire.</p>
        <Champ {...communs("telephone")} label="Téléphone" type="tel" inputMode="tel" autoComplete={remplir("tel")} />
        <Champ {...communs("emailContact")} label="E-mail de contact" type="email" inputMode="email" autoComplete={remplir("email")} />
        <Champ {...communs("whatsapp")} label="Numéro WhatsApp" type="tel" inputMode="tel" autoComplete={remplir("tel")} />
      </fieldset>

      {avertissement ? (
        <div className={styles.avertissement} role="note">
          <p className={styles.titreAvertissement}>{espacer(avertissement.titre)}</p>
          <p>{espacer(avertissement.texte)}</p>
        </div>
      ) : null}
      <Capsule type="submit" couleur="terre" icone="coche" disabled={attente} className={styles.envoyer}>
        {attente ? "Enregistrement…" : "Enregistrer le profil"}
      </Capsule>
    </form>
  );
}
