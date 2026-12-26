---
version: 1
slug: "src-app-site-page-tsx"
primary_target: "src/app/(site)/page.tsx"
related_targets: ["src/app/(site)/layout.tsx"]
---

# Fiche de surface : page d'accueil

Portée : `src/app/(site)/page.tsx` et la coque du site (`src/app/(site)/layout.tsx`, en-tête, pied de page). Mode : Persuade. Mobile d'abord (390 px en premier).

Public : Rotariens et Rotaractiens de Côte d'Ivoire qui ouvrent un lien reçu sur WhatsApp ; partenaires qui jugent le sérieux de l'événement.
Action : s'inscrire (participant) ; inscrire son club. Preuves : programme des cinq jours, lieux nommés, action d'intérêt public, formules et tarifs, comptes certifiés.
Contraintes : aucun fait hors `source.md` ; pas de quantième ; aucun nom de personne ; emblème officiel et cartouche Rotary utilisés tels quels.

## Direction contract

THESIS : Daloa se lit comme un plan-guide. Les lieux et les jours des Intervilles sont des presqu'îles de couleur ; on s'inscrit en posant une capsule sur le rivage. Refusé : la photo de gala assombrie sous un titre en capitales, suivie d'icônes cerclées et d'une frise à pastilles.

OWN-WORLD : aplats sans grain, ni dégradé, ni ombre. Terre vert pomme #8ED462 sur eau crème #F5F1E4, encre #2C2E2A. Le rivage entre les lobes fait toutes les séparations : ni filets, ni cartes. Une seule grotesque à une seule graisse (Special Gothic 600), titres à interlignage 0,95 et approche -0,06em. Commandes en capsules jaune #F5E211, corail #FF705D, bleu #2BA0FF, lilas #EBC1FF, une pastille ronde à l'extrémité. Corail et bleu ne portent que des étiquettes. L'emblème officiel garde ses propres couleurs, jamais teinté.

STORY : en trois secondes le visiteur sait que c'est la 45e Réunion Intervilles, à Daloa, en février 2028, du mercredi au dimanche. Il croit à un accueil chaleureux et tenu, parce que les lieux sont nommés et les cinq jours lisibles. Il s'inscrit.

FIRST VIEWPORT (390 × 844) : barre du haut avec le cartouche et « Menu ». Un seul lobe vert « Daloa » porte le titre, autour de 59 px, et sort du cadre à gauche et à droite. Une baie crème s'ouvre dans le lobe ; l'antilope s'y dresse sur une langue de terre, un sabot au-dessus de l'eau. Capsules jaunes des lieux : Village des Intervilles, Hôtel La Grâce, Bogats Beach. Capsule corail « S'inscrire » épinglée sur le rivage, « Inscrire mon club » juste dessous. Le titre « Cinq jours à Daloa » affleure en bas.

SIGNATURE ET MOUVEMENT : le rivage est un seul tracé SVG que le défilement redessine de lobe en lobe ; le même tracé découpe l'illustration et porte le texte. Tout mouvement dure 0,4 s et dépasse légèrement avant de se poser. La pastille d'une capsule passe de l'extrémité arrière à l'extrémité avant quand la capsule est active. Mouvement réduit : rivages fixes, aucune perte de contenu.

FORM : plan-guide de parcs et jardins (monde catalogue `aww2-zoo-gardens-guide-map`), alternative choisie par le client face à la direction tirée, n° 3 de la liste ordonnée (« Émission commémorative »). Composition de référence : `.impeccable/mocks/decision/challenger-guide-map.html`. seed: none (unavailable)

FINISH : unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Reste à décider

- Chiffres clés (49 clubs, 400 délégués attendus, 5 jours) : hors du premier écran dans l'esquisse ; à remonter si la place le permet.
- Version tablette et ordinateur : à dériver du mobile, le lobe continue de déborder sur deux côtés.
- Emblème officiel : repris de l'affiche en attendant le fichier source.
