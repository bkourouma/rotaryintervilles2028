-- AlterTable
ALTER TABLE "Paiement" ADD COLUMN "montantRecuFcfa" INTEGER;
ALTER TABLE "Paiement" ADD COLUMN "motifVerification" TEXT;

-- CreateTable
CREATE TABLE "CompteComite" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "empreinteMotDePasse" TEXT NOT NULL,
    "sel" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'MEMBRE',
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "versionSession" INTEGER NOT NULL DEFAULT 0,
    "derniereConnexionLe" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "CompteComite_email_key" ON "CompteComite"("email");
