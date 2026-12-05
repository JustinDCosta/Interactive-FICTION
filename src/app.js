import path from 'node:path';
import express from 'express';
import storiesRouter from './routes/stories.js';
import scenesRouter from './routes/scenes.js';
import choicesRouter from './routes/choices.js';
import playsRouter from './routes/plays.js';
import { notFound } from './middleware/not-found.js';
import { errorHandler } from './middleware/error-handler.js';

export const app = express();

// Parse JSON request bodies into req.body.
app.use(express.json({ limit: '1mb' }));

// Serve the front end (HTML, CSS, JS) from /public.
app.use(express.static(path.join(import.meta.dirname, '..', 'public')));

// REST API: one router per feature.
app.use('/api', storiesRouter);
app.use('/api', scenesRouter);
app.use('/api', choicesRouter);
app.use('/api', playsRouter);

// Order matters: a 404 for anything no route matched,
// then the error handler, which is always registered last.
app.use(notFound);
app.use(errorHandler);
