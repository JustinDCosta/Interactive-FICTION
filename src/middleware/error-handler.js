import { Prisma } from '@prisma/client';
import { HttpError } from '../utils/http-error.js';

// Prisma error codes are translated here, in one place, so no route needs a try/catch.
const PRISMA_ERRORS = {
    P2002: { status: 409, message: 'this value is already used and must be unique' },
    P2003: { status: 409, message: 'this record is still referenced by other records' },
    P2025: { status: 404, message: 'record not found' },
};

// Readable messages for the unique constraints declared in schema.prisma.
const UNIQUE_MESSAGES = {
    'Scene:storyId,title': 'another scene in this story already has this title',
    'Choice:fromSceneId,label': 'this scene already has a choice with this label',
};

// Error-handling middleware: Express recognises it by its FOUR arguments, and it must be
// registered last. Express 5 also sends errors thrown in async route handlers here
// automatically, so routes can simply `throw`.
export function errorHandler(err, req, res, next) {
    if (res.headersSent) {
        return next(err); // too late to send JSON: let Express close the connection
    }

    // 1. Errors we threw on purpose already carry their status.
    if (err instanceof HttpError) {
        const body = { error: err.message };
        if (err.details !== undefined) body.details = err.details;
        return res.status(err.status).json(body);
    }

    // 2. Known Prisma errors: unique constraint, foreign key, record not found.
    if (err instanceof Prisma.PrismaClientKnownRequestError && PRISMA_ERRORS[err.code]) {
        const { status, message } = PRISMA_ERRORS[err.code];
        if (err.code === 'P2002') {
            const fields = [].concat(err.meta?.driverAdapterError?.cause?.constraint?.fields ?? err.meta?.target ?? []);
            const key = `${err.meta?.modelName}:${fields.join(',')}`;
            return res.status(status).json({ error: UNIQUE_MESSAGES[key] ?? message, details: { fields } });
        }
        return res.status(status).json({ error: message });
    }

    // 3. A request body that is not valid JSON (raised by express.json()).
    if (err?.type === 'entity.parse.failed') {
        return res.status(400).json({ error: 'request body is not valid JSON' });
    }

    // 4. Other client errors raised by Express itself (for example 413: body too large).
    if (Number.isInteger(err?.status) && err.status >= 400 && err.status < 500) {
        return res.status(err.status).json({ error: err.message });
    }

    // 5. Anything else is a bug: log it for us, never leak the details to the client.
    console.error(err);
    return res.status(500).json({ error: 'internal server error' });
}
