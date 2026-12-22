import test from 'node:test';
import assert from 'node:assert/strict';
import { isVercelServerlessEnv, normalizeVercelApiUrl } from './vercel-request-utils';

test('normalizeVercelApiUrl restores rewritten admin login and preserves query params', () => {
  assert.equal(normalizeVercelApiUrl('/api/index?__api_path=admin/login'), '/api/admin/login');
  assert.equal(
    normalizeVercelApiUrl('/api/index.mjs?__api_path=admin/data&_t=1700000000'),
    '/api/admin/data?_t=1700000000'
  );
  assert.equal(
    normalizeVercelApiUrl('/api/index?__api_path=students/export-contacts&stage=final&format=csv'),
    '/api/students/export-contacts?stage=final&format=csv'
  );
});

test('normalizeVercelApiUrl handles empty path, traversal segments, and direct /api URLs', () => {
  assert.equal(normalizeVercelApiUrl('/api/index?__api_path='), '/api');
  assert.equal(normalizeVercelApiUrl('/api/index'), '/api');
  assert.equal(
    normalizeVercelApiUrl('/api/index?__api_path=../../etc/passwd'),
    '/api/etc/passwd'
  );
  assert.equal(normalizeVercelApiUrl('/api/admin/login'), '/api/admin/login');
  assert.equal(
    normalizeVercelApiUrl('/api/public/winners?mapel=Matematika'),
    '/api/public/winners?mapel=Matematika'
  );
  assert.equal(
    normalizeVercelApiUrl('/api/index?__api_path=user-guide.pdf'),
    '/api/user-guide.pdf'
  );
});

test('isVercelServerlessEnv detects Vercel and Lambda runtime env vars only', () => {
  assert.equal(isVercelServerlessEnv({}), false);
  assert.equal(isVercelServerlessEnv({ NODE_ENV: 'production' }), false);
  assert.equal(isVercelServerlessEnv({ VERCEL: '1' }), true);
  assert.equal(isVercelServerlessEnv({ VERCEL_ENV: 'production' }), true);
  assert.equal(isVercelServerlessEnv({ AWS_LAMBDA_FUNCTION_NAME: 'fn' }), true);
});
