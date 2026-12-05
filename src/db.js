// The single PrismaClient used by the whole app.
// Prisma 7 talks to SQLite through a driver adapter built from the same URL
// the CLI uses, so the app and the migrations always share one database file.
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { DATABASE_URL } from './config.js';

const adapter = new PrismaBetterSqlite3({ url: DATABASE_URL });

export const prisma = new PrismaClient({ adapter });