'use strict';
// Fail-closed auth/input policy for PulsePilot. Pure helpers, no deps, unit-tested.
const KNOWN_WEAK_SECRETS = new Set(['dev_secret_change_me', 'change_me', 'secret', 'jwt_secret']);
const STATUSES = ['Draft', 'Scheduled', 'Published'];

function resolveJwtSecret(env = process.env) {
  const secret = typeof env.JWT_SECRET === 'string' ? env.JWT_SECRET.trim() : '';
  if (secret && !KNOWN_WEAK_SECRETS.has(secret) && secret.length >= 32) return secret;
  if (env.ALLOW_INSECURE_DEV_SECRET === 'true' && env.NODE_ENV !== 'production') {
    return secret || 'dev_secret_change_me';
  }
  throw new Error(
    'JWT_SECRET must be set to a random value of at least 32 characters ' +
    '(generate one, e.g. `openssl rand -hex 32`). Refusing to start with a ' +
    'missing/known/short secret, which would let anyone forge login tokens. ' +
    'For local-only dev you may set ALLOW_INSECURE_DEV_SECRET=true.'
  );
}

function corsOrigins(env = process.env) {
  // Same-origin frontend needs no CORS. Cross-origin only if explicitly listed.
  return (env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
}

const isStr = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateCredentials(body, { signup = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Invalid body';
  if (signup && !isStr(body.name, 100)) return 'Missing fields';
  if (!isStr(body.email, 254) || !EMAIL_RE.test(body.email.trim())) return signup ? 'Missing fields' : 'Missing credentials';
  if (typeof body.password !== 'string' || body.password.length === 0 || body.password.length > 200) {
    return signup ? 'Missing fields' : 'Missing credentials';
  }
  if (signup && body.password.length < 8) return 'Password must be at least 8 characters';
  return null;
}

function validatePostFields(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Invalid body';
  if ((!partial || body.title !== undefined) && !isStr(body.title, 300)) return 'Title and platform required';
  if ((!partial || body.platform !== undefined) && !isStr(body.platform, 50)) return 'Title and platform required';
  if (body.status !== undefined && !STATUSES.includes(body.status)) return 'Invalid status';
  if (body.scheduleDate !== undefined && body.scheduleDate !== null &&
      (typeof body.scheduleDate !== 'string' || Number.isNaN(Date.parse(body.scheduleDate)))) {
    return 'Invalid scheduleDate';
  }
  return null;
}

// Fixed-window per-key limiter (auth endpoints). Returns Express middleware.
function rateLimit({ windowMs = 15 * 60 * 1000, max = 20, now = Date.now } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const t = now();
    let entry = hits.get(key);
    if (!entry || t - entry.start >= windowMs) { entry = { start: t, count: 0 }; hits.set(key, entry); }
    entry.count += 1;
    if (hits.size > 10000) { // bound memory: drop expired windows
      for (const [k, v] of hits) if (t - v.start >= windowMs) hits.delete(k);
    }
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.start + windowMs - t) / 1000)));
      return res.status(429).json({ error: 'Too many attempts, try again later' });
    }
    return next();
  };
}

module.exports = { resolveJwtSecret, corsOrigins, validateCredentials, validatePostFields, rateLimit, STATUSES };
