-- Annulation d'une dépense. Colonnes ajoutées à la main : la table Depense n'est pas
-- recopiée, les dépenses et leurs approbations ne bougent pas.
ALTER TABLE "Depense" ADD COLUMN "annuleeLe" DATETIME;
ALTER TABLE "Depense" ADD COLUMN "annuleeParId" TEXT REFERENCES "CompteComite" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Depense" ADD COLUMN "motifAnnulation" TEXT;
