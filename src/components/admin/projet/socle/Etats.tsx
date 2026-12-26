import { Capsule } from "@/components/ui/Capsule";

import { EtatVide } from "../../EtatVide";

interface PropsEtat {
  titre?: string;
  texte?: string;
  /** Où aller ensuite. */
  retour?: { href: string; libelle: string };
}

const ACCUEIL = { href: "/admin/projet", libelle: "Revenir au projet" };

function Etat({
  titre,
  texte,
  retour = ACCUEIL,
}: Required<Pick<PropsEtat, "titre" | "texte">> & PropsEtat) {
  return (
    <EtatVide
      niveau={1}
      titre={titre}
      actions={<Capsule href={retour.href}>{retour.libelle}</Capsule>}
    >
      {texte}
    </EtatVide>
  );
}

/** Page fermée à ce compte. Remplace toute la page (porte son `<h1>`). */
export function PageReservee({
  titre = "Page réservée",
  texte = "Votre compte ne donne pas accès à cette page. Si vous en avez besoin, demandez à un administrateur du comité.",
  retour,
}: PropsEtat) {
  return <Etat titre={titre} texte={texte} retour={retour} />;
}

/** Objet absent ou invisible, sans distinction. Remplace toute la page. */
export function Introuvable({
  titre = "Élément introuvable",
  texte = "Il n’existe pas, ou votre compte ne permet pas de le voir.",
  retour,
}: PropsEtat) {
  return <Etat titre={titre} texte={texte} retour={retour} />;
}
