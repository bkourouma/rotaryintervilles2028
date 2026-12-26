import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { Depliant } from "@/components/admin/documents/partage/Depliant";
import { EnvoiFichier } from "@/components/admin/documents/partage/EnvoiFichier";
import { lienEntreprise } from "@/components/admin/sponsors/chemins";
import type { PieceSponsorLue } from "@/server/sponsors/pieces/lecture";
import { TAILLE_MAX_PIECE_JOINTE } from "@/server/projet/stockage/types";

import { confirmerPiece, retirerPiece } from "./actions";
import {
  ancrePieces,
  type CiblePieces,
  detailPiece,
  estJustificatif,
  relaisEnvoi,
  routeEnvoi,
} from "./logique";
import styles from "./pieces.module.css";

export function PiecesSponsor({
  entrepriseId,
  cible,
  pieces,
  modifiable,
  titre,
}: {
  entrepriseId: string;
  cible: CiblePieces;
  pieces: PieceSponsorLue[];
  modifiable: boolean;
  titre: "Justificatifs" | "Preuves";
}) {
  const ancre = ancrePieces(cible);
  const nature = titre === "Justificatifs" ? "le justificatif" : "la preuve";
  const retour = lienEntreprise(entrepriseId);

  return (
    <div id={ancre} role="group" aria-labelledby={`${ancre}-titre`} className={styles.bloc}>
      <p id={`${ancre}-titre`} className={styles.titre}>
        {titre}
      </p>
      {pieces.length === 0 ? (
        <p>{titre === "Justificatifs" ? "Aucun justificatif joint." : "Aucune preuve jointe."}</p>
      ) : (
        <ul className={styles.liste}>
          {pieces.map((piece) => (
            <li key={piece.id} className={styles.piece}>
              <div>
                <a href={`/api/sponsors/pieces/${piece.id}`} className={styles.lien} download>
                  <span className="lecteur-seul">Télécharger </span>
                  {piece.nomOrigine}
                </a>
                <p>{detailPiece(piece)}</p>
              </div>
              {piece.retirable ? (
                <ConfirmationAction
                  ancre={`piece-retirer-${piece.id}`}
                  libelle="Retirer"
                  precision={`${nature} ${piece.nomOrigine}`}
                  couleurLibelle="lilas"
                  action={retirerPiece}
                  retour={retour}
                  champs={{ pieceId: piece.id }}
                  envoyer="Confirmer le retrait"
                  enCours="Retrait…"
                  couleur="corail"
                  icone="croix"
                >
                  <p>
                    {titre === "Justificatifs"
                      ? "La pièce ne sera plus jointe au versement. Vous ne pourrez plus valider ce versement."
                      : "La pièce ne sera plus jointe à la contrepartie."}
                  </p>
                </ConfirmationAction>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {modifiable ? (
        <div className={styles.commandes}>
          <Depliant
            ancre={`${ancre}-ajout`}
            libelle={titre === "Justificatifs" ? "Ajouter un justificatif" : "Ajouter une preuve"}
          >
            {titre === "Justificatifs" ? (
              <p className={styles.avis}>
                Qui ajoute ou retire un justificatif ne peut pas valider ce versement. Si vous
                avez saisi la réception, joignez-le vous-même{"\u00A0"}: sinon un troisième
                compte sera nécessaire.
              </p>
            ) : null}
            <EnvoiFichier
              route={routeEnvoi(cible)}
              relais={relaisEnvoi(entrepriseId, cible)}
              tailleMax={TAILLE_MAX_PIECE_JOINTE}
              confirmer={confirmerPiece.bind(null, entrepriseId, cible)}
              envoyer={estJustificatif(cible) ? "Joindre le justificatif" : "Joindre la preuve"}
              libelleFichier={estJustificatif(cible) ? "Justificatif" : "Preuve"}
            />
          </Depliant>
        </div>
      ) : null}
    </div>
  );
}
