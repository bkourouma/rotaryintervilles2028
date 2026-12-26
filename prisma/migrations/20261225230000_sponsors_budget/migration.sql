-- Habilitation « sponsoring ». Colonne ajoutée à la main : la table CompteComite n'est pas
-- recopiée, ce qui perdrait une colonne ajoutée par une autre migration.
ALTER TABLE "CompteComite" ADD COLUMN "sponsoring" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Entreprise" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "raisonSociale" TEXT NOT NULL,
    "cle" TEXT NOT NULL,
    "nomPublic" TEXT,
    "secteur" TEXT,
    "siteWeb" TEXT,
    "adresse" TEXT,
    "notes" TEXT,
    "origine" TEXT NOT NULL,
    "porteurId" TEXT,
    "etape" TEXT NOT NULL DEFAULT 'IDENTIFIE',
    "etapeLe" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "masqueeDuSite" BOOLEAN NOT NULL DEFAULT false,
    "ordreAffichage" INTEGER NOT NULL DEFAULT 0,
    "creeParId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Entreprise_porteurId_fkey" FOREIGN KEY ("porteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Entreprise_creeParId_fkey" FOREIGN KEY ("creeParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LogoSponsor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entrepriseId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LogoSponsor_entrepriseId_fkey" FOREIGN KEY ("entrepriseId") REFERENCES "Entreprise" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DeclinaisonLogo" (
    "logoId" TEXT NOT NULL,
    "taille" TEXT NOT NULL,
    "nomStockage" TEXT NOT NULL,
    "largeur" INTEGER NOT NULL,
    "hauteur" INTEGER NOT NULL,
    "tailleOctets" INTEGER NOT NULL,

    PRIMARY KEY ("logoId", "taille"),
    CONSTRAINT "DeclinaisonLogo_logoId_fkey" FOREIGN KEY ("logoId") REFERENCES "LogoSponsor" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ContactSponsor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entrepriseId" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "prenoms" TEXT,
    "fonction" TEXT,
    "email" TEXT,
    "telephone" TEXT,
    "principal" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ContactSponsor_entrepriseId_fkey" FOREIGN KEY ("entrepriseId") REFERENCES "Entreprise" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ChangementEtape" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entrepriseId" TEXT NOT NULL,
    "auteurId" TEXT NOT NULL,
    "avant" TEXT,
    "apres" TEXT NOT NULL,
    "motif" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChangementEtape_entrepriseId_fkey" FOREIGN KEY ("entrepriseId") REFERENCES "Entreprise" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ChangementEtape_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ConversionDemande" (
    "demandeId" TEXT NOT NULL PRIMARY KEY,
    "entrepriseId" TEXT NOT NULL,
    "contactId" TEXT,
    "auteurId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ConversionDemande_demandeId_fkey" FOREIGN KEY ("demandeId") REFERENCES "PartnerRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ConversionDemande_entrepriseId_fkey" FOREIGN KEY ("entrepriseId") REFERENCES "Entreprise" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ConversionDemande_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "ContactSponsor" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ConversionDemande_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EngagementSponsor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entrepriseId" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "libelleAutre" TEXT,
    "nature" TEXT NOT NULL,
    "montantPromisFcfa" INTEGER,
    "description" TEXT,
    "valeurEstimeeFcfa" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EngagementSponsor_entrepriseId_fkey" FOREIGN KEY ("entrepriseId") REFERENCES "Entreprise" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "VersementSponsor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entrepriseId" TEXT NOT NULL,
    "montantAttenduFcfa" INTEGER NOT NULL,
    "datePrevue" TEXT NOT NULL,
    "montantRecuFcfa" INTEGER,
    "dateReception" TEXT,
    "moyen" TEXT,
    "documentId" TEXT,
    "recuSaisiParId" TEXT,
    "recuModifieParId" TEXT,
    "valideLe" DATETIME,
    "valideParId" TEXT,
    "annuleLe" DATETIME,
    "annuleParId" TEXT,
    "motifAnnulation" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "VersementSponsor_entrepriseId_fkey" FOREIGN KEY ("entrepriseId") REFERENCES "Entreprise" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "VersementSponsor_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "VersementSponsor_recuSaisiParId_fkey" FOREIGN KEY ("recuSaisiParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "VersementSponsor_recuModifieParId_fkey" FOREIGN KEY ("recuModifieParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "VersementSponsor_valideParId_fkey" FOREIGN KEY ("valideParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "VersementSponsor_annuleParId_fkey" FOREIGN KEY ("annuleParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EchangeSponsor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entrepriseId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "resume" TEXT NOT NULL,
    "auteurId" TEXT NOT NULL,
    "prochaineAction" TEXT,
    "relanceLe" TEXT,
    "relanceFaiteLe" DATETIME,
    "activiteId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EchangeSponsor_entrepriseId_fkey" FOREIGN KEY ("entrepriseId") REFERENCES "Entreprise" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "EchangeSponsor_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "EchangeSponsor_activiteId_fkey" FOREIGN KEY ("activiteId") REFERENCES "Activite" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ContrepartieSponsor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entrepriseId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "echeance" TEXT,
    "responsableId" TEXT,
    "statut" TEXT NOT NULL DEFAULT 'A_FAIRE',
    "documentId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ContrepartieSponsor_entrepriseId_fkey" FOREIGN KEY ("entrepriseId") REFERENCES "Entreprise" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ContrepartieSponsor_responsableId_fkey" FOREIGN KEY ("responsableId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ContrepartieSponsor_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PieceSponsor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "versementId" TEXT,
    "contrepartieId" TEXT,
    "nomStockage" TEXT NOT NULL,
    "nomOrigine" TEXT NOT NULL,
    "typeMime" TEXT NOT NULL,
    "tailleOctets" INTEGER NOT NULL,
    "auteurId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retireeLe" DATETIME,
    "retireeParId" TEXT,
    CONSTRAINT "PieceSponsor_versementId_fkey" FOREIGN KEY ("versementId") REFERENCES "VersementSponsor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PieceSponsor_contrepartieId_fkey" FOREIGN KEY ("contrepartieId") REFERENCES "ContrepartieSponsor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PieceSponsor_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PieceSponsor_retireeParId_fkey" FOREIGN KEY ("retireeParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReglageSponsoring" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'sponsoring',
    "objectifFcfa" INTEGER,
    "modifieParId" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ReglageSponsoring_modifieParId_fkey" FOREIGN KEY ("modifieParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CategorieRecette" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "libelle" TEXT NOT NULL,
    "cle" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "RecetteManuelle" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "categorieId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "montantFcfa" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "documentId" TEXT,
    "depenseRembourseeId" TEXT,
    "saisieParId" TEXT NOT NULL,
    "modifieeParId" TEXT,
    "valideeLe" DATETIME,
    "valideeParId" TEXT,
    "annuleeLe" DATETIME,
    "annuleeParId" TEXT,
    "motifAnnulation" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "RecetteManuelle_categorieId_fkey" FOREIGN KEY ("categorieId") REFERENCES "CategorieRecette" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RecetteManuelle_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "RecetteManuelle_depenseRembourseeId_fkey" FOREIGN KEY ("depenseRembourseeId") REFERENCES "Depense" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RecetteManuelle_saisieParId_fkey" FOREIGN KEY ("saisieParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RecetteManuelle_modifieeParId_fkey" FOREIGN KEY ("modifieeParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RecetteManuelle_valideeParId_fkey" FOREIGN KEY ("valideeParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RecetteManuelle_annuleeParId_fkey" FOREIGN KEY ("annuleeParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PrevisionRecette" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "formule" TEXT,
    "categorieId" TEXT,
    "libelle" TEXT NOT NULL,
    "cle" TEXT NOT NULL,
    "montantPrevuFcfa" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PrevisionRecette_categorieId_fkey" FOREIGN KEY ("categorieId") REFERENCES "CategorieRecette" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ExerciceBudget" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'exercice',
    "dateDebut" TEXT,
    "dateFin" TEXT,
    "modifieParId" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ExerciceBudget_modifieParId_fkey" FOREIGN KEY ("modifieParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ArreteComptes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" TEXT NOT NULL,
    "note" TEXT,
    "contenu" TEXT NOT NULL,
    "empreinte" TEXT NOT NULL,
    "creeParId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ArreteComptes_creeParId_fkey" FOREIGN KEY ("creeParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Entreprise_cle_key" ON "Entreprise"("cle");

-- CreateIndex
CREATE INDEX "Entreprise_etape_idx" ON "Entreprise"("etape");

-- CreateIndex
CREATE INDEX "Entreprise_porteurId_idx" ON "Entreprise"("porteurId");

-- CreateIndex
CREATE UNIQUE INDEX "LogoSponsor_entrepriseId_key" ON "LogoSponsor"("entrepriseId");

-- CreateIndex
CREATE UNIQUE INDEX "DeclinaisonLogo_nomStockage_key" ON "DeclinaisonLogo"("nomStockage");

-- CreateIndex
CREATE INDEX "ContactSponsor_entrepriseId_idx" ON "ContactSponsor"("entrepriseId");

-- CreateIndex
CREATE INDEX "ChangementEtape_entrepriseId_createdAt_idx" ON "ChangementEtape"("entrepriseId", "createdAt");

-- CreateIndex
CREATE INDEX "ConversionDemande_entrepriseId_idx" ON "ConversionDemande"("entrepriseId");

-- CreateIndex
CREATE INDEX "ConversionDemande_contactId_idx" ON "ConversionDemande"("contactId");

-- CreateIndex
CREATE UNIQUE INDEX "EngagementSponsor_entrepriseId_key" ON "EngagementSponsor"("entrepriseId");

-- CreateIndex
CREATE INDEX "EngagementSponsor_format_idx" ON "EngagementSponsor"("format");

-- CreateIndex
CREATE INDEX "VersementSponsor_entrepriseId_datePrevue_idx" ON "VersementSponsor"("entrepriseId", "datePrevue");

-- CreateIndex
CREATE INDEX "VersementSponsor_dateReception_idx" ON "VersementSponsor"("dateReception");

-- CreateIndex
CREATE INDEX "VersementSponsor_documentId_idx" ON "VersementSponsor"("documentId");

-- CreateIndex
CREATE INDEX "EchangeSponsor_entrepriseId_date_idx" ON "EchangeSponsor"("entrepriseId", "date");

-- CreateIndex
CREATE INDEX "EchangeSponsor_relanceLe_idx" ON "EchangeSponsor"("relanceLe");

-- CreateIndex
CREATE INDEX "EchangeSponsor_activiteId_idx" ON "EchangeSponsor"("activiteId");

-- CreateIndex
CREATE INDEX "ContrepartieSponsor_entrepriseId_idx" ON "ContrepartieSponsor"("entrepriseId");

-- CreateIndex
CREATE INDEX "ContrepartieSponsor_responsableId_idx" ON "ContrepartieSponsor"("responsableId");

-- CreateIndex
CREATE INDEX "ContrepartieSponsor_statut_echeance_idx" ON "ContrepartieSponsor"("statut", "echeance");

-- CreateIndex
CREATE INDEX "ContrepartieSponsor_documentId_idx" ON "ContrepartieSponsor"("documentId");

-- CreateIndex
CREATE UNIQUE INDEX "PieceSponsor_nomStockage_key" ON "PieceSponsor"("nomStockage");

-- CreateIndex
CREATE INDEX "PieceSponsor_versementId_idx" ON "PieceSponsor"("versementId");

-- CreateIndex
CREATE INDEX "PieceSponsor_contrepartieId_idx" ON "PieceSponsor"("contrepartieId");

-- CreateIndex
CREATE UNIQUE INDEX "CategorieRecette_cle_key" ON "CategorieRecette"("cle");

-- CreateIndex
CREATE INDEX "RecetteManuelle_categorieId_idx" ON "RecetteManuelle"("categorieId");

-- CreateIndex
CREATE INDEX "RecetteManuelle_date_idx" ON "RecetteManuelle"("date");

-- CreateIndex
CREATE INDEX "RecetteManuelle_documentId_idx" ON "RecetteManuelle"("documentId");

-- CreateIndex
CREATE INDEX "RecetteManuelle_depenseRembourseeId_idx" ON "RecetteManuelle"("depenseRembourseeId");

-- CreateIndex
CREATE UNIQUE INDEX "PrevisionRecette_cle_key" ON "PrevisionRecette"("cle");

-- CreateIndex
CREATE INDEX "PrevisionRecette_type_idx" ON "PrevisionRecette"("type");

-- CreateIndex
CREATE INDEX "PrevisionRecette_categorieId_idx" ON "PrevisionRecette"("categorieId");

-- CreateIndex
CREATE INDEX "ArreteComptes_date_createdAt_idx" ON "ArreteComptes"("date", "createdAt");

-- Premières catégories de recettes (`CATEGORIES_RECETTE_INITIALES`).
INSERT OR IGNORE INTO "CategorieRecette" ("id", "libelle", "cle") VALUES
    ('don', 'Dons', 'dons'),
    ('subvention', 'Subventions', 'subventions'),
    ('vente', 'Ventes', 'ventes'),
    ('autre', 'Autres', 'autres');

-- Un arrêté des comptes ne se modifie, ne se supprime ni ne se remplace jamais, même hors
-- de l'application.
CREATE TRIGGER "ArreteComptes_immuable"
BEFORE UPDATE ON "ArreteComptes"
BEGIN
    SELECT RAISE(ABORT, 'Un arrêté des comptes ne peut pas être modifié.');
END;

CREATE TRIGGER "ArreteComptes_ineffacable"
BEFORE DELETE ON "ArreteComptes"
BEGIN
    SELECT RAISE(ABORT, 'Un arrêté des comptes ne peut pas être supprimé.');
END;

-- INSERT OR REPLACE efface l'ancienne ligne sans appeler le déclencheur de suppression. Il vise
-- aussi bien le même id que le même rowid.
CREATE TRIGGER "ArreteComptes_irremplacable"
BEFORE INSERT ON "ArreteComptes"
WHEN EXISTS (SELECT 1 FROM "ArreteComptes" WHERE "id" = NEW."id" OR "rowid" = NEW."rowid")
BEGIN
    SELECT RAISE(ABORT, 'Un arrêté des comptes ne peut pas être remplacé.');
END;
