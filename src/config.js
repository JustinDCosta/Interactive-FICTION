// Runtime configuration, in one place.
//
// Prisma 7 needs the database address twice: for the CLI (prisma.config.mjs)
// and for the running app (src/db.js). Both import DATABASE_URL from here,
// so they can never point at two different SQLite files.
// Relative "file:" paths are resolved from the project root, where npm scripts run.
export const DATABASE_URL = process.env.DATABASE_URL ?? 'file:./prisma/dev.db';

export const PORT = Number(process.env.PORT ?? 3000);