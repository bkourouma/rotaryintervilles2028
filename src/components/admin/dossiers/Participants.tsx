import { espacer } from "@/components/ui/Texte.typo";
import type { DetailDossier } from "@/server/admin/dossiers";
import {
  LIBELLES_CODE_FORMULE,
  LIBELLES_HEBERGEMENT,
  LIBELLES_JOUR_ARRIVEE,
  LIBELLES_MODE_TRANSPORT,
  LIBELLES_QUALITE,
  LIBELLES_TAILLE_TSHIRT,
} from "@/server/validation/constantes";

import { LienCourriel, Montant } from "../Valeurs";
import { Faits, faitTelephone } from "./Fiche";
import styles from "./Fiche.module.css";

const ouiNon = (valeur: boolean) => (valeur ? "Oui" : "Non");

export function Participants({
  participants,
}: {
  participants: DetailDossier["dossier"]["participants"];
}) {
  return (
    <ol role="list" className={styles.liste}>
      {participants.map((p) => (
        <li key={p.id} className={styles.article}>
          <div className={styles.tete}>
            <h3>
              {p.nom} {p.prenoms}
            </h3>
            <p>
              {espacer(LIBELLES_CODE_FORMULE[p.formule])}, <Montant valeur={p.tarifFcfa} />
            </p>
          </div>
          <Faits
            faits={[
              { terme: "E-mail", fait: <LienCourriel adresse={p.email} />, large: true },
              faitTelephone(p.telephone),
              { terme: "Qualité", fait: LIBELLES_QUALITE[p.qualite] },
              { terme: "Club", fait: p.club },
              { terme: "Fonction au club", fait: p.fonctionClub || "Non précisée" },
              { terme: "Taille du T-shirt", fait: LIBELLES_TAILLE_TSHIRT[p.tailleTshirt] },
              { terme: "Jour d’arrivée", fait: LIBELLES_JOUR_ARRIVEE[p.jourArrivee] },
              { terme: "Transport", fait: LIBELLES_MODE_TRANSPORT[p.modeTransport] },
              { terme: "Hébergement", fait: LIBELLES_HEBERGEMENT[p.hebergement] },
              { terme: "Navette", fait: ouiNon(p.besoinNavette) },
              { terme: "Sortie agroforesterie", fait: ouiNon(p.sortieAgroforesterie) },
              { terme: "Après-midi à Bogats Beach", fait: ouiNon(p.apresMidiBogats) },
              {
                terme: "Restrictions alimentaires",
                fait: p.restrictionsAlimentaires || "Aucune indiquée",
                large: Boolean(p.restrictionsAlimentaires),
              },
            ]}
          />
        </li>
      ))}
    </ol>
  );
}
