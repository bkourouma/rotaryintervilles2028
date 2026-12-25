import { Bandeau } from "@/components/ui/Bandeau";

/**
 * Message affiché quand JavaScript est désactivé. Il masque ce qui porte `data-avec-script`
 * (chargement sans fin, consigne d’un formulaire absent).
 */
export function SansScript({ sujet }: { sujet: string }) {
  return (
    <noscript>
      <style>{"[data-avec-script]{display:none!important}"}</style>
      <Bandeau type="erreur" titre="JavaScript est désactivé.">
        {`${sujet} en a besoin. Activez-le dans les réglages de votre navigateur, puis rechargez la page.`}
      </Bandeau>
    </noscript>
  );
}
