import { HttpError } from './http-error.js';

// Everything in req.params and req.query is a STRING ("12", not 12), and a JSON body
// can contain anything. These helpers convert values and answer 400 with a readable
// message when a value is not what we expect, so a bad value never reaches Prisma.

/** "12" -> 12. Rejects "abc", "1.5", "-3", "0", "", null, true, [12]... */
export function parseId(value, name = 'id') {
  const text = typeof value === 'number' || typeof value === 'string' ? String(value).trim() : '';
  const id = Number(text);
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(id) || id < 1) {
    throw new HttpError(400, `${name} must be a positive whole number`);
  }
  return id;
}

/** Optional whole number from the query string, within bounds (e.g. ?page=2). */
export function parseIntegerParam(value, name, { min, max, fallback }) {
  if (value === undefined || value === '') return fallback;
  const text = typeof value === 'string' ? value.trim() : '';
  const number = Number(text);
  if (!/^-?\d+$/.test(text) || number < min || number > max) {
    throw new HttpError(400, `${name} must be a whole number between ${min} and ${max}`);
  }
  return number;
}

/** The body must be a JSON object that only contains the allowed fields. */
export function allowOnly(body, allowedFields) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'request body must be a JSON object');
  }
  const unexpected = Object.keys(body).filter((field) => !allowedFields.includes(field));
  if (unexpected.length > 0) {
    throw new HttpError(400, `unexpected field(s): ${unexpected.join(', ')}`, { allowed: allowedFields });
  }
  return body;
}

/** Required text: a string that is not empty once trimmed. */
export function requireText(body, field, { max }) {
  const value = body[field];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, `${field} is required`);
  }
  if (value.trim().length > max) {
    throw new HttpError(400, `${field} must be at most ${max} characters`);
  }
  return value.trim();
}

/** Optional text: undefined when absent, so a PATCH leaves that column unchanged. */
export function optionalText(body, field, { max }) {
  const value = body[field];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new HttpError(400, `${field} must be a string`);
  }
  if (value.trim().length > max) {
    throw new HttpError(400, `${field} must be at most ${max} characters`);
  }
  return value.trim();
}

/** Optional boolean: only true or false are accepted (not "true", not 1). */
export function optionalBoolean(body, field) {
  const value = body[field];
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') {
    throw new HttpError(400, `${field} must be true or false`);
  }
  return value;
}

/** Optional id that may also be null, to clear a reference (e.g. the start scene). */
export function optionalNullableId(body, field) {
  const value = body[field];
  if (value === undefined || value === null) return value;
  return parseId(value, field);
}