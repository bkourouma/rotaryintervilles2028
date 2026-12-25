-- CreateTable
CREATE TABLE "DossierDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nom" TEXT NOT NULL,
    "commission" TEXT,
    "parentId" TEXT,
    "auteurId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "DossierDocument_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "DossierDocument" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "DossierDocument_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "titre" TEXT NOT NULL,
    "description" TEXT,
    "commission" TEXT,
    "dossierId" TEXT,
    "auteurId" TEXT NOT NULL,
    "statut" TEXT NOT NULL DEFAULT 'BROUILLON',
    "visibilite" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "supprimeLe" DATETIME,
    "supprimeParId" TEXT,
    CONSTRAINT "Document_dossierId_fkey" FOREIGN KEY ("dossierId") REFERENCES "DossierDocument" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Document_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Document_supprimeParId_fkey" FOREIGN KEY ("supprimeParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AccesDocument" (
    "documentId" TEXT NOT NULL,
    "compteId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("documentId", "compteId"),
    CONSTRAINT "AccesDocument_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AccesDocument_compteId_fkey" FOREIGN KEY ("compteId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EtiquetteDocument" (
    "documentId" TEXT NOT NULL,
    "cle" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,

    PRIMARY KEY ("documentId", "cle"),
    CONSTRAINT "EtiquetteDocument_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FichierDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nomStockage" TEXT NOT NULL,
    "nomOrigine" TEXT NOT NULL,
    "typeMime" TEXT NOT NULL,
    "tailleOctets" INTEGER NOT NULL,
    "empreinte" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "VersionDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "fichierId" TEXT NOT NULL,
    "note" TEXT,
    "restaureeDe" INTEGER,
    "auteurId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VersionDocument_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "VersionDocument_fichierId_fkey" FOREIGN KEY ("fichierId") REFERENCES "FichierDocument" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "VersionDocument_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LienDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentId" TEXT NOT NULL,
    "activiteId" TEXT,
    "compteRenduId" TEXT,
    "depenseId" TEXT,
    "auteurId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LienDocument_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LienDocument_activiteId_fkey" FOREIGN KEY ("activiteId") REFERENCES "Activite" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LienDocument_compteRenduId_fkey" FOREIGN KEY ("compteRenduId") REFERENCES "CompteRendu" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LienDocument_depenseId_fkey" FOREIGN KEY ("depenseId") REFERENCES "Depense" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LienDocument_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "JournalDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentId" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "commission" TEXT,
    "evenement" TEXT NOT NULL,
    "details" TEXT,
    "acteurId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JournalDocument_acteurId_fkey" FOREIGN KEY ("acteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "DossierDocument_commission_parentId_idx" ON "DossierDocument"("commission", "parentId");

-- CreateIndex
CREATE INDEX "DossierDocument_parentId_idx" ON "DossierDocument"("parentId");

-- CreateIndex
CREATE INDEX "Document_commission_dossierId_idx" ON "Document"("commission", "dossierId");

-- CreateIndex
CREATE INDEX "Document_dossierId_idx" ON "Document"("dossierId");

-- CreateIndex
CREATE INDEX "Document_auteurId_idx" ON "Document"("auteurId");

-- CreateIndex
CREATE INDEX "Document_supprimeLe_idx" ON "Document"("supprimeLe");

-- CreateIndex
CREATE INDEX "Document_updatedAt_idx" ON "Document"("updatedAt");

-- CreateIndex
CREATE INDEX "AccesDocument_compteId_idx" ON "AccesDocument"("compteId");

-- CreateIndex
CREATE INDEX "EtiquetteDocument_cle_idx" ON "EtiquetteDocument"("cle");

-- CreateIndex
CREATE UNIQUE INDEX "FichierDocument_nomStockage_key" ON "FichierDocument"("nomStockage");

-- CreateIndex
CREATE INDEX "FichierDocument_empreinte_idx" ON "FichierDocument"("empreinte");

-- CreateIndex
CREATE INDEX "VersionDocument_fichierId_idx" ON "VersionDocument"("fichierId");

-- CreateIndex
CREATE UNIQUE INDEX "VersionDocument_documentId_numero_key" ON "VersionDocument"("documentId", "numero");

-- CreateIndex
CREATE INDEX "LienDocument_activiteId_idx" ON "LienDocument"("activiteId");

-- CreateIndex
CREATE INDEX "LienDocument_compteRenduId_idx" ON "LienDocument"("compteRenduId");

-- CreateIndex
CREATE INDEX "LienDocument_depenseId_idx" ON "LienDocument"("depenseId");

-- CreateIndex
CREATE UNIQUE INDEX "LienDocument_documentId_activiteId_key" ON "LienDocument"("documentId", "activiteId");

-- CreateIndex
CREATE UNIQUE INDEX "LienDocument_documentId_compteRenduId_key" ON "LienDocument"("documentId", "compteRenduId");

-- CreateIndex
CREATE UNIQUE INDEX "LienDocument_documentId_depenseId_key" ON "LienDocument"("documentId", "depenseId");

-- CreateIndex
CREATE INDEX "JournalDocument_documentId_createdAt_idx" ON "JournalDocument"("documentId", "createdAt");

-- CreateIndex
CREATE INDEX "JournalDocument_createdAt_idx" ON "JournalDocument"("createdAt");
