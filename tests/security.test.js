'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { resolveJwtSecret, corsOrigins, validateCredentials, validatePostFields, rateLimit } =
  require('../lib/security');

test('missing/known/short JWT secret refuses to start', () => {
  assert.throws(() => resolveJwtSecret({}), /JWT_SECRET/);
  assert.throws(() => resolveJwtSecret({ JWT_SECRET: 'dev_secret_change_me' }), /JWT_SECRET/);
  assert.throws(() => resolveJwtSecret({ JWT_SECRET: 'short' }), /JWT_SECRET/);
  assert.equal(resolveJwtSecret({ JWT_SECRET: 'x'.repeat(32) }), 'x'.repeat(32));
});
test('insecure dev secret is explicit opt-in and never in production', () => {
  assert.ok(resolveJwtSecret({ ALLOW_INSECURE_DEV_SECRET: 'true' }));
  assert.throws(() => resolveJwtSecret({ ALLOW_INSECURE_DEV_SECRET: 'true', NODE_ENV: 'production' }), /JWT_SECRET/);
});
test('CORS is same-origin only unless origins are listed', () => {
  assert.deepEqual(corsOrigins({}), []);
  assert.deepEqual(corsOrigins({ CORS_ORIGINS: 'https://a.example, https://b.example' }),
    ['https://a.example', 'https://b.example']);
});
test('credential validation rejects non-strings (no toLowerCase crash) and weak signup passwords', () => {
  assert.ok(validateCredentials({ name: 'A', email: 42, password: 'longenough' }, { signup: true }));
  assert.ok(validateCredentials({ name: 'A', email: 'a@b.co', password: 'short' }, { signup: true }));
  assert.equal(validateCredentials({ name: 'A', email: 'a@b.co', password: 'longenough' }, { signup: true }), null);
  assert.ok(validateCredentials(null));
});
test('post validation enforces status enum and parseable dates', () => {
  assert.equal(validatePostFields({ title: 't', platform: 'X' }), null);
  assert.ok(validatePostFields({ title: 't', platform: 'X', status: 'Hacked' }));
  assert.ok(validatePostFields({ title: 't', platform: 'X', scheduleDate: 'not-a-date' }));
  assert.ok(validatePostFields({ title: { $ne: 1 }, platform: 'X' }));
  assert.equal(validatePostFields({ status: 'Published' }, { partial: true }), null);
});
test('rate limiter blocks after max and sets Retry-After', () => {
  const mw = rateLimit({ windowMs: 60000, max: 2, now: () => 1000 });
  let passed = 0, status = null, retry = null;
  const req = { ip: '1.2.3.4' };
  const res = { set: (k, v) => { if (k === 'Retry-After') retry = v; },
                status: c => { status = c; return { json: () => {} }; } };
  mw(req, res, () => passed++); mw(req, res, () => passed++); mw(req, res, () => passed++);
  assert.equal(passed, 2); assert.equal(status, 429); assert.ok(retry);
});
