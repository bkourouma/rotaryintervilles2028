"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureProjet` ou `lectureProjet`.
import { ecritureProjet, lectureProjet, type Resultat } from "../action";
import * as commentaires from "../commentaires";
import * as schemas from "../validation/commentaires";

export async function ajouterCommentaire(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    schemas.ajoutCommentaireSchema,
    entree,
    commentaires.ajouterCommentaire,
  );
}

export async function modifierCommentaire(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    schemas.modificationCommentaireSchema,
    entree,
    commentaires.modifierCommentaire,
  );
}

export async function supprimerCommentaire(commentaireId: unknown): Promise<Resultat> {
  return ecritureProjet(
    schemas.commentaireIdSchema,
    commentaireId,
    commentaires.supprimerCommentaire,
    "commentaireId",
  );
}

export async function lireCommentaires(
  activiteId: unknown,
): Promise<
  Resultat<{ commentaires: commentaires.CommentaireVue[]; peutCommenter: boolean }>
> {
  return lectureProjet(
    schemas.activiteIdSchema,
    activiteId,
    commentaires.lireCommentaires,
    "activiteId",
  );
}

export async function listerComptesMentionnables(
  activiteId: unknown,
): Promise<Resultat<{ comptes: commentaires.CompteMentionnable[] }>> {
  return lectureProjet(
    schemas.activiteIdSchema,
    activiteId,
    commentaires.comptesMentionnables,
    "activiteId",
  );
}
