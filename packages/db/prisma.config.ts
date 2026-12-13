import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // process.env (not env()) so `prisma generate` on postinstall works without DATABASE_URL
  datasource: { url: process.env.DATABASE_URL },
});
