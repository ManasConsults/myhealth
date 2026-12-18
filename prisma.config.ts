import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    // Node v25: npm shims are broken — invoke tsx directly
    seed: "node node_modules/tsx/dist/cli.mjs prisma/seed.ts",
  },
  datasource: {
    // Migrations take a session lock, which Neon's pooler can leave held after the command ends and block the next run
    url: (process.env.DATABASE_URL ?? "").replace("-pooler.", "."),
  },
});
