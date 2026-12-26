import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Repli sans `.env` : `npm install` (postinstall) ne doit pas échouer.
    url: process.env.DATABASE_URL || "file:./dev.db",
  },
});
