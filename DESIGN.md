---
name: "45e Intervilles Rotary, Daloa 2028"
description: "Un plan-guide en aplats : terre, eau, rivages vivants et capsules à pastille."
colors:
  terre: "#8ed462"
  eau: "#f5f1e4"
  encre: "#2c2e2a"
  jaune: "#f5e211"
  corail: "#ff705d"
  bleu: "#2ba0ff"
  lilas: "#ebc1ff"
  blanc: "#ffffff"
typography:
  display:
    fontFamily: "Special Gothic, Repli Intervilles, Arial Narrow, sans-serif"
    fontSize: "clamp(2.75rem, 15.1vw, 5rem)"
    fontWeight: 600
    lineHeight: 0.95
    letterSpacing: "-0.06em"
    fontVariation: "'wdth' 88"
  headline:
    fontFamily: "Special Gothic, Repli Intervilles, Arial Narrow, sans-serif"
    fontSize: "clamp(2.25rem, 12.3vw, 3.5rem)"
    fontWeight: 600
    lineHeight: 0.95
    letterSpacing: "-0.06em"
    fontVariation: "'wdth' 88"
  headline-m:
    fontFamily: "Special Gothic, Repli Intervilles, Arial Narrow, sans-serif"
    fontSize: "clamp(2rem, 1.55rem + 2.4vw, 4.25rem)"
    fontWeight: 600
    lineHeight: 0.95
    letterSpacing: "-0.06em"
    fontVariation: "'wdth' 88"
  title:
    fontFamily: "Special Gothic, Repli Intervilles, Arial Narrow, sans-serif"
    fontSize: "clamp(1.75rem, 1.5rem + 1.1vw, 2.75rem)"
    fontWeight: 600
    lineHeight: 0.95
    letterSpacing: "-0.06em"
    fontVariation: "'wdth' 88"
  body-l:
    fontFamily: "Special Gothic, Repli Intervilles, Arial Narrow, sans-serif"
    fontSize: "clamp(1.375rem, 1.25rem + 0.55vw, 1.875rem)"
    fontWeight: 600
    lineHeight: 1.24
    letterSpacing: "-0.025em"
    fontVariation: "'wdth' 88"
  body:
    fontFamily: "Special Gothic, Repli Intervilles, Arial Narrow, sans-serif"
    fontSize: "clamp(1.25rem, 1.17rem + 0.35vw, 1.5rem)"
    fontWeight: 600
    lineHeight: 1.24
    letterSpacing: "-0.025em"
    fontVariation: "'wdth' 88"
  label:
    fontFamily: "Special Gothic, Repli Intervilles, Arial Narrow, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.09
    letterSpacing: "-0.025em"
    fontVariation: "'wdth' 88"
rounded:
  capsule: "999px"
  tuile: "2rem"
  ligne: "1.25rem"
spacing:
  "1": "0.25rem"
  "2": "0.5rem"
  "3": "0.75rem"
  "4": "1rem"
  "5": "1.5rem"
  "6": "2rem"
  "7": "3rem"
  "8": "4.5rem"
  "9": "7rem"
  marge: "max(1rem, 4.6vw)"
  section: "clamp(3.5rem, 2.6rem + 5vw, 9rem)"
  rive: "clamp(5.75rem, 17vw, 18rem)"
components:
  capsule:
    backgroundColor: "{colors.jaune}"
    textColor: "{colors.encre}"
    typography: "{typography.body-l}"
    rounded: "{rounded.capsule}"
    height: "2.75rem"
  capsule-large:
    backgroundColor: "{colors.corail}"
    textColor: "{colors.encre}"
    rounded: "{rounded.capsule}"
    height: "4rem"
  champ:
    backgroundColor: "{colors.eau}"
    textColor: "{colors.encre}"
    typography: "{typography.body}"
    rounded: "{rounded.capsule}"
    padding: "0 1.25rem"
    height: "3.25rem"
  choix-capsule:
    backgroundColor: "{colors.eau}"
    textColor: "{colors.encre}"
    rounded: "1.5rem"
    height: "3rem"
  choix-capsule-coche:
    backgroundColor: "{colors.jaune}"
  choix-tuile:
    backgroundColor: "{colors.eau}"
    textColor: "{colors.encre}"
    rounded: "{rounded.tuile}"
    padding: "1rem 1.25rem 1.5rem"
  choix-tuile-cochee:
    backgroundColor: "{colors.jaune}"
  etiquette:
    backgroundColor: "{colors.bleu}"
    textColor: "{colors.encre}"
    rounded: "{rounded.capsule}"
    padding: "0.3125rem 0.8125rem 0.375rem"
  bandeau:
    backgroundColor: "{colors.lilas}"
    textColor: "{colors.encre}"
    rounded: "{rounded.tuile}"
    padding: "1rem"
---

# Design System: 45e Intervilles Rotary, Daloa 2028

## Overview

**Creative North Star: « Le plan-guide de Daloa »**

Le site se lit comme un plan de parc ou de jardin. La page est une eau crème sur laquelle la terre vert pomme dessine des lobes, des presqu'îles et des îles. Les lieux et les jours sont posés sur ce plan, et les commandes sont des capsules épinglées sur la rive. Le rivage, un tracé SVG que le défilement redessine, fait à lui seul les séparations.

Tout est en aplat : ni grain, ni dégradé, ni ombre. Une seule grotesque, à une seule graisse et une seule chasse, porte tous les niveaux ; la hiérarchie vient de la taille. Les titres sont très grands et très serrés, le texte courant reste gros et lisible sur téléphone. Les illustrations sont des aplats dessinés pour le site (antilope, cabosse, rocher, singe, arbre), dans les couleurs du plan.

Le refus de départ reste valable : la photo de gala assombrie sous un titre en capitales, suivie d'icônes cerclées et d'une frise à pastilles.

**Key Characteristics:**
- Aplats francs, sans profondeur simulée.
- Rivages courbes à la place des filets et des cartes entre sections.
- Special Gothic 600, chasse 88 %, partout.
- Capsules à pastille ronde qui traverse le libellé à l'activation.
- Conçu pour le téléphone d'abord, puis redessiné (et non étiré) pour tablette et ordinateur.

## Colors

Une palette de carte illustrée : deux fonds (terre et eau), une encre, et des aplats vifs qui signalent.

### Primary
- **Terre vert pomme** (`terre`) : la couleur des lobes et presqu'îles, du pied de page, et de la confirmation de succès.
- **Eau crème** (`eau`) : le fond de page, les baies et lagunes ouvertes dans la terre, le fond au repos des champs et des choix.
- **Encre** (`encre`) : tout le texte, les contours, les pastilles, le focus, la sélection de texte.

### Secondary
- **Jaune capsule** (`jaune`) : la couleur par défaut des commandes, l'état coché ou courant, la section partenaires, le menu mobile, une des presqu'îles.

### Tertiary
- **Lilas** (`lilas`) : commande secondaire (inscrire un club), presqu'îles, bandeau d'information, une ligne de tableau sur deux.
- **Corail** (`corail`) : la commande « S'inscrire », les étiquettes, la marque « obligatoire », le message d'erreur d'un champ, et l'aplat de la presqu'île du Samedi.
- **Bleu** (`bleu`) : les étiquettes, le bouton « Menu » du téléphone, et l'aplat de la presqu'île du Dimanche.

### Réservé
- **Blanc** (`blanc`, jeton `--blanc`) : réservé au lobe qui porte l'emblème officiel, fourni sur fond blanc.

### Named Rules
**La règle du libellé court.** Corail et bleu portent des étiquettes, des libellés de commande et des messages brefs, jamais un paragraphe. La seule exception en aplat large est la paire de presqu'îles Samedi (corail) et Dimanche (bleu), qui ne porte qu'un nom de jour ; le résumé est écrit en face, sur la crème.

**La règle de l'encre unique.** Le texte est en encre sur tous les aplats. Le crème n'apparaît en texte que sur fond encre (pastilles, lien d'évitement, repères d'étapes faites).

**La règle de l'emblème intact.** L'emblème officiel et le cartouche Rotary gardent leurs couleurs. L'emblème, fourni sur fond blanc, est posé sur une île remplie de blanc plutôt que retouché.

## Typography

**Display Font:** Special Gothic (repli « Repli Intervilles » calé sur sa chasse, puis Arial Narrow)
**Body Font:** la même
**Label/Mono Font:** la même ; chiffres tabulaires pour les tarifs et les tableaux.
**Fichiers :** servis depuis `src/app/fonts/` (`next/font/local`, licence `OFL.txt`), sans appel réseau à la compilation.

**Character:** une grotesque ronde et condensée, grasse sans être lourde, qui parle comme une signalétique de parc.

### Hierarchy
- **Display** (`display`) : le titre du thème sur grand écran et les très grands titres. À partir de 37,5rem : `clamp(5rem, 10.4vw, 17rem)`.
- **Headline** (`headline`, `headline-m`) : titres de section (h1, h2) et sous-titres forts (h3 en taille m). `headline` passe à `clamp(3.5rem, 1.1rem + 7.4vw, 12rem)` à partir de 37,5rem.
- **Title** (`title`) : h3 et h4, libellés de tuile.
- **Body** (`body-l`, `body`) : chapeaux, résumés, texte courant. Mesure limitée à 34em.
- **Label** (`label`) : aides, messages, détails, tableaux.

Le premier écran, le plan « À découvrir » et les grands chiffres dimensionnent le texte en unités de plan ou en `vw`, hors de cette échelle : c'est réservé aux compositions dessinées.

### Named Rules
**La règle d'une seule graisse.** Tout est en 600, sans synthèse de gras ni d'italique. `b`, `strong`, `em`, `dt` et `th` héritent ; on hiérarchise par la taille et l'aplat.

**La règle des titres serrés.** Titres en interlignage 0,95, approche -0,06em, espacement des mots compensé (0,07em), lignes équilibrées, en casse normale.

## Layout

Le mobile (360 à 390 px) est la base. Le texte se tient à `marge` du bord ; les aplats, eux, sortent du cadre.

La page est une suite de lobes. Une terre « pleine » recouvre le bas de la section précédente avec son rivage, qui lui réserve la hauteur `rive`. Les presqu'îles s'accrochent à un bord (largeur au plus 94 %, plafonnée à 60rem) et alternent gauche et droite. Les îles sont des aplats fermés. Les grilles restent asymétriques : colonnes en 3fr/2fr ou 5fr/7fr, piliers décalés en hauteur, capsules de formules de largeurs décroissantes.

Deux compositions (premier écran, plan « À découvrir ») sont dessinées dans une unité de plan `--u` égale à la largeur d'écran divisée par 390, 768 ou 1440, avec un tracé propre à chaque format. Les seuils observés sont 37,5rem (tablette), 48rem (presqu'îles longues), 64rem (grand écran) et 80rem (navigation en ligne à la place du menu).

Sur un téléphone peu haut (barres du navigateur comprises), le premier écran se resserre selon la hauteur visible (`--manque`, calculé avec `svh`, dans `accueil/Ouverture.module.css`) : titre, textes, antilope et capsules de lieux remontent, la capsule « S'inscrire » garde sa taille.

Sur tablette et ordinateur, les hauteurs et les corps du premier écran suivent une unité à part (`--v`), égale à `--u` tant que l'écran est assez haut puis resserrée pour que « S'inscrire » reste visible sans défiler ; le fond s'étire à la même mesure. L'emblème officiel, sur son île blanche, figure dans le premier écran à toutes les tailles. Sur téléphone et tablette, il est en haut à droite, à côté des deux premières lignes d'un titre en quatre lignes. À partir de 64rem, le premier écran se lit en trois temps : l'emblème à gauche, le titre au milieu, l'antilope à droite.

## Elevation & Depth

Aucune ombre, aucun flou, aucun dégradé. La profondeur vient de la superposition des aplats : terre sur eau, baie d'eau dans la terre, capsule sur le rivage. Le menu mobile est une nappe jaune qui descend du haut de l'écran, bordée par son propre rivage, sans voile assombrissant derrière.

### Named Rules
**La règle de l'aplat.** Si deux surfaces doivent se distinguer, on change de couleur ou on dessine un rivage. Quand un bandeau risque de se confondre avec son fond, un contour encre de `0.1875rem` garde sa forme.

## Shapes

Le vocabulaire est la courbe organique pour les surfaces et le rond pour les commandes. Capsules, champs et étiquettes sont entièrement arrondis (`capsule`) ; tuiles, zones de texte et bandeaux prennent `tuile` ; les lignes de tableau, `ligne`. Les pastilles et repères sont des cercles d'encre. Les contours, quand ils existent (commandes de formulaire, bandeaux, repères d'étapes), font `0.1875rem` en encre ; en pointillé, ils signalent l'état désactivé. Les pictogrammes sont des SVG au trait (2,4) à bouts ronds, placés dans une pastille.

Les rivages sont des tracés à deux états de même structure. Un moteur unique les mène de l'un à l'autre au défilement, par un ressort amorti avec un léger dépassement. Mouvement réduit demandé : rivages fixes et aucune transition.

## Components

### Buttons
La capsule est la seule commande du site, en lien ou en bouton.
- **Shape:** entièrement ronde, au moins `2.75rem` de haut ; grande taille `4rem`, petite taille en 1.25rem de corps.
- **Primary:** jaune, texte encre, pastille d'encre à flèche à l'extrémité droite.
- **Hover / Focus:** la pastille passe à l'avant et le libellé glisse à sa place (0,4 s, `cubic-bezier(0.34, 1.4, 0.64, 1)`). Même état pour actif, page courante, pressé ou déplié. Focus : contour encre.
- **Variantes:** corail pour « S'inscrire », lilas pour le club, bleu pour « Menu » ; pastille réduite à un point pour les libellés longs ; icônes flèche, retour, repère, croix, coche.
- **Disabled:** fond crème, contour pointillé, pastille immobile.

### Chips (étiquettes)
- **Style:** petite capsule pleine non cliquable, sans pastille ni contour. Bleu par défaut, corail pour les jours et les alertes courtes.

### Cards / Containers
Le site n'emploie pas de cartes entre ses contenus : le conteneur est le lobe (pleine, gauche, droite, île) en terre, eau, jaune ou lilas.

### Inputs / Fields
- **Style:** libellé au-dessus, contour encre `0.1875rem`, fond crème, forme capsule, `3.25rem` de haut. La zone de texte passe au rayon `tuile` ; la liste déroulante porte une pastille à chevron.
- **Choix:** capsules (choix courts) et tuiles (formules, tarifs). Au repos un point d'encre à droite ; coché, fond jaune et pastille pleine cochée qui passe à gauche. Le contrôle natif couvre toute la surface.
- **Error / Disabled:** erreur en aplat corail avec pictogramme rond, marque « obligatoire » en étiquette corail ; désactivé en contour pointillé.

### Navigation
En-tête de `4.5rem` (`5.25rem` dès 37,5rem) : cartouche à gauche, « Menu » à droite. À partir de 80rem, liens en ligne ; la page courante reçoit un point d'encre devant elle, le survol un soulignement. Le menu mobile est une boîte de dialogue native ; menu ouvert, le fond ne défile pas. Sans JavaScript, « Menu » est un lien vers la navigation du pied de page. Le lien d'évitement apparaît en capsule encre au focus.

### Messages et suivi
- **Bandeau:** information lilas, succès terre, erreur crème avec l'étiquette corail « Erreur » ; contour encre, pictogramme en pastille.
- **Étapes:** repères ronds numérotés ; faite en encre avec coche, courante étirée en capsule jaune. Les noms ne s'affichent qu'à partir de 64rem.
- **Tableau:** sur téléphone, une fiche par ligne ; dès 40rem de conteneur, des bandes à bouts ronds alternant crème et lilas, sans filet.

### Rivage et presqu'îles (signature)
Une presqu'île par jour, alternée gauche et droite : jaune, terre, lilas, corail, bleu. Le nom du jour est posé sur l'aplat, le résumé en face sur l'eau. En pied de page, la signature « L'or brun, au cœur de la cité des antilopes » suit le tracé du rivage.

## Do's and Don'ts

### Do:
- **Do** séparer les sections par un rivage et un changement d'aplat.
- **Do** utiliser la capsule pour toute commande, avec sa pastille et ses 44 px minimum.
- **Do** écrire en encre, en Special Gothic 600, et hiérarchiser par la taille.
- **Do** concevoir chaque écran pour le téléphone d'abord, et redessiner la composition pour les grands formats.
- **Do** garder une seule durée de mouvement (0,4 s) et respecter la demande de mouvement réduit.

### Don't:
- **Don't** ajouter d'ombre, de dégradé, de grain ni de flou.
- **Don't** poser des filets ou des cartes pour séparer des sections.
- **Don't** mettre un paragraphe sur corail ou bleu.
- **Don't** teinter l'emblème officiel ni modifier le cartouche.
- **Don't** introduire une seconde police, une autre graisse ou des titres en capitales.

## Utiliser les composants

Chaque composant de `src/components/ui/` s’importe depuis son fichier : `import { Nom } from "@/components/ui/Nom";`. La coque commune vient de `src/components/site/Coque`. Les textes des exemples sont fictifs.

### Capsule
Commande du site : un lien si `href` est donné, un bouton sinon. `couleur` (jaune, corail, bleu, lilas, terre, eau), `taille` (s, m, l), `icone` (fleche, retour, repere, croix, coche, point), `actif`.
```tsx
import { Capsule } from "@/components/ui/Capsule";

<Capsule href="/programme" couleur="jaune" taille="l">Voir le programme</Capsule>
<Capsule couleur="lilas" icone="point" actif>Option choisie</Capsule>
```

### Titre
Titre de section ou de sous-titre : `niveau` (1 à 4) fixe la balise h1 à h4, `taille` (s, m, l, xl) fixe la taille affichée.
```tsx
import { Titre } from "@/components/ui/Titre";

<Titre niveau={2}>Exemple de section</Titre>
<Titre niveau={3} taille="m">Sous-titre d’exemple</Titre>
```

### Texte
Paragraphe : `taille` (s, m, l), `serre` pour deux ou trois lignes, `as` pour changer la balise (p par défaut).
```tsx
import { Texte } from "@/components/ui/Texte";

<Texte taille="l">Texte d’exemple, court et lisible.</Texte>
<Texte as="span" serre>Deux lignes au plus.</Texte>
```

### Etiquette
Repère court, non cliquable. `couleur` : bleu (défaut), corail, jaune, lilas, terre ou eau.
```tsx
import { Etiquette } from "@/components/ui/Etiquette";

<Etiquette couleur="corail">Exemple</Etiquette>
```

### Lobe
Section du plan, un aplat bordé de son rivage. `forme` (pleine par défaut, gauche, droite, ile), `couleur` (terre, eau, jaune, lilas), `rive` (A, B ou C), `riveMiroir`.
```tsx
import { Lobe } from "@/components/ui/Lobe";

<Lobe couleur="jaune" rive="B" riveMiroir>Contenu d’exemple.</Lobe>
<Lobe forme="gauche" couleur="lilas">Presqu’île d’exemple.</Lobe>
```

### Rivage
Le tracé seul, un aplat SVG dont le défilement redessine la forme. `forme` est une clé de `formes` dans `Rivage.formes.ts` (bordA, bordB, bordC, ileA, ileB…) ; `couleur`, `etire`, `miroir`, `signature` (`{ texte, corps, debut }`). Composant client.
```tsx
import { Rivage } from "@/components/ui/Rivage";

<Rivage forme="bordC" couleur="lilas" etire />
```

### ListeFaits
Paires terme et valeur (lieu, tarif, contact). `faits` est un tableau de `{ terme, fait }`, `terme` servant de clé ; `taille` vaut normal (défaut) ou grand.
```tsx
import { ListeFaits } from "@/components/ui/ListeFaits";

<ListeFaits faits={[{ terme: "Lieu", fait: "Salle d’exemple" }, { terme: "Tarif", fait: "25 000 FCFA" }]} taille="grand" />
```

### Champ
Champ sur une ligne : libellé au-dessus, aide et erreur reliées au contrôle. `label` est obligatoire ; les attributs natifs (`name`, `type`, `required`, `defaultValue`…) vont à l’input.
```tsx
import { Champ } from "@/components/ui/Champ";

<Champ label="Adresse d’exemple" name="adresse" type="email" required aide="Une seule adresse." />
<Champ label="Téléphone d’exemple" name="telephone" erreur="Numéro incomplet." />
```

### ZoneTexte
Champ sur plusieurs lignes, aux mêmes props que `Champ`. `rows` vaut 5 par défaut.
```tsx
import { ZoneTexte } from "@/components/ui/ZoneTexte";

<ZoneTexte label="Message d’exemple" name="message" rows={4} aide="Quelques phrases." />
```

### ListeDeroulante
Liste déroulante avec pastille à chevron. `options` (`valeur`, `libelle`, `disabled`) ou des `<option>` en enfants ; `invite` vaut « Choisissez » par défaut, `null` retire la ligne vide.
```tsx
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";

<ListeDeroulante label="Ville d’exemple" name="ville" invite={null} options={[{ valeur: "a", libelle: "Ville A" }, { valeur: "b", libelle: "Ville B", disabled: true }]} />
```

### ChoixCapsules
Choix court en capsules, radio par défaut ou `type="checkbox"`. `options` (`valeur`, `libelle`, `disabled`, `required`), `defaultValue`, `requis` (affiche la marque obligatoire), `empile` (une capsule par ligne).
```tsx
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";

<ChoixCapsules legende="Choix d’exemple" name="choix" requis options={[{ valeur: "a", libelle: "Option A" }, { valeur: "b", libelle: "Option B" }]} />
<ChoixCapsules legende="Thèmes d’exemple" name="themes" type="checkbox" defaultValue={["a"]} options={[{ valeur: "a", libelle: "Thème A" }, { valeur: "b", libelle: "Thème B" }]} />
```

### ChoixTuiles
Choix unique en grandes tuiles, pour les formules. `options` (`valeur`, `libelle`, `tarif`, `detail`, `disabled`), `defaultValue` (une seule valeur), `requis`.
```tsx
import { ChoixTuiles } from "@/components/ui/ChoixTuiles";

<ChoixTuiles legende="Formule d’exemple" name="formule" defaultValue="a" requis options={[{ valeur: "a", libelle: "Formule A", tarif: "70 000 FCFA", detail: "Détail d’exemple." }, { valeur: "b", libelle: "Formule B", tarif: "40 000 FCFA" }]} />
```

### MessageChamp
Aide ou erreur d’un champ. `type` vaut aide (défaut) ou erreur ; l’erreur porte une icône et un préfixe lu seulement par les lecteurs d’écran.
```tsx
import { MessageChamp } from "@/components/ui/MessageChamp";

<MessageChamp>Indication d’exemple.</MessageChamp>
<MessageChamp type="erreur">Erreur d’exemple.</MessageChamp>
```

### Etapes
Fil des étapes d’un parcours. `etapes` (les noms), `courante` (rang à partir de 1). Les noms ne s’affichent qu’à partir de 64rem.
```tsx
import { Etapes } from "@/components/ui/Etapes";

<Etapes etapes={["Identité", "Formule", "Paiement"]} courante={2} />
```

### Bandeau
Message de page. `type` vaut information (défaut), succes ou erreur ; `titre`, `libelleType`. L’erreur est annoncée aussitôt (role alert), les autres poliment (role status). Les attributs de `div` (`ref`, `tabIndex`) sont transmis.
```tsx
import { Bandeau } from "@/components/ui/Bandeau";

<Bandeau type="succes" titre="Message reçu">Merci, nous revenons vers vous.</Bandeau>
<Bandeau type="erreur" titre="Envoi impossible">Réessayez dans un instant.</Bandeau>
```

### Tableau
Tableau de données. `legende` est obligatoire (`legendeMasquee` la cache visuellement), `colonnes` (`cle`, `titre`, `nombre`), `lignes` (`cle`, `cellules`). La première colonne sert d’en-tête de ligne ; sur téléphone, une fiche par ligne.
```tsx
import { Tableau } from "@/components/ui/Tableau";

<Tableau legende="Grille d’exemple" colonnes={[{ cle: "nom", titre: "Nom" }, { cle: "prix", titre: "Prix", nombre: true }]} lignes={[{ cle: "a", cellules: { nom: "Formule A", prix: "25 000 FCFA" } }]} />
```

### Coque
Coque commune du site : lien d’évitement, en-tête, contenu principal (`main`), pied de page. Le layout `(site)` la pose déjà : elle ne sert que pour une page hors de ce groupe.
```tsx
import { Coque } from "@/components/site/Coque";

<Coque><p>Contenu de la page.</p></Coque>
```

### Règles pour les pages suivantes
- La section qui précède un `Lobe` de forme `pleine` réserve `--rive` en bas, par exemple `padding-bottom: calc(var(--rive) + var(--espace-6))` comme `CinqJours`.
- Une page finit en crème (`eau`) avant le pied de page : l’accueil se termine par `Bienvenue`, en `Lobe couleur="eau"`.
- Les modules CSS de `src/components/ui/` s’écrivent dans `@layer ui`, après `@layer base, ui;`.
- Après une Server Action, React 19 réinitialise le formulaire : repasser les valeurs saisies en `defaultValue`.
- Pour les cases à cocher, `requis` n’affiche que la marque « obligatoire » ; la validation « au moins une » est faite côté serveur.
- Après un envoi, donner le focus au `Bandeau` pour qu’il soit annoncé. Il n’est pas focusable seul : passer `tabIndex={-1}` et une `ref`.

## Pages vitrine

Chaque page garde le plan-guide et a sa propre composition : ruban des jours (programme), îles du Haut-Sassandra (Daloa), échelle des tarifs (hébergement), pôles en presqu’îles (comité). Leurs composants vivent dans `src/components/pages/`.

- Métadonnées d’une page : `metadonneesPage({ titre, description, chemin })`, depuis `@/components/pages/metadonnees`.
- Formulaire public : réutiliser `components/pages/formulaire/Formulaire`, posé sur l’eau ou le lilas (la capsule cochée, jaune, disparaît sur fond jaune). Un dessin ne porte pas la couleur de son aplat.
- Entre deux aplats, la section suivante est un `Lobe` : une `section` nue après un lobe plein coupe le rivage en ligne droite. Un dessin qui recouvre un rivage est positionné (`position: relative`).
- Dans un `Lobe` en grille, ne pas viser `:first-child` : c’est le rivage.
- La soirée du programme est la seule grande surface d’encre : texte crème, accents jaunes.
- Pour un état `:target`, employer un lien natif, pas `Capsule` ni `next/link`.
- Une liste d’informations n’a ni contour ni capsule : ces formes sont réservées aux commandes et aux choix.
- Les montants écrits hors `Texte`, `Titre` et `ListeFaits` passent par `espacer()`.

## Règles du parcours d’inscription et de paiement

Composants dans `src/components/inscription/` ; ils valent aussi pour le club, le suivi et le retour de paiement.
- **Barre d’actions** (`commun/BarreActions`) : « Précédent » à gauche, action principale à droite. Sur téléphone elle reste sous le pouce, avec un rivage à l’encre pour bord, sans ombre. Elle passe en `statique` quand elle cacherait un choix à faire voir (étape 1) ou un montant à lire (paiement).
- **Montant** : à payer, il domine l’écran (`--titre-m`) et n’est écrit qu’une fois. La référence aussi : le bloc de paiement ne la répète pas, sauf à côté des coordonnées de règlement, comme référence à rappeler. Le total affiché est toujours celui du serveur.
- **Coque légère** : logos et « Accueil » seulement. Chaque écran hors étapes s’ouvre par `commun/Tete`, un `h1` de taille m et une presqu’île à droite ; les sections restent en taille s. Seule la confirmation prend toute la largeur, avec un seul mouvement, réservé au dossier payé.
- **Champs** : dans le parcours, les champs facultatifs sont marqués à l’écran et les champs obligatoires sont annoncés aux lecteurs d’écran (`aria-required`), sans marque visible. Ailleurs, la marque « obligatoire » de la section « Inputs » reste la règle. Un choix sans réponse se dit avec son nom, par `messageChoix` : « Choisissez votre qualité. »
- **Jaune** : commandes, choix coché, étape en cours, référence à noter. Les listes alternent lilas et crème ; la fiche en cours d’édition est en crème, cernée d’encre.

## Version outil (espace du comité)

L’espace `/admin` garde les jetons, la police et les capsules du site, au service d’un travail répété : retrouver, comparer, décider. Ni rivage entre les sections, ni titre géant, ni illustration hors des états vides.

- **Échelle dense.** `Outil.module.css` redéfinit les mêmes jetons sur la racine, en valeurs fixes : texte 1.0625rem, titres de 1.375rem à 2.75rem, marge de 1 à 2.5rem. Jamais sous 1rem ; chiffres tabulaires partout.
- **Tailles propres aux modules.** Elles sont relevées dans « Tailles de la version outil », plus bas.
- **Statuts à pictogramme.** Une `Marque` associe un signe, un libellé et un aplat ; la couleur ne dit rien seule. Dans la fiche d’un paiement à vérifier, le jaune est réservé à « Valider » : le verdict prend la terre, le bleu ou le corail.
- **Navigation.** Barre latérale en terre dès 64rem ; en dessous, bandeau court et barre basse à trois onglets, plus un panneau « Plus » en `details`. La page courante porte la capsule jaune, le compteur est en encre. Les entrées sont rangées par groupe (Inscriptions, Organisation, Finances, Communication, Comité) ; un groupe vide ne s’affiche pas. Dans la barre latérale, seul le menu défile : la marque, le compte et la déconnexion restent en place. Le panneau « Plus » défile en entier.
- **Liste dense en fiches.** Un tableau au large, une fiche par ligne sur téléphone, avec un contour encre de `--trait` et le rayon `ligne`. Un paiement à vérifier tient en une bande : qui, montant, référence, moyen et date, commandes à droite. Les montants attendu, demandé et reçu ne se détaillent que s’ils diffèrent.
- **Confirmation en deux temps.** Une capsule ouvre un panneau `details` sur place, qui dit la conséquence puis porte le bouton de confirmation : terre pour avancer, corail pour refuser, annuler ou désactiver. Ni fenêtre modale, ni JavaScript nécessaire. La commande qui ouvre est jaune pour l’action attendue, lilas pour les autres.
- **Pas d’ombre, un seul aplat fort par écran.** L’aplat signale l’essentiel : la file à traiter sur le tableau de bord, l’état de l’inscription en tête de sa fiche. Le reste est en crème, séparé par l’espace ou par un contour.

### Ajouter une entrée de menu et une page

1. **La page**, sous `src/app/admin/(espace)/<rubrique>/page.tsx` : la coque vient du layout. Première instruction, `await exigerCompte()`, avant toute lecture : le layout ne protège rien à lui seul. Pour une page réservée, rendre `ReserveAdministrateurs` avant de lire quoi que ce soit.
2. **L’en-tête** : `EnTetePage` porte le seul `<h1>` de la page.
3. **L’entrée de menu** : une ligne dans `ENTREES` (`src/components/admin/navigation.ts`) avec `libelle`, `href`, `groupe`, et au besoin `role` (droit requis) ou `compteur` (pastille). Le masquage par droit ne remplace pas la garde de la page. Une pastille nouvelle suit « Pastilles du menu ». La barre basse du téléphone garde trois onglets (`pictogramme`) ; le reste va dans « Plus ».
4. **Les écritures** : une action « use server » mince, qui convertit le formulaire, appelle l’action du moteur (elle vérifie la session et les droits) et suit « Action et annonce ».

### Action et annonce

Une seule recette pour tout l’espace ; les exemples sont dans `src/components/admin/README.md`.

1. **Le fait.** Chaque module déclare ses textes dans son dossier : `declarerFaits("module", { cle: fait })`, fixe ou calculé par une fonction. Le code vaut `module.cle`. Les textes sont écrits côté serveur.
2. **Depuis une action.** `conclure(resultat, formulaire, fait, options)`, où `fait` peut être `(resultat) => fait` ; sans résultat de moteur, `annoncer(destination, fait, reference?)`. Options : `conserver`, `destination`, `parametres`.
3. **Depuis une route**, réussite ou erreur : `poserTemoin(acteur, fait, reference?)`, puis réponse 303 avec `Cache-Control: no-store`.
4. **Sur la page d’arrivée.** `<BandeauResultat />`, sans prop, sous l’en-tête, une seule fois par page. Sans lui, rien n’est annoncé.

La preuve de l’action est un témoin à usage unique, lié au compte, valable 30 s, en mémoire du serveur (500 au total, 5 par compte) : une adresse seule n’annonce rien. Une réussite ou une information prend le focus ; une erreur est lue en alerte, sans le prendre.

`parametres` **remplace** la liste des paramètres repris au retour (`statut`, `formule`, `typeDossier`, `type`, `page`) : seulement des paramètres à valeurs fermées, jamais la recherche ni le club. `destination` n’est pas filtrée : elle est toujours écrite par le serveur.

### Cookies de recherche et de filtres

Chaque module déclare ses noms, préfixés `comite_`, dans un module pur (`COOKIES_A_OUBLIER`) ; `cookiesAOublier.ts` les réunit (une ligne d’import et une entrée) et la déconnexion les efface. Ils sont posés sur le chemin `/admin`, `httpOnly` et `sameSite: "strict"`. `tests/admin/cookies.test.ts` refuse un nom ni déclaré ni conservé.

### Pastilles du menu

Un nombre à traiter, à côté d’une entrée.

1. `navigation.ts` : la clé dans `CleCompteur`, `compteur` sur l’entrée de `ENTREES`.
2. `Coque.tsx` : le libellé lu après le nombre, au singulier et au pluriel (`SUITES`).
3. `pastilles.ts` : la lecture dans `lireNombres`. Un refus ou un échec donne `null` : pas de pastille, pas de page cassée, pas de redirection. Elle ne compte rien au-delà des droits du compte, et jamais un total partiel.
4. Les tests : les objets `nombres` reçoivent la nouvelle clé.

Zéro et `null` n’affichent rien ; au-delà de 99, « 99+ ».

Sur téléphone, l’onglet « Plus » porte la somme des pastilles des entrées qu’il contient (les onglets de la barre basse, comme Paiements, n’y comptent pas), lue « N à traiter ».

### Tailles de la version outil

Relevé des CSS de l’espace, en plus des jetons. Ne pas ajouter de valeur sans la noter ici.

- **Texte.** 1rem (mentions, compteurs, onglets), 1.0625rem (`--texte-s`, `--texte-m` : texte courant), 1.125rem (liens de menu, texte dense), 1.25rem (`--texte-l` : marque, identifiants), 1.375rem (`--titre-s`), 1.5rem (marque de la barre latérale), 1.625rem (`--titre-m`), 1.75rem (grands nombres). `--titre-l` : 2rem, 2.5rem dès 64rem. `--titre-xl` : 2.25rem, 2.75rem dès 64rem ; 2.75rem est aussi le plus grand montant.
- **Cibles.** Au moins `--cible` (2.75rem) ; 3.25rem pour les champs d’envoi de fichier et certains champs de finances ; onglets de la barre basse de 4.5rem de haut, 3.5rem de large au moins.
- **Repères dessinés.** Points de 0.5 à 1rem ; pictogrammes en pastille de 1.375, 1.5 ou 1.75rem ; compteur d’au moins 1.625rem ; repère d’onglet de 3.25 × 1.875rem ; jauges de 0.75 ou 0.875rem de haut.
- **Rayons.** `ligne` (1.25rem), `tuile`, `capsule`, les cercles, 1.0625rem (statuts, cases du calendrier), 1.5rem (quelques blocs en aplat ou cernés), `--espace-2` (petits blocs du tableau de bord).
- **Contours.** `--trait` pour les commandes ; 0.125rem pour les statuts, jauges, cases et séparations internes.
- **Coque.** Barre latérale de 15.5rem et rivage de 1.25rem ; barre basse de 4.5rem (32rem de large au plus) ; contenu limité à 82rem, 100rem dès 64rem.
- **Largeurs maximales.** Pages : 62, 76, 80 ou 84rem. Listes et fiches : 48, 52, 56 ou 64rem. Formulaires et panneaux : 32, 40 ou 44rem. Connexion : 30rem. Segments de vue : 26rem. Texte : 65 à 70ch ou `--mesure`.
- **Colonnes.** Minimums des grilles automatiques : 8.5, 9.5, 12, 14 ou 20rem ; colonnes latérales de 15 à 24rem.

## Gestion de projet (espace du comité)

Écrans sous `/admin/projet`, dans la version outil. Composants partagés : `components/admin/projet/socle` ; vues des activités : `components/admin/projet/activites`.

- **Carte d’activité** (`CarteActivite`, `ListeActivites`). Contour encre, sans aplat. Dans l’ordre : titre lié, commission, repères, échéance en toutes lettres, motif de blocage (3 lignes au plus), responsable, participants (« Avec Untel et 2 autres »), avancement (seulement au-delà de 0 %), sous-tâches, commandes.
- **Carte compacte** (`compacte`, tableau par statut seulement) : ni participants ni repère de statut, que le titre de colonne dit déjà. Le repère de retard reste.
- **Repères** (`Marques`). Des `Marque` : signe, libellé et aplat. Retard jamais sur une activité close ; priorité montrée sur les cartes si haute ou critique ; un compte rendu validé se dit « Publié ».
- **Changement de statut** (`ChangerStatut`). Toujours explicite : un dépliant « Changer le statut », les seuls statuts permis au compte, motif obligatoire pour « Bloquée », la conséquence dite pour les statuts qui closent. Fonctionne sans JavaScript. Rien sans droit.
- **Vues.** Liste, tableau et calendrier sont trois adresses, choisies par des liens (`Segments`) sous le même en-tête et les mêmes filtres (`CadreActivites`).
- **Filtres en cookie** (`memoriser`). Ils ne passent jamais par l’adresse : gardés 30 minutes, liés au compte, communs aux trois vues. Les filtres actifs sont redits en toutes lettres, avec de quoi les effacer. Depuis un autre écran, un formulaire (`voirActivites`) les remplace puis ouvre la liste. Le cookie suit « Cookies de recherche et de filtres ».
- **Tableau par statut.** Sous 64rem, une colonne à la fois, choisie par des liens ; au-delà, toutes (trois puis deux, cinq de front dès 80rem). 25 cartes par colonne, puis « Tout voir en liste ». Glisser une carte (souris, grand écran) n’est qu’un raccourci du même contrôle.
- **Calendrier.** La semaine jour par jour sur téléphone et tablette, avec les jalons du mois sans jour précis. Dès 64rem, la grille du mois au-dessus : trois entrées par case (quatre s’il n’en reste qu’une), la semaine détaillée teintée en lilas.
- **Frise des jalons.** Un trait continu et un point par étape : eau à venir, terre atteint, corail dépassé. Le repère écrit dit le même état.
- **Vide et bavardage.** Sans rien à mesurer, pas de barre ni de zéro écrit : une phrase par commission vide, et les commissions sans activité réunies sous « Sans activité » sur le tableau de bord. « Activité récente » : 5 entrées, les changements répétés d’un même auteur sur un même champ fusionnés.

## Documents et dépenses (espace du comité)

Deux outils de la version « outil », sans nouveau jeton ni nouvelle forme.

- **La décision en tête.** La fiche d’une dépense s’ouvre sur un bloc qui réunit état, montant, commission et ligne, attente en cours (ou la raison pour laquelle ce compte ne peut pas approuver) et actions. Les faits, le parcours d’approbation et les justificatifs suivent. Sur la vue du budget, seule la file « À approuver par vous » porte l’aplat jaune.
- **État d’une dépense.** `MarqueDepense` (`components/admin/finances/etat.tsx`) : en attente, seconde approbation attendue, approuvée, payée, annulée. L’annulation se teste avant le statut ; une dépense annulée reste visible, étiquetée et barrée.
- **Montants.** Prévu, engagé, payé et reste en chiffres tabulaires, barre d’exécution, dépassement dit en toutes lettres et en corail. Les commissions sans budget passent après, en liste compacte sous « Sans budget ».
- **Envoi de fichier.** `EnvoiFichier` (`components/admin/documents/partage/`) annonce les types et la limite avant l’envoi, montre la progression, et garde la saisie et le fichier choisi après un refus. Un refus dit quoi faire. Sans JavaScript, le formulaire part vers une route `relayer` de l’écran.
- **Consulter avant de modifier.** La fiche d’un document montre les versions d’abord ; l’ajout d’une version et la modification du titre sont repliés, et rouverts en cas d’erreur.
- **Bibliothèque.** En tuiles, l’espace commun et les espaces qui ont des documents ; les autres dans « Autres espaces ». Un document lié à une dépense se présente à part, avec la mention « ne vaut pas justificatif ».
- **Annonces.** Elles suivent « Action et annonce » (version outil).

## Sponsors, recettes et rapports (espace du comité)

Mêmes règles que la version outil, sans nouveau jeton.

- **Indicateur et détail.** Un compte non habilité voit le nombre de sponsors confirmés et la part de l’objectif, sans nom ni montant. Entreprises, contacts, montants et noms dans les comptes rendus sont réservés aux administrateurs et aux comptes habilités « sponsoring ».
- **Double regard.** La règle se dit avant l’action : qui saisit la réception ou touche au justificatif ne valide pas. Sans le droit de valider, pas de bouton, mais la raison écrite.
- **Commandes.** La capsule qui ouvre un dépliant est lilas (jaune pour l’action attendue) ; le corail ne porte que la confirmation. « Annuler le versement » se tient à part. La tête de la fiche redit reçu, promis et reste, puis une ligne par chose en attente.
- **Logos.** Toujours sur une plaque blanche cernée d’encre, comme sur le site.
- **Affichage public.** Quatre états, en marque et en phrase : visible, pas encore confirmé, sans logo, retiré.
- **Tableaux de montants.** `TableauMontants` : groupe en bande lilas, lignes en retrait, total. En place étroite, une fiche par ligne et une rubrique par ligne, montant à droite. Rien n’est recalculé à l’écran.
- **Trésorerie.** Les barres sont décoratives (cachées aux lecteurs d’écran) et doublées du tableau « Détail par mois » ; plein pour les encaissements, rayé pour les décaissements.
- **Impression.** Compte rendu et arrêtés s’impriment en noir sur blanc, sans coque ni commandes, avec un en-tête daté ; l’en-tête des tableaux se répète.
- **Arrêtés.** Copie immuable : ni modification ni suppression. Un arrêté altéré s’annonce en erreur.

## Communication et profils (espace du comité)

Écrans sous `/admin/communication`, `/admin/mon-profil` et `/admin/annuaire`, dans la version outil, sans nouveau jeton.

- **Nouveau message en quatre étapes.** `Etapes` : canal, destinataires, message, vérification. Les trois premières sont un seul formulaire, utilisable sans JavaScript ; la quatrième relit le brouillon enregistré. Choix en `ChoixCapsules`, filtres rares sous « Plus de filtres ».
- **Variables.** Des capsules eau, une par donnée de la personne, insèrent au curseur ; sans JavaScript, à la fin du texte.
- **Qui le recevra.** Le nombre en grand, les écartés détaillés par motif, les noms repliés. À la vérification, ce bloc est le seul aplat terre, sur toute la largeur.
- **Envoi.** « Envoyer maintenant » (ou « Préparer les liens ») en jaune et « Planifier » en lilas sont deux confirmations en deux temps qui redisent le nombre.
- **Suivi d’un envoi.** Bloc lilas avec la jauge (`Progression`) et les compteurs, puis le message, les motifs d’écart en liens, et les personnes en fiches filtrées par des capsules à compteur. Statuts en `Marque` (`communication/commun/marques.tsx`).
- **WhatsApp, une personne à la fois.** Carte cernée : nom, numéro, « Ouvrir dans WhatsApp » pleine largeur en jaune. Après ouverture, ce bouton passe en lilas (« Rouvrir ») et « Marquer comme envoyé » devient direct, précédé de la question « Avez-vous appuyé sur « Envoyer » ? ». La file suit, la personne du moment en lilas.
- **Confirmation isolée.** Une `ConfirmationAction` seule dans une page en grille s’entoure d’une rangée `.commandes` (flex) : sans elle, la capsule s’étire et le panneau part en fin de page.
- **Mon profil.** Complétude (éléments sur 5, ce qui manque) et « Ce qui est public » en tête, permanents ; photo, puis trois groupes de champs : public, annuaire interne, coordonnées jamais publiques ; aperçu de la carte publique, à droite au large. Un avertissement précède l’envoi ou l’enregistrement qui publie ou retire le profil.
- **Portrait.** Carré aux coins ronds et contour encre ; sans photo, les initiales. Photos servies sans l’optimiseur d’images.
- **Annuaire.** Fiches en grille au large, une par ligne sur téléphone : portrait, nom, fonction, coordonnées en toutes lettres, puis « Appeler », « Écrire », « WhatsApp » en lilas. Recherche et filtres en cookie.
- **Colonne d’une page.** En-tête, bandeau et contenu partagent la même largeur maximale (`communication/commun/Colonne.tsx`) : 40, 44, 56 ou 64rem.
- **Catégorie et modèles.** Un modèle d’information fait passer l’envoi en « information », et une note le dit ; un modèle pratique n’élargit jamais un envoi d’information. Un brouillon enregistré en information ne propose plus « Message pratique » : la catégorie relue en base fait foi. Avant l’enregistrement, un texte repris d’un modèle d’information, ou identique à celui d’un modèle ou d’un envoi d’information, reste en information, de même si le modèle repris n’est plus lisible. L’étape « Message » rappelle en permanence canal, catégorie, cible et nombre de destinataires.
- **Après un marquage WhatsApp.** La carte passe à la personne suivante : sous le bandeau standard, une ligne nomme la personne marquée, relue côté serveur d’après l’identifiant de la ligne. Aucun nom dans le témoin ni dans l’adresse.
- **« e-mail ».** La police n’a pas le trait d’union insécable : `lier()` entoure le mot d’un `nowrap`.

## Pages publiques branchées (comité, partenaires, désabonnement)

Lues à chaque requête (`force-dynamic`), jamais mises en cache ; elles ne montrent que ce que le public peut savoir.

- **Comité.** `lireProfilsPublics` : les membres publiés d’abord ; le bureau par fonctions et les pôles sans profil suivent, sans nom. Sans aucun profil, le comité se présente par fonctions.
- **Partenaires.** `lireSponsorsPublics` : sponsors confirmés, par format, en `Logos` (une vignette par logo, ampleur selon le format). Logo entier sur plaque blanche ; un logo très clair (`logoTresClair`) se pose sur la plaque encre (contraste 13,7 : 1). Sans sponsor, aucune section vide. Demande : `FormulairePartenariat`.
- **Accueil.** Même bloc, plafonné à 12 logos, avec un lien vers la page « Partenaires ».
- **Désabonnement.** Le jeton vient de l’adresse du message ; sans jeton, la page renvoie vers le contact. Avec jeton : une explication et un seul bouton. L’envoi est une action serveur, donc sans JavaScript aussi ; la réponse reçoit le focus et une coupure réseau garde le bouton.
