// Prisma 7 configuration, read by the Prisma CLI (migrate, generate, studio).
// Since Prisma 7 the database URL is not allowed in schema.prisma any more
// (error P1012): the CLI reads it from here instead.
import { defineConfig } from 'prisma/config';
import { DATABASE_URL } from './src/config.js';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: DATABASE_URL,
  },
});