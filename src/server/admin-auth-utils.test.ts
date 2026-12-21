import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_SESSION_COOKIE_NAME,
  buildAdminSessionCookie,
  clearAdminSessionCookie,
  extractAdminTokenFromRequest,
  hasValidAdminCsrf,
  parseCookies,
  signAdminSessionToken,
  verifyAdminCredentials,
  verifyAdminSessionToken,
} from './admin-auth-utils';

test('verifyAdminCredentials accepts default admin credentials and rejects wrong credentials', () => {
  assert.equal(verifyAdminCredentials('adminpusat', 'Nauracantik27'), true);
  assert.equal(verifyAdminCredentials('  adminpusat  ', 'Nauracantik27'), true);
  assert.equal(verifyAdminCredentials('adminpusat', 'wrongpass'), false);
  assert.equal(verifyAdminCredentials('wronguser', 'Nauracantik27'), false);
});

test('signAdminSessionToken and verifyAdminSessionToken validate signature and expiry', () => {
  const now = 1_750_000_000_000;
  const { token, payload } = signAdminSessionToken('adminpusat', {
    nowMs: now,
    ttlMs: 60_000,
    secret: 'unit-test-secret-key',
  });

  assert.equal(payload.sub, 'adminpusat');
  assert.equal(payload.role, 'admin');

  const verified = verifyAdminSessionToken(token, {
    nowMs: now + 30_000,
    secret: 'unit-test-secret-key',
  });
  assert.ok(verified);
  assert.equal(verified?.sub, 'adminpusat');

  // Expired token must fail
  assert.equal(
    verifyAdminSessionToken(token, {
      nowMs: now + 60_001,
      secret: 'unit-test-secret-key',
    }),
    null
  );

  // Tampered token must fail
  const tampered = `${token.slice(0, -4)}AAAA`;
  assert.equal(
    verifyAdminSessionToken(tampered, {
      nowMs: now + 10_000,
      secret: 'unit-test-secret-key',
    }),
    null
  );
});

test('parseCookies and extractAdminTokenFromRequest prioritize Bearer, x-admin-token, then cookie', () => {
  const cookies = parseCookies(`foo=bar; ${ADMIN_SESSION_COOKIE_NAME}=abc%2E123; baz=qux`);
  assert.equal(cookies[ADMIN_SESSION_COOKIE_NAME], 'abc.123');

  const fromCookie = extractAdminTokenFromRequest({
    headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=cookie-tok` },
  });
  assert.deepEqual(fromCookie, { token: 'cookie-tok', source: 'cookie' });

  const fromHeader = extractAdminTokenFromRequest({
    headers: {
      cookie: `${ADMIN_SESSION_COOKIE_NAME}=cookie-tok`,
      'x-admin-token': 'hdr-tok',
    },
  });
  assert.deepEqual(fromHeader, { token: 'hdr-tok', source: 'header' });

  const fromBearer = extractAdminTokenFromRequest({
    headers: {
      authorization: 'Bearer bearer-tok',
      'x-admin-token': 'hdr-tok',
      cookie: `${ADMIN_SESSION_COOKIE_NAME}=cookie-tok`,
    },
  });
  assert.deepEqual(fromBearer, { token: 'bearer-tok', source: 'bearer' });
});

test('buildAdminSessionCookie and clearAdminSessionCookie use SameSite=None; Partitioned; Secure on HTTPS and SameSite=Lax on HTTP', () => {
  const secureCookie = buildAdminSessionCookie('tok.val', { secure: true, maxAgeSeconds: 3600 });
  assert.match(secureCookie, /HttpOnly/);
  assert.match(secureCookie, /SameSite=None/);
  assert.match(secureCookie, /Partitioned/);
  assert.match(secureCookie, /Secure/);

  const localCookie = buildAdminSessionCookie('tok.val', { secure: false, maxAgeSeconds: 3600 });
  assert.match(localCookie, /HttpOnly/);
  assert.match(localCookie, /SameSite=Lax/);
  assert.doesNotMatch(localCookie, /Partitioned/);
  assert.doesNotMatch(localCookie, /Secure/);

  const cleared = clearAdminSessionCookie({ secure: true });
  assert.match(cleared, /Max-Age=0/);
  assert.match(cleared, /SameSite=None/);
  assert.match(cleared, /Partitioned/);
  assert.match(cleared, /Secure/);

  const clearedLocal = clearAdminSessionCookie({ secure: false });
  assert.match(clearedLocal, /Max-Age=0/);
  assert.match(clearedLocal, /SameSite=Lax/);
  assert.doesNotMatch(clearedLocal, /Partitioned/);
  assert.doesNotMatch(clearedLocal, /Secure/);
});

test('hasValidAdminCsrf enforces origin/header checks for mutating requests', () => {
  assert.equal(hasValidAdminCsrf({ method: 'GET', headers: {} }), true);
  assert.equal(
    hasValidAdminCsrf({ method: 'POST', headers: { authorization: 'Bearer abc' } }),
    true
  );
  assert.equal(
    hasValidAdminCsrf({ method: 'POST', headers: { 'x-requested-with': 'XMLHttpRequest' } }),
    true
  );
  assert.equal(
    hasValidAdminCsrf({
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
    }),
    true
  );
  assert.equal(
    hasValidAdminCsrf({
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'https://evil.example.com' },
    }),
    false
  );
  assert.equal(hasValidAdminCsrf({ method: 'POST', headers: { host: 'localhost:3000' } }), false);
});
