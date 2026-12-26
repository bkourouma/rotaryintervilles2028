# Profils des membres du comité : contrat du serveur

Un profil (`ProfilComite`) par compte du comité, créé à la première écriture.

## Publication

- **Complet** : nom, prénoms, fonction au comité, photo, biographie d'au moins 80 caractères.
- **Public** : complet ET compte actif ET non masqué. Calculé à chaque lecture, sans
  validation préalable.
- Les coordonnées (téléphone, e-mail de contact, WhatsApp) ne sont jamais publiques.

**La page « Comité » doit être rendue dynamiquement** (`export const dynamic =
"force-dynamic"` ou `await connection()`). Les écritures de ce module appellent
`revalidatePath("/comite")`, mais un compte désactivé, une appartenance ou un rôle changé
ailleurs ne rafraîchissent rien.

## Lecture publique

`lireProfilsPublics()` de `lectures.ts` (fonction serveur ordinaire, pas une action) :

```ts
{ poles: { id, nom, commissions: { id, nom, profils: ProfilPublicCommission[] }[] }[],
  sansCommission: ProfilPublic[] }
```

Tous les pôles et commissions sont présents, même vides. Un membre figure dans chacune de
ses commissions, avec `role`. Tri : ordre d'affichage (absents à la fin), nom, prénoms.
`ProfilPublic` : civilité, nom, prénoms, fonction au comité, `photoId`, biographie, club,
fonction au club, classification, ville, année d'entrée, distinctions.

La biographie est un texte brut avec retours à la ligne (`white-space: pre-line`).

## Actions (`actions/profils.ts`)

Toutes renvoient `Resultat` (`{ ok: true, … } | { ok: false, erreurs }`).

| Action | Entrée | Droit |
| --- | --- | --- |
| `lireMonProfil()` | | tout compte actif |
| `lireProfilMembre(compteId)` | | titulaire ou administrateur |
| `lireAnnuaire({ nom?, commission?, club? })` | `annuaireSchema` | tout compte actif |
| `listerProfilsIncomplets()` | | administrateur |
| `modifierMonProfil(champs)` | `profilSchema` | tout compte actif |
| `modifierProfilMembre({ compteId, …champs })` | `profilMembreSchema` | titulaire ou administrateur |
| `retirerMaPhoto()` | | tout compte actif |
| `retirerPhotoMembre(compteId)` | | titulaire ou administrateur |
| `masquerProfil(compteId)`, `reafficherProfil(compteId)` | | administrateur |
| `changerOrdreAffichage({ compteId, ordre })` | `ordreSchema` (0 à 9999 ou `null`) | administrateur |

Modification partielle : champ absent = inchangé ; vide ou `null` = effacé. Les textes sont
nettoyés (HTML, `<`, `>`, caractères de contrôle et d'inversion de sens retirés) avant le
contrôle de longueur (`LONGUEURS_MAX` de `constantes.ts`).

Les champs de texte sont publics : `profilSchema` y refuse une adresse e-mail, un numéro de
téléphone (10 chiffres ou plus, avec ou sans séparateurs : espaces, `. - ( ) / _ , | : ; · *`)
et un lien `wa.me`. Une suite de chiffres passe si elle se lit entièrement comme des dates, des
années et des nombres d'une phrase : « 2010-2024 », « 2012, 2015, 2019 », « En 2024, 150 000
enfants » ; un montant de 10 chiffres ou plus doit être suivi de sa monnaie. Une adresse reste
refusée avec des espaces autour de `@` et du point, ou écrite « (at) ». Les coordonnées ont
leurs propres champs. Un matricule « AAAA 0000 0000 » annoncé par le mot « matricule »
(éventuellement « consulaire ») passe.

Les lectures renvoient des `FicheProfil` (`lectures.ts`) : champs saisis, coordonnées,
`photoId`, commissions et rôles, `complet`, `manques` (libellés dans
`LIBELLES_ELEMENT_REQUIS`), `masque`, `public`. L'annuaire liste les comptes actifs, avec
`nomCompte` pour ceux sans profil ; jamais l'adresse de connexion.

## Routes

- `POST /api/profils/photo[?compteId=]` : multipart, champ `fichier`, JPEG, PNG ou WebP de
  8 Mo au plus. Même origine, session, titulaire ou administrateur ; 20 envois par compte et
  par 10 minutes (429). Réponse 201 `{ ok: true, photoId }`, sinon `{ ok: false, erreurs }`.
- `GET /api/profils/photo/[photoId]?taille=160|480|960` (480 par défaut) : **publique**,
  profils publics seulement, sinon 404. Cache public de 7 jours, sans `immutable` (et
  l'identifiant change à chaque photo). Un profil masqué (ou redevenu incomplet, ou dont le compte est
  désactivé) n'est plus listé et son URL ne répond plus, mais les caches qui ont déjà la
  photo (navigateurs, relais) la gardent, 7 jours au plus.
- `GET /api/profils/annuaire/photo/[photoId]?taille=…` : tout compte actif ; photo d'un
  compte désactivé pour son titulaire ou un administrateur. Cache privé d'une heure.

Images carrées en WebP, sans métadonnées ; l'original n'est pas conservé. `photoId` change à
chaque envoi. Fichiers dans `STORAGE_DIR`, hors de `public/`.

Pour les écrans : utiliser `<img>` (ou `unoptimized` avec `next/image`), afin que
l'optimiseur de Next ne garde pas la photo d'un profil retiré.

## Journal d'audit

`PROFIL_MODIFIE` (noms des champs seulement), `PROFIL_PHOTO_CHANGEE`,
`PROFIL_PHOTO_RETIREE`, `PROFIL_MASQUE`, `PROFIL_REAFFICHE`, `PROFIL_ORDRE_MODIFIE` ;
cible : identifiant du compte.

## Limites connues

- Le filtre des coordonnées n'est qu'un garde-fou. Il laisse passer une adresse déguisée
  autrement que par « (at) » (« arobase », « point » en toutes lettres, « [.] »), un numéro de
  moins de 10 chiffres, des chiffres écrits en mots, coupés par des lettres ou remplacés par la
  lettre « O », un domaine ou un identifiant de messagerie seul.
- Matricule : refusé pour les années 2000 à 2009 et pour toute autre présentation que
  « AAAA 0000 0000 ». Un numéro volontairement maquillé sous cette forme après le mot
  « matricule » passerait.
