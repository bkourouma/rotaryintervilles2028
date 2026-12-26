import { Capsule } from "@/components/ui/Capsule";

export function LienProfil({ href, libelle }: { href: string; libelle: string }) {
  return (
    <Capsule href={href} couleur="lilas" taille="s">
      {libelle}
    </Capsule>
  );
}
