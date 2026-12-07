// Starts the real Express app on a free port and talks to it over HTTP with fetch.
import { app } from '../../src/app.js';
import { prisma } from '../../src/db.js';

if (!String(process.env.DATABASE_URL).includes('test')) {
    throw new Error('Tests must use the test database: run them with "npm test".');
}

export async function startServer() {
    const server = await new Promise((resolve) => {
        const listening = app.listen(0, () => resolve(listening)); // port 0 = any free port
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    async function request(method, path, body) {
        const res = await fetch(baseUrl + path, {
            method,
            headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        const text = await res.text();
        return { status: res.status, headers: res.headers, text, body: text ? JSON.parse(text) : null };
    }

    return {
        get: (path) => request('GET', path),
        post: (path, body) => request('POST', path, body),
        patch: (path, body) => request('PATCH', path, body),
        delete: (path) => request('DELETE', path),
        async close() {
            await new Promise((resolve) => server.close(resolve));
            await prisma.$disconnect();
        },
    };
}
