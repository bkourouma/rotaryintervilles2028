// Moteur unique des rivages : une seule boucle d’animation pour toute la page.
// Le défilement donne une cible à chaque rivage visible ; un ressort amorti l’y mène
// en 0,4 s environ, avec un léger dépassement.

const RAIDEUR = 260;
const AMORTISSEMENT = 19;
const PAS = 1 / 120;

export interface Rive {
  svg: SVGSVGElement;
  chemin: SVGPathElement;
  tracer: (avancee: number) => string;
  avancee: number;
  vitesse: number;
}

const NOMBRE = /-?\d+(?:\.\d+)?/g;

/** Prépare l’interpolation entre deux tracés de même structure. */
export function interpoler(retrait: string, plein: string): (avancee: number) => string {
  const debut = (retrait.match(NOMBRE) ?? []).map(Number);
  const fin = (plein.match(NOMBRE) ?? []).map(Number);
  const gabarit = plein.split(NOMBRE);
  if (debut.length !== fin.length) {
    throw new Error(`Tracés incompatibles : ${debut.length} et ${fin.length} nombres`);
  }
  return (avancee) => {
    let trace = gabarit[0];
    for (let i = 0; i < fin.length; i += 1) {
      const valeur = debut[i] + (fin[i] - debut[i]) * avancee;
      trace += Math.round(valeur * 10) / 10 + gabarit[i + 1];
    }
    return trace;
  };
}

const borner = (valeur: number) => Math.min(1, Math.max(0, valeur));

/** Avancée visée : 0 quand la rive entre ou sort de l’écran, 1 quand on la regarde. */
export function avanceeVisee(haut: number, bas: number, ecran: number): number {
  const entree = borner((ecran - haut) / (ecran * 0.55));
  const sortie = borner(bas / (ecran * 0.3));
  const brut = Math.min(entree, sortie);
  return brut * brut * (3 - 2 * brut);
}

/** Un pas de ressort. Renvoie vrai tant que la rive bouge. */
export function avancer(rive: Pick<Rive, "avancee" | "vitesse">, cible: number, duree: number) {
  for (let reste = Math.min(duree, 0.05); reste > 0; reste -= PAS) {
    const pas = Math.min(PAS, reste);
    rive.vitesse += (RAIDEUR * (cible - rive.avancee) - AMORTISSEMENT * rive.vitesse) * pas;
    rive.avancee += rive.vitesse * pas;
  }
  if (Math.abs(cible - rive.avancee) < 0.002 && Math.abs(rive.vitesse) < 0.02) {
    rive.avancee = cible;
    rive.vitesse = 0;
    return false;
  }
  return true;
}

const visibles = new Set<Rive>();
const rives = new Map<Element, Rive>();
let observateur: IntersectionObserver | null = null;
let image = 0;
let precedent = 0;

function dessiner(instant: number) {
  const duree = precedent ? (instant - precedent) / 1000 : 1 / 60;
  precedent = instant;
  const ecran = window.innerHeight;
  // Toutes les lectures avant toutes les écritures.
  const cibles = [...visibles].map((rive) => {
    const boite = rive.svg.getBoundingClientRect();
    return [rive, avanceeVisee(boite.top, boite.bottom, ecran)] as const;
  });
  let encore = false;
  for (const [rive, cible] of cibles) {
    const avant = rive.avancee;
    encore = avancer(rive, cible, duree) || encore;
    if (rive.avancee !== avant) rive.chemin.setAttribute("d", rive.tracer(rive.avancee));
  }
  if (encore) {
    image = requestAnimationFrame(dessiner);
  } else {
    image = 0;
    precedent = 0;
  }
}

function reveiller() {
  if (!image) image = requestAnimationFrame(dessiner);
}

/** Confie une rive au moteur ; renvoie la fonction de retrait. */
export function suivre(rive: Rive): () => void {
  if (!observateur) {
    observateur = new IntersectionObserver(
      (entrees) => {
        for (const entree of entrees) {
          const concernee = rives.get(entree.target);
          if (!concernee) continue;
          if (entree.isIntersecting) visibles.add(concernee);
          else visibles.delete(concernee);
        }
        reveiller();
      },
      { rootMargin: "10% 0px" },
    );
    window.addEventListener("scroll", reveiller, { passive: true });
    window.addEventListener("resize", reveiller, { passive: true });
  }
  rives.set(rive.svg, rive);
  observateur.observe(rive.svg);

  return () => {
    observateur?.unobserve(rive.svg);
    rives.delete(rive.svg);
    visibles.delete(rive);
    rive.chemin.setAttribute("d", rive.tracer(1));
    if (rives.size === 0) {
      observateur?.disconnect();
      observateur = null;
      cancelAnimationFrame(image);
      image = 0;
      precedent = 0;
      window.removeEventListener("scroll", reveiller);
      window.removeEventListener("resize", reveiller);
    }
  };
}
