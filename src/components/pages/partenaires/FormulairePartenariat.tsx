"use client";

import { useEffect, useRef } from "react";

import { Champ } from "@/components/ui/Champ";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { ZoneTexte } from "@/components/ui/ZoneTexte";
import { formatsPartenariat, type CodeFormatPartenariat } from "@/content/partenariat";

import { envoyerPartenariat } from "../formulaire/actions";
import { Formulaire } from "../formulaire/Formulaire";
import { cocherFormat, formatDuLien } from "./format";

const LIBELLES = {
  organisation: "Organisation",
  nomContact: "Votre nom et vos prénoms",
  fonction: "Votre fonction (facultatif)",
  email: "Adresse e-mail",
  telephone: "Téléphone",
  formatInteret: "Format qui vous intéresse",
  message: "Votre projet",
};

/** `format` : celui choisi plus haut dans la page, repris dans la liste. */
export function FormulairePartenariat({ format }: { format?: CodeFormatPartenariat }) {
  const bloc = useRef<HTMLDivElement>(null);

  // Choisir un format après coup coche la capsule sans effacer le reste de la saisie.
  const cocher = (code: CodeFormatPartenariat) => {
    const capsules = bloc.current?.querySelectorAll<HTMLInputElement>('input[name="formatInteret"]');
    if (capsules) cocherFormat(capsules, code);
  };

  // Retour dans l’historique : l’adresse change sans clic sur un lien de choix.
  useEffect(() => {
    if (format) cocher(format);
  }, [format]);

  // Rechoisir le même format ne change pas l’adresse : le choix s’applique donc à chaque clic.
  useEffect(() => {
    const auClic = (clic: MouseEvent) => {
      // Un clic modifié ouvre le lien ailleurs : ce formulaire ne bouge pas.
      if (clic.button !== 0 || clic.ctrlKey || clic.metaKey || clic.shiftKey || clic.altKey) return;
      const lien = clic.target instanceof Element ? clic.target.closest("a[href]") : null;
      const code = lien ? formatDuLien(lien.getAttribute("href") ?? "") : undefined;
      if (code) cocher(code);
    };
    document.addEventListener("click", auClic, true);
    return () => document.removeEventListener("click", auClic, true);
  }, []);

  return (
    <div ref={bloc}>
      <Formulaire
        action={envoyerPartenariat}
        prefixe="partenariat"
        chemin="/partenaires"
        ancre="demande"
        libelles={LIBELLES}
        titreErreur="Votre demande n’est pas partie"
        succes={{
          titre: "Demande envoyée",
          texte: "Merci. Votre demande est enregistrée pour le comité d’organisation.",
          autre: "Faire une autre demande",
        }}
        libelleEnvoi="Envoyer"
      >
        {(champ) => {
          const choisi = champ("formatInteret");
          return (
            <>
              <Champ
                {...champ("organisation")}
                label={LIBELLES.organisation}
                required
                minLength={2}
                maxLength={150}
                autoComplete="organization"
              />
              <Champ
                {...champ("nomContact")}
                label={LIBELLES.nomContact}
                required
                minLength={2}
                maxLength={120}
                autoComplete="name"
              />
              <Champ
                {...champ("fonction")}
                label={LIBELLES.fonction}
                minLength={2}
                maxLength={80}
                autoComplete="organization-title"
              />
              <div className="paire">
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
                  required
                  aide="Hors Côte d’Ivoire : + et l’indicatif."
                />
              </div>
              <ChoixCapsules
                id={choisi.id}
                name={choisi.name}
                defaultValue={choisi.defaultValue || format}
                erreur={choisi.erreur}
                legende={LIBELLES.formatInteret}
                requis
                empile
                options={formatsPartenariat.map(({ code, libelle }) => ({
                  valeur: code,
                  libelle,
                }))}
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
          );
        }}
      </Formulaire>
    </div>
  );
}
