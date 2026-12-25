import type { Metadata } from "next";

import { evenement } from "@/content/evenement";

export const metadata: Metadata = {
  title: "Mentions légales · Daloa 2028",
};

export default function MentionsLegalesPage() {
  return (
    <>
      <h1>Mentions légales</h1>
      <section>
        <h2>Éditeur</h2>
        <ul>
          <li>{evenement.organisateur}</li>
          <li>{evenement.clubPorteur}</li>
        </ul>
      </section>
      <p>Directeur de la publication : à venir</p>
      <p>Hébergeur : à venir</p>
      <p>Contact : à venir</p>
    </>
  );
}
