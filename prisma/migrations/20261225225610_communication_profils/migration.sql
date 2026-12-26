-- CreateTable
CREATE TABLE "ContactCommunication" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT,
    "telephone" TEXT,
    "desabonneLe" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ModeleMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nom" TEXT NOT NULL,
    "canal" TEXT NOT NULL,
    "categorie" TEXT NOT NULL,
    "objet" TEXT,
    "corps" TEXT NOT NULL,
    "modeleMetaNom" TEXT,
    "modeleMetaLangue" TEXT,
    "origine" TEXT,
    "auteurId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Campagne" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nom" TEXT NOT NULL,
    "canal" TEXT NOT NULL,
    "modeWhatsApp" TEXT,
    "categorie" TEXT NOT NULL,
    "objet" TEXT,
    "corps" TEXT NOT NULL,
    "modeleMetaNom" TEXT,
    "modeleMetaLangue" TEXT,
    "typeCible" TEXT NOT NULL,
    "filtres" JSONB NOT NULL,
    "commission" TEXT,
    "statut" TEXT NOT NULL DEFAULT 'BROUILLON',
    "planifieeLe" DATETIME,
    "auteurId" TEXT NOT NULL,
    "lanceeLe" DATETIME,
    "termineeLe" DATETIME,
    "annuleeLe" DATETIME,
    "annuleeParId" TEXT,
    "motifAnnulation" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "DestinataireCampagne" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "campagneId" TEXT NOT NULL,
    "cle" TEXT NOT NULL,
    "source" TEXT,
    "nomAffiche" TEXT NOT NULL,
    "email" TEXT,
    "telephone" TEXT,
    "variables" JSONB NOT NULL,
    "statut" TEXT NOT NULL DEFAULT 'EN_ATTENTE',
    "motifEcart" TEXT,
    "tentatives" INTEGER NOT NULL DEFAULT 0,
    "prochaineTentativeLe" DATETIME,
    "reservation" TEXT,
    "reserveeLe" DATETIME,
    "erreur" TEXT,
    "envoyeLe" DATETIME,
    "marqueParId" TEXT,
    "identifiantExterne" TEXT,
    "statutLivraison" TEXT,
    "livraisonLe" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "DestinataireCampagne_campagneId_fkey" FOREIGN KEY ("campagneId") REFERENCES "Campagne" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProfilComite" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "compteId" TEXT NOT NULL,
    "civilite" TEXT,
    "nom" TEXT,
    "prenoms" TEXT,
    "fonctionComite" TEXT,
    "clubRotary" TEXT,
    "fonctionClub" TEXT,
    "classification" TEXT,
    "ville" TEXT,
    "biographie" TEXT,
    "anneeEntreeRotary" INTEGER,
    "distinctions" TEXT,
    "ordreAffichage" INTEGER,
    "telephone" TEXT,
    "emailContact" TEXT,
    "whatsapp" TEXT,
    "photoId" TEXT,
    "photo160" TEXT,
    "photo480" TEXT,
    "photo960" TEXT,
    "masqueLe" DATETIME,
    "masqueParId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ProfilComite_compteId_fkey" FOREIGN KEY ("compteId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- AlterTable
-- Colonnes ajoutées à la main : aucune table existante n'est recopiée. Une recopie de
-- CompteComite perdrait la colonne ajoutée par une autre migration écrite en parallèle.
ALTER TABLE "CompteComite" ADD COLUMN "communication" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "DossierInscription" ADD COLUMN "accordInformation" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Participant" ADD COLUMN "accordInformation" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "InscriptionClub" ADD COLUMN "accordInformation" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "ContactCommunication_email_key" ON "ContactCommunication"("email");

-- CreateIndex
CREATE UNIQUE INDEX "ContactCommunication_telephone_key" ON "ContactCommunication"("telephone");

-- CreateIndex
CREATE INDEX "ContactCommunication_desabonneLe_idx" ON "ContactCommunication"("desabonneLe");

-- CreateIndex
CREATE UNIQUE INDEX "ModeleMessage_origine_key" ON "ModeleMessage"("origine");

-- CreateIndex
CREATE INDEX "ModeleMessage_canal_idx" ON "ModeleMessage"("canal");

-- CreateIndex
CREATE INDEX "Campagne_statut_planifieeLe_idx" ON "Campagne"("statut", "planifieeLe");

-- CreateIndex
CREATE INDEX "Campagne_typeCible_createdAt_idx" ON "Campagne"("typeCible", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DestinataireCampagne_identifiantExterne_key" ON "DestinataireCampagne"("identifiantExterne");

-- CreateIndex
CREATE INDEX "DestinataireCampagne_campagneId_statut_idx" ON "DestinataireCampagne"("campagneId", "statut");

-- CreateIndex
CREATE INDEX "DestinataireCampagne_statut_prochaineTentativeLe_idx" ON "DestinataireCampagne"("statut", "prochaineTentativeLe");

-- CreateIndex
CREATE UNIQUE INDEX "DestinataireCampagne_campagneId_cle_key" ON "DestinataireCampagne"("campagneId", "cle");

-- CreateIndex
CREATE UNIQUE INDEX "ProfilComite_compteId_key" ON "ProfilComite"("compteId");

-- CreateIndex
CREATE UNIQUE INDEX "ProfilComite_photoId_key" ON "ProfilComite"("photoId");
