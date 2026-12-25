import Link from "next/link";

import { chiffresCles, evenement } from "@/content/evenement";
import {
  COTISATION_CLUB_FCFA,
  MOYENS_PAIEMENT,
  formules,
  inclusionsCommunes,
} from "@/content/formules";
import { lienInscription } from "@/content/navigation";
import { piliers, santePublique } from "@/content/piliers";
import { programme } from "@/content/programme";
import { tempsForts } from "@/content/tempsForts";
import { formatFCFA } from "@/lib/format";

function libelleJour(code: string): string {
  return programme.find((jour) => jour.code === code)?.jour ?? code;
}

export default function AccueilPage() {
  return (
    <>
      <h1>{evenement.nom}</h1>
      <p>{evenement.accueil}</p>
      <p>{evenement.signature}</p>
      <dl>
        <dt>Ville</dt>
        <dd>{evenement.ville}</dd>
        <dt>Période</dt>
        <dd>{evenement.periode}</dd>
        <dt>Durée</dt>
        <dd>{evenement.duree}</dd>
      </dl>

      <section>
        <h2>Chiffres clés</h2>
        <ul>
          {chiffresCles.map((chiffre) => (
            <li key={chiffre.libelle}>
              {chiffre.valeur} {chiffre.libelle}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>{evenement.theme}</h2>
        <ol>
          {piliers.map((pilier) => (
            <li key={pilier.numero}>
              <h3>{pilier.titre}</h3>
              <p>{pilier.description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2>{santePublique.titre}</h2>
        <p>{santePublique.description}</p>
      </section>

      <section>
        <h2>Temps forts</h2>
        <ul>
          {tempsForts.map((temps) => (
            <li key={temps.titre}>
              <h3>{temps.titre}</h3>
              <p>
                {libelleJour(temps.jour)}&nbsp;: {temps.description}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Formules d’inscription</h2>
        {formules.map((formule) => (
          <section key={formule.code}>
            <h3>{formule.libelle}</h3>
            <dl>
              <dt>Tarif</dt>
              <dd>{formatFCFA(formule.tarifFcfa)}</dd>
              <dt>Inclusions</dt>
              <dd>
                <ul>
                  {formule.inclusions.map((inclusion) => (
                    <li key={inclusion}>{inclusion}</li>
                  ))}
                </ul>
              </dd>
              {formule.remarque ? (
                <>
                  <dt>Remarque</dt>
                  <dd>{formule.remarque}</dd>
                </>
              ) : null}
            </dl>
          </section>
        ))}
      </section>

      <section>
        <h2>Inclusions communes</h2>
        <ul>
          {inclusionsCommunes.map((inclusion) => (
            <li key={inclusion}>{inclusion}</li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Cotisation club</h2>
        <p>{formatFCFA(COTISATION_CLUB_FCFA)}</p>
      </section>

      <section>
        <h2>Moyens de paiement</h2>
        <p>{MOYENS_PAIEMENT}</p>
      </section>

      <p>
        <Link href={lienInscription.href}>{lienInscription.libelle}</Link>
      </p>
    </>
  );
}
