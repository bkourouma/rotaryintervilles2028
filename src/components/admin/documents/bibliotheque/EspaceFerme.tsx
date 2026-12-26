import { EtatVide } from "@/components/admin/EtatVide";
import { Capsule } from "@/components/ui/Capsule";

import { CHEMIN_BIBLIOTHEQUE } from "./filtres";

/** Espace ou dossier absent ou interdit : le même écran, sans rien nommer. */
export function EspaceFerme({ dossier = false }: { dossier?: boolean }) {
  return (
    <EtatVide
      niveau={1}
      titre={dossier ? "Dossier introuvable" : "Page réservée"}
      actions={<Capsule href={CHEMIN_BIBLIOTHEQUE}>Bibliothèque</Capsule>}
    >
      {dossier
        ? "Ce dossier n’existe plus, ou votre compte n’y a pas accès."
        : "Cet espace est réservé aux membres de sa commission. Si vous en avez besoin, demandez à un administrateur du comité."}
    </EtatVide>
  );
}
