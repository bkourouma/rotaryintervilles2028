"use client";

import { Champ } from "@/components/ui/Champ";
import { ZoneTexte } from "@/components/ui/ZoneTexte";

import { envoyerContact } from "../formulaire/actions";
import { Formulaire } from "../formulaire/Formulaire";

const LIBELLES = {
  nom: "Nom",
  prenoms: "Prénoms",
  email: "Adresse e-mail",
  telephone: "Téléphone (facultatif)",
  sujet: "Sujet",
  message: "Message",
};

export function FormulaireContact() {
  return (
    <Formulaire
      action={envoyerContact}
      prefixe="contact"
      chemin="/contact"
      ancre="ecrire"
      libelles={LIBELLES}
      titreErreur="Votre message n’est pas parti"
      succes={{
        titre: "Message envoyé",
        texte: "Merci. Votre message est enregistré pour le comité d’organisation.",
        autre: "Écrire un autre message",
      }}
      libelleEnvoi="Envoyer"
    >
      {(champ) => (
        <>
          <div className="paire">
            <Champ
              {...champ("nom")}
              label={LIBELLES.nom}
              required
              minLength={2}
              maxLength={80}
              autoComplete="family-name"
            />
            <Champ
              {...champ("prenoms")}
              label={LIBELLES.prenoms}
              required
              minLength={2}
              maxLength={120}
              autoComplete="given-name"
            />
          </div>
          <Champ
            {...champ("email")}
            label={LIBELLES.email}
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            maxLength={254}
          />
          <Champ
            {...champ("telephone")}
            label={LIBELLES.telephone}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            aide="10 chiffres en Côte d’Ivoire ; ailleurs, commencez par + et l’indicatif."
          />
          <Champ
            {...champ("sujet")}
            label={LIBELLES.sujet}
            required
            minLength={3}
            maxLength={150}
            autoComplete="off"
          />
          <ZoneTexte
            {...champ("message")}
            label={LIBELLES.message}
            required
            minLength={10}
            maxLength={3000}
            rows={6}
            aide="De 10 à 3 000 caractères."
          />
        </>
      )}
    </Formulaire>
  );
}
