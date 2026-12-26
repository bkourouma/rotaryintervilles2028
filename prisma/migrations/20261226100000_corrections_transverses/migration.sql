-- Lot 16. Ajouts seulement : aucune table n'est recréée ni recopiée.
-- (La valeur `RELANCE_SPONSOR` de l'énumération des notifications n'exige aucun SQL.)

-- AlterTable
ALTER TABLE "DossierInscription" ADD COLUMN "cleIdempotence" TEXT;

-- AlterTable
ALTER TABLE "InscriptionClub" ADD COLUMN "cleIdempotence" TEXT;

-- AlterTable
ALTER TABLE "LogoSponsor" ADD COLUMN "tresClair" BOOLEAN;

-- CreateTable
CREATE TABLE "SessionRevoquee" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "expireLe" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "DossierInscription_cleIdempotence_key" ON "DossierInscription"("cleIdempotence");

-- CreateIndex
CREATE UNIQUE INDEX "InscriptionClub_cleIdempotence_key" ON "InscriptionClub"("cleIdempotence");

-- CreateIndex
CREATE INDEX "SessionRevoquee_expireLe_idx" ON "SessionRevoquee"("expireLe");
