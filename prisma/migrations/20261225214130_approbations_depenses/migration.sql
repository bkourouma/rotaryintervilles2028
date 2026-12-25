-- CreateTable
CREATE TABLE "ApprobationDepense" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "depenseId" TEXT NOT NULL,
    "approbateurId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "annuleeLe" DATETIME,
    "annuleeParId" TEXT,
    CONSTRAINT "ApprobationDepense_depenseId_fkey" FOREIGN KEY ("depenseId") REFERENCES "Depense" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ApprobationDepense_approbateurId_fkey" FOREIGN KEY ("approbateurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ApprobationDepense_annuleeParId_fkey" FOREIGN KEY ("annuleeParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReglageBudget" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'budget',
    "seuilSecondeApprobationFcfa" INTEGER,
    "modifieParId" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ReglageBudget_modifieParId_fkey" FOREIGN KEY ("modifieParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ApprobationDepense_depenseId_idx" ON "ApprobationDepense"("depenseId");

-- Reprise : chaque dépense déjà validée garde sa validation comme première approbation.
INSERT INTO "ApprobationDepense" ("id", "depenseId", "approbateurId", "createdAt")
SELECT 'reprise-' || "id", "id", "valideeParId", COALESCE("valideeLe", "updatedAt")
FROM "Depense"
WHERE "valideeParId" IS NOT NULL;
