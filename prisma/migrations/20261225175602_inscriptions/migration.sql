-- CreateTable
CREATE TABLE "DossierInscription" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reference" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payeurNom" TEXT NOT NULL,
    "payeurPrenoms" TEXT NOT NULL,
    "payeurEmail" TEXT NOT NULL,
    "payeurTelephone" TEXT NOT NULL,
    "montantTotalFcfa" INTEGER NOT NULL,
    "statut" TEXT NOT NULL DEFAULT 'EN_ATTENTE_PAIEMENT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "payeLe" DATETIME,
    "annuleLe" DATETIME
);

-- CreateTable
CREATE TABLE "Participant" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "dossierId" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "prenoms" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "telephone" TEXT NOT NULL,
    "qualite" TEXT NOT NULL,
    "club" TEXT NOT NULL,
    "fonctionClub" TEXT,
    "formule" TEXT NOT NULL,
    "tarifFcfa" INTEGER NOT NULL,
    "tailleTshirt" TEXT NOT NULL,
    "restrictionsAlimentaires" TEXT,
    "jourArrivee" TEXT NOT NULL,
    "modeTransport" TEXT NOT NULL,
    "hebergement" TEXT NOT NULL,
    "besoinNavette" BOOLEAN NOT NULL DEFAULT false,
    "sortieAgroforesterie" BOOLEAN NOT NULL DEFAULT false,
    "apresMidiBogats" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "Participant_dossierId_fkey" FOREIGN KEY ("dossierId") REFERENCES "DossierInscription" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InscriptionClub" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reference" TEXT NOT NULL,
    "nomClub" TEXT NOT NULL,
    "ville" TEXT NOT NULL,
    "contactNom" TEXT NOT NULL,
    "contactPrenoms" TEXT NOT NULL,
    "contactFonction" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "contactTelephone" TEXT NOT NULL,
    "nombreDelegues" INTEGER,
    "montantFcfa" INTEGER NOT NULL,
    "statut" TEXT NOT NULL DEFAULT 'EN_ATTENTE_PAIEMENT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "payeLe" DATETIME,
    "annuleLe" DATETIME
);

-- CreateTable
CREATE TABLE "Paiement" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "dossierId" TEXT,
    "inscriptionClubId" TEXT,
    "prestataire" TEXT NOT NULL,
    "montantFcfa" INTEGER NOT NULL,
    "statut" TEXT NOT NULL DEFAULT 'INITIE',
    "transactionId" TEXT NOT NULL,
    "referencePrestataire" TEXT,
    "referenceDeclaree" TEXT,
    "moyen" TEXT,
    "urlPaiement" TEXT,
    "empreinteJeton" TEXT,
    "motifRefus" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "confirmeLe" DATETIME,
    "valideLe" DATETIME,
    "validePar" TEXT,
    CONSTRAINT "Paiement_dossierId_fkey" FOREIGN KEY ("dossierId") REFERENCES "DossierInscription" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Paiement_inscriptionClubId_fkey" FOREIGN KEY ("inscriptionClubId") REFERENCES "InscriptionClub" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "JournalAudit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "acteur" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "cible" TEXT NOT NULL,
    "details" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "TentativeConnexion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cle" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "DossierInscription_reference_key" ON "DossierInscription"("reference");

-- CreateIndex
CREATE INDEX "DossierInscription_statut_idx" ON "DossierInscription"("statut");

-- CreateIndex
CREATE INDEX "DossierInscription_payeurEmail_idx" ON "DossierInscription"("payeurEmail");

-- CreateIndex
CREATE INDEX "Participant_dossierId_idx" ON "Participant"("dossierId");

-- CreateIndex
CREATE UNIQUE INDEX "InscriptionClub_reference_key" ON "InscriptionClub"("reference");

-- CreateIndex
CREATE INDEX "InscriptionClub_statut_idx" ON "InscriptionClub"("statut");

-- CreateIndex
CREATE INDEX "InscriptionClub_contactEmail_idx" ON "InscriptionClub"("contactEmail");

-- CreateIndex
CREATE UNIQUE INDEX "Paiement_transactionId_key" ON "Paiement"("transactionId");

-- CreateIndex
CREATE INDEX "Paiement_dossierId_idx" ON "Paiement"("dossierId");

-- CreateIndex
CREATE INDEX "Paiement_inscriptionClubId_idx" ON "Paiement"("inscriptionClubId");

-- CreateIndex
CREATE INDEX "Paiement_statut_idx" ON "Paiement"("statut");

-- CreateIndex
CREATE INDEX "JournalAudit_createdAt_idx" ON "JournalAudit"("createdAt");

-- CreateIndex
CREATE INDEX "TentativeConnexion_cle_createdAt_idx" ON "TentativeConnexion"("cle", "createdAt");
