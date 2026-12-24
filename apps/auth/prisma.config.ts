import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Le CLI Prisma lit l'adresse de la base ici (Prisma 7). Chaque service a sa variable : AUTH_DATABASE_URL.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.AUTH_DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/elevage?schema=auth' },
});
