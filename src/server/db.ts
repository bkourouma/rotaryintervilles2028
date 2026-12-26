import { PrismaClient } from "@/generated/prisma/client";
import { AdaptateurSqlite, interdireDansTransaction } from "@/server/verrou";

function createClient() {
  const adapter = new AdaptateurSqlite({
    url: process.env.DATABASE_URL || "file:./dev.db",
  });
  return interdireDansTransaction(new PrismaClient({ adapter }));
}

// Une seule instance par processus, y compris en production : le verrou protège une
// connexion, et deux copies de ce module en ouvriraient deux. Elle est aussi conservée
// entre les rechargements à chaud en développement.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = (globalForPrisma.prisma ??= createClient());
