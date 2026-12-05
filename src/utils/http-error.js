// An error that already knows which HTTP status it should produce.
// Routes `throw new HttpError(404, 'story 7 not found')` and the error
// middleware (src/middleware/error-handler.js) turns it into a JSON response.
export class HttpError extends Error {
    constructor(status, message, details) {
        super(message);
        this.name = 'HttpError';
        this.status = status;
        this.details = details;
    }
}
