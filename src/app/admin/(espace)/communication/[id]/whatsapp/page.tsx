import type { Metadata } from "next";
import { redirect } from "next/navigation";

import {
  EnvoiEnCours,
  EnvoiFerme,
} from "@/components/admin/communication/whatsapp/EcranWhatsApp";
import { lireEcran } from "@/components/admin/communication/whatsapp/lecture";
import { CHEMINS } from "@/components/admin/communication/commun/chemins";
import { exigerCompte } from "@/components/admin/garde";
import { Introuvable, PageReservee } from "@/components/admin/projet/socle/Etats";
import { lirePage, lireTexte, type ParametresUrl } from "@/components/admin/url";

export const metadata: Metadata = { title: "Envoyer par WhatsApp" };

const RETOUR = { href: CHEMINS.envois, libelle: "Voir les envois" };

export default async function PageEnvoiWhatsApp({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const [{ id }, parametres] = await Promise.all([params, searchParams]);
  const ecran = await lireEcran(id, lireTexte(parametres, "personne"));

  switch (ecran.vue) {
    case "reservee":
      return <PageReservee retour={RETOUR} />;
    case "introuvable":
      return <Introuvable titre="Envoi introuvable" retour={RETOUR} />;
    case "redirection":
      return redirect(ecran.vers);
    case "fermee":
      return (
        <EnvoiFerme
          {...ecran}
          marque={lireTexte(parametres, "marque")}
          personne={lireTexte(parametres, "personne")}
        />
      );
    case "file":
      return (
        <EnvoiEnCours
          {...ecran}
          page={parametres.page ? lirePage(parametres) : undefined}
          marque={lireTexte(parametres, "marque")}
        />
      );
  }
}
