// Tout le site partage UNE connexion SQLite. L'adaptateur de Prisma met bien les
// transactions à la file, mais laisse passer les requêtes lancées hors transaction :
// elles s'exécutent alors dans la transaction en cours d'une autre requête, voient ses
// données non validées et disparaissent avec elle si elle est annulée.
//
// Ici, tout accès hors transaction (lecture, écriture, SQL direct) attend la fin de la
// transaction en cours. Le verrou est posé sous Prisma : l'appelant n'a rien à faire.
import { AsyncLocalStorage } from "node:async_hooks";

import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

import type { PrismaClient } from "@/generated/prisma/client";

type Connexion = Awaited<ReturnType<PrismaBetterSqlite3["connect"]>>;

const ACCES_INTERDIT =
  "Accès à la base par `db` à l'intérieur d'une transaction : utilisez `tx`.";

/** Transaction interactive dont la fonction appelante est en cours d'exécution. */
const transactionEnCours = new AsyncLocalStorage<{ active: boolean }>();

/** File d'attente : renvoie, quand vient son tour, de quoi rendre le verrou. */
function creerVerrou(): () => Promise<() => void> {
  let dernier = Promise.resolve();
  return async () => {
    const precedent = dernier;
    let rendre!: () => void;
    dernier = new Promise((resolve) => (rendre = resolve));
    await precedent;
    return rendre;
  };
}

function verrouiller(connexion: Connexion): Connexion {
  const prendre = creerVerrou();

  async function seul<T>(requete: () => Promise<T>): Promise<T> {
    const rendre = await prendre();
    try {
      return await requete();
    } finally {
      rendre();
    }
  }

  return {
    provider: connexion.provider,
    adapterName: connexion.adapterName,
    getConnectionInfo: connexion.getConnectionInfo?.bind(connexion),
    dispose: () => connexion.dispose(),
    queryRaw: (requete) => seul(() => connexion.queryRaw(requete)),
    executeRaw: (requete) => seul(() => connexion.executeRaw(requete)),
    executeScript: (script) => seul(() => connexion.executeScript(script)),

    // Sert aussi aux écritures imbriquées et à `$transaction([...])`.
    async startTransaction(isolation) {
      const rendre = await prendre();
      try {
        const tx = await connexion.startTransaction(isolation);
        const valider = tx.commit.bind(tx);
        const annuler = tx.rollback.bind(tx);
        // Prisma envoie lui-même COMMIT ou ROLLBACK, puis appelle l'une de ces fonctions.
        tx.commit = () => valider().finally(rendre);
        tx.rollback = async () => {
          try {
            // Après un COMMIT refusé (base occupée par un autre programme), Prisma
            // n'annule rien : la transaction resterait ouverte et avalerait la suite.
            // Dans les autres cas elle est déjà close, et SQLite répond par une erreur.
            await tx
              .executeRaw({ sql: "ROLLBACK", args: [], argTypes: [] })
              .catch(() => {});
            await annuler();
          } finally {
            rendre();
          }
        };
        return tx;
      } catch (erreur) {
        rendre();
        throw erreur;
      }
    },
  };
}

/** Adaptateur SQLite dont chaque connexion est protégée par son propre verrou. */
export class AdaptateurSqlite extends PrismaBetterSqlite3 {
  override async connect(): Promise<Connexion> {
    return verrouiller(await super.connect());
  }
}

/**
 * Fait échouer aussitôt l'usage de `db` depuis l'intérieur d'une transaction : elle
 * s'attendrait elle-même jusqu'à son expiration.
 *
 * Le contrôle porte sur l'accès à `db`, seul moment où l'appelant est connu avec
 * certitude : ensuite, Prisma regroupe des requêtes de plusieurs appelants.
 */
export function interdireDansTransaction(client: PrismaClient): PrismaClient {
  const ouvrir = client.$transaction as (
    this: unknown,
    travail: unknown,
    options?: unknown,
  ) => Promise<unknown>;

  // `this` est le client, ou `tx` pour une transaction imbriquée.
  function $transaction(this: unknown, travail: unknown, options?: unknown) {
    if (typeof travail !== "function") return ouvrir.call(this, travail, options);
    const suivi = (tx: unknown) => {
      const transaction = { active: true };
      return transactionEnCours.run(transaction, async () => {
        try {
          return await travail(tx);
        } finally {
          transaction.active = false;
        }
      });
    };
    return ouvrir.call(this, suivi, options);
  }
  Object.assign(client, { $transaction });

  return new Proxy(client, {
    get(cible, propriete) {
      if (transactionEnCours.getStore()?.active) throw new Error(ACCES_INTERDIT);
      const valeur: unknown = Reflect.get(cible, propriete, cible);
      // Lié au client d'origine : `tx`, qui en dérive, ne passe pas par ce contrôle.
      return typeof valeur === "function" ? valeur.bind(cible) : valeur;
    },
  });
}
