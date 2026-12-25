export interface Lien {
  href: string;
  libelle: string;
}

export const menuPrincipal: Lien[] = [
  { href: "/", libelle: "Accueil" },
  { href: "/programme", libelle: "Programme" },
  { href: "/daloa", libelle: "Découvrir Daloa" },
  { href: "/hebergement", libelle: "Hébergement" },
  { href: "/partenaires", libelle: "Devenir partenaire" },
  { href: "/comite", libelle: "Comité" },
  { href: "/contact", libelle: "Contact" },
];

export const lienInscription: Lien = {
  href: "/inscription",
  libelle: "Inscription",
};

export const menuPiedDePage: Lien[] = [
  { href: "/inscription/club", libelle: "Inscription d’un club" },
  { href: "/mentions-legales", libelle: "Mentions légales" },
  { href: "/confidentialite", libelle: "Confidentialité" },
];
