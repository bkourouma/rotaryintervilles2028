import Link from "next/link";
import type { ReactNode } from "react";

import { contacts, evenement } from "@/content/evenement";
import {
  lienInscription,
  menuPiedDePage,
  menuPrincipal,
} from "@/content/navigation";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header>
        <p>
          <Link href="/">{evenement.nomCourt}</Link>
        </p>
        <nav aria-label="Menu principal">
          <ul>
            {menuPrincipal.map((lien) => (
              <li key={lien.href}>
                <Link href={lien.href}>{lien.libelle}</Link>
              </li>
            ))}
            <li>
              <Link href={lienInscription.href}>{lienInscription.libelle}</Link>
            </li>
          </ul>
        </nav>
      </header>
      <main>{children}</main>
      <footer>
        <nav aria-label="Pied de page">
          <ul>
            {menuPiedDePage.map((lien) => (
              <li key={lien.href}>
                <Link href={lien.href}>{lien.libelle}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <p>Club porteur : {evenement.clubPorteur}</p>
        <p>Organisateur : {evenement.organisateur}</p>
        <dl>
          <dt>Téléphone</dt>
          <dd>{contacts.telephone.valeur ?? contacts.telephone.libelle}</dd>
          <dt>E-mail</dt>
          <dd>{contacts.email.valeur ?? contacts.email.libelle}</dd>
          <dt>Réseaux sociaux</dt>
          <dd>
            {contacts.reseauxSociaux.valeur ?? contacts.reseauxSociaux.libelle}
          </dd>
        </dl>
      </footer>
    </>
  );
}
