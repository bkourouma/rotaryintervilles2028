// Côté navigateur : la dernière personne pour qui WhatsApp a été ouvert, et la fraîcheur du lien.
// Seul l’identifiant technique de la ligne est retenu, le temps de l’onglet : au retour de
// WhatsApp, un téléphone recharge souvent la page. Ouvert ne veut pas dire envoyé.
const CLE = "envoi-whatsapp-ouvert";
const abonnes = new Set<() => void>();
let ouverte: string | null | undefined;

export function noterOuverture(destinataireId: string): void {
  ouverte = destinataireId;
  try {
    sessionStorage.setItem(CLE, destinataireId);
  } catch {
    // Stockage refusé (navigation privée) : la mémoire de la page suffit.
  }
  abonnes.forEach((prevenir) => prevenir());
}

export function derniereOuverture(): string | null {
  if (ouverte === undefined) {
    try {
      ouverte = sessionStorage.getItem(CLE);
    } catch {
      ouverte = null;
    }
  }
  return ouverte;
}

export function suivreOuverture(prevenir: () => void): () => void {
  abonnes.add(prevenir);
  return () => abonnes.delete(prevenir);
}

// Un lien est désigné par l’instant où le serveur l’a préparé (`preparation`).
const montres = new Set<number>();
const perimes = new Set<number>();

/** Vrai si ce rendu a déjà été montré : « Retour » peut rejouer une ancienne page. */
export function dejaMontre(preparation: number): boolean {
  const deja = montres.has(preparation);
  montres.add(preparation);
  return deja;
}

/** Ce lien ne doit plus s’ouvrir avant que la page ait été relue. */
export function perimer(preparation: number): void {
  perimes.add(preparation);
  abonnes.forEach((prevenir) => prevenir());
}

export const estPerime = (preparation: number): boolean => perimes.has(preparation);

/**
 * `partir` : l’écran n’est plus regardé. `revenir` : il l’est de nouveau (onglet, fenêtre,
 * page rendue par « Retour », réseau). Rend la fonction qui cesse d’écouter.
 */
export function suivreRetour(
  partir: () => void,
  revenir: () => void,
  fenetre: EventTarget,
  page: EventTarget & { visibilityState: string },
): () => void {
  const changer = () => (page.visibilityState === "visible" ? revenir() : partir());
  const retour = () => {
    if (page.visibilityState === "visible") revenir();
  };
  const evenements = ["focus", "pageshow", "online"];
  page.addEventListener("visibilitychange", changer);
  for (const nom of evenements) fenetre.addEventListener(nom, retour);
  return () => {
    page.removeEventListener("visibilitychange", changer);
    for (const nom of evenements) fenetre.removeEventListener(nom, retour);
  };
}
