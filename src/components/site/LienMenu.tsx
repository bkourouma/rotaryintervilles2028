"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";

type PropsLienMenu = Omit<ComponentProps<typeof Link>, "href"> & { href: string };

/** Lien de navigation qui annonce la page courante. */
export function LienMenu({ href, ...reste }: PropsLienMenu) {
  const chemin = usePathname();
  return <Link {...reste} href={href} aria-current={chemin === href ? "page" : undefined} />;
}
