// Corps commun à « Mon profil » et à la correction d’un profil par un administrateur.
import { accorder } from "@/components/admin/format";
import { Marque } from "@/components/admin/Statut";
import { espacer } from "@/components/ui/Texte.typo";
import { Titre } from "@/components/ui/Titre";
import type { FicheProfil } from "@/server/profils/lectures";

import { Portrait } from "../commun/Portrait";
import {
  APPARENCES_ETAT,
  avertissementPhoto,
  carteApercu,
  completude,
  ELEMENTS_PUBLICS,
  etatPublication,
  nomAffiche,
} from "./affichage";
import { lier } from "@/components/admin/communication/commun/lier";
import styles from "./Edition.module.css";
import { FormulaireProfil } from "./FormulaireProfil";
import { PhotoProfil } from "./PhotoProfil";

/** Permanent : ce qui est public, et ce qui ne l’est jamais. */
export function MentionPublic() {
  return (
    <section aria-labelledby="titre-public" className={styles.mention}>
      <Titre niveau={2} taille="s" id="titre-public">
        Ce qui est public
      </Titre>
      <p>{espacer(`Sur la page « Comité » du site : ${ELEMENTS_PUBLICS}. Rien d’autre.`)}</p>
      <p>{lier(espacer("Jamais publics : le téléphone, l’e-mail de contact et le numéro WhatsApp."))}</p>
      <p>
        {espacer(
          "Les autres informations servent à l’annuaire interne. Un profil complet est publié sans validation préalable.",
        )}
      </p>
    </section>
  );
}

function Completude({ fiche }: { fiche: FicheProfil }) {
  const { faits, total, manques } = completude(fiche.manques);
  const etat = APPARENCES_ETAT[etatPublication(fiche)];
  return (
    <section aria-labelledby="titre-completude" className={styles.completude}>
      <Titre niveau={2} taille="s" id="titre-completude">
        {`${accorder(faits, "élément requis", "éléments requis")} sur ${total}`}
      </Titre>
      <progress max={total} value={faits} aria-labelledby="titre-completude" />
      <Marque ton={etat.ton} signe={etat.signe}>
        {etat.libelle}
      </Marque>
      {manques.length > 0 ? (
        <>
          <p>{espacer("Il manque :")}</p>
          <ul>
            {manques.map((libelle) => (
              <li key={libelle}>{libelle}</li>
            ))}
          </ul>
        </>
      ) : null}
      {fiche.masque ? (
        <p>Un administrateur a masqué ce profil : il n’apparaît pas sur le site.</p>
      ) : null}
    </section>
  );
}

export function ApercuCarte({ fiche }: { fiche: FicheProfil }) {
  const carte = carteApercu(fiche);
  return (
    <section aria-labelledby="titre-apercu" className={styles.apercu}>
      <Titre niveau={2} taille="s" id="titre-apercu">
        Aperçu de la carte publique
      </Titre>
      <p className={styles.note}>D’après les informations enregistrées.</p>
      <div className={styles.carte}>
        <Portrait photoId={carte.photoId} nom={carte.nom || "?"} largeur={160} />
        <p className={styles.nom}>{carte.nom || "Nom à renseigner"}</p>
        <p>{carte.fonction || "Fonction à renseigner"}</p>
        {carte.club ? <p>{carte.club}</p> : null}
        <p className={styles.biographie}>{carte.biographie || "Biographie à rédiger"}</p>
      </div>
      {fiche.masque ? (
        <p>{espacer("Profil masqué : cette carte n’est pas affichée sur le site.")}</p>
      ) : null}
    </section>
  );
}

export function EditionProfil({ fiche, compteId }: { fiche: FicheProfil; compteId?: string }) {
  return (
    <div className={styles.page}>
      <div className={styles.reperes}>
        <Completude fiche={fiche} />
        <MentionPublic />
      </div>
      <div className={styles.saisies}>
        {/* La photo d’abord : sans JavaScript, son envoi recharge la page. */}
        <section aria-labelledby="titre-photo">
          <Titre niveau={2} taille="s" id="titre-photo">
            Photo
          </Titre>
          <PhotoProfil
            compteId={compteId}
            photoId={fiche.photoId}
            nom={nomAffiche(fiche)}
            estPublic={fiche.public}
            avertissement={avertissementPhoto(fiche)}
          />
        </section>
        <section aria-labelledby="titre-informations">
          <Titre niveau={2} taille="s" id="titre-informations">
            Informations
          </Titre>
          <FormulaireProfil fiche={fiche} compteId={compteId} />
        </section>
      </div>
      <ApercuCarte fiche={fiche} />
    </div>
  );
}
