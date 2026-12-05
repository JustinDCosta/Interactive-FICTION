// Final 404 layer. Express only reaches it when no route above matched,
// so it is registered after every router (and before the error handler).
export function notFound(req, res) {
    res.status(404).json({ error: `not found: ${req.method} ${req.originalUrl}` });
}
