// Accès aux écrans des sponsors. Le masquage ne protège rien : le moteur refuse de toute façon.
// Chaque page commence par `exigerAccesSponsoring()`, avant toute lecture du module.
import { exigerCompte } from "@/components/admin/garde";
import { EtatVide } from "@/components/admin/EtatVide";
import { Capsule } from "@/components/ui/Capsule";
import { profilSponsoringConnecte } from "@/server/sponsors/action";
import { peutVoirSponsors } from "@/server/sponsors/droits";

/** Compte de la session, et vrai s'il est administrateur ou habilité « sponsoring ». */
export async function exigerAccesSponsoring() {
  const compte = await exigerCompte();
  const profil = await profilSponsoringConnecte();
  return { compte, profil, habilite: profil !== null && peutVoirSponsors(profil) };
}

/** Page fermée à un compte non habilité. À rendre avant toute lecture de données. */
export function ReserveSponsoring() {
  return (
    <EtatVide
      niveau={1}
      titre="Page réservée"
      actions={<Capsule href="/admin/sponsors">Voir l’indicateur des sponsors</Capsule>}
    >
      Le détail des entreprises est réservé aux administrateurs et aux comptes habilités
      « sponsoring ». Si vous en avez besoin, demandez à un administrateur du comité.
    </EtatVide>
  );
}
