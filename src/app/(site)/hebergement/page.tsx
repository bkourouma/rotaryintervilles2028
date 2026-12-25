import type { Metadata } from "next";

import {
  autresHotelsPartenaires,
  capaciteVille,
  hotelOfficiel,
  navettes,
  priseEnCharge,
  securiteSante,
} from "@/content/hebergement";
import { sites } from "@/content/programme";
import { formatFCFA, formatNombre } from "@/lib/format";

export const metadata: Metadata = {
  title: "Hébergement · Daloa 2028",
};

export default function HebergementPage() {
  return (
    <>
      <h1>Hébergement</h1>

      <section>
        <h2>Hôtel officiel</h2>
        <h3>{hotelOfficiel.nom}</h3>
        <dl>
          <dt>Usages</dt>
          <dd>
            <ul>
              {hotelOfficiel.usages.map((usage) => (
                <li key={usage}>{usage}</li>
              ))}
            </ul>
          </dd>
          <dt>Tarif des chambres</dt>
          <dd>
            {formatFCFA(hotelOfficiel.tarifChambreMinFcfa)} à{" "}
            {formatFCFA(hotelOfficiel.tarifChambreMaxFcfa)}
          </dd>
          <dt>Tarif standing</dt>
          <dd>{formatFCFA(hotelOfficiel.tarifStandingFcfa)}</dd>
          <dt>Tarif des suites</dt>
          <dd>
            {formatFCFA(hotelOfficiel.tarifSuiteMinFcfa)} à{" "}
            {formatFCFA(hotelOfficiel.tarifSuiteMaxFcfa)}
          </dd>
          <dt>Petit-déjeuner</dt>
          <dd>
            {hotelOfficiel.petitDejeunerInclus ? "Inclus" : "Non inclus"}
          </dd>
          <dt>Coordonnées</dt>
          <dd>
            {hotelOfficiel.coordonnees.valeur ??
              hotelOfficiel.coordonnees.libelle}
          </dd>
        </dl>
      </section>

      <section>
        <h2>Capacité de la ville</h2>
        <p>
          {formatNombre(capaciteVille.chambresMin)} à{" "}
          {formatNombre(capaciteVille.chambresMax)} chambres
        </p>
        <ul>
          {capaciteVille.categories.map((categorie) => (
            <li key={categorie.libelle}>
              {categorie.libelle}&nbsp;: {formatNombre(categorie.nombre)}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Autres hôtels partenaires</h2>
        <p>
          {autresHotelsPartenaires.valeur ?? autresHotelsPartenaires.libelle}
        </p>
      </section>

      <section>
        <h2>Prise en charge</h2>
        <p>{priseEnCharge}</p>
      </section>

      <section>
        <h2>Navettes</h2>
        <p>{navettes}</p>
      </section>

      <section>
        <h2>Sites</h2>
        <dl>
          {sites.map((site) => (
            <div key={site.nom}>
              <dt>{site.nom}</dt>
              <dd>{site.usage}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2>Sécurité et santé</h2>
        <p>{securiteSante}</p>
      </section>
    </>
  );
}
