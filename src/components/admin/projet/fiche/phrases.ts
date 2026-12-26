// L’historique d’une activité dit en phrases. Module pur.

export interface LigneLisible {
  auteur: { nom: string };
  champ: string;
  libelle: string;
  /** Déjà traduits par le moteur (noms, libellés, dates en lettres). */
  avant: string | null;
  apres: string | null;
}

/** Entrées montrées d’emblée ; les plus anciennes sont repliées. */
export const HISTORIQUE_VISIBLE = 5;

// Espaces ordinaires : `espacer` les rend insécables à l’affichage.
const cite = (texte: string) => `« ${texte} »`;

function liste(noms: readonly string[]): string {
  return noms.length < 2
    ? (noms[0] ?? "")
    : `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
}

const decouper = (valeur: string | null) => valeur?.split(", ") ?? [];

/** Phrase d’une date : « a changé l’échéance du … au … ». */
function date(nom: string, avant: string | null, apres: string | null): string {
  if (avant && apres) return `a changé ${nom} du ${avant} au ${apres}`;
  return apres ? `a fixé ${nom} au ${apres}` : `a retiré ${nom} du ${avant}`;
}

function valeur(nom: string, avant: string | null, apres: string | null): string {
  if (avant && apres) return `a changé ${nom} de ${cite(avant)} à ${cite(apres)}`;
  return apres ? `a choisi ${cite(apres)} pour ${nom}` : `a retiré ${nom} ${cite(avant ?? "")}`;
}

function participants(avant: string | null, apres: string | null): string {
  const [anciens, nouveaux] = [decouper(avant), decouper(apres)];
  const ajoutes = nouveaux.filter((nom) => !anciens.includes(nom));
  const retires = anciens.filter((nom) => !nouveaux.includes(nom));
  const gestes = [
    ajoutes.length ? `ajouté ${liste(ajoutes)}` : "",
    retires.length ? `retiré ${liste(retires)}` : "",
  ].filter(Boolean);
  // Deux homonymes échangés : les noms ne disent rien de plus.
  return gestes.length
    ? `a ${gestes.join(" et ")} ${ajoutes.length ? "aux" : "des"} participants`
    : "a changé les participants";
}

function sousTache(avant: string | null, apres: string | null): string {
  if (avant === null) return `a ajouté la sous-tâche ${cite(apres ?? "")}`;
  if (apres === null) return `a supprimé la sous-tâche ${cite(avant)}`;
  const etat = /^(À faire|Faite) : (.*)$/s;
  const [ancien, nouveau] = [etat.exec(avant), etat.exec(apres)];
  if (ancien && nouveau && ancien[2] === nouveau[2] && ancien[1] !== nouveau[1]) {
    return `a ${nouveau[1] === "Faite" ? "coché" : "décoché"} la sous-tâche ${cite(nouveau[2])}`;
  }
  const trier = (texte: string) => texte.split(" ; ").sort().join(" ; ");
  if (avant.includes(" ; ") && trier(avant) === trier(apres)) {
    return "a changé l’ordre des sous-tâches";
  }
  return `a renommé la sous-tâche ${cite(avant)} en ${cite(apres)}`;
}

function geste({ champ, libelle, avant, apres }: LigneLisible): string {
  switch (champ) {
    case "creation":
      return "a créé l’activité";
    case "titre":
      return valeur("le titre", avant, apres);
    case "description":
      if (avant && apres) return "a modifié la description";
      return apres ? "a ajouté une description" : "a effacé la description";
    case "commission":
      return valeur("la commission", avant, apres);
    case "responsable":
      if (avant && apres) return `a confié l’activité à ${apres} à la place de ${avant}`;
      return apres ? `a confié l’activité à ${apres}` : `a retiré ${avant} comme responsable`;
    case "participants":
      return participants(avant, apres);
    case "priorite":
      return valeur("la priorité", avant, apres);
    case "statut":
      return valeur("le statut", avant, apres);
    case "motifBlocage":
      if (!apres) return "a retiré le motif du blocage";
      return `a indiqué le motif du blocage${"\u00A0"}: ${cite(apres)}`;
    case "avancement":
      return `a changé l’avancement de ${avant} à ${apres}`;
    case "dateDebut":
      return date("la date de début", avant, apres);
    case "echeance":
      return date("l’échéance", avant, apres);
    case "jalon":
      return valeur("le jalon", avant, apres);
    case "sousTaches":
      return sousTache(avant, apres);
    case "etiquettes":
      if (!apres) return "a retiré les étiquettes";
      return `a mis les étiquettes ${cite(apres)}`;
    case "piecesJointes":
      return apres
        ? `a ajouté la pièce jointe ${cite(apres)}`
        : `a retiré la pièce jointe ${cite(avant ?? "")}`;
    default:
      return `a modifié « ${libelle} »`;
  }
}

/** « Untel a changé l’échéance du 1er mars 2027 au 5 mars 2027. » */
export function phraseHistorique(ligne: LigneLisible): string {
  return `${ligne.auteur.nom} ${geste(ligne)}.`;
}
