"use client";

import {
  type ChangeEvent,
  type FormEvent,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";

import { apostrophes } from "@/components/admin/format";
import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { MessageChamp } from "@/components/ui/MessageChamp";
import { espacer } from "@/components/ui/Texte.typo";
import { ACCEPT_LOGO, TAILLE_MAX_LOGO } from "@/server/sponsors/validation/affichage";

import styles from "./Fiche.module.css";
import { refusLogo } from "./logique";
import { PlaqueLogo } from "./PlaqueLogo";

type Reponse = { ok: true } | { ok: false; erreurs: Record<string, string[]> };

const PANNE: Reponse = {
  ok: false,
  erreurs: {
    _global: ["L’envoi a été interrompu. Vérifiez votre connexion, puis réessayez."],
  },
};

/** `XMLHttpRequest` : `fetch` ne dit pas où en est l’envoi. */
function transmettre(
  route: string,
  corps: FormData,
  avancer: (pourcent: number) => void,
): Promise<Reponse> {
  return new Promise((resoudre) => {
    const requete = new XMLHttpRequest();
    requete.open("POST", route);
    requete.responseType = "json";
    requete.upload.onprogress = ({ lengthComputable, loaded, total }) => {
      if (lengthComputable) avancer(Math.round((loaded / total) * 100));
    };
    requete.onload = () => resoudre((requete.response as Reponse | null) ?? PANNE);
    requete.onerror = () => resoudre(PANNE);
    requete.onabort = () => resoudre(PANNE);
    requete.send(corps);
  });
}

interface PropsEnvoiLogo {
  /** Route du contrat, utilisée avec JavaScript. */
  route: string;
  /** Route de l’écran, cible du formulaire sans JavaScript. */
  relais: string;
  /** Action serveur : relit l’entreprise, annonce et redirige. */
  confirmer: () => Promise<void>;
  envoyer: string;
  /** Effet immédiat sur le site public, s’il y en a un. */
  consequence: string | null;
}

/** Envoi du logo, avec son aperçu sur fond blanc avant l’envoi. */
export function EnvoiLogo({ route, relais, confirmer, envoyer, consequence }: PropsEnvoiLogo) {
  const id = useId();
  const bandeau = useRef<HTMLDivElement>(null);
  const adresse = useRef<string | null>(null);
  const [apercu, setApercu] = useState<string | null>(null);
  const [refus, setRefus] = useState<string | null>(null);
  const [erreurs, setErreurs] = useState<string[] | null>(null);
  const [progression, setProgression] = useState<number | null>(null);
  const [confirmation, confirmerEnTransition] = useTransition();
  const attente = progression !== null || confirmation;

  useEffect(() => {
    if (erreurs) bandeau.current?.focus();
  }, [erreurs]);

  /** Une adresse d’aperçu garde le fichier en mémoire tant qu’elle n’est pas rendue. */
  function montrer(fichier: File | null) {
    if (adresse.current) URL.revokeObjectURL(adresse.current);
    adresse.current = fichier ? URL.createObjectURL(fichier) : null;
    setApercu(adresse.current);
  }
  useEffect(
    () => () => {
      if (adresse.current) URL.revokeObjectURL(adresse.current);
    },
    [],
  );

  function choisir({ currentTarget }: ChangeEvent<HTMLInputElement>) {
    const fichier = currentTarget.files?.[0] ?? null;
    const motif = fichier ? refusLogo(fichier.name, fichier.size) : null;
    setRefus(motif);
    montrer(motif ? null : fichier);
  }

  async function soumettre(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    if (attente) return;
    const formulaire = evenement.currentTarget;
    const corps = new FormData(formulaire);
    const fichier = corps.get("fichier");
    const motif = fichier instanceof File ? refusLogo(fichier.name, fichier.size) : null;
    if (motif) {
      setRefus(motif);
      setErreurs([motif]);
      return;
    }
    setErreurs(null);
    setProgression(0);
    const reponse = await transmettre(route, corps, setProgression);
    if (reponse.ok) {
      formulaire.reset();
      montrer(null);
      // En transition, la redirection de l’action est appliquée telle quelle : appelée à
      // part, la page est relue et l’annonce se perd.
      confirmerEnTransition(() => confirmer());
    } else {
      setErreurs(Object.values(reponse.erreurs).flat().map(apostrophes));
    }
    setProgression(null);
  }

  return (
    <form
      action={relais}
      method="post"
      encType="multipart/form-data"
      onSubmit={soumettre}
      className={styles.formulaire}
      aria-busy={attente || undefined}
    >
      {erreurs ? (
        <Bandeau ref={bandeau} tabIndex={-1} type="erreur" titre="Le logo n’a pas été envoyé">
          {erreurs.map((message) => (
            <p key={message}>{espacer(message)}</p>
          ))}
        </Bandeau>
      ) : null}
      <p>
        Sur le site, le logo est posé sur une plaque blanche. Un logo blanc ou très clair, sur
        fond transparent, y sera invisible{"\u00A0"}: envoyez une version foncée ou en couleurs.
      </p>
      {consequence ? <p>{consequence}</p> : null}
      <div className={styles.champFichier}>
        <label htmlFor={id}>Fichier du logo</label>
        <MessageChamp id={`${id}-aide`}>
          {`JPEG, PNG ou WebP. ${TAILLE_MAX_LOGO / (1024 * 1024)}\u00A0Mo au plus.`}
        </MessageChamp>
        <input
          id={id}
          name="fichier"
          type="file"
          required
          accept={ACCEPT_LOGO}
          aria-describedby={refus ? `${id}-aide ${id}-erreur` : `${id}-aide`}
          aria-invalid={refus ? true : undefined}
          onChange={choisir}
        />
        {refus ? (
          <MessageChamp type="erreur" id={`${id}-erreur`}>
            {refus}
          </MessageChamp>
        ) : null}
      </div>
      {apercu ? (
        <figure className={styles.vignette}>
          <PlaqueLogo src={apercu} alt="Aperçu du logo choisi, sur fond blanc" />
          <figcaption>
            Aperçu sur fond blanc, avant l’envoi. Si vous ne voyez rien ici, le public ne verra
            rien non plus.
          </figcaption>
        </figure>
      ) : null}
      {attente ? (
        <div className={styles.progression} role="status">
          <progress max={100} value={progression ?? 100} aria-label="Progression de l’envoi" />
          <span>
            {progression !== null && progression < 100
              ? `Envoi\u00A0: ${progression}\u00A0%`
              : "Vérification…"}
          </span>
        </div>
      ) : null}
      <Capsule
        type="submit"
        couleur="terre"
        icone="coche"
        disabled={attente}
        className={styles.envoyer}
      >
        {attente ? "Envoi en cours" : envoyer}
      </Capsule>
    </form>
  );
}
