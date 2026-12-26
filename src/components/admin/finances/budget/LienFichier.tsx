// Téléchargement : un lien natif, jamais préchargé (un export est journalisé).
import { Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";

export function LienFichier({
  href,
  children,
}: {
  href: string;
  children: string;
}) {
  return (
    <a
      href={href}
      download
      className={`${capsule.capsule} ${capsule.lilas} ${capsule.s}`}
    >
      <span className={capsule.libelle}>{children}</span>
      <Pastille icone="fleche" />
    </a>
  );
}
