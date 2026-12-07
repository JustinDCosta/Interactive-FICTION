// Runs automatically before `npm test` (the npm "pretest" hook).
// Rebuilds the test database from the committed migrations, so every test run
// starts from an empty, up-to-date schema and never touches prisma/dev.db.
import { rmSync } from 'node:fs';
import { execSync } from 'node:child_process';

const url = process.env.DATABASE_URL ?? '';
if (!url.startsWith('file:') || !url.includes('test')) {
    console.error(`Refusing to reset "${url}": it does not look like the test database. Run "npm test".`);
    process.exit(1);
}

const file = url.slice('file:'.length);
for (const suffix of ['', '-journal', '-wal', '-shm']) {
    rmSync(file + suffix, { force: true });
}

// The child processes inherit DATABASE_URL, so Prisma targets the test database.
execSync('npx prisma migrate deploy', { stdio: ['ignore', 'ignore', 'inherit'] });
execSync('npx prisma generate', { stdio: ['ignore', 'ignore', 'inherit'] });
console.log(`Test database ready: ${file}`);