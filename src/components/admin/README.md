# Socle de l’espace du comité

Pour les prochains écrans (communication et profils, sponsors et budget). Les règles de dessin sont dans `DESIGN.md`, « Version outil ».

## Déclarer un fait

Un fait est le texte d’un résultat (`type`, `titre`, `detail`). Chaque module déclare les siens dans `faits.ts`, dans son dossier.

```ts
// src/components/admin/<module>/faits.ts
import { declarerFaits } from "../faits";

export const FAITS_ESSAI = declarerFaits("essai", {
  enregistre: { type: "succes", titre: "Essai enregistré", detail: "Il figure dans la liste." },
  importe: (lignes: number) => ({
    type: "information",
    titre: "Essai importé",
    detail: `Lignes reçues : ${lignes}.`,
  }),
  refuse: { type: "erreur", titre: "Envoi refusé", detail: "Choisissez un autre fichier." },
});
```

Le code du fait vaut `module.cle` (`essai.enregistre`). Les références d’un texte calculé ne sont pas sensibles (nombre, numéro de version) ; un message de refus repris dans un texte est écrit par le serveur.

## Annoncer un résultat

Une action « use server » reste mince : elle lit le formulaire, appelle le moteur (qui vérifie la session et les droits) et finit par `conclure`.

```ts
return conclure(resultat, formulaire, FAITS_ESSAI.enregistre, { conserver: ["titre"] });
return conclure(resultat, formulaire, ({ lignes }) => FAITS_ESSAI.importe(lignes), {
  destination: ({ id }) => `/admin/essais/${id}`,
});
```

- Succès : retour à la page du champ `retour` (ou à `destination`), avec l’annonce.
- Refus : `EtatFormulaire` rendu au formulaire, avec les saisies nommées dans `conserver`. Session refusée : page de connexion.
- Sans résultat de moteur : `annoncer(destination, fait, reference?)`, qui redirige.

La page d’arrivée rend `<BandeauResultat />`, sans prop, sous l’en-tête, une seule fois. Sans lui, rien n’est annoncé.

## Annoncer une erreur depuis une route

Un route handler pose le témoin lui-même, puis répond 303 sans mise en cache. La même forme sert à une réussite.

```ts
const compte = await compteConnecte(); // "@/server/auth/garde"
if (!compte) return redirection(CONNEXION_EXPIREE);
// ...
await poserTemoin(compte.acteur, FAITS_ESSAI.refuse); // reference? en troisième argument
return redirection("/admin/essais");

function redirection(adresse: string): Response {
  return new Response(null, {
    status: 303,
    headers: { Location: adresse, "Cache-Control": "no-store" },
  });
}
```

Pour un envoi de fichier sans JavaScript, `relayer` (`documents/partage/relais.ts`) applique cette forme.

Une route qui reçoit un formulaire contrôle aussi la provenance de la demande : voir `memeOrigine` dans `src/app/admin/(espace)/export/telecharger/route.ts`.

## Déclarer un cookie de filtres

Une recherche ou un filtre libre ne passe jamais par l’adresse : il va dans un cookie, effacé à la déconnexion.

1. Dans le module, un fichier pur (sans `next/headers`) :

   ```ts
   export const COOKIE_FILTRES_ESSAI = "comite_filtres_essai";
   export const COOKIES_A_OUBLIER: readonly string[] = [COOKIE_FILTRES_ESSAI];
   ```

2. Dans `cookiesAOublier.ts` : une ligne d’import (avec alias) et une entrée `...alias`.
3. Poser le cookie avec `optionsRecherche(maxAge, production)` (`recherche/memoire.ts`) : `httpOnly`, `sameSite: "strict"`, `path: "/admin"`, `secure` en production.
4. Si la valeur est personnelle, la lier au compte, comme `documents/bibliotheque/memoire.ts`.
5. Dans `tests/admin/cookies.test.ts`, ajouter la pose au premier scénario : il attend un cookie posé par nom déclaré.

## Ajouter une entrée de menu

La page d’abord (`DESIGN.md`, « Ajouter une entrée de menu et une page »), puis une ligne dans `ENTREES` (`navigation.ts`) : `href`, `libelle`, et au besoin `groupe`, `role`, `pictogramme`. La barre basse garde trois onglets.

Avec une pastille, en plus :

1. `navigation.ts` : la clé dans `CleCompteur`, et `compteur` sur l’entrée de `ENTREES`.
2. `Coque.tsx` : le singulier et le pluriel dans `SUITES`.
3. `pastilles.ts` : la lecture dans `lireNombres`, enveloppée par `sansEchec`. Elle passe par une action du moteur qui vérifie les droits et rend `null` si elle est refusée, incomplète ou sans objet. Elle ne redirige pas.
4. Tests : compléter les objets `nombres` de `tests/admin/pastilles.test.ts` et `droits.test.ts` ; couvrir l’accord, le refus et l’échec dans `pastilles.test.ts`.

## Pièges

- **Fait écrit à la main.** Seul un fait issu de `declarerFaits` est accepté. Aucun texte ne vient de l’adresse.
- **Bandeau oublié ou doublé.** Le premier rendu consomme le témoin.
- **Témoin.** Usage unique, 30 s, lié au compte, en mémoire d’un serveur unique. Le registre garde 500 témoins au total et 5 par compte ; un témoin évincé ne coûte que son annonce.
- **`parametres`** remplace la liste commune (`statut`, `formule`, `typeDossier`, `type`, `page`) : redire ceux qu’on garde. Seulement des paramètres à valeurs fermées, jamais la recherche ni le club.
- **`destination`** n’est pas filtrée : elle est toujours écrite par le serveur.
- **Référence.** Un champ `reference` du résultat accompagne l’annonce ; il n’est affiché que s’il s’agit d’une référence d’inscription (`DAL-…`, `CLB-…`).
- **Saisies.** Jamais un mot de passe dans `conserver`.
- **Nom de cookie.** Toujours préfixé `comite_` : le garde-fou de `cookies.test.ts` ne voit que ces noms. Un cookie qui doit survivre à la déconnexion s’ajoute à `CONSERVES`, avec sa raison.
- **Droits.** `role` et la pastille ne protègent rien : chaque page commence par `await exigerCompte()`.
