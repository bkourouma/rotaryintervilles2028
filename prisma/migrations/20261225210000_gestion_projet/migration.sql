-- AlterTable
-- Deux colonnes ajoutées sans recréer la table : les comptes existants gardent leurs
-- données et reçoivent les valeurs par défaut.
ALTER TABLE "CompteComite" ADD COLUMN "tresorerie" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CompteComite" ADD COLUMN "rappelsCourriel" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "AppartenanceCommission" (
    "compteId" TEXT NOT NULL,
    "commission" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'MEMBRE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,

    PRIMARY KEY ("compteId", "commission"),
    CONSTRAINT "AppartenanceCommission_compteId_fkey" FOREIGN KEY ("compteId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Activite" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "titre" TEXT NOT NULL,
    "description" TEXT,
    "commission" TEXT NOT NULL,
    "responsableId" TEXT,
    "auteurId" TEXT NOT NULL,
    "priorite" TEXT NOT NULL DEFAULT 'NORMALE',
    "statut" TEXT NOT NULL DEFAULT 'A_FAIRE',
    "motifBlocage" TEXT,
    "avancement" INTEGER NOT NULL DEFAULT 0,
    "dateDebut" TEXT,
    "echeance" TEXT,
    "jalonId" TEXT,
    "clotureeLe" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Activite_responsableId_fkey" FOREIGN KEY ("responsableId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Activite_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Activite_jalonId_fkey" FOREIGN KEY ("jalonId") REFERENCES "Jalon" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ParticipantActivite" (
    "activiteId" TEXT NOT NULL,
    "compteId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("activiteId", "compteId"),
    CONSTRAINT "ParticipantActivite_activiteId_fkey" FOREIGN KEY ("activiteId") REFERENCES "Activite" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ParticipantActivite_compteId_fkey" FOREIGN KEY ("compteId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SousTache" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "activiteId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL,
    "faite" BOOLEAN NOT NULL DEFAULT false,
    "faiteLe" DATETIME,
    "faiteParId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SousTache_activiteId_fkey" FOREIGN KEY ("activiteId") REFERENCES "Activite" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SousTache_faiteParId_fkey" FOREIGN KEY ("faiteParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EtiquetteActivite" (
    "activiteId" TEXT NOT NULL,
    "cle" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,

    PRIMARY KEY ("activiteId", "cle"),
    CONSTRAINT "EtiquetteActivite_activiteId_fkey" FOREIGN KEY ("activiteId") REFERENCES "Activite" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "HistoriqueActivite" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "activiteId" TEXT NOT NULL,
    "auteurId" TEXT NOT NULL,
    "champ" TEXT NOT NULL,
    "avant" TEXT,
    "apres" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HistoriqueActivite_activiteId_fkey" FOREIGN KEY ("activiteId") REFERENCES "Activite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "HistoriqueActivite_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Jalon" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "titre" TEXT NOT NULL,
    "description" TEXT,
    "commission" TEXT,
    "statut" TEXT NOT NULL DEFAULT 'A_VENIR',
    "precision" TEXT NOT NULL,
    "echeance" TEXT,
    "periode" TEXT,
    "origine" TEXT,
    "auteurId" TEXT,
    "atteintLe" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Jalon_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CommentaireActivite" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "activiteId" TEXT NOT NULL,
    "auteurId" TEXT NOT NULL,
    "texte" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" DATETIME,
    "supprimeLe" DATETIME,
    "supprimeParId" TEXT,
    CONSTRAINT "CommentaireActivite_activiteId_fkey" FOREIGN KEY ("activiteId") REFERENCES "Activite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CommentaireActivite_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CommentaireActivite_supprimeParId_fkey" FOREIGN KEY ("supprimeParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MentionCommentaire" (
    "commentaireId" TEXT NOT NULL,
    "compteId" TEXT NOT NULL,

    PRIMARY KEY ("commentaireId", "compteId"),
    CONSTRAINT "MentionCommentaire_commentaireId_fkey" FOREIGN KEY ("commentaireId") REFERENCES "CommentaireActivite" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MentionCommentaire_compteId_fkey" FOREIGN KEY ("compteId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CompteRendu" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "titre" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "commission" TEXT,
    "lieu" TEXT,
    "lienVisio" TEXT,
    "ordreDuJour" TEXT,
    "statut" TEXT NOT NULL DEFAULT 'BROUILLON',
    "auteurId" TEXT NOT NULL,
    "valideLe" DATETIME,
    "valideParId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CompteRendu_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CompteRendu_valideParId_fkey" FOREIGN KEY ("valideParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PresentCompteRendu" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "compteRenduId" TEXT NOT NULL,
    "compteId" TEXT,
    "nomInvite" TEXT,
    CONSTRAINT "PresentCompteRendu_compteRenduId_fkey" FOREIGN KEY ("compteRenduId") REFERENCES "CompteRendu" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PresentCompteRendu_compteId_fkey" FOREIGN KEY ("compteId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DecisionReunion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "compteRenduId" TEXT NOT NULL,
    "texte" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL,
    CONSTRAINT "DecisionReunion_compteRenduId_fkey" FOREIGN KEY ("compteRenduId") REFERENCES "CompteRendu" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ActionDecidee" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "compteRenduId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL,
    "commission" TEXT,
    "responsableId" TEXT,
    "echeance" TEXT,
    "activiteId" TEXT,
    CONSTRAINT "ActionDecidee_compteRenduId_fkey" FOREIGN KEY ("compteRenduId") REFERENCES "CompteRendu" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ActionDecidee_responsableId_fkey" FOREIGN KEY ("responsableId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ActionDecidee_activiteId_fkey" FOREIGN KEY ("activiteId") REFERENCES "Activite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PieceJointe" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "activiteId" TEXT,
    "compteRenduId" TEXT,
    "depenseId" TEXT,
    "nomStockage" TEXT NOT NULL,
    "nomOrigine" TEXT NOT NULL,
    "typeMime" TEXT NOT NULL,
    "tailleOctets" INTEGER NOT NULL,
    "auteurId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "supprimeeLe" DATETIME,
    "supprimeeParId" TEXT,
    CONSTRAINT "PieceJointe_activiteId_fkey" FOREIGN KEY ("activiteId") REFERENCES "Activite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PieceJointe_compteRenduId_fkey" FOREIGN KEY ("compteRenduId") REFERENCES "CompteRendu" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PieceJointe_depenseId_fkey" FOREIGN KEY ("depenseId") REFERENCES "Depense" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PieceJointe_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PieceJointe_supprimeeParId_fkey" FOREIGN KEY ("supprimeeParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LigneBudget" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "commission" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "montantPrevuFcfa" INTEGER NOT NULL,
    "auteurId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LigneBudget_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Depense" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ligneId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "montantFcfa" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "beneficiaire" TEXT,
    "statut" TEXT NOT NULL DEFAULT 'ENGAGEE',
    "saisieParId" TEXT NOT NULL,
    "modifieeParId" TEXT,
    "valideeLe" DATETIME,
    "valideeParId" TEXT,
    "payeeLe" DATETIME,
    "payeeParId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Depense_ligneId_fkey" FOREIGN KEY ("ligneId") REFERENCES "LigneBudget" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Depense_saisieParId_fkey" FOREIGN KEY ("saisieParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Depense_modifieeParId_fkey" FOREIGN KEY ("modifieeParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Depense_valideeParId_fkey" FOREIGN KEY ("valideeParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Depense_payeeParId_fkey" FOREIGN KEY ("payeeParId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "compteId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "texte" TEXT NOT NULL,
    "activiteId" TEXT,
    "commentaireId" TEXT,
    "compteRenduId" TEXT,
    "depenseId" TEXT,
    "cle" TEXT,
    "lueLe" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Notification_compteId_fkey" FOREIGN KEY ("compteId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Notification_activiteId_fkey" FOREIGN KEY ("activiteId") REFERENCES "Activite" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Notification_commentaireId_fkey" FOREIGN KEY ("commentaireId") REFERENCES "CommentaireActivite" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Notification_compteRenduId_fkey" FOREIGN KEY ("compteRenduId") REFERENCES "CompteRendu" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Notification_depenseId_fkey" FOREIGN KEY ("depenseId") REFERENCES "Depense" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EnvoiRappel" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cle" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "compteId" TEXT NOT NULL,
    "activiteId" TEXT,
    "statut" TEXT NOT NULL DEFAULT 'RESERVE',
    "tentatives" INTEGER NOT NULL DEFAULT 1,
    "erreur" TEXT,
    "envoyeLe" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EnvoiRappel_compteId_fkey" FOREIGN KEY ("compteId") REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "EnvoiRappel_activiteId_fkey" FOREIGN KEY ("activiteId") REFERENCES "Activite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "AppartenanceCommission_commission_idx" ON "AppartenanceCommission"("commission");

-- CreateIndex
CREATE INDEX "Activite_commission_statut_idx" ON "Activite"("commission", "statut");

-- CreateIndex
CREATE INDEX "Activite_responsableId_idx" ON "Activite"("responsableId");

-- CreateIndex
CREATE INDEX "Activite_statut_echeance_idx" ON "Activite"("statut", "echeance");

-- CreateIndex
CREATE INDEX "Activite_jalonId_idx" ON "Activite"("jalonId");

-- CreateIndex
CREATE INDEX "ParticipantActivite_compteId_idx" ON "ParticipantActivite"("compteId");

-- CreateIndex
CREATE INDEX "SousTache_activiteId_ordre_idx" ON "SousTache"("activiteId", "ordre");

-- CreateIndex
CREATE INDEX "EtiquetteActivite_cle_idx" ON "EtiquetteActivite"("cle");

-- CreateIndex
CREATE INDEX "HistoriqueActivite_activiteId_createdAt_idx" ON "HistoriqueActivite"("activiteId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Jalon_origine_key" ON "Jalon"("origine");

-- CreateIndex
CREATE INDEX "Jalon_commission_idx" ON "Jalon"("commission");

-- CreateIndex
CREATE INDEX "Jalon_statut_echeance_idx" ON "Jalon"("statut", "echeance");

-- CreateIndex
CREATE INDEX "CommentaireActivite_activiteId_createdAt_idx" ON "CommentaireActivite"("activiteId", "createdAt");

-- CreateIndex
CREATE INDEX "MentionCommentaire_compteId_idx" ON "MentionCommentaire"("compteId");

-- CreateIndex
CREATE INDEX "CompteRendu_commission_date_idx" ON "CompteRendu"("commission", "date");

-- CreateIndex
CREATE INDEX "CompteRendu_date_idx" ON "CompteRendu"("date");

-- CreateIndex
CREATE INDEX "PresentCompteRendu_compteId_idx" ON "PresentCompteRendu"("compteId");

-- CreateIndex
CREATE UNIQUE INDEX "PresentCompteRendu_compteRenduId_compteId_key" ON "PresentCompteRendu"("compteRenduId", "compteId");

-- CreateIndex
CREATE INDEX "DecisionReunion_compteRenduId_ordre_idx" ON "DecisionReunion"("compteRenduId", "ordre");

-- CreateIndex
CREATE UNIQUE INDEX "ActionDecidee_activiteId_key" ON "ActionDecidee"("activiteId");

-- CreateIndex
CREATE INDEX "ActionDecidee_compteRenduId_ordre_idx" ON "ActionDecidee"("compteRenduId", "ordre");

-- CreateIndex
CREATE INDEX "ActionDecidee_responsableId_idx" ON "ActionDecidee"("responsableId");

-- CreateIndex
CREATE UNIQUE INDEX "PieceJointe_nomStockage_key" ON "PieceJointe"("nomStockage");

-- CreateIndex
CREATE INDEX "PieceJointe_activiteId_idx" ON "PieceJointe"("activiteId");

-- CreateIndex
CREATE INDEX "PieceJointe_compteRenduId_idx" ON "PieceJointe"("compteRenduId");

-- CreateIndex
CREATE INDEX "PieceJointe_depenseId_idx" ON "PieceJointe"("depenseId");

-- CreateIndex
CREATE UNIQUE INDEX "LigneBudget_commission_libelle_key" ON "LigneBudget"("commission", "libelle");

-- CreateIndex
CREATE INDEX "Depense_ligneId_idx" ON "Depense"("ligneId");

-- CreateIndex
CREATE INDEX "Depense_statut_idx" ON "Depense"("statut");

-- CreateIndex
CREATE INDEX "Notification_compteId_lueLe_createdAt_idx" ON "Notification"("compteId", "lueLe", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_activiteId_idx" ON "Notification"("activiteId");

-- CreateIndex
CREATE INDEX "Notification_commentaireId_idx" ON "Notification"("commentaireId");

-- CreateIndex
CREATE INDEX "Notification_compteRenduId_idx" ON "Notification"("compteRenduId");

-- CreateIndex
CREATE INDEX "Notification_depenseId_idx" ON "Notification"("depenseId");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_compteId_cle_key" ON "Notification"("compteId", "cle");

-- CreateIndex
CREATE UNIQUE INDEX "EnvoiRappel_cle_key" ON "EnvoiRappel"("cle");

-- CreateIndex
CREATE INDEX "EnvoiRappel_compteId_idx" ON "EnvoiRappel"("compteId");

-- CreateIndex
CREATE INDEX "EnvoiRappel_activiteId_idx" ON "EnvoiRappel"("activiteId");

-- CreateIndex
CREATE INDEX "EnvoiRappel_statut_idx" ON "EnvoiRappel"("statut");
