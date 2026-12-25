import type { Metadata } from "next";

import { contacts, evenement } from "@/content/evenement";

export const metadata: Metadata = {
  title: "Contact · Daloa 2028",
};

export default function ContactPage() {
  return (
    <>
      <h1>Contact</h1>
      <p>{evenement.accueil}</p>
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
      <p>Formulaire de contact : à venir</p>
    </>
  );
}
