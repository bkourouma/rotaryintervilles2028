import type { Metadata } from "next";

import { feuilleDeRoute, lieuEtapePreIntervilles } from "@/content/feuilleDeRoute";
import {
  appuis,
  bureau,
  libelleResponsableAVenir,
  poles,
  relaisLocalDaloa,
  sigles,
  transparence,
} from "@/content/comite";

export const metadata: Metadata = {
  title: "Comité d’organisation · Daloa 2028",
};

export default function ComitePage() {
  return (
    <>
      <h1>Comité d’organisation</h1>

      <section>
        <h2>Bureau</h2>
        <dl>
          {bureau.map((poste) => (
            <div key={poste.fonction}>
              <dt>{poste.fonction}</dt>
              <dd>{poste.responsable ?? libelleResponsableAVenir}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2>Pôles et commissions</h2>
        {poles.map((pole) => (
          <section key={pole.nom}>
            <h3>{pole.nom}</h3>
            <ul>
              {pole.commissions.map((commission) => (
                <li key={commission.nom}>
                  {commission.nom}&nbsp;:{" "}
                  {commission.responsable ?? libelleResponsableAVenir}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </section>

      <section>
        <h2>Appuis</h2>
        <ul>
          {appuis.map((appui) => (
            <li key={appui}>{appui}</li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Sigles</h2>
        <dl>
          {sigles.map((sigle) => (
            <div key={sigle.sigle}>
              <dt>{sigle.sigle}</dt>
              <dd>{sigle.signification}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2>Relais local</h2>
        <p>{relaisLocalDaloa.valeur ?? relaisLocalDaloa.libelle}</p>
      </section>

      <section>
        <h2>Feuille de route</h2>
        <ol>
          {feuilleDeRoute.map((etape) => (
            <li key={`${etape.periode}-${etape.titre}`}>
              {etape.periode}&nbsp;: {etape.titre}
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2>Étape pré-Intervilles</h2>
        <p>
          Lieu&nbsp;: {lieuEtapePreIntervilles.valeur ?? lieuEtapePreIntervilles.libelle}
        </p>
      </section>

      <section>
        <h2>Transparence</h2>
        <p>{transparence}</p>
      </section>
    </>
  );
}
