import type { Metadata } from "next";

import {
  actionInteretPublic,
  causes,
  commissionScientifique,
} from "@/content/causes";
import {
  horaires,
  programme,
  salleDePleniere,
  type Moment,
} from "@/content/programme";

export const metadata: Metadata = {
  title: "Programme · Daloa 2028",
};

function Creneau({ titre, moment }: { titre: string; moment: Moment }) {
  return (
    <section>
      <h3>{titre}</h3>
      <ul>
        {moment.activites.map((activite) => (
          <li key={activite}>{activite}</li>
        ))}
      </ul>
      {moment.lieux.length > 0 ? (
        <>
          <p>Lieux</p>
          <ul>
            {moment.lieux.map((lieu) => (
              <li key={lieu}>{lieu}</li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

export default function ProgrammePage() {
  return (
    <>
      <h1>Programme</h1>

      {programme.map((jour) => (
        <section key={jour.code}>
          <h2>{jour.jour}</h2>
          <Creneau titre="Journée" moment={jour.journee} />
          {jour.soiree ? (
            <Creneau titre="Soirée" moment={jour.soiree} />
          ) : null}
        </section>
      ))}

      <section>
        <h2>Horaires</h2>
        <p>{horaires.valeur ?? horaires.libelle}</p>
      </section>

      <section>
        <h2>Salle de plénière</h2>
        <p>{salleDePleniere.valeur ?? salleDePleniere.libelle}</p>
      </section>

      <section>
        <h2>Causes</h2>
        <table>
          <thead>
            <tr>
              <th scope="col">Activité</th>
              <th scope="col">Volet</th>
              <th scope="col">Cause RI</th>
            </tr>
          </thead>
          <tbody>
            {causes.map((cause) => (
              <tr key={cause.activite}>
                <td>{cause.activite}</td>
                <td>{cause.volet}</td>
                <td>{cause.causesRI.join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2>{actionInteretPublic.titre}</h2>
        <p>{actionInteretPublic.description}</p>
      </section>

      <section>
        <h2>Commission scientifique</h2>
        <ul>
          {commissionScientifique.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </>
  );
}
