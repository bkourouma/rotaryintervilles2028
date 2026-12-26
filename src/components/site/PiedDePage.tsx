import Image from "next/image";

import { ListeFaits } from "@/components/ui/ListeFaits";
import { Lobe } from "@/components/ui/Lobe";
import { Rivage } from "@/components/ui/Rivage";
import { contacts, evenement } from "@/content/evenement";
import { menuPiedDePage, menuPrincipal } from "@/content/navigation";

import { LienMenu } from "./LienMenu";
import { ID_NAVIGATION } from "./MenuMobile.ancre";
import styles from "./PiedDePage.module.css";

export function PiedDePage() {
  return (
    <footer className={styles.pied}>
      <p className="lecteur-seul">{evenement.signature}</p>
      <Rivage
        forme="signatureMobile"
        className={`${styles.rive} ${styles.court}`}
        signature={{ texte: evenement.signature, corps: 22.5, debut: 37 }}
      />
      <Rivage
        forme="signatureBureau"
        className={`${styles.rive} ${styles.long}`}
        signature={{ texte: evenement.signature, corps: 82, debut: 121 }}
      />
      <div className={styles.terre}>
        <Lobe as="div" forme="ile" rive="B" couleur="blanc" className={styles.embleme}>
          <Image
            src="/brand/embleme-45e.webp"
            alt={"Emblème de la 45e\u00A0Réunion Intervilles des Clubs Rotary de Côte d’Ivoire, Daloa, février 2028\u00A0: une antilope, une cabosse et la carte de la Côte d’Ivoire"}
            width={892}
            height={551}
            sizes="(min-width: 64rem) 30rem, 80vw"
            loading="eager"
          />
        </Lobe>
        <nav id={ID_NAVIGATION} aria-label="Pages du site">
          <ul role="list" className={`${styles.liens} ${styles.principaux}`}>
            {menuPrincipal.map((lien) => (
              <li key={lien.href}>
                <LienMenu href={lien.href}>{lien.libelle}</LienMenu>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Club et informations légales">
          <ul role="list" className={`${styles.liens} ${styles.secondaires}`}>
            {menuPiedDePage.map((lien) => (
              <li key={lien.href}>
                <LienMenu href={lien.href}>{lien.libelle}</LienMenu>
              </li>
            ))}
          </ul>
        </nav>
        <ListeFaits
          className={styles.faits}
          faits={[
            { terme: "Club porteur", fait: evenement.clubPorteur },
            { terme: "Organisateur", fait: evenement.organisateur },
            { terme: "Téléphone", fait: contacts.telephone.valeur ?? contacts.telephone.libelle },
            { terme: "E-mail", fait: contacts.email.valeur ?? contacts.email.libelle },
            {
              terme: "Réseaux sociaux",
              fait: contacts.reseauxSociaux.valeur ?? contacts.reseauxSociaux.libelle,
            },
          ]}
        />
      </div>
    </footer>
  );
}
