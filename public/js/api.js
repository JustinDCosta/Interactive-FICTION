// The ONLY place in the front end that calls fetch().
//
// fetch() does not reject on a 404 or a 500: it only rejects when no answer
// arrives at all. So every response is checked with res.ok here, and failures
// become an ApiError carrying the server's message, status and details.

export class ApiError extends Error {
    constructor(status, message, details) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.details = details;
    }
}

async function request(method, path, body) {
    const options = { method, headers: { Accept: 'application/json' } };
    if (body !== undefined) {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(body);
    }

    let res;
    try {
        res = await fetch(`/api${path}`, options);
    } catch {
        throw new ApiError(0, 'Cannot reach the server. Is it running?');
    }

    // 204 No Content has no body: there is nothing to parse.
    if (res.status === 204) return null;

    const data = await res.json().catch(() => null);
    if (!res.ok) {
        throw new ApiError(res.status, data?.error ?? `Request failed (HTTP ${res.status})`, data?.details);
    }
    return data;
}

export const api = {
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body),
    patch: (path, body) => request('PATCH', path, body),
    delete: (path) => request('DELETE', path),
};
