"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { Attente } from "./Attente";
import { etatCourant } from "./navigation.courant";

interface PropsLienNavigation {
  href: string;
  /** Voir `etatCourant`. */
  couvertes?: readonly string[];
  className?: string;
  children: ReactNode;
}

/** Lien de navigation qui annonce la page courante, ou la rubrique qui la contient. */
export function LienNavigation({ href, couvertes, className, children }: PropsLienNavigation) {
  const chemin = usePathname();
  return (
    <Link href={href} className={className} aria-current={etatCourant(href, chemin, couvertes)}>
      {children}
      <Attente />
    </Link>
  );
}
