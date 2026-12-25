import type { Metadata } from "next";

import { pourquoiDaloa } from "@/content/evenement";
import { circuitsDecouverte, patrimoine } from "@/content/patrimoine";

export const metadata: Metadata = {
  title: "Découvrir Daloa · Daloa 2028",
};

export default function DaloaPage() {
  return (
    <>
      <h1>Découvrir Daloa</h1>

      <section>
        <h2>Pourquoi Daloa</h2>
        {pourquoiDaloa.map((raison) => (
          <section key={raison.titre}>
            <h3>{raison.titre}</h3>
            <p>{raison.texte}</p>
          </section>
        ))}
      </section>

      <section>
        <h2>Patrimoine</h2>
        <dl>
          {patrimoine.map((site) => (
            <div key={site.nom}>
              <dt>{site.nom}</dt>
              <dd>{site.description}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2>Circuits de découverte</h2>
        <p>{circuitsDecouverte}</p>
      </section>
    </>
  );
}
