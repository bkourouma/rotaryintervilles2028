import type { Metadata } from "next";

import {
  argumentsPartenariat,
  formatsPartenariat,
  mentionSurDemande,
} from "@/content/partenariat";

export const metadata: Metadata = {
  title: "Devenir partenaire · Daloa 2028",
};

export default function PartenairesPage() {
  return (
    <>
      <h1>Devenir partenaire</h1>

      <section>
        <h2>Arguments</h2>
        {argumentsPartenariat.map((argument) => (
          <section key={argument.titre}>
            <h3>{argument.titre}</h3>
            <ul>
              {argument.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </section>
        ))}
      </section>

      <section>
        <h2>Formats</h2>
        <dl>
          {formatsPartenariat.map((format) => (
            <div key={format.code}>
              <dt>{format.libelle}</dt>
              <dd>{format.description}</dd>
            </div>
          ))}
        </dl>
        <p>{mentionSurDemande}</p>
      </section>

      <section>
        <h2>Demande de partenariat</h2>
        <p>Formulaire de demande : à venir</p>
      </section>
    </>
  );
}
